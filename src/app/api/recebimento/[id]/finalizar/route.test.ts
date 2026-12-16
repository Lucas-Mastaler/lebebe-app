import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from './route'
import { validateMaticUser } from '@/lib/auth/matic-auth'
import { createClient } from '@/lib/supabase/server'
import { encerrarTimerParaFinalizacao } from '@/lib/recebimento/timer-activity'
import { enviarRecebimentoParaPlanilha } from '@/lib/google/sheets-service'
import { dispararAutomacaoBaixaEncomendas } from '@/lib/integracoes/automacao-vps'
import { sincronizarAgendaRecebimento } from '@/lib/recebimento/sincronizar-agenda'
import { createServiceClient } from '@/lib/supabase/service'

vi.mock('@/lib/preview-integracoes-bloqueadas', () => ({ integracoesExternasBloqueadasNoPreview: vi.fn(() => false) }))
import { integracoesExternasBloqueadasNoPreview } from '@/lib/preview-integracoes-bloqueadas'

vi.mock('@/lib/auth/matic-auth', () => ({ validateMaticUser: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/recebimento/timer-activity', async importOriginal => ({ ...await importOriginal<typeof import('@/lib/recebimento/timer-activity')>(), encerrarTimerParaFinalizacao: vi.fn() }))
let tempoFixture = 3600
vi.mock('@/lib/google/sheets-service', () => ({ enviarRecebimentoParaPlanilha: vi.fn() }))
vi.mock('@/lib/integracoes/automacao-vps', () => ({ dispararAutomacaoBaixaEncomendas: vi.fn() }))
vi.mock('@/lib/recebimento/sincronizar-agenda', () => ({ sincronizarAgendaRecebimento: vi.fn() }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))

beforeEach(() => {
  tempoFixture = 3600
  vi.mocked(sincronizarAgendaRecebimento).mockReset()
  vi.mocked(sincronizarAgendaRecebimento).mockResolvedValue({ status: 'empty', simulacao: false, resultados: [] })
})

const recebimentoId = 'rec-1'

// Builder genérico (mesmo padrão de src/app/api/recebimento/[id]/route.test.ts):
// suporta tanto leitura terminada em .single() quanto update/insert awaited
// diretamente via .then(). `onUpdate` captura o payload de qualquer .update().
function builder(result: unknown, onUpdate?: (payload: Record<string, unknown>) => void) {
  const response = result as { data?: Record<string, unknown> }
  if (response?.data && !Array.isArray(response.data) && 'status' in response.data) {
    Object.assign(response.data, { timer_segundos_totais: tempoFixture, timer_rodando: false, timer_ultima_acao: null, ultima_atividade_conferencia: null })
  }
  const chain: Record<string, unknown> = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    in: vi.fn(() => chain),
    not: vi.fn(() => chain),
    or: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    order: vi.fn(() => chain),
    insert: vi.fn(() => chain),
    upsert: vi.fn(() => chain),
    update: vi.fn((payload: Record<string, unknown>) => {
      onUpdate?.(payload)
      return chain
    }),
    single: vi.fn(() => Promise.resolve(result)),
    then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  }
  return chain
}

const tabelaLeitura: Record<string, string> = { links: 'recebimento_nfes', itens: 'recebimento_itens', mapeamento_os: 'nfe_itens', volumes: 'recebimento_item_volumes', os: 'recebimento_os', classificacao_itens: 'nfe_itens', classificacao_sku: 'matic_sku', pausas: 'recebimento_pausas', aprendizado: 'recebimento_itens', divergencias: 'recebimento_itens', codigos_divergencias: 'nfe_itens', nfes: 'recebimento_nfes', totais: 'recebimento_itens' }
function responderLeitura(nome: string, args: Record<string, unknown>, queues: Record<string, unknown[]>) {
  if (nome !== 'ler_dados_finalizacao_recebimento') return null
  expect(Object.keys(args).sort()).toEqual(['p_item', 'p_leitura', 'p_recebimento'])
  const tabela = tabelaLeitura[args.p_leitura as string]
  if (!queues[tabela]?.length) throw new Error(`Sem mock leitura ${String(args.p_leitura)}`)
  return queues[tabela].shift()
}
const chamadasEscrita = (rpc: { mock: { calls: unknown[][] } }) => rpc.mock.calls.filter(call => call[0] === 'finalizar_recebimento_local_validado')

function mockSupabase(queues: Record<string, unknown[]>, updatePayloads: Array<{ tabela: string } & Record<string, unknown>>) {
  vi.mocked(createClient).mockResolvedValue({
    rpc: vi.fn(async (nome: string, args: Record<string, unknown>) => {
      const leitura = responderLeitura(nome, args, queues)
      if (leitura) return leitura
      expect(['finalizar_recebimento_local_validado','finalizar_recebimento_com_integracoes']).toContain(nome)
      updatePayloads.push({ tabela: 'recebimentos', ...estadoFinalRPC(args) })
      const resultado = queues.recebimentos.shift() as { error?: unknown } | undefined
      return { data: resultado?.error ? null : { status: 'fechado' }, error: resultado?.error ?? null }
    }),
    from: vi.fn((table: string) => {
      const queue = queues[table]
      if (!queue || queue.length === 0) throw new Error(`Sem mock para tabela ${table}`)
      return builder(queue.shift(), (payload) => updatePayloads.push({ tabela: table, ...payload }))
    }),
  } as never)
}

// Captura semântica do estado enviado à RPC, sem simular sua transação.
// Rollback/RLS são exercitados separadamente no ensaio SQL real em PGlite.
function estadoFinalRPC(args: Record<string, unknown>) {
  return { status: 'fechado', data_fim: args.p_data_fim, timer_rodando: false,
    timer_segundos_totais: args.p_duracao_segundos, timer_ultima_acao: args.p_data_fim,
    tempo_correcao_manual: args.p_correcao_manual, tempo_manual_inicio: args.p_manual_inicio,
    tempo_manual_fim: args.p_manual_fim }
}

// Cenário mínimo: recebimento sem itens/OS/NFes pendentes, só para exercitar
// a decisão de tempo (automático vs. fallback manual) na finalização — as
// demais regras (volumes, OS, matic_sku, divergências) não são o foco desta
// suíte e já têm cobertura própria.
function queuesBase() {
  return {
    recebimentos: [
      { data: { status: 'aberto', data_inicio: '2026-01-01T00:00:00Z', motorista: null, timer_segundos_totais: 0 }, error: null },
      { error: null }, // update final
    ],
    recebimento_nfes: [
      { data: [], error: null }, // nfeLinks
      { data: [], error: null }, // nfesData
    ],
    recebimento_itens: [
      { data: [], error: null }, // itens
      { data: [], error: null }, // itensCompletos
      { data: [], error: null }, // itensDivergencias
      { data: [], error: null }, // itensRecebidos
    ],
    recebimento_os: [
      { data: [], error: null }, // osTracking
    ],
    recebimento_pausas: [
      { data: [], error: null }, // listarPausas — sem pausas por padrão
    ],
  }
}

function requestBody(body: Record<string, unknown> = {}) {
  return new Request(`https://example.com/api/recebimento/${recebimentoId}/finalizar`, {
    method: 'POST',
    body: JSON.stringify(body),
  }) as never
}

describe('CON-005: leituras de validação inconclusivas não autorizam fechamento', () => {
  const efeitos: Array<{ tabela: string } & Record<string, unknown>> = []
  const falhas = [
    { data: null, error: { code: '42501', message: 'PRIVATE_READ', details: 'PRIVATE_DETAIL' } },
    { data: [], error: { code: 'PGRST999', message: 'PRIVATE_READ' } },
    { data: null, error: null },
    { data: { inesperado: true }, error: null },
  ]
  beforeEach(() => {
    vi.clearAllMocks()
    efeitos.length = 0
    vi.mocked(validateMaticUser).mockResolvedValue({ authorized: true, email: 'fixture@example.invalid' })
    tempoFixture = 3600
    vi.mocked(enviarRecebimentoParaPlanilha).mockResolvedValue({ sucesso: true })
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  async function conferirRecusa(queues: Record<string, unknown[]>) {
    mockSupabase(queues, efeitos)
    const client = await createClient()
    const response = await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })
    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ error: 'Não foi possível validar os dados do recebimento. Tente novamente.' })
    expect(efeitos).toEqual([])
    expect(chamadasEscrita(vi.mocked(client.rpc))).toHaveLength(0)
    for (const chamada of vi.mocked(client.from).mock.results) {
      if (chamada.type !== 'return') continue
      const chain = chamada.value as unknown as Record<'update' | 'insert' | 'upsert', unknown>
      for (const tipo of ['update', 'insert', 'upsert'] as const) expect(chain[tipo]).not.toHaveBeenCalled()
    }
    expect(encerrarTimerParaFinalizacao).not.toHaveBeenCalled()
    expect(enviarRecebimentoParaPlanilha).not.toHaveBeenCalled()
    expect(dispararAutomacaoBaixaEncomendas).not.toHaveBeenCalled()
    expect(sincronizarAgendaRecebimento).not.toHaveBeenCalled()
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toMatch(/PRIVATE_READ|PRIVATE_DETAIL/)
  }

  for (const tabela of ['recebimento_nfes', 'recebimento_itens', 'recebimento_os']) {
    it.each(falhas)(`${tabela}: erro, null ou formato inesperado falha antes de qualquer DML (%j)`, async falha => {
      const queues: Record<string, unknown[]> = queuesBase()
      queues[tabela][0] = falha
      await conferirRecusa(queues)
    })
  }

  it.each(falhas)('mapeamento de itens OS inconclusivo não vira item normal (%j)', async falha => {
    const queues: Record<string, unknown[]> = queuesBase()
    queues.recebimento_nfes[0] = { data: [{ nfe_id: 'nfe-os', nfe: { is_os: true, numero_nf: '1', volumes_total: 0, nfe_assistencias: [] } }], error: null }
    queues.recebimento_itens[0] = { data: [{ id: 'item-os', nfe_item_id: 'ni-os', volumes_previstos_total: 1, volumes_recebidos_total: 1, divergencia_tipo: null }], error: null }
    queues.nfe_itens = [falha]
    queues.recebimento_item_volumes = [{ data: [{ qtd_recebida: 1 }], error: null }]
    await conferirRecusa(queues)
  })

  for (const tabela of ['nfe_itens', 'matic_sku']) {
    it.each(falhas)(`classificação VOLUME/${tabela} inconclusiva não elimina OS (%j)`, async falha => {
      const queues: Record<string, unknown[]> = queuesBase()
      queues.recebimento_nfes[0] = { data: [{ nfe_id: 'nfe-normal', nfe: { is_os: false } }], error: null }
      queues.nfe_itens = [{ data: [], error: null }]
      queues.matic_sku = [{ data: [], error: null }]
      queues[tabela][0] = falha
      await conferirRecusa(queues)
    })
  }
})

