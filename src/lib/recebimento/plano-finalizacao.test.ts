import { afterEach, describe, expect, it, vi } from 'vitest'
import { planejarFinalizacao, type EntradaPlanoFinalizacao } from './plano-finalizacao'
import { encerrarTimerParaFinalizacao } from './timer-activity'

const referenciaIso = '2026-01-01T10:34:00.000Z'
function entrada(): EntradaPlanoFinalizacao {
  return { referenciaIso, recebimento: { status: 'aberto', timer_rodando: false, timer_segundos_totais: 720,
    timer_ultima_acao: '2026-01-01T10:00:00.000Z', ultima_atividade_conferencia: '2026-01-01T10:00:00.000Z' },
  itensNormais: [], registrosOS: [], pausas: [], manual: {} }
}
const itemPendente = { id: 'item-1', volumes_recebidos_total: 1, volumes_previstos_total: 2, divergencia_tipo: null }
const osPendente = { os_numero: 'os-vol-avulso', volumes_recebidos: 0, volumes_previstos: 1, divergencia_tipo: null }
const pausa = { status: 'pendente', decisao: null, duracao_pausa_segundos: 1800,
  periodo_trabalhado_inicio: null, periodo_trabalhado_fim: null }

// Somente simulação em memória do helper existente; nenhum banco/lock nativo.
function clienteTimer(snapshot: NonNullable<EntradaPlanoFinalizacao['recebimento']>, modo: 'estavel' | 'falha' | 'cas_perdida' = 'estavel') {
  let estado = { ...snapshot }
  let escritas = 0
  const cliente = { from: () => ({
    select: () => ({ eq: () => ({ single: async () => ({ data: { ...estado }, error: null }) }) }),
    update: (payload: Record<string, unknown>) => {
      escritas++
      const chain = { eq: () => chain, select: async () => {
        if (modo === 'falha') return { data: null, error: { code: 'XX000' } }
        if (modo === 'cas_perdida') {
          estado = { ...estado, timer_rodando: false, timer_segundos_totais: 999 }
          return { data: [], error: null }
        }
        Object.assign(estado, payload)
        return { data: [{ id: 'rec-1' }], error: null }
      } }
      return chain
    },
  }) }
  return { cliente, escritas: () => escritas }
}

afterEach(() => vi.restoreAllMocks())

describe('plano puro: prioridade dos bloqueios existentes', () => {
  it('duração direta inválida precede até recebimento ausente', () => {
    const e = entrada(); e.recebimento = null; e.manual.duracaoSegundos = 43201
    expect(planejarFinalizacao(e)).toMatchObject({ ok: false, etapa: 'duracao_manual', status: 400 })
  })
  it('recebimento ausente e fechado mantêm 404/400', () => {
    const e = entrada(); e.recebimento = null
    expect(planejarFinalizacao(e)).toMatchObject({ ok: false, status: 404, resposta: { error: 'Recebimento não encontrado' } })
    e.recebimento = { ...entrada().recebimento!, status: 'fechado' }
    expect(planejarFinalizacao(e)).toMatchObject({ ok: false, status: 400, resposta: { error: 'Recebimento já está fechado' } })
  })
  it('normal precede OS, pausa e fallback de tempo', () => {
    const e = entrada(); e.itensNormais = [itemPendente]; e.registrosOS = [osPendente]; e.pausas = [pausa]
    e.recebimento!.timer_segundos_totais = 43201
    expect(planejarFinalizacao(e)).toEqual({ ok: false, etapa: 'itens', status: 400, resposta: {
      error: 'Existem 1 item(ns) incompleto(s) sem divergência registrada', itens_pendentes: ['item-1'],
    } })
  })
  it('OS/avulso precede pausa e tempo', () => {
    const e = entrada(); e.registrosOS = [osPendente]; e.pausas = [pausa]; e.recebimento!.timer_segundos_totais = 43201
    expect(planejarFinalizacao(e)).toEqual({ ok: false, etapa: 'os', status: 400, resposta: {
      error: 'Existem 1 OS incompleta(s) sem divergência registrada', os_pendentes: ['os-vol-avulso'],
    } })
  })
  it('pausa pendente precede fallback manual', () => {
    const e = entrada(); e.pausas = [pausa]; e.recebimento!.timer_segundos_totais = 43201
    expect(planejarFinalizacao(e)).toMatchObject({ ok: false, etapa: 'pausas', resposta: { requer_revisao_pausas: true } })
  })
  it.each(['faltou', 'sobrou', 'avaria'])('divergência válida %s permite incompleto normal e OS', divergencia_tipo => {
    const e = entrada(); e.itensNormais = [{ ...itemPendente, divergencia_tipo }]; e.registrosOS = [{ ...osPendente, divergencia_tipo }]
    expect(planejarFinalizacao(e).ok).toBe(true)
  })
  it('texto de divergência desconhecido não aprova item incompleto', () => {
    const e = entrada(); e.itensNormais = [{ ...itemPendente, divergencia_tipo: 'outro' }]
    expect(planejarFinalizacao(e)).toMatchObject({ ok: false, etapa: 'itens' })
  })
})

