import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthApiError, AuthInvalidJwtError, AuthRetryableFetchError, AuthSessionMissingError } from '@supabase/supabase-js'
import { criarLeitorSessaoConfiavelPorRequisicao } from './sessao-confiavel'

const mocks = vi.hoisted(() => ({ create: vi.fn(), getSession: vi.fn(), getClaims: vi.fn(), getUser: vi.fn(), from: vi.fn(), rpc: vi.fn(), refreshSession: vi.fn(), setSession: vi.fn(), signOut: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.create }))
const uid = '00000000-0000-4000-8000-000000000001'
const sid = '00000000-0000-4000-8000-000000000002'
const other = '00000000-0000-4000-8000-000000000003'
const token = 'fixture-token-only-in-memory'
const now = 1_800_000_000
const invalid = { ok: false, status: 401, motivo: 'sessao_invalida' }
const unavailable = { ok: false, status: 503, motivo: 'auth_indisponivel' }
const claims = () => ({ sub: uid, session_id: sid, exp: now + 60, email: 'claims-stale@example.invalid', user_metadata: { role: 'superadmin' } })
const user = () => ({ id: uid, email: 'FRESH@example.invalid', user_metadata: { role: 'superadmin' }, app_metadata: { ignored: true } })
const obter = () => criarLeitorSessaoConfiavelPorRequisicao().obter()

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(Date, 'now').mockReturnValue(now * 1000)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  mocks.create.mockResolvedValue({ auth: mocks, from: mocks.from, rpc: mocks.rpc })
  mocks.getSession.mockResolvedValue({ data: { session: { access_token: token, refresh_token: 'refresh-fixture-secret', user: { id: other, email: 'forged@example.invalid' } } }, error: null })
  mocks.getClaims.mockResolvedValue({ data: { claims: claims(), header: { alg: 'ES256' }, signature: new Uint8Array() }, error: null })
  mocks.getUser.mockResolvedValue({ data: { user: user() }, error: null })
})
afterEach(() => {
  expect(mocks.from).not.toHaveBeenCalled()
  expect(mocks.rpc).not.toHaveBeenCalled()
  expect(mocks.refreshSession).not.toHaveBeenCalled()
  expect(mocks.setSession).not.toHaveBeenCalled()
  expect(mocks.signOut).not.toHaveBeenCalled()
  for (const log of [console.error, console.log, console.warn]) expect(log).not.toHaveBeenCalled()
  vi.restoreAllMocks()
})