describe('POST /api/recebimento/[id]/finalizar — fallback manual de tempo (>12h)', () => {
  const updatePayloads: Array<{ tabela: string } & Record<string, unknown>> = []

  beforeEach(() => {
    vi.clearAllMocks()
    updatePayloads.length = 0
    vi.mocked(validateMaticUser).mockResolvedValue({ authorized: true, email: 'teste@lebebe.com.br' } as never)
    vi.mocked(enviarRecebimentoParaPlanilha).mockResolvedValue({ sucesso: true } as never)
    vi.mocked(dispararAutomacaoBaixaEncomendas).mockResolvedValue(undefined as never)
  })

  it('automático 8h: finaliza normalmente, sem exigir fallback', async () => {
    tempoFixture = 8 * 3600
    mockSupabase(queuesBase(), updatePayloads)

    const response = await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })

    expect(response.status).toBe(200)
    const updateFinal = updatePayloads.find(p => p.tabela === 'recebimentos')
    expect(updateFinal).toMatchObject({ timer_segundos_totais: 8 * 3600, tempo_correcao_manual: false, timer_rodando: false })
    expect(enviarRecebimentoParaPlanilha).toHaveBeenCalledWith(expect.objectContaining({ tempo_total_formatado: '08:00:00' }))
  })

  it('falha na agenda não desfaz fechamento nem impede Sheets e VPS', async () => {
    tempoFixture = 3600
    vi.mocked(sincronizarAgendaRecebimento).mockRejectedValueOnce(new Error('falha'))
    mockSupabase(queuesBase(), updatePayloads)
    const response = await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })
    expect(response.status).toBe(200)
    expect((await response.json()).agenda.status).toBe('error')
    expect(updatePayloads.find(p => p.tabela === 'recebimentos')).toMatchObject({ status: 'fechado' })
    expect(enviarRecebimentoParaPlanilha).toHaveBeenCalled()
    expect(dispararAutomacaoBaixaEncomendas).toHaveBeenCalled()
    expect(vi.mocked(sincronizarAgendaRecebimento).mock.invocationCallOrder[0]).toBeGreaterThan(vi.mocked(dispararAutomacaoBaixaEncomendas).mock.invocationCallOrder[0])
  })

  it('inclui resumo da agenda sem alterar os campos anteriores da resposta', async () => {
    tempoFixture = 3600
    vi.mocked(sincronizarAgendaRecebimento).mockResolvedValueOnce({ status: 'empty', simulacao: false, resultados: [] })
    mockSupabase(queuesBase(), updatePayloads)
    const response = await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })
    expect(await response.json()).toMatchObject({ sheets_status: 'success', sheets_error: null, agenda: { status: 'empty' } })
  })

  it('não aciona a agenda quando a gravação do fechamento falha', async () => {
    tempoFixture = 3600
    const queues = queuesBase()
    queues.recebimentos[1] = { error: { message: 'falha na gravação' } } as never
    mockSupabase(queues, updatePayloads)
    const response = await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })
    expect(response.status).toBe(500)
    expect(sincronizarAgendaRecebimento).not.toHaveBeenCalled()
    expect(dispararAutomacaoBaixaEncomendas).not.toHaveBeenCalled()
  })

  it('falha no Sheets não impede a integração da agenda nem o gatilho VPS', async () => {
    tempoFixture = 3600
    vi.mocked(enviarRecebimentoParaPlanilha).mockResolvedValueOnce({ sucesso: false, erro: 'indisponível' })
    mockSupabase(queuesBase(), updatePayloads)
    const response = await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ sheets_status: 'error', agenda: { status: 'empty' } })
    expect(sincronizarAgendaRecebimento).toHaveBeenCalled()
    expect(dispararAutomacaoBaixaEncomendas).toHaveBeenCalled()
  })

  it('exatamente 12h: finaliza normalmente (sem fallback)', async () => {
    tempoFixture = 12 * 3600
    mockSupabase(queuesBase(), updatePayloads)

    const response = await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })

    expect(response.status).toBe(200)
  })

  it('12h + 1s sem correção manual: exige fallback e NÃO finaliza', async () => {
    tempoFixture = 12 * 3600 + 1
    mockSupabase(queuesBase(), updatePayloads)

    const response = await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.requer_correcao_manual).toBe(true)
    expect(body.tempo_calculado_segundos).toBe(12 * 3600 + 1)
    expect(enviarRecebimentoParaPlanilha).not.toHaveBeenCalled()
    expect(updatePayloads.find(p => p.tabela === 'recebimentos')).toBeUndefined()
  })

  it('18h sem correção manual: exige fallback (API não permite bypass do frontend)', async () => {
    tempoFixture = 18 * 3600
    mockSupabase(queuesBase(), updatePayloads)

    // Corpo idêntico ao de uma finalização "normal" — sem nenhum campo de
    // correção manual, simulando um cliente que ignore a exigência do fallback.
    const response = await POST(requestBody({ quem_finalizou: 'Teste' }), { params: Promise.resolve({ id: recebimentoId }) })

    expect(response.status).toBe(400)
    expect(updatePayloads.find(p => p.tabela === 'recebimentos')).toBeUndefined()
  })

  it('fallback sem início: rejeita', async () => {
    tempoFixture = 18 * 3600
    mockSupabase(queuesBase(), updatePayloads)

    const response = await POST(
      requestBody({ correcao_manual_fim: '2026-01-01T16:00:00Z' }),
      { params: Promise.resolve({ id: recebimentoId }) }
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.requer_correcao_manual).toBe(true)
  })

  it('fallback sem fim: rejeita', async () => {
    tempoFixture = 18 * 3600
    mockSupabase(queuesBase(), updatePayloads)

    const response = await POST(
      requestBody({ correcao_manual_inicio: '2026-01-01T08:00:00Z' }),
      { params: Promise.resolve({ id: recebimentoId }) }
    )

    expect(response.status).toBe(400)
  })

  it('fim anterior ao início: rejeita', async () => {
    tempoFixture = 18 * 3600
    mockSupabase(queuesBase(), updatePayloads)

    const response = await POST(
      requestBody({
        correcao_manual_inicio: '2026-01-01T16:00:00Z',
        correcao_manual_fim: '2026-01-01T08:00:00Z',
      }),
      { params: Promise.resolve({ id: recebimentoId }) }
    )

    expect(response.status).toBe(400)
  })

  it('início = fim (duração zero): rejeita', async () => {
    tempoFixture = 18 * 3600
    mockSupabase(queuesBase(), updatePayloads)

    const response = await POST(
      requestBody({
        correcao_manual_inicio: '2026-01-01T08:00:00Z',
        correcao_manual_fim: '2026-01-01T08:00:00Z',
      }),
      { params: Promise.resolve({ id: recebimentoId }) }
    )

    expect(response.status).toBe(400)
  })

  it('correção manual >12h: rejeita — o fallback não aceita outro valor irreal', async () => {
    tempoFixture = 18 * 3600
    mockSupabase(queuesBase(), updatePayloads)

    const response = await POST(
      requestBody({
        correcao_manual_inicio: '2026-01-01T00:00:00Z',
        correcao_manual_fim: '2026-01-02T13:00:00Z', // 13h
      }),
      { params: Promise.resolve({ id: recebimentoId }) }
    )

    expect(response.status).toBe(400)
    expect(updatePayloads.find(p => p.tabela === 'recebimentos')).toBeUndefined()
  })

  it('correção manual válida de 8h: aceita, finaliza e marca tempo_correcao_manual', async () => {
    tempoFixture = 18 * 3600
    mockSupabase(queuesBase(), updatePayloads)

    const response = await POST(
      requestBody({
        correcao_manual_inicio: '2026-01-01T08:00:00Z',
        correcao_manual_fim: '2026-01-01T16:00:00Z',
      }),
      { params: Promise.resolve({ id: recebimentoId }) }
    )

    expect(response.status).toBe(200)
    const updateFinal = updatePayloads.find(p => p.tabela === 'recebimentos')
    expect(updateFinal).toMatchObject({
      timer_segundos_totais: 8 * 3600,
      tempo_correcao_manual: true,
      tempo_manual_inicio: '2026-01-01T08:00:00.000Z',
      tempo_manual_fim: '2026-01-01T16:00:00.000Z',
      timer_rodando: false,
    })
  })

  it('automático 18h + manual 08:00–15:30 (7h30): duração final = 7h30, planilha recebe 7h30', async () => {
    tempoFixture = 18 * 3600
    mockSupabase(queuesBase(), updatePayloads)

    const response = await POST(
      requestBody({
        correcao_manual_inicio: '2026-01-01T08:00:00Z',
        correcao_manual_fim: '2026-01-01T15:30:00Z',
      }),
      { params: Promise.resolve({ id: recebimentoId }) }
    )

    expect(response.status).toBe(200)
    expect(enviarRecebimentoParaPlanilha).toHaveBeenCalledWith(expect.objectContaining({ tempo_total_formatado: '07:30:00' }))
    const updateFinal = updatePayloads.find(p => p.tabela === 'recebimentos')
    expect(updateFinal).toMatchObject({ timer_segundos_totais: 7.5 * 3600 })
  })

  it('timer fica parado (timer_rodando=false) depois da finalização, com ou sem correção manual', async () => {
    tempoFixture = 5 * 3600
    mockSupabase(queuesBase(), updatePayloads)

    await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })

    const updateFinal = updatePayloads.find(p => p.tabela === 'recebimentos')
    expect(updateFinal?.timer_rodando).toBe(false)
  })
})

