import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthSessionMissingError } from '@supabase/supabase-js'
import { criarLeitorSessaoConfiavelPorRequisicao, type CapacidadeConferenciaLab } from './sessao-confiavel'

const auth = vi.hoisted(() => ({ create: vi.fn(), getSession: vi.fn(), getClaims: vi.fn(), getUser: vi.fn(), rpc: vi.fn(), from: vi.fn(), refreshSession: vi.fn(), setSession: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: auth.create }))
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const now = 2_000_000_000
const claims = () => ({ sub: id(1), session_id: id(2), exp: now + 60, role: 'authenticated' })
const jwt = (payload = claims()) => [Buffer.from('{"alg":"ES256","typ":"JWT"}').toString('base64url'), Buffer.from(JSON.stringify(payload)).toString('base64url'), 'fixture-signature'].join('.')
const token = jwt()
const comando = () => ({ comandoId: id(3), recebimentoId: id(4), itemId: id(5), volumeNumero: 1, delta: 1 as const })
const dados = () => ({ volumes: [{ id: id(6), volume_numero: 1, qtd_prevista: 2, qtd_recebida: 1 }], item_total_recebido: 1, item_total_previsto: 2, item_status: 'parcial' })
const denied = { ok: false, status: 401, motivo: 'sessao_invalida' }
const fetchMock = vi.fn<typeof fetch>()
const run = (reader = criarLeitorSessaoConfiavelPorRequisicao()) => reader.comConferenciaAutenticada(comando(), async c => c.executar())

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(Date, 'now').mockReturnValue(now * 1000)
  for (const name of ['error', 'log', 'warn'] as const) vi.spyOn(console, name).mockImplementation(() => {})
  vi.stubEnv('NODE_ENV', 'development'); vi.stubEnv('VERCEL', ''); vi.stubEnv('VERCEL_ENV', '')
  vi.stubEnv('LEBEBE_ENV', 'development'); vi.stubEnv('LEBEBE_EXPECTED_SUPABASE_REF', 'lwsahhiivxewvwlctppx')
  vi.stubEnv('LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB', 'true')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://lwsahhiivxewvwlctppx.supabase.co')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'sb_publishable_fixture')
  auth.create.mockResolvedValue({ auth, rpc: auth.rpc, from: auth.from })
  auth.getSession.mockResolvedValue({ data: { session: { access_token: token, refresh_token: 'refresh-fixture-secret' } }, error: null })
  auth.getClaims.mockResolvedValue({ data: { claims: claims() }, error: null })
  auth.getUser.mockResolvedValue({ data: { user: { id: id(1), email: 'FRESH@example.invalid' } }, error: null })
  fetchMock.mockImplementation(async () => new Response(JSON.stringify(dados()), { status: 200, headers: { 'Content-Type': 'application/json' } }))
  vi.spyOn(globalThis, 'fetch').mockImplementation(fetchMock)
})
afterEach(() => {
  expect(auth.rpc).not.toHaveBeenCalled(); expect(auth.from).not.toHaveBeenCalled()
  expect(auth.refreshSession).not.toHaveBeenCalled(); expect(auth.setSession).not.toHaveBeenCalled()
  for (const name of ['error', 'log', 'warn'] as const) expect(console[name]).not.toHaveBeenCalled()
  vi.unstubAllEnvs(); vi.restoreAllMocks()
})

