import { escritasAtomicasDevAtivas } from '@/lib/recebimento/escritas-atomicas'
import { integracoesExternasBloqueadasNoPreview } from '@/lib/preview-integracoes-bloqueadas'
import { createServiceClient } from '@/lib/supabase/service'
import { executarEntregaDuravel, integracoesDuraveisDevAtivas } from '@/lib/recebimento/integracoes-duraveis'
import { criarVerificadorPermissoesRecebimento } from '@/lib/recebimento/permissoes-servidor'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { validateMaticUser } from '@/lib/auth/matic-auth'
import { enviarRecebimentoParaPlanilha } from '@/lib/google/sheets-service'
import { dispararAutomacaoBaixaEncomendas } from '@/lib/integracoes/automacao-vps'
import { sincronizarAgendaRecebimento } from '@/lib/recebimento/sincronizar-agenda'
import type { ResumoAgenda } from '@/lib/recebimento/agenda-chegada'
import { isDescricaoVolumeAvulso } from '@/lib/recebimento/volume-avulso'
import { registroPodeFinalizar } from '@/lib/recebimento/finalizacao'
import { validarDuracaoManual } from '@/lib/recebimento/correcao-manual-tempo'
import { existePausaPendente, type PausaRevisavel } from '@/lib/recebimento/pausas-revisao'
import { criarSnapshotFinalizacao, capturarLeituraFinalizacao, prepararFinalizacaoLocal, lerDadosFinalizacao } from '@/lib/recebimento/preparar-finalizacao-local'
import { fronteiraTemporalRecebimentoHabilitada } from '@/lib/recebimento/acesso-temporal'
import { consultarFinalizacaoContinuada, executarFinalizacaoContinuada, respostaFinalizacaoReconciliada } from '@/lib/recebimento/finalizacao-continuada'

// Helper: remove leading zeros and trim spaces for matching (02685 -> 2685)
function normalizeCode(code: string): string {
  if (!code) return '0'
  return code.trim().replace(/^0+/, '') || '0'
}

function falhaLeituraPreValidacao(recebimentoId: string, etapa: string, error: { code?: string } | null) {
  const code = /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(error?.code ?? '') ? error!.code : 'DADOS_LEITURA_INVALIDOS'
  console.error('[LOG][FINALIZAR] Leitura de pré-validação não confirmada', { recebimentoId, etapa, code })
  return NextResponse.json({ error: 'Não foi possível validar os dados do recebimento. Tente novamente.' }, { status: 503 })
}

// Consulta factual de homologação. Não cria recibo/contexto, não conclui nova
// operação e não repete a cauda externa. Flags OFF/Production: rota ausente.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!fronteiraTemporalRecebimentoHabilitada()) return new NextResponse(null, { status: 404 })
  const auth = await validateMaticUser()
  if (!auth.authorized) return NextResponse.json({ error: 'Acesso não confirmado' }, { status: auth.status ?? 403 })
  const { id } = await params
  const leitor = (await import('@/lib/auth/sessao-confiavel')).criarLeitorSessaoConfiavelPorRequisicao()
  const negativa = await criarVerificadorPermissoesRecebimento({ tipo: 'finalreceipt', recebimentoId: id }, leitor)('recebimento.finalizar', '/recebimento/[id]')
  if (negativa) return negativa
  const consulta = await consultarFinalizacaoContinuada(id, leitor)
  if (!consulta.ok) return consulta.response
  return NextResponse.json({ recebimento_id: id.toLowerCase(), confirmado: consulta.confirmado }, { headers: { 'Cache-Control': 'no-store' } })
}