describe('POST /api/recebimento/[id]/finalizar — pausas revisáveis', () => {
  const updatePayloads: Array<{ tabela: string } & Record<string, unknown>> = []

  beforeEach(() => {
    vi.clearAllMocks()
    updatePayloads.length = 0
    vi.mocked(validateMaticUser).mockResolvedValue({ authorized: true, email: 'teste@lebebe.com.br' } as never)
    vi.mocked(enviarRecebimentoParaPlanilha).mockResolvedValue({ sucesso: true } as never)
    vi.mocked(dispararAutomacaoBaixaEncomendas).mockResolvedValue(undefined as never)
  })

  function queuesComPausas(pausas: Array<Record<string, unknown>>): Record<string, unknown[]> {
    const queues: Record<string, unknown[]> = queuesBase()
    queues.recebimento_pausas = [{ data: pausas, error: null }]
    return queues
  }

  it('duração manual prevalece sobre timer e pausa pendente, inclusive na planilha', async () => {
    tempoFixture = 13 * 3600
    mockSupabase(queuesComPausas([{ id: 'p1', status: 'pendente', decisao: null, duracao_pausa_segundos: 2520 }]), updatePayloads)
    const response = await POST(requestBody({ duracao_manual_segundos: 5400 }), { params: Promise.resolve({ id: recebimentoId }) })
    expect(response.status).toBe(200)
    expect(updatePayloads.find(p => p.tabela === 'recebimentos')).toMatchObject({ timer_segundos_totais: 5400, tempo_correcao_manual: true, tempo_manual_inicio: null, tempo_manual_fim: null })
    expect(enviarRecebimentoParaPlanilha).toHaveBeenCalledWith(expect.objectContaining({ tempo_total_formatado: '01:30:00' }))
  })

  it('rejeita duração manual inválida antes de modificar o recebimento', async () => {
    const response = await POST(requestBody({ duracao_manual_segundos: 43201 }), { params: Promise.resolve({ id: recebimentoId }) })
    expect(response.status).toBe(400)
    expect(encerrarTimerParaFinalizacao).not.toHaveBeenCalled()
  })

  it('pausa pendente: bloqueia a finalização ANTES de tocar no timer (ordem correta — sem estado parcial)', async () => {
    tempoFixture = 3 * 3600
    mockSupabase(queuesComPausas([{ id: 'p1', status: 'pendente', decisao: null, duracao_pausa_segundos: 2520 }]), updatePayloads)

    const response = await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.requer_revisao_pausas).toBe(true)
    // Auditoria §2: o gate de pausas roda ANTES de encerrarTimerParaFinalizacao
    // — o timer não pode ser alterado/reconciliado antes de sabermos se a
    // finalização vai de fato acontecer.
    expect(encerrarTimerParaFinalizacao).not.toHaveBeenCalled()
    // Nenhuma escrita em recebimentos (status, timer, bake-in) pode ter
    // ocorrido — o recebimento continua exatamente como estava.
    expect(updatePayloads.find(p => p.tabela === 'recebimentos')).toBeUndefined()
  })

  it('todas as pausas revisadas: finaliza normalmente somando a contribuição de cada uma', async () => {
    tempoFixture = 3 * 3600 // 3h automático
    mockSupabase(
      queuesComPausas([
        { id: 'p1', status: 'revisado', decisao: 'trabalhando', duracao_pausa_segundos: 42 * 60, periodo_trabalhado_inicio: null, periodo_trabalhado_fim: null },
        { id: 'p2', status: 'revisado', decisao: 'pausado', duracao_pausa_segundos: 25 * 60, periodo_trabalhado_inicio: null, periodo_trabalhado_fim: null },
        {
          id: 'p3', status: 'revisado', decisao: 'editado', duracao_pausa_segundos: 45 * 60,
          periodo_trabalhado_inicio: '2026-01-01T15:20:00.000Z', periodo_trabalhado_fim: '2026-01-01T15:40:00.000Z',
        },
      ]),
      updatePayloads
    )

    const response = await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })

    // 3h automático + 42min (trabalhando) + 0 (pausado) + 20min (editado) = 4h02
    const esperado = 3 * 3600 + 42 * 60 + 20 * 60
    expect(response.status).toBe(200)
    const updateFinal = updatePayloads.find(p => p.tabela === 'recebimentos')
    expect(updateFinal).toMatchObject({ timer_segundos_totais: esperado })
    expect(enviarRecebimentoParaPlanilha).toHaveBeenCalledWith(expect.objectContaining({ tempo_total_formatado: '04:02:00' }))
  })

  it('sem pausas: comportamento idêntico ao já existente (regressão)', async () => {
    tempoFixture = 8 * 3600
    mockSupabase(queuesComPausas([]), updatePayloads)

    const response = await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })

    expect(response.status).toBe(200)
    const updateFinal = updatePayloads.find(p => p.tabela === 'recebimentos')
    expect(updateFinal).toMatchObject({ timer_segundos_totais: 8 * 3600 })
  })

  it('automático + pausas reintegradas ultrapassa 12h: aciona o fallback manual já existente', async () => {
    tempoFixture = 11 * 3600 // automático sozinho já é <=12h
    mockSupabase(
      queuesComPausas([
        { id: 'p1', status: 'revisado', decisao: 'trabalhando', duracao_pausa_segundos: 90 * 60, periodo_trabalhado_inicio: null, periodo_trabalhado_fim: null }, // +1h30 -> 12h30 total
      ]),
      updatePayloads
    )

    const response = await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.requer_correcao_manual).toBe(true)
    expect(body.tempo_calculado_segundos).toBe(11 * 3600 + 90 * 60)
  })

  it('correção manual >12h continua funcionando por cima da reintegração de pausas', async () => {
    tempoFixture = 11 * 3600
    mockSupabase(
      queuesComPausas([
        { id: 'p1', status: 'revisado', decisao: 'trabalhando', duracao_pausa_segundos: 90 * 60, periodo_trabalhado_inicio: null, periodo_trabalhado_fim: null },
      ]),
      updatePayloads
    )

    const response = await POST(
      requestBody({ correcao_manual_inicio: '2026-01-01T08:00:00Z', correcao_manual_fim: '2026-01-01T16:00:00Z' }),
      { params: Promise.resolve({ id: recebimentoId }) }
    )

    expect(response.status).toBe(200)
    const updateFinal = updatePayloads.find(p => p.tabela === 'recebimentos')
    expect(updateFinal).toMatchObject({ timer_segundos_totais: 8 * 3600, tempo_correcao_manual: true })
  })

  it('dashboard/Sheets usam a duração oficial já com pausas reintegradas', async () => {
    tempoFixture = 2 * 3600
    mockSupabase(
      queuesComPausas([
        { id: 'p1', status: 'revisado', decisao: 'trabalhando', duracao_pausa_segundos: 42 * 60, periodo_trabalhado_inicio: null, periodo_trabalhado_fim: null },
      ]),
      updatePayloads
    )

    await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })

    // 2h + 42min = 2h42
    expect(enviarRecebimentoParaPlanilha).toHaveBeenCalledWith(expect.objectContaining({ tempo_total_formatado: '02:42:00' }))
  })

  it('recebimento já fechado: rejeita antes até de checar pausas — impede reaplicar a soma numa finalização repetida', async () => {
    const queues = queuesComPausas([
      { id: 'p1', status: 'revisado', decisao: 'trabalhando', duracao_pausa_segundos: 42 * 60, periodo_trabalhado_inicio: null, periodo_trabalhado_fim: null },
    ])
    queues.recebimentos = [{ data: { status: 'fechado', data_inicio: '2026-01-01T00:00:00Z', motorista: null, timer_segundos_totais: 4 * 3600 }, error: null }]
    mockSupabase(queues, updatePayloads)

    const response = await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })

    expect(response.status).toBe(400)
    expect(encerrarTimerParaFinalizacao).not.toHaveBeenCalled()
    expect(updatePayloads.find(p => p.tabela === 'recebimentos')).toBeUndefined()
  })
})