describe('SAMEJWT laboratório: SDK real, fetch/Auth declaradamente fixtures', () => {
  it('transporta o JWT exato verificado e somente5args no wrapperLAB, com chave pública', async () => {
    const reader = criarLeitorSessaoConfiavelPorRequisicao()
    const a = reader.obter(), b = reader.obter(); expect(a).toBe(b)
    const sessao = await a
    const result = await reader.comConferenciaAutenticada(comando(), async c => {
      expect(c.identidade).toBe(sessao); expect(Object.isFrozen(c)).toBe(true)
      expect(Object.keys(c).sort()).toEqual(['executar', 'identidade'])
      return c.executar()
    })
    expect(result).toMatchObject({ ok: true, valor: { ok: true, resultado: dados() } })
    if (result.ok && result.valor.ok) {
      expect(Object.isFrozen(result.valor.resultado)).toBe(true)
      expect(Object.isFrozen(result.valor.resultado.volumes)).toBe(true)
      expect(Object.isFrozen(result.valor.resultado.volumes[0])).toBe(true)
    }
    expect(auth.getSession).toHaveBeenCalledTimes(1); expect(auth.getClaims).toHaveBeenCalledExactlyOnceWith(token); expect(auth.getUser).toHaveBeenCalledExactlyOnceWith(token)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe('https://lwsahhiivxewvwlctppx.supabase.co/rest/v1/rpc/laboratorio_conferir_delta_com_recibo')
    expect(init).toMatchObject({ method: 'POST', redirect: 'error' })
    const h = new Headers(init?.headers)
    expect(h.get('Authorization')).toBe(`Bearer ${token}`); expect(h.get('apikey')).toBe('sb_publishable_fixture'); expect(h.get('Content-Profile')).toBe('public')
    expect(JSON.parse(init!.body as string)).toEqual({ p_comando: id(3), p_recebimento: id(4), p_item: id(5), p_volume: 1, p_delta: 1 })
    for (const secret of [token, 'refresh-fixture-secret', 'sb_publishable_fixture', 'Authorization']) expect(JSON.stringify(result)).not.toContain(secret)
  })
  it('troca da sessão durante verificação não troca Bearer da RPC', async () => {
    const session = { access_token: token }
    auth.getSession.mockResolvedValue({ data: { session }, error: null })
    auth.getClaims.mockImplementation(async () => { session.access_token = jwt({ ...claims(), sub: id(20) }); return { data: { claims: claims() }, error: null } })
    expect((await run()).ok).toBe(true)
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('Authorization')).toBe(`Bearer ${token}`)
  })
  it('duas requisições concorrentes não misturam JWT/identidade/parâmetros', async () => {
    const payloadB = { ...claims(), sub: id(11), session_id: id(12) }, tokenB = jwt(payloadB)
    const make = (jwt: string, payload: ReturnType<typeof claims>) => ({
      getSession: vi.fn().mockResolvedValue({ data: { session: { access_token: jwt } }, error: null }),
      getClaims: vi.fn().mockResolvedValue({ data: { claims: payload }, error: null }),
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: payload.sub, email: 'fresh@example.invalid' } }, error: null }),
    })
    const a = make(token, claims()), b = make(tokenB, payloadB)
    auth.create.mockResolvedValueOnce({ auth: a }).mockResolvedValueOnce({ auth: b })
    const out = await Promise.all([
      run(), criarLeitorSessaoConfiavelPorRequisicao().comConferenciaAutenticada({ ...comando(), comandoId: id(13) }, async c => c.executar()),
    ])
    expect(out.every(r => r.ok)).toBe(true)
    const bearers = new Map(fetchMock.mock.calls.map(([, init]) => [JSON.parse(init!.body as string).p_comando, new Headers(init?.headers).get('Authorization')]))
    expect(bearers.get(id(3))).toBe(`Bearer ${token}`); expect(bearers.get(id(13))).toBe(`Bearer ${tokenB}`)
    expect(a.getUser).toHaveBeenCalledExactlyOnceWith(token); expect(b.getUser).toHaveBeenCalledExactlyOnceWith(tokenB)
  })
  it.each(['anon', 'service_role'])('chave legada com role%s conserva classificação pública sem copiar secret', async role => {
    const key = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ role, ref: 'lwsahhiivxewvwlctppx' })).toString('base64url'), 'fixture'].join('.')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', key)
    const result = await run()
    if (role === 'anon') { expect(result.ok).toBe(true); expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('apikey')).toBe(key) }
    else { expect(result).toEqual({ ok: false, motivo: 'laboratorio_indisponivel' }); expect(auth.create).not.toHaveBeenCalled(); expect(fetchMock).not.toHaveBeenCalled() }
  })
  it('executar/repeated-await usa MESMA Promise, sem reexecutar builder', async () => {
    await criarLeitorSessaoConfiavelPorRequisicao().comConferenciaAutenticada(comando(), async c => {
      const a = c.executar(), b = c.executar(); expect(a).toBe(b)
      expect(await a).toBe(await b); expect(await a).toBe(await a)
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it('callback não pode usar capacidade escapada depois de fechar', async () => {
    let escaped: CapacidadeConferenciaLab | undefined
    await criarLeitorSessaoConfiavelPorRequisicao().comConferenciaAutenticada(comando(), async c => { escaped = c })
    expect(await escaped!.executar()).toEqual({ ok: false, motivo: 'capacidade_encerrada' })
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it('comando é copiado antes do await; mutação posterior não troca parâmetros', async () => {
    const c = comando()
    const pending = criarLeitorSessaoConfiavelPorRequisicao().comConferenciaAutenticada(c, async cap => { c.itemId = id(50); return cap.executar() })
    c.recebimentoId = id(40)
    await pending
    expect(JSON.parse(fetchMock.mock.calls[0][1]!.body as string)).toMatchObject({ p_recebimento: id(4), p_item: id(5) })
  })
  it.each([
    { NODE_ENV: 'production' }, { VERCEL: '1' }, { VERCEL_ENV: 'preview' }, { VERCEL_ENV: 'production' },
    { LEBEBE_ENV: 'production' }, { LEBEBE_EXPECTED_SUPABASE_REF: 'outro' }, { LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB: '' },
    { NEXT_PUBLIC_SUPABASE_URL: 'https://phsoawbdvhurroryfnok.supabase.co' },
    { NEXT_PUBLIC_SUPABASE_URL: 'https://lwsahhiivxewvwlctppx.supabase.co/?credencial=fixture' },
    { NEXT_PUBLIC_SUPABASE_ANON_KEY: '' }, { NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_secret_fixture' },
  ])('fora da configuração exata nega sem Auth/SQL/callback: %j', async change => {
    for (const [key, value] of Object.entries(change)) vi.stubEnv(key, value)
    const cb = vi.fn()
    expect(await criarLeitorSessaoConfiavelPorRequisicao().comConferenciaAutenticada(comando(), cb)).toEqual({ ok: false, motivo: 'laboratorio_indisponivel' })
    expect(cb).not.toHaveBeenCalled(); expect(auth.create).not.toHaveBeenCalled(); expect(fetchMock).not.toHaveBeenCalled()
  })
  it.each([{ delta: 0 }, { volumeNumero: 0 }, { volumeNumero: 1.2 }, { comandoId: 'forjado' }, { p_ator: id(99) }])('comando inválido/extra %j não chega ao transporte', async change => {
    const cb = vi.fn()
    expect(await criarLeitorSessaoConfiavelPorRequisicao().comConferenciaAutenticada({ ...comando(), ...change } as never, cb)).toEqual({ ok: false, motivo: 'comando_invalido' })
    expect(cb).not.toHaveBeenCalled(); expect(fetchMock).not.toHaveBeenCalled(); expect(auth.create).not.toHaveBeenCalled()
  })
  it('revogação fresca bloqueia callback e RPC mesmo com claims aceitos', async () => {
    auth.getUser.mockResolvedValue({ data: { user: null }, error: new AuthSessionMissingError() })
    const cb = vi.fn()
    expect(await criarLeitorSessaoConfiavelPorRequisicao().comConferenciaAutenticada(comando(), cb)).toEqual(denied)
    expect(cb).not.toHaveBeenCalled(); expect(fetchMock).not.toHaveBeenCalled()
  })
  it('503 é compartilhado com obter, sem fallback RPC', async () => {
    auth.getClaims.mockRejectedValue(Error(token))
    const reader = criarLeitorSessaoConfiavelPorRequisicao(), cb = vi.fn()
    expect(await reader.obter()).toEqual({ ok: false, status: 503, motivo: 'auth_indisponivel' })
    expect(await reader.comConferenciaAutenticada(comando(), cb)).toEqual(await reader.obter())
    expect(auth.getClaims).toHaveBeenCalledTimes(1); expect(cb).not.toHaveBeenCalled(); expect(fetchMock).not.toHaveBeenCalled()
  })
  it('expiração entre obter e callback impede envio; obter mantém seu DTO/cache original', async () => {
    const reader = criarLeitorSessaoConfiavelPorRequisicao(); const dto = await reader.obter()
    vi.mocked(Date.now).mockReturnValue((now + 60) * 1000)
    const cb = vi.fn()
    expect(await reader.comConferenciaAutenticada(comando(), cb)).toEqual(denied)
    expect(await reader.obter()).toBe(dto); expect(cb).not.toHaveBeenCalled(); expect(fetchMock).not.toHaveBeenCalled()
  })
  it('expiração dentro do callback nega executar sem RPC', async () => {
    const result = await criarLeitorSessaoConfiavelPorRequisicao().comConferenciaAutenticada(comando(), async c => {
      vi.mocked(Date.now).mockReturnValue((now + 60) * 1000); return c.executar()
    })
    expect(result).toEqual(denied); expect(fetchMock).not.toHaveBeenCalled()
  })
  it('role verificada diferente de authenticated não usa caminho novo; obter53 não é reescrito', async () => {
    auth.getClaims.mockResolvedValue({ data: { claims: { ...claims(), role: 'service_role' } }, error: null })
    const reader = criarLeitorSessaoConfiavelPorRequisicao(); expect((await reader.obter()).ok).toBe(true)
    expect(await run(reader)).toEqual(denied); expect(fetchMock).not.toHaveBeenCalled()
  })
  it.each([
    ['null', null], ['vazio', {}], ['extra raiz', { ...dados(), segredo: token }],
    ['extra volume', { ...dados(), volumes: [{ ...dados().volumes[0], segredo: token }] }],
    ['estado desconhecido', { ...dados(), item_status: 'forjado' }],
  ])('resposta SQL malformada/extra é opaca: %s', async (_nome, value) => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(value)))
    expect(await run()).toEqual({ ok: false, motivo: 'reconciliar', comandoId: id(3), etapa: 'rpc' })
  })
  it.each(['transporte', 'sql'] as const)('falha %s não projeta erro/segredo nem repete RPC', async tipo => {
    if (tipo === 'transporte') fetchMock.mockRejectedValue(Error(token))
    else fetchMock.mockResolvedValue(new Response(JSON.stringify({ code: 'PT403', message: token, details: 'refresh-fixture-secret' }), { status: 403 }))
    expect(await run()).toEqual({ ok: false, motivo: 'reconciliar', comandoId: id(3), etapa: 'rpc' }); expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it('callback com throw fecha capacidade e não loga mensagem', async () => {
    let cap: CapacidadeConferenciaLab | undefined
    expect(await criarLeitorSessaoConfiavelPorRequisicao().comConferenciaAutenticada(comando(), async c => { cap = c; throw Error(token) })).toEqual({ ok: false, motivo: 'callback_nao_confirmado' })
    expect(await cap!.executar()).toEqual({ ok: false, motivo: 'capacidade_encerrada' }); expect(fetchMock).not.toHaveBeenCalled()
  })
  it.each([false, true])('callback lança após iniciar RPC (aguardou=%s): reconciliar, sem rollback/reenvio', async aguardar => {
    let cap: CapacidadeConferenciaLab | undefined
    const result = await criarLeitorSessaoConfiavelPorRequisicao().comConferenciaAutenticada(comando(), async c => {
      cap = c; const envio = c.executar(); if (aguardar) expect((await envio).ok).toBe(true)
      throw Error(token)
    })
    expect(result).toEqual({ ok: false, motivo: 'reconciliar', comandoId: id(3), etapa: 'callback' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(await cap!.executar()).toEqual({ ok: false, motivo: 'capacidade_encerrada' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it('callback sem await não deixa envio fora do término do método', async () => {
    let resolver: ((response: Response) => void) | undefined
    fetchMock.mockImplementation(() => new Promise(resolve => { resolver = resolve }))
    let terminou = false
    const resultado = criarLeitorSessaoConfiavelPorRequisicao().comConferenciaAutenticada(comando(), async c => { void c.executar() }).then(r => { terminou = true; return r })
    await vi.waitFor(() => expect(resolver).toBeTypeOf('function'))
    expect(terminou).toBe(false); resolver!(new Response(JSON.stringify(dados())))
    expect((await resultado).ok).toBe(true)
  })
})