describe('plano puro: fórmulas canônicas de tempo', () => {
  it.each([
    ['pausado', false, 720, '2026-01-01T10:00:00.000Z', '2026-01-01T10:00:00.000Z', 720],
    ['ativo antes5min', true, 480, '2026-01-01T10:30:00.000Z', '2026-01-01T10:32:00.000Z', 720],
    ['5min exatos', true, 0, '2026-01-01T10:29:00.000Z', '2026-01-01T10:29:00.000Z', 300],
    ['abandonado', true, 0, '2025-12-29T10:00:00.000Z', '2025-12-29T10:00:00.000Z', 300],
    ['atividade null usa início', true, 0, '2026-01-01T10:29:00.000Z', null, 300],
    ['segmento futuro não soma negativo', true, 23, '2026-01-01T11:00:00.000Z', '2026-01-01T11:00:00.000Z', 23],
  ] as const)('%s: paridade simulada com helper atual sem falha/concorrência', async (_nome, rodando, total, inicio, atividade, esperado) => {
    const e = entrada(); Object.assign(e.recebimento!, { timer_rodando: rodando, timer_segundos_totais: total,
      timer_ultima_acao: inicio, ultima_atividade_conferencia: atividade })
    const fake = clienteTimer(e.recebimento!)
    const real = await encerrarTimerParaFinalizacao(fake.cliente as never, 'rec-1', new Date(referenciaIso))
    expect(real).toBe(esperado)
    expect(planejarFinalizacao(e)).toMatchObject({ ok: true, tempoAutomaticoSegundos: real, duracaoOficialSegundos: real })
  })
  it('exatamente12h permite;12h+1 mantém erro e campos existentes', () => {
    const e = entrada(); e.recebimento!.timer_segundos_totais = 43200
    expect(planejarFinalizacao(e)).toMatchObject({ ok: true, duracaoOficialSegundos: 43200 })
    e.recebimento!.timer_segundos_totais++
    expect(planejarFinalizacao(e)).toEqual({ ok: false, etapa: 'tempo', status: 400, resposta: {
      error: 'Informe a data e o horário reais de início da conferência.', requer_correcao_manual: true, tempo_calculado_segundos: 43201,
    } })
  })
  it('timer nullable mantém os defaults legados, sem inferir trabalho', async () => {
    const e = entrada(); e.recebimento!.timer_rodando = null; e.recebimento!.timer_segundos_totais = null
    e.recebimento!.timer_ultima_acao = null; e.recebimento!.ultima_atividade_conferencia = null
    const fake = clienteTimer(e.recebimento!)
    expect(await encerrarTimerParaFinalizacao(fake.cliente as never, 'rec-1', new Date(referenciaIso))).toBe(0)
    expect(planejarFinalizacao(e)).toMatchObject({ ok: true, tempoAutomaticoSegundos: 0, duracaoOficialSegundos: 0 })
    expect(fake.escritas()).toBe(0)
  })
  it('soma pausas trabalhando/pausado/editado e aciona fallback se soma ultrapassa12h', () => {
    const e = entrada(); e.recebimento!.timer_segundos_totais = 39600
    e.pausas = [{ ...pausa, status: 'revisado', decisao: 'trabalhando', duracao_pausa_segundos: 3600 },
      { ...pausa, status: 'revisado', decisao: 'pausado' },
      { ...pausa, status: 'revisado', decisao: 'editado', periodo_trabalhado_inicio: '2026-01-01T08:00:00Z', periodo_trabalhado_fim: '2026-01-01T08:00:01Z' }]
    expect(planejarFinalizacao(e)).toMatchObject({ ok: false, etapa: 'tempo', resposta: { tempo_calculado_segundos: 43201 } })
    e.manual = { inicio: '2026-01-01T00:00:00-03:00', fim: '2026-01-01T08:00:00-03:00' }
    expect(planejarFinalizacao(e)).toMatchObject({ ok: true, segundosReintegradosPausas: 3601, duracaoOficialSegundos: 28800,
      correcaoManualAplicada: true, manualInicioIso: '2026-01-01T03:00:00.000Z', manualFimIso: '2026-01-01T11:00:00.000Z' })
  })
  it.each([
    { inicio: 'invalido', fim: '2026-01-01T16:00:00Z' },
    { inicio: '2026-01-01T08:00:00Z' },
    { inicio: '2026-01-01T08:00:00Z', fim: '2026-01-01T08:00:00Z' },
    { inicio: '2026-01-01T08:00:00Z', fim: '2026-01-01T07:00:00Z' },
    { inicio: '2026-01-01T00:00:00Z', fim: '2026-01-01T13:00:00Z' },
  ])('fallback inválido mantém rejeição %j', manual => {
    const e = entrada(); e.recebimento!.timer_segundos_totais = 43201; e.manual = manual
    expect(planejarFinalizacao(e)).toMatchObject({ ok: false, etapa: 'tempo', status: 400, resposta: { requer_correcao_manual: true } })
  })
  it('duração direta válida ignora pausa pendente e prevalece sobre automático, com início/fim null', () => {
    const e = entrada(); e.recebimento!.timer_segundos_totais = 90000; e.pausas = [pausa]
    e.manual = { duracaoSegundos: 5400, inicio: 'invalido', fim: 'invalido' }
    expect(planejarFinalizacao(e)).toMatchObject({ ok: true, duracaoOficialSegundos: 5400, correcaoManualAplicada: true, manualInicioIso: null, manualFimIso: null })
  })
  it('campos início/fim são ignorados quando automático não exige fallback', () => {
    const e = entrada(); e.manual = { inicio: 'invalido', fim: 'invalido' }
    expect(planejarFinalizacao(e)).toMatchObject({ ok: true, duracaoOficialSegundos: 720, correcaoManualAplicada: false })
  })
})