describe('CON-006: contrato não bloqueante e limite de recuperação externa',()=>{
  const updates:Array<{tabela:string}&Record<string,unknown>>=[]
  beforeEach(()=>{
    vi.clearAllMocks();updates.length=0
    vi.mocked(validateMaticUser).mockResolvedValue({authorized:true,email:'matic@example.invalid'})
    tempoFixture = 3600
    vi.mocked(dispararAutomacaoBaixaEncomendas).mockResolvedValue({sucesso:false,erro:'simulado'})
    mockSupabase(queuesBase(),updates)
  })
  it('erro Sheets é comunicado, preserva fechamento e permite etapas externas independentes',async()=>{
    vi.mocked(enviarRecebimentoParaPlanilha).mockResolvedValue({sucesso:false,erro:'Falha sintética'})
    const res=await POST(requestBody(),{params:Promise.resolve({id:recebimentoId})})
    expect(res.status).toBe(200);expect(await res.json()).toMatchObject({sheets_status:'error'})
    expect(updates.find(p=>p.tabela==='recebimentos')).toMatchObject({status:'fechado',timer_segundos_totais:3600})
    expect(enviarRecebimentoParaPlanilha).toHaveBeenCalledTimes(1)
    expect(dispararAutomacaoBaixaEncomendas).toHaveBeenCalledTimes(1)
    expect(sincronizarAgendaRecebimento).toHaveBeenCalledTimes(1)
  })
  it('timeout/resultado incerto Sheets não gera append repetido automaticamente',async()=>{
    vi.mocked(enviarRecebimentoParaPlanilha).mockRejectedValue(new Error('Timeout sintético após envio'))
    const res=await POST(requestBody(),{params:Promise.resolve({id:recebimentoId})})
    expect(res.status).toBe(200);expect(await res.json()).toMatchObject({sheets_status:'error'})
    expect(enviarRecebimentoParaPlanilha).toHaveBeenCalledTimes(1)
    expect(updates.find(p=>p.tabela==='recebimentos')).toMatchObject({status:'fechado'})
  })
  it('falha no fechamento persistido não aciona integrações externas',async()=>{
    const filas=queuesBase();filas.recebimentos[1]={error:{code:'XX000',message:'Falha sintética'}} as never
    mockSupabase(filas,updates)
    const res=await POST(requestBody(),{params:Promise.resolve({id:recebimentoId})})
    expect(res.status).toBe(500)
    expect(enviarRecebimentoParaPlanilha).not.toHaveBeenCalled()
    expect(dispararAutomacaoBaixaEncomendas).not.toHaveBeenCalled()
    expect(sincronizarAgendaRecebimento).not.toHaveBeenCalled()
  })
})

