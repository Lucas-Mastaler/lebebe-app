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
import { encerrarTimerParaFinalizacao } from '@/lib/recebimento/timer-activity'
import { precisaCorrecaoManual, validarCorrecaoManual, validarDuracaoManual } from '@/lib/recebimento/correcao-manual-tempo'
import { existePausaPendente, somarSegundosReintegrados, type PausaRevisavel } from '@/lib/recebimento/pausas-revisao'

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

// POST /api/recebimento/[id]/finalizar
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await validateMaticUser()
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.status === 503 ? auth.message : 'Acesso negado' }, { status: auth.status ?? 403 })
  }
  const exigirRecebimento = criarVerificadorPermissoesRecebimento()
  const negativa = await exigirRecebimento('recebimento.finalizar','/recebimento/[id]')
  if (negativa) return negativa

  const { id } = await params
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

  // Identify which NFs are OS type (to exclude their items from validation)
  const { data: nfeLinks, error: erroNfeLinks } = await supabase
    .from('recebimento_nfes')
    .select('nfe_id, nfe:nfe_id(is_os, numero_nf, volumes_total, nfe_assistencias(id, os_oc_numero))')
    .eq('recebimento_id', id)

  if (erroNfeLinks || !Array.isArray(nfeLinks)) return falhaLeituraPreValidacao(id, 'nfe_links', erroNfeLinks)

  const nfeOSIds = new Set(
    (nfeLinks || [])
      .filter((link: Record<string, unknown>) => (link.nfe as { is_os?: boolean } | null)?.is_os)
      .map((link: Record<string, unknown>) => link.nfe_id as string)
  )

  // Fetch all items with their nfe_item link
  const { data: itens, error: erroItens } = await supabase
    .from('recebimento_itens')
    .select('id, nfe_item_id, volumes_previstos_total, volumes_recebidos_total, divergencia_tipo')
    .eq('recebimento_id', id)

  if (erroItens || !Array.isArray(itens)) return falhaLeituraPreValidacao(id, 'itens', erroItens)

  // Get nfe_item -> nfe mapping to identify OS items
  const nfeItemIds = (itens || []).map(i => i.nfe_item_id).filter(Boolean)
  const osItemIds = new Set<string>()
  
  if (nfeItemIds.length > 0 && nfeOSIds.size > 0) {
    const { data: nfeItemsData, error: erroMapeamentoOS } = await supabase
      .from('nfe_itens')
      .select('id, nfe_id')
      .in('id', nfeItemIds)

    if (erroMapeamentoOS || !Array.isArray(nfeItemsData)) return falhaLeituraPreValidacao(id, 'mapeamento_os', erroMapeamentoOS)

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
  const correcoesVolumes: Array<{ itemId: string; anterior: number; total: number }> = []
  for (const item of itensNormais) {
    const { data: volumes, error: erroVolumes } = await supabase
      .from('recebimento_item_volumes')
      .select('qtd_recebida')
      .eq('recebimento_item_id', item.id)

    if (erroVolumes || !Array.isArray(volumes)) {
      console.error('[LOG][FINALIZAR] Falha na leitura de volumes para pré-validação', {
        recebimentoId: id, itemId: item.id,
        code: /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(erroVolumes?.code ?? '') ? erroVolumes!.code : 'DADOS_VOLUMES_INVALIDOS',
      })
      return NextResponse.json({ error: 'Não foi possível validar os volumes do recebimento. Tente novamente.' }, { status: 503 })
    }
    const realTotal = volumes.reduce((sum, v) => sum + (v.qtd_recebida || 0), 0)

    if (realTotal !== item.volumes_recebidos_total) {
      correcoesVolumes.push({ itemId: item.id, anterior: item.volumes_recebidos_total, total: realTotal })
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
  const { data: osTracking, error: erroOS } = await supabase
    .from('recebimento_os')
    .select('os_numero, volumes_previstos, volumes_recebidos, divergencia_tipo, divergencia_obs')
    .eq('recebimento_id', id)
  if (erroOS || !Array.isArray(osTracking)) return falhaLeituraPreValidacao(id, 'os_tracking', erroOS)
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
      supabase
        .from('nfe_itens')
        .select('id, nfe_id, codigo_produto, descricao, quantidade')
        .in('nfe_id', nfeNormaisIds)
        .limit(10000),
      supabase
        .from('matic_sku')
        .select('ref_meia, ref_inteira')
        .or('ref_meia.not.is.null,ref_inteira.not.is.null'),
    ])
    if (erroClassificacaoItens || !Array.isArray(nfeItensNormais)) return falhaLeituraPreValidacao(id, 'classificacao_itens', erroClassificacaoItens)
    if (erroClassificacaoSku || !Array.isArray(skus)) return falhaLeituraPreValidacao(id, 'classificacao_sku', erroClassificacaoSku)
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
  const { data: pausasLidas, error: erroPausas } = await supabase
    .from('recebimento_pausas')
    .select('*')
    .eq('recebimento_id', id)
    .order('inicio_pausa', { ascending: true })
  if (erroPausas || !Array.isArray(pausasLidas)) {
    console.error('[LOG][FINALIZAR] Falha na leitura de pausas para pré-validação', {
      recebimentoId: id,
      code: /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(erroPausas?.code ?? '') ? erroPausas!.code : 'DADOS_PAUSAS_INVALIDOS',
    })
    return NextResponse.json({ error: 'Não foi possível validar os períodos de pausa do recebimento. Tente novamente.' }, { status: 503 })
  }
  const pausas = pausasLidas as PausaRevisavel[]
  if (!duracaoManual && existePausaPendente(pausas)) {
    return NextResponse.json({
      error: 'Existem períodos de pausa que precisam ser revisados antes de finalizar o recebimento.',
      requer_revisao_pausas: true,
    }, { status: 400 })
  }

  for (const correcao of correcoesVolumes) {
    console.log(`[LOG] Corrigindo dessincronia item ${correcao.itemId}: banco=${correcao.anterior}, real=${correcao.total}`)
    await supabase
      .from('recebimento_itens')
      .update({ volumes_recebidos_total: correcao.total })
      .eq('id', correcao.itemId)
  }

  // Update matic_sku with learned data (volumes_por_item, corredor, nivel, prateleira)
  const { data: itensCompletos } = await supabase
    .from('recebimento_itens')
    .select(`
      nfe_item_id,
      volumes_por_item,
      corredor_final,
      nivel_final,
      prateleira_final,
      nfe_itens!inner (codigo_produto)
    `)
    .eq('recebimento_id', id)

  for (const item of (itensCompletos || [])) {
    const nfeItem = item.nfe_itens as unknown as { codigo_produto: string }
    const codigoNF = nfeItem?.codigo_produto // Código da NF
    
    if (!codigoNF) continue

    const codigoNormalizado = normalizeCode(codigoNF)

    // Check if SKU exists by normalized ref_meia
    const { data: allSkus } = await supabase
      .from('matic_sku')
      .select('codigo_produto, ref_meia')
      .not('ref_meia', 'is', null)

    // Find SKU with matching normalized ref_meia
    const existingSku = allSkus?.find(sku => 
      normalizeCode(sku.ref_meia || '') === codigoNormalizado
    )

    const updateData: Record<string, unknown> = {
      ref_meia: codigoNormalizado, // Store normalized version
      ativo: true,
      updated_at: new Date().toISOString(),
    }

    // If exists, use its codigo_produto, otherwise create new with normalized code
    if (existingSku) {
      updateData.codigo_produto = existingSku.codigo_produto
    } else {
      updateData.codigo_produto = codigoNormalizado // Use normalized code as internal code for new items
    }

    if (item.volumes_por_item) updateData.volumes_por_item = item.volumes_por_item
    if (item.corredor_final) updateData.corredor_sugerido = item.corredor_final
    if (item.nivel_final) updateData.nivel_sugerido = item.nivel_final
    if (item.prateleira_final) updateData.prateleira_sugerida = item.prateleira_final

    await supabase
      .from('matic_sku')
      .upsert(updateData, { onConflict: 'codigo_produto' })
  }

  console.log(`[LOG] matic_sku atualizada com ${(itensCompletos || []).length} produtos`)

  // Consolidar divergências para "Problemas do recebimento"
  const { data: itensDivergencias } = await supabase
    .from('recebimento_itens')
    .select('divergencia_tipo, divergencia_obs, nfe_item_id')
    .eq('recebimento_id', id)
    .not('divergencia_tipo', 'is', null)

  // Buscar códigos dos produtos separadamente
  const divergenciaItemIds = (itensDivergencias || []).map(i => i.nfe_item_id).filter(Boolean)
  const codigosMap = new Map<string, string>()
  
  if (divergenciaItemIds.length > 0) {
    const { data: nfeItems } = await supabase
      .from('nfe_itens')
      .select('id, codigo_produto')
      .in('id', divergenciaItemIds)
    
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
  const { data: nfesData } = await supabase
    .from('recebimento_nfes')
    .select('nfe:nfe_id(numero_nf, peso_total, volumes_total)')
    .eq('recebimento_id', id)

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
  const { data: itensRecebidos } = await supabase
    .from('recebimento_itens')
    .select('volumes_recebidos_total')
    .eq('recebimento_id', id)
  
  const totalVolumes = (itensRecebidos || []).reduce((sum, item) => sum + (item.volumes_recebidos_total || 0), 0)

  // Encerra o timer usando a mesma regra central de inatividade (ver
  // src/lib/recebimento/timer-activity.ts): se ainda estava legitimamente
  // ativo, soma até agora; se já estava parado há mais de 5min, soma só até
  // o limite correto.
  const tempoAutomaticoSegundos = await encerrarTimerParaFinalizacao(supabase, id, dataFim)

  // Soma a contribuição das pausas já revisadas — sempre recalculada a
  // partir dos registros persistidos (nunca de um valor acumulado à parte).
  // Como o gate acima já garante zero pendentes, esta soma é definitiva.
  const segundosReintegradosPausas = somarSegundosReintegrados(pausas)
  const tempoEfetivoSegundos = tempoAutomaticoSegundos + segundosReintegradosPausas

  if (segundosReintegradosPausas > 0) {
    console.log(`[LOG][PAUSA] Recebimento ${id}: ${segundosReintegradosPausas}s reintegrados de ${pausas.length} pausa(s) na finalização`)
  }

  // Fallback manual: se o tempo automático + pausas revisadas ultrapassa
  // 12h, exigimos confirmação do operador com início/fim reais antes de
  // finalizar — nunca confiamos só no frontend para essa decisão. A duração
  // manual, quando válida, passa a ser a oficial deste recebimento (ver
  // obterDuracaoFinalDoRecebimento em metricas-tempo.ts) e tem prioridade
  // máxima sobre tudo mais, inclusive sobre as pausas.
  let duracaoOficialSegundos = tempoEfetivoSegundos
  let correcaoManualAplicada = false
  let manualInicioIso: string | null = null
  let manualFimIso: string | null = null

  if (duracaoManual?.valido) {
    duracaoOficialSegundos = duracaoManual.segundos
    correcaoManualAplicada = true
  } else if (precisaCorrecaoManual(tempoEfetivoSegundos)) {
    const validacao = validarCorrecaoManual({
      inicio: body.correcao_manual_inicio,
      fim: body.correcao_manual_fim,
    })

    if (!validacao.valido) {
      return NextResponse.json({
        error: validacao.erro,
        requer_correcao_manual: true,
        tempo_calculado_segundos: tempoEfetivoSegundos,
      }, { status: 400 })
    }

    duracaoOficialSegundos = validacao.segundos
    correcaoManualAplicada = true
    manualInicioIso = validacao.inicioIso
    manualFimIso = validacao.fimIso
  }

  // Migration-before-app: fechamento e pendência são uma transação INVOKER.
  // Cache/SKU e reconciliação do timer acima ainda estão fora desta unidade.
  const argumentosFechamento = {
    p_recebimento: id, p_data_fim: dataFim.toISOString(), p_duracao_segundos: duracaoOficialSegundos,
    p_correcao_manual: correcaoManualAplicada, p_manual_inicio: manualInicioIso, p_manual_fim: manualFimIso,
    p_problema: body.problema_proximos_carregamentos ? body.problema_proximos_carregamentos.trim() : null,
  }
  let resultadoFechamento: { data: unknown; error: { code?: string } | null }
  try {
    resultadoFechamento = await supabase.rpc('fechar_recebimento_com_pendencia', argumentosFechamento)
  } catch {
    // O envio pode ter sido aceito antes da falha de transporte. Sem replay.
    resultadoFechamento = { data: null, error: null }
  }
  const { data: fechamento, error } = resultadoFechamento
  const statusFechamento = fechamento && typeof fechamento === 'object' && !Array.isArray(fechamento)
    && Object.keys(fechamento).length === 1 && 'status' in fechamento ? fechamento.status : null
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

  // Send to Google Sheets via OAuth (usando mesma auth do app)
  let sheetsStatus = 'not_configured'
  let sheetsError: string | null = null
  
  try {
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

    const result = await enviarRecebimentoParaPlanilha(sheetData)
    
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
  await dispararAutomacaoBaixaEncomendas(id, dataFim.toISOString(), auth.email ?? '')

  let agenda: ResumoAgenda
  try {
    agenda = await sincronizarAgendaRecebimento(supabase, id)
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