// POST /api/recebimento/[id]/finalizar
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await validateMaticUser()
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.status === 503 ? auth.message : 'Acesso negado' }, { status: auth.status ?? 403 })
  }
  const { id } = await params
  const piloto = fronteiraTemporalRecebimentoHabilitada()
  const simulacaoPreview = integracoesExternasBloqueadasNoPreview()
  if (simulacaoPreview && (!piloto || !escritasAtomicasDevAtivas())) {
    return NextResponse.json({ error: 'Finalizacao de homologacao indisponivel: protecao transacional desativada.' }, { status: 503 })
  }
  const leitor = piloto ? (await import('@/lib/auth/sessao-confiavel')).criarLeitorSessaoConfiavelPorRequisicao() : undefined
  if (leitor) {
    const exigirRecibo = criarVerificadorPermissoesRecebimento({ tipo: 'finalreceipt', recebimentoId: id }, leitor)
    const negativaRecibo = await exigirRecibo('recebimento.finalizar', '/recebimento/[id]')
    if (negativaRecibo) return negativaRecibo
    const recibo = await consultarFinalizacaoContinuada(id, leitor)
    if (!recibo.ok) return recibo.response
    if (recibo.confirmado) return respostaFinalizacaoReconciliada()
  }
  const exigirRecebimento = leitor ? criarVerificadorPermissoesRecebimento({ tipo: 'finalizeentity', recebimentoId: id }, leitor) : criarVerificadorPermissoesRecebimento()
  const negativa = await exigirRecebimento('recebimento.finalizar','/recebimento/[id]')
  if (negativa) return negativa

  const body = await request.json().catch(() => ({}))
  if (body.duracao_manual_segundos != null || body.correcao_manual_inicio != null || body.correcao_manual_fim != null) {
    const negativaTempo = await exigirRecebimento('recebimento.tempo_revisar','/recebimento/[id]')
    if (negativaTempo) return negativaTempo
  }
  if (typeof body.problema_proximos_carregamentos === 'string' && body.problema_proximos_carregamentos.trim()) {
    const negativaDivergencia = await exigirRecebimento('recebimento.divergencias_gerenciar','/recebimento/[id]')
    if (negativaDivergencia) return negativaDivergencia
  }
  const duracaoInformada = body.duracao_manual_segundos != null
  const duracaoManual = duracaoInformada ? validarDuracaoManual(body.duracao_manual_segundos) : null
  if (duracaoManual && !duracaoManual.valido) return NextResponse.json({ error: duracaoManual.erro }, { status: 400 })
  const supabase = await createClient()
  const snapshot = criarSnapshotFinalizacao()

  // Verify recebimento exists and is open
  const { data: rec } = await supabase
    .from('recebimentos')
    .select('*, timer_segundos_totais, data_inicio, motorista')
    .eq('id', id)
    .single()

  if (!rec) {
    return NextResponse.json({ error: 'Recebimento não encontrado' }, { status: 404 })
  }

  if (rec.status !== 'aberto') {
    return NextResponse.json({ error: 'Recebimento já está fechado' }, { status: 400 })
  }
  capturarLeituraFinalizacao(snapshot, 'recebimento', [{
    data_inicio: rec.data_inicio, status: rec.status, timer_rodando: rec.timer_rodando, timer_segundos_totais: rec.timer_segundos_totais,
    timer_ultima_acao: rec.timer_ultima_acao, ultima_atividade_conferencia: rec.ultima_atividade_conferencia,
  }])

  // Identify which NFs are OS type (to exclude their items from validation)
  const { data: nfeLinks, error: erroNfeLinks } = await lerDadosFinalizacao(supabase, id, 'links')

  if (erroNfeLinks || !Array.isArray(nfeLinks)) return falhaLeituraPreValidacao(id, 'nfe_links', erroNfeLinks)
  capturarLeituraFinalizacao(snapshot, 'links', nfeLinks)

  const nfeOSIds = new Set(
    (nfeLinks || [])
      .filter((link: Record<string, unknown>) => (link.nfe as { is_os?: boolean } | null)?.is_os)
      .map((link: Record<string, unknown>) => link.nfe_id as string)
  )

  // Fetch all items with their nfe_item link
  const { data: itens, error: erroItens } = await lerDadosFinalizacao(supabase, id, 'itens')

  if (erroItens || !Array.isArray(itens)) return falhaLeituraPreValidacao(id, 'itens', erroItens)
  capturarLeituraFinalizacao(snapshot, 'itens', itens)

  // Get nfe_item -> nfe mapping to identify OS items
  const nfeItemIds = (itens || []).map(i => i.nfe_item_id).filter(Boolean)
  const osItemIds = new Set<string>()
  
  if (nfeItemIds.length > 0 && nfeOSIds.size > 0) {
    const { data: nfeItemsData, error: erroMapeamentoOS } = await lerDadosFinalizacao(supabase, id, 'mapeamento_os')

    if (erroMapeamentoOS || !Array.isArray(nfeItemsData)) return falhaLeituraPreValidacao(id, 'mapeamento_os', erroMapeamentoOS)
    capturarLeituraFinalizacao(snapshot, 'mapeamento_os', nfeItemsData)

    for (const ni of (nfeItemsData || [])) {
      if (nfeOSIds.has(ni.nfe_id)) {
        // Find item with this nfe_item_id and mark as OS
        const item = (itens || []).find(i => i.nfe_item_id === ni.id)
        if (item) osItemIds.add(item.id)
      }
    }
  }

  // Filter to only normal items (exclude OS items which are tracked via recebimento_os)
  const itensNormais = (itens || []).filter(item => !osItemIds.has(item.id))

  console.log(`[LOG] Validação: ${(itens || []).length} itens total, ${osItemIds.size} OS excluídos, ${itensNormais.length} normais para validar`)

  // Validar com os volumes reais em RAM; só corrigir o cache após itens/OS/pausas aprovados.
  for (const item of itensNormais) {
    const { data: volumes, error: erroVolumes } = await lerDadosFinalizacao(supabase, id, 'volumes', item.id)

    if (erroVolumes || !Array.isArray(volumes)) {
      console.error('[LOG][FINALIZAR] Falha na leitura de volumes para pré-validação', {
        recebimentoId: id, itemId: item.id,
        code: /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(erroVolumes?.code ?? '') ? erroVolumes!.code : 'DADOS_VOLUMES_INVALIDOS',
      })
      return NextResponse.json({ error: 'Não foi possível validar os volumes do recebimento. Tente novamente.' }, { status: 503 })
    }
    const realTotal = volumes.reduce((sum, v) => sum + (v.qtd_recebida || 0), 0)
    snapshot.volumes.push(...structuredClone(volumes))

    if (realTotal !== item.volumes_recebidos_total) {
      item.volumes_recebidos_total = realTotal
    }
  }

  // Validate: all normal items must be complete OR have divergência
  const pendentesItens = itensNormais.filter(item => {
    return !registroPodeFinalizar(item.volumes_recebidos_total, item.volumes_previstos_total, item.divergencia_tipo)
  })

  if (pendentesItens.length > 0) {
    console.log('[LOG] Itens normais incompletos sem divergência:', pendentesItens.map(p => ({
      id: p.id,
      recebido: p.volumes_recebidos_total,
      previsto: p.volumes_previstos_total,
      divergencia: p.divergencia_tipo
    })))
    return NextResponse.json({
      error: `Existem ${pendentesItens.length} item(ns) incompleto(s) sem divergência registrada`,
      itens_pendentes: pendentesItens.map(p => p.id),
    }, { status: 400 })
  }

  // OS are virtual records in the conference UI. Rebuild their current keys
  // from linked NFes and validate their persisted tracking explicitly here.
  const { data: osTracking, error: erroOS } = await lerDadosFinalizacao(supabase, id, 'os')
  if (erroOS || !Array.isArray(osTracking)) return falhaLeituraPreValidacao(id, 'os_tracking', erroOS)
  capturarLeituraFinalizacao(snapshot, 'os', osTracking)
  const osTrackingMap = new Map((osTracking || []).map(os => [os.os_numero, os]))
  const osRegistros = new Map<string, {
    os_numero: string
    volumes_previstos: number
    volumes_recebidos: number
    divergencia_tipo: string | null
    divergencia_obs: string | null
  }>()

  const adicionarOS = (osNumero: string, volumesPrevistosPadrao: number) => {
    if (osRegistros.has(osNumero)) return
    const tracking = osTrackingMap.get(osNumero)
    osRegistros.set(osNumero, {
      os_numero: osNumero,
      volumes_previstos: tracking?.volumes_previstos ?? volumesPrevistosPadrao,
      volumes_recebidos: tracking?.volumes_recebidos ?? 0,
      divergencia_tipo: tracking?.divergencia_tipo ?? null,
      divergencia_obs: tracking?.divergencia_obs ?? null,
    })
  }

  for (const link of (nfeLinks || [])) {
    const nfe = link.nfe as {
      is_os?: boolean
      numero_nf?: string
      volumes_total?: number
      nfe_assistencias?: Array<{ id: string; os_oc_numero: string }>
    } | null
    if (!nfe?.is_os) continue

    const assistencias = nfe.nfe_assistencias || []
    if (assistencias.length === 0) {
      adicionarOS(`os-nf-${nfe.numero_nf || link.nfe_id}`, nfe.volumes_total || 0)
      continue
    }
    for (const assistencia of assistencias) {
      adicionarOS(assistencia.os_oc_numero, nfe.volumes_total || 0)
    }
  }

  const nfeNormaisIds = (nfeLinks || [])
    .filter(link => !(link.nfe as { is_os?: boolean } | null)?.is_os)
    .map(link => link.nfe_id)
  if (nfeNormaisIds.length > 0) {
    const [{ data: nfeItensNormais, error: erroClassificacaoItens }, { data: skus, error: erroClassificacaoSku }] = await Promise.all([
      lerDadosFinalizacao(supabase, id, 'classificacao_itens'),
      lerDadosFinalizacao(supabase, id, 'classificacao_sku'),
    ])
    if (erroClassificacaoItens || !Array.isArray(nfeItensNormais)) return falhaLeituraPreValidacao(id, 'classificacao_itens', erroClassificacaoItens)
    if (erroClassificacaoSku || !Array.isArray(skus)) return falhaLeituraPreValidacao(id, 'classificacao_sku', erroClassificacaoSku)
    capturarLeituraFinalizacao(snapshot, 'classificacao_itens', nfeItensNormais)
    capturarLeituraFinalizacao(snapshot, 'classificacao_sku', skus)
    const refsSku = new Set((skus || []).flatMap(sku => [sku.ref_meia, sku.ref_inteira]).filter(Boolean).map(ref => normalizeCode(ref as string)))
    for (const item of (nfeItensNormais || [])) {
      if (refsSku.has(normalizeCode(item.codigo_produto)) && isDescricaoVolumeAvulso(item.descricao)) {
        adicionarOS(`os-vol-${item.id}`, item.quantidade)
      }
    }
  }

  const pendentesOS = Array.from(osRegistros.values()).filter(os =>
    !registroPodeFinalizar(os.volumes_recebidos, os.volumes_previstos, os.divergencia_tipo)
  )
  if (pendentesOS.length > 0) {
    return NextResponse.json({
      error: `Existem ${pendentesOS.length} OS incompleta(s) sem divergência registrada`,
      os_pendentes: pendentesOS.map(os => os.os_numero),
    }, { status: 400 })
  }

  // Preservar a prioridade dos erros: itens normais, OS e então pausas.
  // Falha de leitura não equivale a nenhuma pausa: rejeitar antes de qualquer DML.
  const { data: pausasLidas, error: erroPausas } = await lerDadosFinalizacao(supabase, id, 'pausas')
  if (erroPausas || !Array.isArray(pausasLidas)) {
    console.error('[LOG][FINALIZAR] Falha na leitura de pausas para pré-validação', {
      recebimentoId: id,
      code: /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(erroPausas?.code ?? '') ? erroPausas!.code : 'DADOS_PAUSAS_INVALIDOS',
    })
    return NextResponse.json({ error: 'Não foi possível validar os períodos de pausa do recebimento. Tente novamente.' }, { status: 503 })
  }
  const pausas = pausasLidas as PausaRevisavel[]
  capturarLeituraFinalizacao(snapshot, 'pausas', pausas)
  if (!duracaoManual && existePausaPendente(pausas)) {
    return NextResponse.json({
      error: 'Existem períodos de pausa que precisam ser revisados antes de finalizar o recebimento.',
      requer_revisao_pausas: true,
    }, { status: 400 })
  }

  // Aprendizado é aplicado sequencialmente SOMENTE dentro da transação.
  const { data: itensCompletos, error: erroAprendizado } = await lerDadosFinalizacao(supabase, id, 'aprendizado')
  if (erroAprendizado || !Array.isArray(itensCompletos)) return falhaLeituraPreValidacao(id, 'aprendizado', erroAprendizado)
  capturarLeituraFinalizacao(snapshot, 'aprendizado', itensCompletos)

  // Consolidar divergências para "Problemas do recebimento"
  const { data: itensDivergencias, error: erroDivergencias } = await lerDadosFinalizacao(supabase, id, 'divergencias')

  if (erroDivergencias || !Array.isArray(itensDivergencias)) return falhaLeituraPreValidacao(id, 'divergencias', erroDivergencias)
  capturarLeituraFinalizacao(snapshot, 'divergencias', itensDivergencias)

  // Buscar códigos dos produtos separadamente
  const divergenciaItemIds = (itensDivergencias || []).map(i => i.nfe_item_id).filter(Boolean)
  const codigosMap = new Map<string, string>()
  
  if (divergenciaItemIds.length > 0) {
    const { data: nfeItems, error: erroCodigos } = await lerDadosFinalizacao(supabase, id, 'codigos_divergencias')
    
    if (erroCodigos || !Array.isArray(nfeItems)) return falhaLeituraPreValidacao(id, 'codigos_divergencias', erroCodigos)
    capturarLeituraFinalizacao(snapshot, 'codigos_divergencias', nfeItems)
    for (const nfeItem of (nfeItems || [])) {
      codigosMap.set(nfeItem.id, nfeItem.codigo_produto)
    }
  }

  const problemasList: string[] = []
  for (const item of (itensDivergencias || [])) {
    const codigo = codigosMap.get(item.nfe_item_id) || '?'
    const tipo = item.divergencia_tipo
    const obs = item.divergencia_obs || ''
    problemasList.push(`${codigo} (tipo: ${tipo}, observação: ${obs})`)
  }
  for (const os of osRegistros.values()) {
    if (os.divergencia_tipo) {
      problemasList.push(`OS ${os.os_numero} (tipo: ${os.divergencia_tipo}, observação: ${os.divergencia_obs || ''})`)
    }
  }
  const problemasRecebimento = problemasList.join('; ')

  // Prepare data for Google Sheets
  const dataFim = new Date()
  const dataInicio = rec.data_inicio ? new Date(rec.data_inicio) : dataFim
  
  // Format time as HH:MM:SS (Brazil timezone UTC-3)
  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('pt-BR', { 
      hour: '2-digit', 
      minute: '2-digit', 
      second: '2-digit',
      timeZone: 'America/Sao_Paulo'
    })
  }

  const formatarTempo = (segundos: number): string => {
    const horas = Math.floor(segundos / 3600)
    const minutos = Math.floor((segundos % 3600) / 60)
    const secs = segundos % 60
    return `${String(horas).padStart(2, '0')}:${String(minutos).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }

  // Get NFe numbers and total weight
  const { data: nfesData, error: erroNfes } = await lerDadosFinalizacao(supabase, id, 'nfes')

  if (erroNfes || !Array.isArray(nfesData)) return falhaLeituraPreValidacao(id, 'nfes', erroNfes)
  capturarLeituraFinalizacao(snapshot, 'nfes', nfesData)
  const nfeNumeros = (nfesData || [])
    .map((nfe: Record<string, unknown>) => {
      const nfeObj = nfe.nfe as { numero_nf: string } | null
      return nfeObj?.numero_nf?.replace(/['`]/g, '')?.trim()
    })
    .filter(Boolean)
    .join(', ')

  const totalKilos = (nfesData || []).reduce((sum: number, nfe: Record<string, unknown>) => {
    const nfeObj = nfe.nfe as { peso_total: number } | null
    return sum + (nfeObj?.peso_total || 0)
  }, 0)

  // Calcular volumes totais a partir dos itens recebidos
  const { data: itensRecebidos, error: erroTotais } = await lerDadosFinalizacao(supabase, id, 'totais')
  
  if (erroTotais || !Array.isArray(itensRecebidos)) return falhaLeituraPreValidacao(id, 'totais', erroTotais)
  capturarLeituraFinalizacao(snapshot, 'totais', itensRecebidos)
  const totalVolumes = itens.reduce((sum, item) => sum + (item.volumes_recebidos_total || 0), 0)

  // Snapshot inicial + CAS no banco substituem a reconciliação com DML prévio.
  const { plano } = prepararFinalizacaoLocal({
    referenciaIso: dataFim.toISOString(), recebimento: rec, itensNormais,
    registrosOS: Array.from(osRegistros.values()), pausas,
    manual: { duracaoSegundos: body.duracao_manual_segundos, inicio: body.correcao_manual_inicio, fim: body.correcao_manual_fim },
  }, snapshot)
  if (!plano.ok) return NextResponse.json(plano.resposta, { status: plano.status })
  const { duracaoOficialSegundos, correcaoManualAplicada, manualInicioIso, manualFimIso } = plano

  const sheetData = {
    carimbo: dataFim.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
    quem_finalizou: body.quem_finalizou || auth.email,
    horario_inicio: formatTime(dataInicio),
    horario_fim: formatTime(dataFim),
    tempo_total_formatado: formatarTempo(duracaoOficialSegundos),
    quantidade_chapas: body.quantidade_chapas || 0,
    motorista_ajudou: body.motorista_ajudou || 'Não informado',
    quantos_kilos: Math.round(totalKilos),
    quantos_volumes: totalVolumes,
    problemas_recebimento: problemasRecebimento,
    numero_nfs: nfeNumeros,
    problema_proximos_carregamentos: body.problema_proximos_carregamentos || '',
    outros_problemas: body.outros_problemas || '',
  }
  const outbox = !simulacaoPreview && integracoesDuraveisDevAtivas()

  // Migration-before-app. Cache/SKU/timer/fechamento/pendência na mesma TX.
  const argumentosFechamento = {
    p_snapshot: snapshot, p_recebimento: id, p_data_fim: dataFim.toISOString(), p_duracao_segundos: duracaoOficialSegundos,
    p_correcao_manual: correcaoManualAplicada, p_manual_inicio: manualInicioIso, p_manual_fim: manualFimIso,
    p_problema: body.problema_proximos_carregamentos ? body.problema_proximos_carregamentos.trim() : null,
  }
  let resultadoFechamento: { data: unknown; error: { code?: string } | null }
  try {
    resultadoFechamento = leitor ? await executarFinalizacaoContinuada(id, {
      ...argumentosFechamento,
      p_integracoes: outbox ? { sheets: sheetData, vps: { recebimentoId: id, finalizadoEm: dataFim.toISOString(), usuarioEmail: auth.email ?? '' }, calendar: { recebimentoId: id } } : null,
    }, leitor) : await supabase.rpc(outbox ? 'finalizar_recebimento_com_integracoes' : 'finalizar_recebimento_local_validado', {
      ...argumentosFechamento,
      ...(outbox ? { p_integracoes: { sheets: sheetData, vps: { recebimentoId: id, finalizadoEm: dataFim.toISOString(), usuarioEmail: auth.email ?? '' }, calendar: { recebimentoId: id } } } : {}),
    })
  } catch {
    // O envio pode ter sido aceito antes da falha de transporte. Sem replay.
    resultadoFechamento = { data: null, error: null }
  }
  const { data: fechamento, error } = resultadoFechamento
  const statusFechamento = fechamento && typeof fechamento === 'object' && !Array.isArray(fechamento)
    && (piloto ? Object.keys(fechamento).sort().join(',') === 'efeito_novo,status' && 'efeito_novo' in fechamento && typeof fechamento.efeito_novo === 'boolean'
      : Object.keys(fechamento).length === 1) && 'status' in fechamento ? fechamento.status : null
  if (piloto && error && ['PT403','PT401','PT503','PT409'].includes(error.code ?? '')) {
    const status = error.code === 'PT403' ? 403 : error.code === 'PT401' ? 401 : error.code === 'PT409' ? 409 : 503
    return NextResponse.json({ error: status === 503 ? 'Não foi possível confirmar a finalização. Consulte o estado salvo antes de tentar novamente.'
      : status === 409 ? 'A finalização já pode estar confirmada. Consulte o estado salvo.' : 'Acesso negado' }, { status, headers: { 'Cache-Control': 'no-store' } })
  }
  if (error?.code === '40001' && fechamento === null) {
    console.warn('[LOG][FINALIZAR] Snapshot alterado; finalização recusada sem integrações', { recebimentoId: id, code: '40001' })
    return NextResponse.json({ error: 'O recebimento foi alterado durante a finalização. Confira os dados antes de tentar novamente.' }, { status: 409 })
  }
  if (error || typeof statusFechamento !== 'string' || !['fechado', 'ausente', 'ja_fechado'].includes(statusFechamento)) {
    const code = error?.code && /^(?:[A-Z0-9]{5}|PGRST\d{3})$/.test(error.code) ? error.code : 'FECHAMENTO_NAO_CONFIRMADO'
    console.error('[LOG][FINALIZAR] Fechamento local não confirmado; não enviar integrações', { recebimentoId: id, code })
    // Falha de INSERT agora reverte o fechamento. Resultado incerto exige
    // reconciliar estado persistido; não repetir efeitos externos aqui.
    return NextResponse.json({ error: 'Não foi possível finalizar o recebimento.' }, { status: 500 })
  }
  if (statusFechamento === 'ausente') {
    return NextResponse.json({ error: 'Recebimento não encontrado' }, { status: 404 })
  }
  if (statusFechamento === 'ja_fechado') {
    return NextResponse.json({ error: 'Recebimento já está fechado' }, { status: 400 })
  }
  if (piloto && fechamento && typeof fechamento === 'object' && 'efeito_novo' in fechamento && fechamento.efeito_novo === false) return respostaFinalizacaoReconciliada()

  // Homologacao nao cria entregas nem confirma efeitos reais.
  if (simulacaoPreview) {
    return NextResponse.json({
      message: 'Recebimento finalizado em homologacao; integracoes simuladas.',
      sheets_status: 'simulado', sheets_error: null,
      agenda: { status: 'dry_run', simulacao: true, resultados: [] },
      integracoes_simuladas: true,
    })
  }

  // Send to Google Sheets via OAuth (usando mesma auth do app)
  let sheetsStatus = 'not_configured'
  let sheetsError: string | null = null
  
  try {


    const entrega = outbox ? await executarEntregaDuravel(createServiceClient(), id, 'sheets',
      async payload => enviarRecebimentoParaPlanilha(payload as unknown as typeof sheetData), r => r.sucesso) : null
    const result = outbox ? entrega?.resultado ?? { sucesso: false, erro: 'Entrega não confirmada; reconciliar estado persistido.' }
      : await enviarRecebimentoParaPlanilha(sheetData)
    if (outbox && entrega?.estado !== 'confirmado') {
      result.sucesso = false
      result.erro = 'Entrega não confirmada; reconciliar estado persistido.'
    }
    
    if (result.sucesso) {
      sheetsStatus = 'success'
      console.log('[LOG][SHEETS] ✅ Dados enviados com sucesso para a planilha')
    } else {
      sheetsStatus = 'error'
      sheetsError = result.erro || 'Erro desconhecido'
      console.error('[LOG][SHEETS] ❌ Erro ao enviar para planilha:', sheetsError)
    }
  } catch (err) {
    sheetsStatus = 'error'
    sheetsError = err instanceof Error ? err.message : String(err)
    console.error('[LOG][SHEETS] ❌ Erro ao preparar/enviar dados para Google Sheets:', sheetsError)
  }

  // Disparar gatilho VPS (não bloqueia a finalização em caso de falha)
  if (outbox) {
    await executarEntregaDuravel(createServiceClient(), id, 'vps',
      async payload => {
        if (payload.recebimentoId !== id || typeof payload.finalizadoEm !== 'string' || typeof payload.usuarioEmail !== 'string') {
          throw new Error('Entidade de integração divergente')
        }
        return dispararAutomacaoBaixaEncomendas(id, payload.finalizadoEm, payload.usuarioEmail)
      }, r => r.sucesso)
  } else {
    await dispararAutomacaoBaixaEncomendas(id, dataFim.toISOString(), auth.email ?? '')
  }

  let agenda: ResumoAgenda
  try {
    if (outbox) {
      const entrega = await executarEntregaDuravel(createServiceClient(), id, 'calendar',
        async payload => {
          if (payload.recebimentoId !== id) throw new Error('Entidade de integração divergente')
          return sincronizarAgendaRecebimento(supabase, id)
        }, r => ['success', 'empty'].includes(r.status))
      agenda = entrega.estado === 'confirmado' && entrega.resultado ? entrega.resultado : {
        status: 'error', simulacao: false, resultados: [], erro: 'Entrega não confirmada; reconciliar estado persistido.',
      }
    } else {
      agenda = await sincronizarAgendaRecebimento(supabase, id)
    }
  } catch {
    console.error('[LOG][AGENDA-OS]', { recebimentoId: id, etapa: 'selecao', status: 'erro' })
    agenda = { status: 'error', simulacao: false, resultados: [], erro: 'Falha ao consultar assistências para a agenda; reprocessar' }
  }

  console.log(`[LOG] Recebimento ${id} finalizado por ${auth.email}`)
  console.log(`[LOG][SHEETS] Status final: ${sheetsStatus}${sheetsError ? ` - Erro: ${sheetsError}` : ''}`)

  return NextResponse.json({
    message: 'Recebimento finalizado com sucesso',
    sheets_status: sheetsStatus,
    sheets_error: sheetsError,
    agenda,
  })
}
