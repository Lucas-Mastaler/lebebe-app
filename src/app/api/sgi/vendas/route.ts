import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { validarAcessoComercial } from '@/lib/inteligencia-comercial/acesso'
import { gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { lerConsultaCompleta } from '@/lib/supabase/ler-consulta-completa'
import { TABLE_PAGE_SIZE } from '@/lib/design-system/pagination'
import type { SgiCards, SgiVendasResponse } from '@/types/sgi'

export const runtime = 'nodejs'

function sumField(rows: Record<string, unknown>[], field: string): number {
  return rows.reduce((acc, r) => acc + (Number(r[field]) || 0), 0)
}

function avgField(rows: Record<string, unknown>[], field: string): number {
  const valid = rows.filter(r => r[field] != null)
  if (!valid.length) return 0
  return valid.reduce((acc, r) => acc + (Number(r[field]) || 0), 0) / valid.length
}

export async function POST(request: NextRequest) {
  const acesso = await validarAcessoComercial('inteligencia_comercial.visualizar')
  if (!acesso.ok) return acesso.response

  const body = await request.json()
  const {
    dataInicio,
    dataFim,
    cliente,
    telefone,
    filial,
    vendedor,
    operacao,
    status,
    numeroLancamento,
    filiais,
    vendedores,
    operacoes,
    status: statusArray,
    page = 1,
  } = body || {}

  // Backward compatibility: accept old single-value fields
  const filiaisArr = filiais ?? (filial ? [filial] : [])
  const vendedoresArr = vendedores ?? (vendedor ? [vendedor] : [])
  const operacoesArr = operacoes ?? (operacao ? [operacao] : [])
  const statusArr = statusArray ?? (status ? [status] : [])

  console.log('[API][SGI][VENDAS] POST filtros=', {
    dataInicio, dataFim, cliente, telefone: telefone ? '***' : undefined,
    filiais: filiaisArr, vendedores: vendedoresArr, operacoes: operacoesArr,
    status: statusArr, numeroLancamento, page,
  })

  const supabase = await createClient()

  // --- Filtro por telefone via tabela de contatos (deduplicado) ---
  let filteredIds: string[] | null = null
  if (telefone?.trim()) {
    const cleaned = telefone.trim().replace(/\D/g, '')
    if (cleaned.length >= 3) {
      // Try with cleaned phone and also with DDI prefix (55)
      const withDDI = `55${cleaned}`
      const { data: contatosRows, error: contatosError } = await supabase
        .from('sgi_documentos_saida_contatos')
        .select('documento_saida_id')
        .or(`telefone_normalizado.ilike.%${cleaned}%,telefone_normalizado_ddi.ilike.%${cleaned}%,telefone_normalizado.ilike.%${withDDI}%,telefone_normalizado_ddi.ilike.%${withDDI}%`)

      if (contatosError) {
        console.error('[API][SGI][VENDAS] Erro ao buscar contatos:', contatosError)
      }

      // Deduplicar IDs antes de consultar tabela principal
      const ids = [...new Set(contatosRows?.map(c => c.documento_saida_id) ?? [])]
      filteredIds = ids
    }
  }

  // Sem correspondência no filtro de telefone → retornar vazio imediatamente
  if (filteredIds !== null && filteredIds.length === 0) {
    const emptyCards: SgiCards = {
      total_vendas: 0, valor_total: 0, valor_pago_novo: 0,
      valor_credito_troca: 0, valor_pendente_pagamento: 0,
      valor_frete: 0, percentual_desconto_medio: 0,
      ticket_medio: 0, total_finalizadas: 0,
    }
    return NextResponse.json({ vendas: [], total: 0, cards: emptyCards } satisfies SgiVendasResponse)
  }

  const offset = (Math.max(1, page) - 1) * TABLE_PAGE_SIZE

  // --- Query paginada (lista) ---
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let listQ: any = supabase
    .from('sgi_documentos_saida')
    .select(
      'id, numero_lancamento, numero_documento, cliente, telefone_principal, filial, operacao, data_fechamento, vendedor, status, valor_total, valor_total_texto, valor_pago_novo, valor_credito_troca, valor_pendente_pagamento, percentual_desconto, percentual_desconto_texto, valor_frete, valor_frete_texto, departamentos_venda, subgrupos_venda, departamentos_venda_texto, subgrupos_venda_texto',
      { count: 'exact' }
    )
    .order('data_fechamento', { ascending: false, nullsFirst: false })
    .range(offset, offset + TABLE_PAGE_SIZE - 1)

  // --- Cards: mesma metodologia, com leitura completa e ordenação estável ---
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let cardsQ: any = supabase
    .from('sgi_documentos_saida')
    .select('valor_total, valor_pago_novo, valor_credito_troca, valor_pendente_pagamento, valor_frete, percentual_desconto, status', { count: 'exact' })
    .order('id', { ascending: true })

  // --- Aplicar filtros em ambas as queries ---
  if (dataInicio) {
    listQ = listQ.gte('data_fechamento', dataInicio)
    cardsQ = cardsQ.gte('data_fechamento', dataInicio)
  }
  if (dataFim) {
    const fim = `${dataFim}T23:59:59`
    listQ = listQ.lte('data_fechamento', fim)
    cardsQ = cardsQ.lte('data_fechamento', fim)
  }
  // Multi-term cliente search: split by spaces and apply AND for each term
  if (cliente?.trim()) {
    const terms = cliente.trim().split(/\s+/).filter((t: string) => t.length > 0)
    if (terms.length > 0) {
      terms.forEach((term: string) => {
        listQ = listQ.ilike('cliente', `%${term}%`)
        cardsQ = cardsQ.ilike('cliente', `%${term}%`)
      })
    }
  }
  // Multi-select filiais
  if (filiaisArr.length > 0) {
    listQ = listQ.in('filial', filiaisArr)
    cardsQ = cardsQ.in('filial', filiaisArr)
  }
  // Multi-select vendedores
  if (vendedoresArr.length > 0) {
    listQ = listQ.in('vendedor', vendedoresArr)
    cardsQ = cardsQ.in('vendedor', vendedoresArr)
  }
  // Multi-select operacoes
  if (operacoesArr.length > 0) {
    listQ = listQ.in('operacao', operacoesArr)
    cardsQ = cardsQ.in('operacao', operacoesArr)
  }
  // Multi-select status
  if (statusArr.length > 0) {
    listQ = listQ.in('status', statusArr)
    cardsQ = cardsQ.in('status', statusArr)
  }
  if (numeroLancamento?.trim()) {
    listQ = listQ.ilike('numero_lancamento', `%${numeroLancamento.trim()}%`)
    cardsQ = cardsQ.ilike('numero_lancamento', `%${numeroLancamento.trim()}%`)
  }
  if (filteredIds !== null) {
    listQ = listQ.in('id', filteredIds)
    cardsQ = cardsQ.in('id', filteredIds)
  }

  // --- Executar queries em paralelo ---
  const [listResult, cardsResult] = await Promise.all([listQ,
    lerConsultaCompleta<Record<string, unknown>>((inicio, fim) => cardsQ.range(inicio, fim), 'cards_sgi')
      .then(data => ({ data, error: null })).catch(error => ({ data: null, error })),
  ])

  if (listResult.error) {
    console.error('[API][SGI][VENDAS] Erro na listagem:', listResult.error)
    return NextResponse.json({ error: 'Erro ao buscar vendas' }, { status: 500 })
  }

  if (cardsResult.error) {
    console.error('[API][SGI][VENDAS] Agregados não confirmados', { etapa: 'cards' })
    return NextResponse.json({ error: 'Erro ao buscar indicadores de vendas' }, { status: 500 })
  }
  const allRows: Record<string, unknown>[] = cardsResult.data ?? []

  const cards: SgiCards = {
    total_vendas: allRows.length,
    valor_total: sumField(allRows, 'valor_total'),
    valor_pago_novo: sumField(allRows, 'valor_pago_novo'),
    valor_credito_troca: sumField(allRows, 'valor_credito_troca'),
    valor_pendente_pagamento: sumField(allRows, 'valor_pendente_pagamento'),
    valor_frete: sumField(allRows, 'valor_frete'),
    percentual_desconto_medio: avgField(allRows, 'percentual_desconto'),
    ticket_medio: avgField(allRows, 'valor_total'),
    total_finalizadas: allRows.filter(r => String(r.status ?? '').toLowerCase() === 'finalizado').length,
  }

  console.log('[API][SGI][VENDAS] total=', listResult.count, 'cards.total_vendas=', cards.total_vendas)

  const [conversas, ia] = await Promise.all([
    acesso.migracao.consultar('inteligencia_comercial.conversas_visualizar', gatesConsulta()),
    acesso.migracao.consultar('inteligencia_comercial.ia_visualizar', gatesConsulta()),
  ])
  if (conversas?.status === 503 || ia?.status === 503) return NextResponse.json({ error: 'Não foi possível validar o acesso' }, { status: 503 })
  const podeConversas = !conversas || conversas.permitido
  const podeIa = !ia || ia.permitido

  const listData: Record<string, unknown>[] = listResult.data ?? []
  const numeroLancamentos = listData.map((v) => v.numero_lancamento as string).filter(Boolean)

  // --- Enriquecimento Digisac (best-effort, não bloqueia se falhar) ---
  const digisacMap = new Map<string, {
    chamados_ciclo: number
    interacoes_ciclo: number
    chamados_janela_90: number
    interacoes_janela_90: number
    primeiro_contato: string | null
    status_digisac: string | null
    ultima_sync: string | null
    total_historico: number
    dias_ate_fechamento: number | null
  }>()

  if (podeConversas && numeroLancamentos.length > 0) {
    try {
      const [vinculosResult, jobsResult] = await Promise.all([
        supabase
          .from('venda_conversa_vinculos')
          .select('numero_lancamento, digisac_ticket_id, considerada_na_janela_90_dias, considerada_no_ciclo_venda, inicio_chamado, ordem_conversa_para_venda, data_conversa, telefone_normalizado_ddi')
          .in('numero_lancamento', numeroLancamentos),
        supabase
          .from('digisac_sync_fila')
          .select('numero_lancamento, status, finalizado_em')
          .in('numero_lancamento', numeroLancamentos)
          .in('status', ['concluido', 'ignorado_cache_valido', 'erro', 'pendente', 'processando'])
          .order('created_at', { ascending: false }),
      ])

      const vinculos = vinculosResult.data ?? []
      const allTicketIds = [...new Set(vinculos.map((v) => v.digisac_ticket_id).filter(Boolean))]
      const telefones = [...new Set(vinculos.map(v => v.telefone_normalizado_ddi).filter(Boolean))]
      // O DDI já vem normalizado do vínculo: não reconstruir nem truncar o telefone.
      const [historicoResult, conversasResult] = await Promise.all([
        telefones.length ? supabase
          .from('digisac_cliente_historico_resumo')
          .select('telefone_normalizado_ddi, total_chamados_historico')
          .in('telefone_normalizado_ddi', telefones) : { data: [] },
        allTicketIds.length ? supabase
          .from('digisac_conversas_resumo')
          .select('digisac_ticket_id, quantidade_interacoes')
          .in('digisac_ticket_id', allTicketIds) : { data: [] },
      ])

      // Mapa telefone → total histórico
      const historicoTelefoneMap = new Map<string, number>()
      for (const h of (historicoResult.data ?? [])) {
        historicoTelefoneMap.set(h.telefone_normalizado_ddi, h.total_chamados_historico ?? 0)
      }

      // Mapa lancamento → total_historico (via vinculos e telefones)
      const historicoLancamentoMap = new Map<string, number>()

      const interacoesMap = new Map<string, number>()
      for (const c of (conversasResult.data ?? [])) {
        interacoesMap.set(c.digisac_ticket_id, c.quantidade_interacoes ?? 0)
      }

      // Deduplica jobs (primeiro por numero_lancamento = mais recente)
      const jobsSeenSet = new Set<string>()
      const jobsLatest = new Map<string, { status: string; finalizado_em: string | null }>()
      for (const j of (jobsResult.data ?? [])) {
        if (!jobsSeenSet.has(j.numero_lancamento)) {
          jobsSeenSet.add(j.numero_lancamento)
          jobsLatest.set(j.numero_lancamento, { status: j.status, finalizado_em: j.finalizado_em })
        }
      }

      for (const lancamento of numeroLancamentos) {
        const vinculosVenda = vinculos.filter((v) => v.numero_lancamento === lancamento)
        // Ciclo da venda (métrica principal)
        const vinculosCiclo = vinculosVenda.filter((v) => v.considerada_no_ciclo_venda)
        // Janela 90 dias (compatibilidade)
        const vinculosJanela = vinculosVenda.filter((v) => v.considerada_na_janela_90_dias)

        const chamados_ciclo = vinculosCiclo.length
        const interacoes_ciclo = vinculosCiclo.reduce(
          (sum, v) => sum + (interacoesMap.get(v.digisac_ticket_id) ?? 0), 0
        )
        const chamados_janela_90 = vinculosJanela.length
        const interacoes_janela_90 = vinculosJanela.reduce(
          (sum, v) => sum + (interacoesMap.get(v.digisac_ticket_id) ?? 0), 0
        )

        // Usa ciclo como base para primeiro_contato; fallback para janela
        const vinculosRef = vinculosCiclo.length > 0 ? vinculosCiclo : vinculosJanela
        const primeiroVinculo = [...vinculosRef].sort(
          (a, b) => (a.ordem_conversa_para_venda ?? 999) - (b.ordem_conversa_para_venda ?? 999)
        )[0]
        const primeiro_contato = primeiroVinculo?.inicio_chamado ?? null

        // Total histórico: soma dos históricos dos telefones vinculados
        const telefonesVenda = [...new Set(vinculosVenda.map((v) => v.telefone_normalizado_ddi).filter(Boolean))]
        const total_historico = telefonesVenda.reduce(
          (sum, tel) => sum + (historicoTelefoneMap.get(tel) ?? 0), 0
        )
        historicoLancamentoMap.set(lancamento, total_historico)

        // Dias até fechamento: diferença entre data_fechamento da venda e min(data_conversa) do ciclo
        const vendaRow = listData.find((v) => v.numero_lancamento === lancamento)
        const dataFechamento = vendaRow?.data_fechamento ? new Date(vendaRow.data_fechamento as string) : null
        const datasConversa = vinculosCiclo
          .map((v) => v.data_conversa ? new Date(v.data_conversa as string) : null)
          .filter((d): d is Date => d !== null)
        let dias_ate_fechamento: number | null = null
        if (dataFechamento && datasConversa.length > 0) {
          const minConversa = new Date(Math.min(...datasConversa.map((d) => d.getTime())))
          const diffMs = dataFechamento.getTime() - minConversa.getTime()
          dias_ate_fechamento = diffMs > 0 ? Math.ceil(diffMs / (1000 * 60 * 60 * 24)) : 0
        }

        const latestJob = jobsLatest.get(lancamento)
        const status_digisac = latestJob?.status ?? null
        const ultima_sync = latestJob?.finalizado_em ?? null

        digisacMap.set(lancamento, {
          chamados_ciclo,
          interacoes_ciclo,
          chamados_janela_90,
          interacoes_janela_90,
          primeiro_contato,
          status_digisac,
          ultima_sync,
          total_historico,
          dias_ate_fechamento,
        })
      }
    } catch (enrichErr) {
      console.warn('[API][SGI][VENDAS] Enriquecimento Digisac falhou (não crítico):', enrichErr)
    }
  }

  // --- Enriquecimento IA (best-effort, não bloqueia se falhar) ---
  // iaMap: numero_lancamento → { chamados_influentes, nome_bebe, previsao_nascimento_bebe }
  type IaEntry = {
    chamados_influentes: number | null
    nome_bebe: string | null
    previsao_nascimento_bebe: string | null
  }
  const iaMap = new Map<string, IaEntry>()

  if (podeIa && numeroLancamentos.length > 0) {
    try {
      // 1. Consolidado: nome_bebe e previsao_nascimento_bebe de venda_analise_comercial_ia
      const [consolidadoResult, influentesResult] = await Promise.all([
        supabase
          .from('venda_analise_comercial_ia')
          .select('numero_lancamento, nome_bebe, previsao_nascimento_bebe')
          .in('numero_lancamento', numeroLancamentos),
        // 2. Contagem de chamados influentes: status=concluido e influencia_compra in (Sim, Parcialmente)
        supabase
          .from('digisac_chamados_analise_ia')
          .select('numero_lancamento, influencia_compra')
          .in('numero_lancamento', numeroLancamentos)
          .eq('status', 'concluido')
          .in('influencia_compra', ['Sim', 'Parcialmente']),
      ])

      // Monta mapa inicial com dados do consolidado
      const consolidadoMap = new Map<string, { nome_bebe: string | null; previsao_nascimento_bebe: string | null }>()
      for (const row of (consolidadoResult.data ?? [])) {
        consolidadoMap.set(row.numero_lancamento, {
          nome_bebe: row.nome_bebe ?? null,
          previsao_nascimento_bebe: row.previsao_nascimento_bebe ?? null,
        })
      }

      // Contagem de influentes por lançamento (só os que têm análise concluída)
      // Para saber se há análise, basta verificar se o lançamento existe em consolidadoMap
      const influentesCount = new Map<string, number>()
      for (const row of (influentesResult.data ?? [])) {
        influentesCount.set(row.numero_lancamento, (influentesCount.get(row.numero_lancamento) ?? 0) + 1)
      }

      // Fallback: se consolidado não tem nome_bebe/previsao, busca nos chamados individuais
      // Coletar lançamentos que precisam de fallback
      const precisamFallback = numeroLancamentos.filter((nl) => {
        const c = consolidadoMap.get(nl)
        return c && (!c.nome_bebe || !c.previsao_nascimento_bebe)
      })

      const fallbackMap = new Map<string, { nome_bebe: string | null; previsao_nascimento_bebe: string | null }>()
      if (precisamFallback.length > 0) {
        const { data: fbRows } = await supabase
          .from('digisac_chamados_analise_ia')
          .select('numero_lancamento, nome_bebe, previsao_nascimento_bebe')
          .in('numero_lancamento', precisamFallback)
          .eq('status', 'concluido')
          .or('nome_bebe.not.is.null,previsao_nascimento_bebe.not.is.null')

        for (const row of (fbRows ?? [])) {
          const nl = row.numero_lancamento
          const existing = fallbackMap.get(nl) ?? { nome_bebe: null, previsao_nascimento_bebe: null }
          fallbackMap.set(nl, {
            nome_bebe: existing.nome_bebe ?? (row.nome_bebe ?? null),
            previsao_nascimento_bebe: existing.previsao_nascimento_bebe ?? (row.previsao_nascimento_bebe ?? null),
          })
        }
      }

      // Monta iaMap final para cada lançamento que tem consolidado (análise feita)
      for (const nl of numeroLancamentos) {
        const c = consolidadoMap.get(nl)
        if (!c) continue // sem análise IA → iaMap não terá entrada → chamados_influentes = null
        const fb = fallbackMap.get(nl)
        iaMap.set(nl, {
          chamados_influentes: influentesCount.get(nl) ?? 0,
          nome_bebe: c.nome_bebe ?? fb?.nome_bebe ?? null,
          previsao_nascimento_bebe: c.previsao_nascimento_bebe ?? fb?.previsao_nascimento_bebe ?? null,
        })
      }
    } catch (iaErr) {
      console.warn('[API][SGI][VENDAS] Enriquecimento IA falhou (não crítico):', iaErr)
    }
  }

  const vendasEnriquecidas = listData.map((v) => {
    const lancamento = v.numero_lancamento as string
    const d = digisacMap.get(lancamento)
    const ia = iaMap.get(lancamento)
    return {
      ...v,
      ...(podeConversas ? {
      digisac_chamados_ciclo: d?.chamados_ciclo ?? null,
      digisac_interacoes_ciclo: d?.interacoes_ciclo ?? null,
      digisac_chamados_janela_90: d?.chamados_janela_90 ?? null,
      digisac_interacoes_janela_90: d?.interacoes_janela_90 ?? null,
      digisac_primeiro_contato: d?.primeiro_contato ?? null,
      digisac_status: d?.status_digisac ?? null,
      digisac_ultima_sync: d?.ultima_sync ?? null,
      digisac_total_historico: d?.total_historico ?? null,
      digisac_dias_ate_fechamento: d?.dias_ate_fechamento ?? null,
      } : {}),
      // IA — null se não há análise, 0 se há análise e nenhum influente
      ...(podeIa ? {
      digisac_chamados_influentes_ia: ia?.chamados_influentes ?? null,
      nome_bebe: ia?.nome_bebe ?? null,
      previsao_nascimento_bebe: ia?.previsao_nascimento_bebe ?? null,
      } : {}),
    }
  })

  return NextResponse.json({
    vendas: vendasEnriquecidas as unknown as import('@/types/sgi').SgiDocumento[],
    total: listResult.count ?? 0,
    cards,
  } satisfies SgiVendasResponse)
}