describe('limites explícitos do contrato puro não consumido', () => {
  it('não usa relógio implícito, rede ou mutação do snapshot', () => {
    const e = entrada(); const antes = structuredClone(e)
    const now = vi.spyOn(Date, 'now').mockImplementation(() => { throw Error('relógio implícito') })
    const fetch = vi.spyOn(globalThis, 'fetch').mockRejectedValue(Error('rede proibida'))
    Object.freeze(e.recebimento); Object.freeze(e.manual); Object.freeze(e.itensNormais); Object.freeze(e.pausas); Object.freeze(e)
    expect(planejarFinalizacao(e)).toEqual(planejarFinalizacao(e))
    expect(e).toEqual(antes); expect(now).not.toHaveBeenCalled(); expect(fetch).not.toHaveBeenCalled()
  })
  it.each(['invalido', '2026-01-01T10:34:00Z', '2026-01-01T07:34:00.000-03:00'])('referência não canônica é erro de entrada pura, sem HTTP novo: %s', referenciaIso => {
    expect(() => planejarFinalizacao({ ...entrada(), referenciaIso })).toThrow(RangeError)
  })
  it.each(['falha', 'cas_perdida'] as const)('não promete paridade com helper que sofreu %s de persistência', async modo => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const e = entrada(); Object.assign(e.recebimento!, { timer_rodando: true, timer_segundos_totais: 0,
      timer_ultima_acao: '2026-01-01T10:00:00.000Z', ultima_atividade_conferencia: '2026-01-01T10:00:00.000Z' })
    const fake = clienteTimer(e.recebimento!, modo)
    const real = await encerrarTimerParaFinalizacao(fake.cliente as never, 'rec-1', new Date(referenciaIso))
    expect(fake.escritas()).toBe(1)
    expect(planejarFinalizacao(e)).toMatchObject({ ok: true, tempoAutomaticoSegundos: 300 })
    expect(real).toBe(modo === 'falha' ? 2040 : 999)
    expect(real).not.toBe(300)
  })
})