describe('CON-005-A: pré-validação com itens reais antes de qualquer escrita', () => {
  type Efeito = { tabela: string; operacao: string; payload: unknown; filtros: Array<{ campo: string; valor: unknown }> }
  const efeitos: Efeito[] = []
  const ordem: string[] = []
  const rpc = vi.fn()

  function filasComItens(): Record<string, unknown[]> {
    return {
      ...queuesBase(),
      recebimento_itens: [
        { data: ['item-1', 'item-2'].map((id, i) => ({ id, nfe_item_id: `nf-item-${i}`, volumes_previstos_total: 2, volumes_recebidos_total: 0, divergencia_tipo: null })), error: null },
        { data: [1, 2].map(i => ({ nfe_item_id: `nf-item-${i}`, volumes_por_item: i, corredor_final: `C${i}`, nivel_final: `N${i}`, prateleira_final: `P${i}`, nfe_itens: { codigo_produto: '00042' } })), error: null },
        { data: [], error: null }, // divergências
        { data: [{ volumes_recebidos_total: 2 }, { volumes_recebidos_total: 2 }], error: null },
      ],
      recebimento_item_volumes: [
        { data: [{ qtd_recebida: 1 }, { qtd_recebida: 1 }], error: null },
        { data: [{ qtd_recebida: 2 }], error: null },
      ],
      matic_sku: [
        { data: [{ codigo_produto: 'interno-42', ref_meia: '00042' }], error: null }, { error: null },
        { data: [{ codigo_produto: 'interno-42', ref_meia: '42' }], error: null }, { error: null },
      ],
    }
  }

  function usarFilas(filas: Record<string, unknown[]>) {
    rpc.mockImplementation(async (nome: string, args: Record<string, unknown>) => {
      const leitura = responderLeitura(nome, args, filas)
      if (leitura) { ordem.push(`ler:${tabelaLeitura[args.p_leitura as string]}`); return leitura }
      expect(nome).toBe('finalizar_recebimento_local_validado')
      efeitos.push({ tabela: 'recebimentos', operacao: 'rpc', payload: estadoFinalRPC(args), filtros: [] })
      ordem.push('rpc:finalizar_recebimento_local_validado')
      return { data: { status: 'fechado' }, error: null }
    })
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn((tabela: string) => {
        const fila = filas[tabela]
        if (!fila?.length) throw new Error(`Sem mock para tabela ${tabela}`)
        const chain = builder(fila.shift())
        let ultimoEfeito: Efeito | undefined
        chain.select = vi.fn(() => { ordem.push(`ler:${tabela}`); return chain })
        chain.eq = vi.fn((campo: string, valor: unknown) => {
          ultimoEfeito?.filtros.push({ campo, valor })
          return chain
        })
        for (const operacao of ['update', 'insert', 'upsert', 'delete']) {
          chain[operacao] = vi.fn((payload: unknown) => {
            ultimoEfeito = { tabela, operacao, payload, filtros: [] }
            efeitos.push(ultimoEfeito)
            ordem.push(`${operacao}:${tabela}`)
            return chain
          })
        }
        return chain
      }),
      rpc,
    } as never)
  }

  function semEfeitos() {
    expect(efeitos).toEqual([])
    expect(chamadasEscrita(rpc)).toHaveLength(0)
    expect(encerrarTimerParaFinalizacao).not.toHaveBeenCalled()
    expect(enviarRecebimentoParaPlanilha).not.toHaveBeenCalled()
    expect(dispararAutomacaoBaixaEncomendas).not.toHaveBeenCalled()
    expect(sincronizarAgendaRecebimento).not.toHaveBeenCalled()
  }

  afterEach(() => vi.restoreAllMocks())

  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    efeitos.length = 0
    ordem.length = 0
    vi.mocked(validateMaticUser).mockResolvedValue({ authorized: true, email: 'matic@example.invalid' })
    tempoFixture = 3600
    vi.mocked(enviarRecebimentoParaPlanilha).mockImplementation(async () => { ordem.push('Sheets'); return { sucesso: true } })
    vi.mocked(dispararAutomacaoBaixaEncomendas).mockImplementation(async () => { ordem.push('VPS'); return { sucesso: true } })
    vi.mocked(sincronizarAgendaRecebimento).mockImplementation(async () => { ordem.push('Calendar'); return { status: 'empty', simulacao: false, resultados: [] } })
  })

  it('pausa pendente mantém JSON 400 e não corrige caches nem aprende SKU', async () => {
    const filas = filasComItens()
    filas.recebimento_pausas = [{ data: [{ status: 'pendente' }], error: null }]
    usarFilas(filas)
    const res = await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Existem períodos de pausa que precisam ser revisados antes de finalizar o recebimento.', requer_revisao_pausas: true })
    semEfeitos()
  })

  it('normal incompleto precede OS e pausa, sem gravar correção já calculada de outro item', async () => {
    const filas = filasComItens()
    filas.recebimento_item_volumes[1] = { data: [{ qtd_recebida: 1 }], error: null }
    filas.recebimento_nfes[0] = { data: [{ nfe_id: 'nf-os', nfe: { is_os: true, numero_nf: '123', volumes_total: 2 } }], error: null }
    filas.nfe_itens = [{ data: [], error: null }]
    filas.recebimento_pausas = [{ data: [{ status: 'pendente' }], error: null }]
    usarFilas(filas)
    const res = await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Existem 1 item(ns) incompleto(s) sem divergência registrada', itens_pendentes: ['item-2'] })
    semEfeitos()
  })

  it('OS incompleta precede pausa, sem gravar caches normais aprovados', async () => {
    const filas = filasComItens()
    filas.recebimento_nfes[0] = { data: [{ nfe_id: 'nf-os', nfe: { is_os: true, numero_nf: '123', volumes_total: 2 } }], error: null }
    filas.nfe_itens = [{ data: [], error: null }]
    filas.recebimento_pausas = [{ data: [{ status: 'pendente' }], error: null }]
    usarFilas(filas)
    const res = await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Existem 1 OS incompleta(s) sem divergência registrada', os_pendentes: ['os-nf-123'] })
    semEfeitos()
  })

  it.each([
    ['primeiro item', 0, { data: null, error: { code: 'XX000', message: 'detalhe interno sintético' } }],
    ['segundo item após recálculo em RAM', 1, { data: null, error: { code: '42501', message: 'detalhe interno sintético' } }],
    ['dados desconhecidos sem error', 1, { data: null, error: null }],
  ])('leitura de volumes falha (%s): 503 estável e nenhuma escrita', async (_nome, indice, resultado) => {
    const filas = filasComItens()
    filas.recebimento_item_volumes[indice] = resultado
    usarFilas(filas)
    const res = await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: 'Não foi possível validar os volumes do recebimento. Tente novamente.' })
    expect(console.error).toHaveBeenCalledWith('[LOG][FINALIZAR] Falha na leitura de volumes para pré-validação', {
      recebimentoId, itemId: `item-${indice + 1}`, code: resultado.error?.code ?? 'DADOS_VOLUMES_INVALIDOS',
    })
    semEfeitos()
  })

  it.each([
    { data: [], error: { code: 'detalhe interno não padronizado', message: 'detalhe interno sintético' } },
    { data: null, error: null },
  ])('leitura de pausas desconhecida/negada: 503 sem converter para lista vazia', async resultado => {
    const filas = filasComItens()
    filas.recebimento_pausas = [resultado]
    usarFilas(filas)
    const res = await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: 'Não foi possível validar os períodos de pausa do recebimento. Tente novamente.' })
    expect(console.error).toHaveBeenCalledWith('[LOG][FINALIZAR] Falha na leitura de pausas para pré-validação', { recebimentoId, code: 'DADOS_PAUSAS_INVALIDOS' })
    semEfeitos()
  })

  it('duração manual inválida continua rejeitada antes de consultar banco', async () => {
    usarFilas(filasComItens())
    const res = await POST(requestBody({ duracao_manual_segundos: 43201 }), { params: Promise.resolve({ id: recebimentoId }) })
    expect(res.status).toBe(400)
    expect(createClient).not.toHaveBeenCalled()
    semEfeitos()
  })

  it('simula integracoes sem enviar nem confirmar efeitos externos', async () => {
    vi.mocked(integracoesExternasBloqueadasNoPreview).mockReturnValueOnce(true)
    usarFilas(filasComItens())
    const res = await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ integracoes_simuladas: true, sheets_status: 'simulado', agenda: { status: 'dry_run', simulacao: true } })
    expect(enviarRecebimentoParaPlanilha).not.toHaveBeenCalled()
    expect(dispararAutomacaoBaixaEncomendas).not.toHaveBeenCalled()
    expect(sincronizarAgendaRecebimento).not.toHaveBeenCalled()
    expect(createServiceClient).not.toHaveBeenCalled()
    expect(chamadasEscrita(rpc)).toHaveLength(1)
  })

  it.each([false, true])('sucesso mantém correções, aprendizado sequencial, timer e provedores (manual=%s)', async manual => {
    const filas = filasComItens()
    if (manual) filas.recebimento_pausas = [{ data: [{ status: 'pendente' }], error: null }]
    usarFilas(filas)
    const res = await POST(requestBody(manual ? { duracao_manual_segundos: 5400 } : {}), { params: Promise.resolve({ id: recebimentoId }) })
    expect(res.status).toBe(200)
    expect(efeitos).toHaveLength(1)
    expect(efeitos[0]).toMatchObject({ tabela: 'recebimentos', operacao: 'rpc' })
    expect(ordem.filter(e => !e.startsWith('ler:'))).toEqual([
      'rpc:finalizar_recebimento_local_validado', 'Sheets', 'VPS', 'Calendar',
    ])
    expect((chamadasEscrita(rpc)[0][1] as Record<string, unknown>).p_snapshot).toMatchObject({
      itens: [expect.objectContaining({ volumes_recebidos_total: 0 }), expect.objectContaining({ volumes_recebidos_total: 0 })],
      aprendizado: [expect.objectContaining({ volumes_por_item: 1 }), expect.objectContaining({ volumes_por_item: 2 })],
    })
    expect(efeitos.find(e => e.tabela === 'recebimentos')).toMatchObject({ payload: {
      status: 'fechado', timer_segundos_totais: manual ? 5400 : 3600, tempo_correcao_manual: manual,
      tempo_manual_inicio: null, tempo_manual_fim: null,
    } })
    expect(enviarRecebimentoParaPlanilha).toHaveBeenCalledWith(expect.objectContaining({ quantos_volumes: 4, tempo_total_formatado: manual ? '01:30:00' : '01:00:00' }))
    expect(chamadasEscrita(rpc)).toHaveLength(1)
  })
})