describe('adapter futuro de sessão: SDK mockado, sem HTTP/Auth reais ou consumidor', () => {
  it('projeta só UUID/email fresco/sessionId e usa mesmo JWT sem opções que relaxem exp', async () => {
    const result = await obter()
    expect(result).toEqual({ ok: true, authUserId: uid, email: 'fresh@example.invalid', sessionId: sid })
    expect(Object.isFrozen(result)).toBe(true)
    expect(mocks.getSession).toHaveBeenCalledExactlyOnceWith()
    expect(mocks.getClaims).toHaveBeenCalledExactlyOnceWith(token)
    expect(mocks.getUser).toHaveBeenCalledExactlyOnceWith(token)
    expect(mocks.getUser.mock.invocationCallOrder[0]).toBeGreaterThan(mocks.getClaims.mock.invocationCallOrder[0])
    for (const secret of [token, 'refresh-fixture-secret', 'claims-stale', 'forged', 'metadata', 'signature']) expect(JSON.stringify(result)).not.toContain(secret)
  })
  it('não lê getSession.user ou metadata nem exige email_confirmed_at', async () => {
    const session = { access_token: token }
    Object.defineProperty(session, 'user', { get: () => { throw Error('session.user não é confiável') } })
    mocks.getSession.mockResolvedValue({ data: { session }, error: null })
    const fresh = user()
    Object.defineProperty(fresh, 'email_confirmed_at', { get: () => { throw Error('nova regra proibida') } })
    Object.defineProperty(fresh, 'user_metadata', { get: () => { throw Error('metadata não é autorização') } })
    mocks.getUser.mockResolvedValue({ data: { user: fresh }, error: null })
    expect((await obter()).ok).toBe(true)
  })
  it.each([null, {}, { access_token: null }, { access_token: 1 }, { access_token: '' }, { access_token: '  ' }])('sessão/token ausente ou inválido %j nega sem validar claims/user', async session => {
    mocks.getSession.mockResolvedValue({ data: { session }, error: null })
    expect(await obter()).toEqual(invalid)
    expect(mocks.getClaims).not.toHaveBeenCalled(); expect(mocks.getUser).not.toHaveBeenCalled()
  })
  it.each(['getSession', 'getClaims', 'getUser'] as const)('AuthSessionMissingError real em %s mapeia400→401', async stage => {
    mocks[stage].mockResolvedValue({ data: null, error: new AuthSessionMissingError() })
    expect(await obter()).toEqual(invalid)
  })
  it.each([400, 401, 403])('getUser fresco HTTP%s nega mesmo com claims válidos (inclui logout)', async status => {
    mocks.getUser.mockResolvedValue({ data: { user: user() }, error: new AuthApiError('fixture-secret-not-logged', status, 'session_not_found') })
    expect(await obter()).toEqual(invalid)
  })
  it('AuthInvalidJwtError real impede getUser e não usa session.user como fallback', async () => {
    mocks.getClaims.mockResolvedValue({ data: null, error: new AuthInvalidJwtError('fixture-secret-not-logged') })
    expect(await obter()).toEqual(invalid); expect(mocks.getUser).not.toHaveBeenCalled()
  })
  it.each([0, 429, 500, 503, 504])('erro SDK disponibilidade HTTP%s falha503 mesmo com user/data allow', async status => {
    mocks.getUser.mockResolvedValue({ data: { user: user() }, error: new AuthRetryableFetchError('fixture-secret-not-logged', status) })
    expect(await obter()).toEqual(unavailable)
  })
  it.each(['getSession', 'getClaims', 'getUser'] as const)('throw opaco em %s vira503 sem texto/rawerror', async stage => {
    mocks[stage].mockRejectedValue(new Error(token))
    expect(await obter()).toEqual(unavailable)
  })
  it('Error comum de expiração do SDK é503: não classifica texto nem habilita allowExpired', async () => {
    mocks.getClaims.mockRejectedValue(new Error('JWT has expired'))
    expect(await obter()).toEqual(unavailable)
    expect(mocks.getClaims).toHaveBeenCalledExactlyOnceWith(token); expect(mocks.getUser).not.toHaveBeenCalled()
  })
  it('falha no cliente SSR é503 sem fallback ou efeito', async () => {
    mocks.create.mockRejectedValue(new Error(token))
    expect(await obter()).toEqual(unavailable)
  })
  it.each([null, undefined, [], 'claims'])('envelope claims malformado %j é503', async value => {
    mocks.getClaims.mockResolvedValue({ data: value && { claims: value }, error: null })
    expect(await obter()).toEqual(unavailable)
    expect(mocks.getUser).not.toHaveBeenCalled()
  })
  it.each([
    { sub: null }, { sub: 'forjado' }, { sub: '00000000000040008000000000000001' },
    { session_id: undefined }, { session_id: 'forjado' },
    { exp: null }, { exp: '9999999999' }, { exp: Infinity }, { exp: NaN }, { exp: now }, { exp: now - 1 },
  ])('claims retornados inválidos %j são401', async change => {
    mocks.getClaims.mockResolvedValue({ data: { claims: { ...claims(), ...change } }, error: null })
    expect(await obter()).toEqual(invalid); expect(mocks.getUser).not.toHaveBeenCalled()
  })
  it('objeto claims vazio devolvido pelo SDK é inválido401 (não um envelope ausente)', async () => {
    mocks.getClaims.mockResolvedValue({ data: { claims: {} }, error: null })
    expect(await obter()).toEqual(invalid); expect(mocks.getUser).not.toHaveBeenCalled()
  })
  it('resposta fresca incoerente sem envelope user é503', async () => {
    mocks.getUser.mockResolvedValue({ data: null, error: null })
    expect(await obter()).toEqual(unavailable)
  })
  it.each([null, { id: uid }, { id: uid, email: '' }])('usuário/email fresco ausente %j é401', async value => {
    mocks.getUser.mockResolvedValue({ data: { user: value }, error: null })
    expect(await obter()).toEqual(invalid)
  })
  it.each([other, 'forjado'])('ID fresco incoerente %s vs sub é503, nunca concede', async id => {
    mocks.getUser.mockResolvedValue({ data: { user: { ...user(), id } }, error: null })
    expect(await obter()).toEqual(unavailable)
  })
  it('revogação entre claims e leitura fresca é401', async () => {
    mocks.getClaims.mockImplementation(async () => {
      mocks.getUser.mockResolvedValue({ data: { user: null }, error: new AuthSessionMissingError() })
      return { data: { claims: claims() }, error: null }
    })
    expect(await obter()).toEqual(invalid)
  })
  it('troca de token na origem durante await não altera JWT capturado', async () => {
    const session = { access_token: token }
    mocks.getSession.mockResolvedValue({ data: { session }, error: null })
    mocks.getClaims.mockImplementation(async () => { session.access_token = 'outro-token'; return { data: { claims: claims() }, error: null } })
    expect((await obter()).ok).toBe(true)
    expect(mocks.getUser).toHaveBeenCalledExactlyOnceWith(token)
  })
  it('expira durante getUser: nega mesmo que a requisição fresca tenha aceitado o JWT antes', async () => {
    mocks.getUser.mockImplementation(async () => { vi.mocked(Date.now).mockReturnValue((now + 61) * 1000); return { data: { user: user() }, error: null } })
    expect(await obter()).toEqual(invalid)
  })
  it('lazy e concorrência no mesmo pedido compartilham uma leitura/promise, sem cache global', async () => {
    const reader = criarLeitorSessaoConfiavelPorRequisicao()
    expect(mocks.create).not.toHaveBeenCalled()
    const a = reader.obter(), b = reader.obter()
    expect(a).toBe(b)
    expect(await a).toBe(await b)
    expect(mocks.getUser).toHaveBeenCalledTimes(1)
    await criarLeitorSessaoConfiavelPorRequisicao().obter()
    expect(mocks.getUser).toHaveBeenCalledTimes(2)
  })
  it('instâncias concorrentes mantêm JWT e identidade separados', async () => {
    const makeAuth = (jwt: string, sub: string, sessionId: string) => ({
      getSession: vi.fn().mockResolvedValue({ data: { session: { access_token: jwt } }, error: null }),
      getClaims: vi.fn().mockResolvedValue({ data: { claims: { sub, session_id: sessionId, exp: now + 60 } }, error: null }),
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: sub, email: 'fresh@example.invalid' } }, error: null }),
    })
    const a = makeAuth(token, uid, sid), b = makeAuth('other-fixture-token', other, uid)
    mocks.create.mockResolvedValueOnce({ auth: a }).mockResolvedValueOnce({ auth: b })
    const [ra, rb] = await Promise.all([obter(), obter()])
    expect(ra).toMatchObject({ ok: true, authUserId: uid, sessionId: sid })
    expect(rb).toMatchObject({ ok: true, authUserId: other, sessionId: uid })
    expect(a.getUser).toHaveBeenCalledExactlyOnceWith(token)
    expect(b.getUser).toHaveBeenCalledExactlyOnceWith('other-fixture-token')
  })
  it('nova requisição revalida revogação; erro503 também só é deduplicado dentro da instância', async () => {
    expect((await obter()).ok).toBe(true)
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: new AuthSessionMissingError() })
    expect(await obter()).toEqual(invalid)
    mocks.getClaims.mockRejectedValue(new Error(token))
    const reader = criarLeitorSessaoConfiavelPorRequisicao()
    expect(await reader.obter()).toEqual(unavailable); expect(await reader.obter()).toEqual(unavailable)
    expect(mocks.getClaims).toHaveBeenCalledTimes(3)
  })
})
