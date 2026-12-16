import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createServiceClient } from '@/lib/supabase/service'
import { ampliacoesIndividuaisDevHabilitadas, checkAccessWindowForUser } from './access-window'

vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
const ambiente = {
  NODE_ENV: 'development', LEBEBE_ENV: 'development',
  LEBEBE_EXPECTED_SUPABASE_REF: 'lwsahhiivxewvwlctppx',
  NEXT_PUBLIC_SUPABASE_URL: 'https://lwsahhiivxewvwlctppx.supabase.co',
  LEBEBE_JANELAS_INDIVIDUAIS_DEV: 'true',
} as const
const parametros = () => ({ usuarioId: 'ator-fixture', role: 'user' as const, now: new Date('2026-12-10T18:00:00.000Z') })
const janela = () => ({ id: 'perfil-janela', tipo: 'seg_sex', ativo: true, hora_inicio: '08:00:00', hora_fim: '12:00:00', timezone: 'America/Sao_Paulo' })
const ampliacao = () => ({
  id: 'ampliacao-fixture', usuario_id: 'ator-fixture', ativo: true,
  dias_semana: [0, 1, 2, 3, 4, 5, 6], hora_inicio: '14:00:00', hora_fim: '16:00:00',
  timezone: 'America/Sao_Paulo', vigencia_inicio: '2026-12-10', vigencia_fim: '2026-12-10',
  autorizado_por: 'autorizador-fixture', autorizado_em: '2026-12-01T12:00:00+00:00', revogado_em: null,
})
function banco(opcoes: { janela?: unknown; perfil?: unknown; ampliacoes?: unknown; erroJanela?: boolean; erroAmpliacoes?: boolean; throwAmpliacoes?: boolean } = {}) {
  const individual = { select: vi.fn(), eq: vi.fn(), then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
    (opcoes.throwAmpliacoes ? Promise.reject(Error('payload-secreto-nao-logar')) : Promise.resolve({
      data: 'ampliacoes' in opcoes ? opcoes.ampliacoes : [ampliacao()],
      error: opcoes.erroAmpliacoes ? { message: 'payload-secreto-nao-logar' } : null,
    })).then(resolve, reject) }
  individual.select.mockReturnValue(individual); individual.eq.mockReturnValue(individual)
  const from = vi.fn((table: string) => {
    if (table === 'app_janelas_acesso_usuario') return individual
    const query = { select: vi.fn(), eq: vi.fn(), single: vi.fn(), maybeSingle: vi.fn() }
    query.select.mockReturnValue(query); query.eq.mockReturnValue(query)
    query.single.mockResolvedValue({ data: 'perfil' in opcoes ? opcoes.perfil : {
      perfil_id: 'perfil-fixture', app_perfis_acesso: { id: 'perfil-fixture', chave: 'fixture', ativo: true },
    }, error: null })
    query.maybeSingle.mockResolvedValue({ data: 'janela' in opcoes ? opcoes.janela : janela(), error: opcoes.erroJanela ? { code: 'XX000' } : null })
    return query
  })
  vi.mocked(createServiceClient).mockReturnValue({ from } as never)
  return { from, individual }
}
beforeEach(() => {
  vi.clearAllMocks()
  for (const [k, v] of Object.entries(ambiente)) vi.stubEnv(k, v)
  vi.stubEnv('VERCEL', ''); vi.stubEnv('VERCEL_ENV', '')
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs() })