describe('CON-005 parcial: consumidor de fechamento e pendência atômicos', () => {
  const rpc = vi.fn()
  const efeitos: Array<{ tabela: string } & Record<string, unknown>> = []
  beforeEach(async () => {
    vi.clearAllMocks()
    efeitos.length = 0
    vi.mocked(validateMaticUser).mockResolvedValue({ authorized: true, email: 'matic@example.invalid' })
    tempoFixture = 3600
    vi.mocked(enviarRecebimentoParaPlanilha).mockResolvedValue({ sucesso: true })
    mockSupabase(queuesBase(), efeitos)
    const client = await createClient()
    const originalRpc = vi.mocked(client.rpc).getMockImplementation()!
    client.rpc = rpc as never
    rpc.mockImplementation((nome: string, args: Record<string, unknown>) => nome === 'ler_dados_finalizacao_recebimento' ? originalRpc(nome, args) : Promise.resolve({ data: { status: 'fechado' }, error: null }))
  })
  afterEach(() => vi.restoreAllMocks())

  function semExternos() {
    expect(enviarRecebimentoParaPlanilha).not.toHaveBeenCalled()
    expect(dispararAutomacaoBaixaEncomendas).not.toHaveBeenCalled()
    expect(sincronizarAgendaRecebimento).not.toHaveBeenCalled()
  }
  it.each([undefined, '', '  ', '\u2003 problema futuro \u2003'])('envia uma RPC e trim JS preservado (%s)', async problema => {
    const res = await POST(requestBody({ problema_proximos_carregamentos: problema }), { params: Promise.resolve({ id: recebimentoId }) })
    expect(res.status).toBe(200)
    expect(chamadasEscrita(rpc)).toHaveLength(1)
    expect(rpc).toHaveBeenCalledWith('finalizar_recebimento_local_validado', {
      p_snapshot: expect.any(Object),
      p_recebimento: recebimentoId, p_data_fim: expect.any(String), p_duracao_segundos: 3600,
      p_correcao_manual: false, p_manual_inicio: null, p_manual_fim: null,
      p_problema: problema ? problema.trim() : null,
    })
    expect(efeitos).toEqual([]) // nenhum UPDATE/INSERT direto do fechamento
    expect(rpc.mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(enviarRecebimentoParaPlanilha).mock.invocationCallOrder[0])
  })
  it.each([
    ['ausente', 404, 'Recebimento não encontrado'],
    ['ja_fechado', 400, 'Recebimento já está fechado'],
  ])('mudança concorrente %s mantém resposta e não envia integrações', async (status, http, error) => {
    const originalRpc = rpc.getMockImplementation()!
    rpc.mockImplementation((nome: string, args: Record<string, unknown>) => nome === 'ler_dados_finalizacao_recebimento' ? originalRpc(nome, args) : Promise.resolve({ data: { status }, error: null }))
    const res = await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })
    expect(res.status).toBe(http)
    expect(await res.json()).toEqual({ error })
    semExternos()
  })
  it.each([
    { data: null, error: { code: '42501', message: 'dado sigiloso', details: 'payload' } },
    { data: { status: 'fechado' }, error: { code: 'PGRST202', message: 'dado sigiloso' } },
    { data: { status: 'fechado' }, error: { code: '40001', message: 'dado sigiloso' } },
    { data: null, error: { code: 'mensagem interna livre', message: 'dado sigiloso' } },
    { data: null, error: null },
    { data: [], error: null },
    { data: { status: 'fechado', payload: 'dado sigiloso' }, error: null },
    { data: { status: 'outro' }, error: null },
  ])('resultado não confirmado falha fechado sem expor detalhes (%j)', async resultado => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const originalRpc = rpc.getMockImplementation()!
    rpc.mockImplementation((nome: string, args: Record<string, unknown>) => nome === 'ler_dados_finalizacao_recebimento' ? originalRpc(nome, args) : Promise.resolve(resultado))
    const res = await POST(requestBody({ problema_proximos_carregamentos: 'problema futuro' }), { params: Promise.resolve({ id: recebimentoId }) })
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'Não foi possível finalizar o recebimento.' })
    expect(chamadasEscrita(rpc)).toHaveLength(1)
    const code = resultado.error?.code && /^(?:[A-Z0-9]{5}|PGRST\d{3})$/.test(resultado.error.code) ? resultado.error.code : 'FECHAMENTO_NAO_CONFIRMADO'
    expect(console.error).toHaveBeenCalledWith('[LOG][FINALIZAR] Fechamento local não confirmado; não enviar integrações', { recebimentoId, code })
    semExternos()
  })
  it('resposta perdida não reenvia RPC nem efeitos externos e não registra erro bruto', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const originalRpc = rpc.getMockImplementation()!
    rpc.mockImplementation((nome: string, args: Record<string, unknown>) => nome === 'ler_dados_finalizacao_recebimento' ? originalRpc(nome, args) : Promise.reject(new Error('credencial-fixture-nao-logar')))
    const res = await POST(requestBody(), { params: Promise.resolve({ id: recebimentoId }) })
    expect(res.status).toBe(500)
    expect(chamadasEscrita(rpc)).toHaveLength(1)
    expect(console.error).toHaveBeenCalledWith('[LOG][FINALIZAR] Fechamento local não confirmado; não enviar integrações', { recebimentoId, code: 'FECHAMENTO_NAO_CONFIRMADO' })
    semExternos()
  })
})