describe('guard fechado de ampliações individuais', () => {
  it('exige todos os seletores DEV, sem habilitação em produção/Preview', () => {
    expect(ampliacoesIndividuaisDevHabilitadas(ambiente)).toBe(true)
    for (const patch of [
      { NODE_ENV: 'production' }, { NODE_ENV: 'test' }, { VERCEL: '1' }, { VERCEL_ENV: 'preview' },
      { LEBEBE_ENV: 'production' }, { LEBEBE_EXPECTED_SUPABASE_REF: 'outro' },
      { NEXT_PUBLIC_SUPABASE_URL: 'https://outro.supabase.co' },
      { LEBEBE_JANELAS_INDIVIDUAIS_DEV: '' }, { LEBEBE_JANELAS_INDIVIDUAIS_DEV: 'TRUE' },
    ] as const) expect(ampliacoesIndividuaisDevHabilitadas({ ...ambiente, ...patch })).toBe(false)
  })
  it('padrão sem flag mantém negação legada e nenhuma consulta individual', async () => {
    vi.stubEnv('LEBEBE_JANELAS_INDIVIDUAIS_DEV', '')
    const db = banco()
    expect(await checkAccessWindowForUser(parametros())).toMatchObject({ permitido: false, motivo: 'fora_da_janela' })
    expect(db.from.mock.calls.map(c => c[0])).not.toContain('app_janelas_acesso_usuario')
  })
  it('superadmin mantém bypass sem abrir transporte', async () => {
    expect(await checkAccessWindowForUser({ ...parametros(), role: 'superadmin' })).toMatchObject({ permitido: true, motivo: 'superadmin' })
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it.each([null, { perfil_id: 'perfil-fixture', app_perfis_acesso: { ativo: false } }])('ampliação não substitui perfil ativo: %s', async perfil => {
    const db = banco({ perfil })
    expect(await checkAccessWindowForUser(parametros())).toMatchObject({ permitido: false, motivo: 'sem_perfil' })
    expect(db.from.mock.calls.map(c => c[0])).not.toContain('app_janelas_acesso_usuario')
  })
})
describe('união temporal usando o avaliador canônico', () => {
  it('amplia depois do horário do perfil, limitada à própria identidade', async () => {
    const db = banco()
    expect(await checkAccessWindowForUser(parametros())).toMatchObject({
      permitido: true, motivo: 'dentro_da_janela', janelaAplicada: { origem: 'ampliacao', id: 'ampliacao-fixture' },
    })
    expect(db.individual.eq).toHaveBeenCalledWith('usuario_id', 'ator-fixture')
    expect(db.individual.eq).toHaveBeenCalledWith('ativo', true)
    expect(db.from.mock.calls.every(([t]) => !t.includes('operacoes'))).toBe(true)
  })
  it('perfil vigente permanece independente de falha da consulta individual', async () => {
    const db = banco({ erroAmpliacoes: true })
    expect(await checkAccessWindowForUser({ ...parametros(), now: new Date('2026-12-10T12:00:00.000Z') })).toMatchObject({ permitido: true, janelaAplicada: { origem: 'perfil' } })
    expect(db.from.mock.calls.map(c => c[0])).not.toContain('app_janelas_acesso_usuario')
  })
  it.each([null, { ...janela(), ativo: false }])('exceção autoriza dia sem faixa ativa do perfil: %s', async faixa => {
    banco({ janela: faixa })
    expect(await checkAccessWindowForUser(parametros())).toMatchObject({ permitido: true, janelaAplicada: { origem: 'ampliacao' } })
  })
  it.each([
    ['lacuna', '2026-12-10T16:00:00.000Z', false],
    ['início inclusivo', '2026-12-10T17:00:00.000Z', true],
    ['fim exclusivo', '2026-12-10T19:00:00.000Z', false],
    ['antes vigência', '2026-12-09T18:00:00.000Z', false],
    ['depois vigência', '2026-12-11T18:00:00.000Z', false],
  ] as const)('%s', async (_nome, iso, permitido) => {
    banco()
    expect((await checkAccessWindowForUser({ ...parametros(), now: new Date(iso) })).permitido).toBe(permitido)
  })
  it.each([
    { usuario_id: 'outro-ator' }, { ativo: false }, { dias_semana: [0] },
    { revogado_em: '2026-12-09T12:00:00+00:00' },
    { vigencia_inicio: null }, { autorizado_por: null }, { autorizado_em: null },
  ])('não concede por exceção alheia/revogada/incompleta: %j', async patch => {
    banco({ ampliacoes: [{ ...ampliacao(), ...patch }] })
    expect((await checkAccessWindowForUser(parametros())).permitido).toBe(false)
  })
  it('expansão não substitui a faixa original antes ou depois da vigência', async () => {
    const db = banco({ ampliacoes: [{ ...ampliacao(), vigencia_fim: '2026-12-09', vigencia_inicio: '2026-12-09' }] })
    expect((await checkAccessWindowForUser({ ...parametros(), now: new Date('2026-12-11T12:00:00.000Z') })).permitido).toBe(true)
    expect(db.from.mock.calls.map(c => c[0])).not.toContain('app_janelas_acesso_usuario')
  })
  it.each([[], { ...ampliacao() }])('distingue lista vazia de formato inválido: %j', async valor => {
    banco({ ampliacoes: valor })
    const resultado = await checkAccessWindowForUser(parametros())
    expect(resultado.permitido).toBe(false)
    expect(resultado.motivo).toBe(Array.isArray(valor) ? 'fora_da_janela' : 'falha_leitura_temporal')
  })
  it.each([{ erroAmpliacoes: true }, { throwAmpliacoes: true }])('falha identificada sem log de payload: %j', async opcoes => {
    banco(opcoes)
    expect(await checkAccessWindowForUser(parametros())).toMatchObject({ permitido: false, motivo: 'falha_leitura_temporal' })
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('payload-secreto')
  })
  it('falha da faixa do perfil permanece bloqueante sem consultar exceções', async () => {
    const db = banco({ erroJanela: true })
    expect((await checkAccessWindowForUser(parametros())).permitido).toBe(false)
    expect(db.from.mock.calls.map(c => c[0])).not.toContain('app_janelas_acesso_usuario')
  })
  it.each([{ hora_fim: '14:00:00' }, { timezone: 'UTC' }, { vigencia_inicio: '2026-02-30' }])('contrato completo inválido nega sem inventar faixa: %j', async patch => {
    banco({ ampliacoes: [{ ...ampliacao(), ...patch }] })
    expect(await checkAccessWindowForUser(parametros())).toMatchObject({ permitido: false, motivo: 'falha_leitura_temporal' })
  })
  it('piloto usa a meia-noite BRT canônica e 24:00 como fim, sem mudar o padrão legado', async () => {
    banco({ janela: { ...janela(), hora_inicio: '00:00:00', hora_fim: '24:00:00' } })
    expect((await checkAccessWindowForUser({ ...parametros(), now: new Date('2026-12-10T03:00:00.000Z') })).permitido).toBe(true)
  })
})