describe('Finalização snapshot: nenhuma leitura posterior desconhecida ou conflito vira sucesso',()=>{
 beforeEach(()=>{vi.clearAllMocks();vi.mocked(validateMaticUser).mockResolvedValue({authorized:true,email:'fixture@example.invalid'});vi.spyOn(console,'error').mockImplementation(()=>{})})
 afterEach(()=>vi.restoreAllMocks())
 for(const[tabela,indice]of [['recebimento_itens',1],['recebimento_itens',2],['recebimento_itens',3],['recebimento_nfes',1]] as const)it.each([{data:null,error:null},{data:[],error:{code:'42501',message:'PRIVATE',details:'SECRET'}}])(`leitura ${tabela}/${indice} falha sem DML (%j)`,async result=>{const filas:Record<string,unknown[]>=queuesBase(),efeitos:Array<{tabela:string}&Record<string,unknown>>=[];filas[tabela][indice]=result;mockSupabase(filas,efeitos);const client=await createClient();const response=await POST(requestBody(),{params:Promise.resolve({id:recebimentoId})});expect(response.status).toBe(503);expect(efeitos).toEqual([]);expect(chamadasEscrita(vi.mocked(client.rpc))).toHaveLength(0);expect(encerrarTimerParaFinalizacao).not.toHaveBeenCalled();expect(enviarRecebimentoParaPlanilha).not.toHaveBeenCalled();expect(dispararAutomacaoBaixaEncomendas).not.toHaveBeenCalled();expect(sincronizarAgendaRecebimento).not.toHaveBeenCalled();expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toMatch(/PRIVATE|SECRET/)})
 it('conflitoCAS responde409 sem retry nem integrações',async()=>{const efeitos:Array<{tabela:string}&Record<string,unknown>>=[];mockSupabase(queuesBase(),efeitos);const client=await createClient();const originalRpc=vi.mocked(client.rpc).getMockImplementation()!;vi.mocked(client.rpc).mockImplementation(((nome:string,args:Record<string,unknown>)=>nome==='ler_dados_finalizacao_recebimento'?originalRpc(nome,args):Promise.resolve({data:null,error:{code:'40001',message:'PRIVATE'}})) as never);const response=await POST(requestBody(),{params:Promise.resolve({id:recebimentoId})});expect(response.status).toBe(409);expect(chamadasEscrita(vi.mocked(client.rpc))).toHaveLength(1);expect(encerrarTimerParaFinalizacao).not.toHaveBeenCalled();expect(enviarRecebimentoParaPlanilha).not.toHaveBeenCalled();expect(dispararAutomacaoBaixaEncomendas).not.toHaveBeenCalled();expect(sincronizarAgendaRecebimento).not.toHaveBeenCalled()})
})

describe('Finalização com outbox DEV: fechamento autenticado e entrega service-only',()=>{
 let rpc: ReturnType<typeof vi.fn>
 const efeitos: Array<{tabela:string}&Record<string,unknown>>=[]
 const persistido = {
  sheets:{carimbo:'persistido',quem_finalizou:'fixture@example.invalid'},
  vps:{recebimentoId:'rec-1',finalizadoEm:'2026-12-10T21:00Z',usuarioEmail:'fixture@example.invalid'},
  calendar:{recebimentoId:'rec-1'},
 }
 beforeEach(()=>{
  vi.clearAllMocks();efeitos.length=0
  vi.stubEnv('NODE_ENV','development');vi.stubEnv('VERCEL','');vi.stubEnv('LEBEBE_RECEBIMENTO_OUTBOX_DEV','true')
  vi.stubEnv('LEBEBE_ENV','development');vi.stubEnv('LEBEBE_EXTERNAL_MODE','blocked')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','https://lwsahhiivxewvwlctppx.supabase.co')
  vi.mocked(validateMaticUser).mockResolvedValue({authorized:true,email:'fixture@example.invalid'})
  vi.mocked(enviarRecebimentoParaPlanilha).mockResolvedValue({sucesso:true})
  vi.mocked(dispararAutomacaoBaixaEncomendas).mockResolvedValue({sucesso:true})
  rpc=vi.fn(async(nome:string,args:Record<string,unknown>)=>nome==='iniciar_entrega_recebimento'
   ? {data:{status:'iniciada',tentativa:'00000000-0000-4000-8000-000000000001',payload:persistido[args.p_destino as keyof typeof persistido]},error:null}
   : {data:true,error:null})
  vi.mocked(createServiceClient).mockReturnValue({rpc} as never)
  mockSupabase(queuesBase(),efeitos)
 })
 afterEach(()=>vi.unstubAllEnvs())
 it('captura payload na RPC transacional e envia somente o payload persistido em ordem',async()=>{
  const response=await POST(requestBody(),{params:Promise.resolve({id:recebimentoId})})
  expect(response.status).toBe(200);expect(await response.json()).toMatchObject({sheets_status:'success',agenda:{status:'empty'}})
  const client=await createClient();expect(client.rpc).toHaveBeenCalledWith('finalizar_recebimento_com_integracoes',expect.objectContaining({p_integracoes:{
   sheets:expect.objectContaining({tempo_total_formatado:'01:00:00'}),vps:expect.objectContaining({recebimentoId}),calendar:{recebimentoId},
  }}))
  expect(enviarRecebimentoParaPlanilha).toHaveBeenCalledWith(persistido.sheets)
  expect(dispararAutomacaoBaixaEncomendas).toHaveBeenCalledWith('rec-1','2026-12-10T21:00Z','fixture@example.invalid')
  expect(rpc.mock.calls.map(c=>[c[0],c[1].p_destino])).toEqual([
   ['iniciar_entrega_recebimento','sheets'],['concluir_entrega_recebimento','sheets'],
   ['iniciar_entrega_recebimento','vps'],['concluir_entrega_recebimento','vps'],
   ['iniciar_entrega_recebimento','calendar'],['concluir_entrega_recebimento','calendar'],
  ])
  expect(vi.mocked(sincronizarAgendaRecebimento).mock.invocationCallOrder[0]).toBeGreaterThan(vi.mocked(dispararAutomacaoBaixaEncomendas).mock.invocationCallOrder[0])
 })
 it('resposta perdida do fechamento não executa integrações; intenção permanece para recuperação',async()=>{
  const client=await createClient();const original=vi.mocked(client.rpc).getMockImplementation()!
  vi.mocked(client.rpc).mockImplementation(((nome:string,args:Record<string,unknown>)=>nome==='ler_dados_finalizacao_recebimento'?original(nome,args):Promise.reject(Error('transporte'))) as never)
  expect((await POST(requestBody(),{params:Promise.resolve({id:recebimentoId})})).status).toBe(500)
  expect(rpc).not.toHaveBeenCalled();expect(enviarRecebimentoParaPlanilha).not.toHaveBeenCalled();expect(dispararAutomacaoBaixaEncomendas).not.toHaveBeenCalled();expect(sincronizarAgendaRecebimento).not.toHaveBeenCalled()
 })
 it('claim incerto não repete o envio',async()=>{
  rpc.mockImplementation(async()=>({data:{status:'processando'},error:null}))
  const response=await POST(requestBody(),{params:Promise.resolve({id:recebimentoId})})
  expect(response.status).toBe(200);expect(await response.json()).toMatchObject({sheets_status:'error',agenda:{status:'error'}})
  expect(enviarRecebimentoParaPlanilha).not.toHaveBeenCalled();expect(dispararAutomacaoBaixaEncomendas).not.toHaveBeenCalled();expect(sincronizarAgendaRecebimento).not.toHaveBeenCalled()
 })
 it('erro Sheets mantém fechamento e registra incerteza antes de VPS e Calendar',async()=>{
  vi.mocked(enviarRecebimentoParaPlanilha).mockResolvedValue({sucesso:false,erro:'timeout'})
  const response=await POST(requestBody(),{params:Promise.resolve({id:recebimentoId})})
  expect(response.status).toBe(200);expect(efeitos[0]).toMatchObject({status:'fechado'})
  expect(rpc.mock.calls[1][1]).toMatchObject({p_destino:'sheets',p_confirmada:false})
  expect(dispararAutomacaoBaixaEncomendas).toHaveBeenCalledTimes(1);expect(sincronizarAgendaRecebimento).toHaveBeenCalledTimes(1)
 })
})
