import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { validateMaticUser } from './matic-auth'

const mocks = vi.hoisted(() => ({ createSSR: vi.fn(), getUser: vi.fn(), createService: vi.fn(), rpc: vi.fn(), from: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.createSSR }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.createService }))
vi.mock('./matic-emails', () => ({ isMaticEmail: (value: string) => value === 'fixture-matic@example.invalid' }))
const email = 'fixture-matic@example.invalid'
const unavailable = { authorized: false, status: 503, message: 'Não foi possível confirmar o acesso. Tente novamente.' }

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  mocks.getUser.mockResolvedValue({ data: { user: { id: 'auth-fixture', email: email.toUpperCase() } }, error: null })
  mocks.createSSR.mockResolvedValue({ auth: { getUser: mocks.getUser }, from: mocks.from })
  mocks.createService.mockReturnValue({ rpc: mocks.rpc, from: mocks.from })
  mocks.rpc.mockResolvedValue({ data: true, error: null })
})
afterEach(() => vi.restoreAllMocks())

describe('AUT-002: atividade operacional sobre Auth fresco e whitelist legada', () => {
  it.each(['ativo', 'sem registro operacional'])('%s: boolean true preserva contrato de sucesso', async () => {
    expect(await validateMaticUser()).toEqual({ authorized: true, userId: 'auth-fixture', email })
    expect(mocks.getUser).toHaveBeenCalledExactlyOnceWith()
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('verificar_usuario_matic_nao_desativado', { p_email: email })
    expect(mocks.from).not.toHaveBeenCalled()
  })
  it('false explícito bloqueia sem exigir perfil/grant e sem devolver identidade', async () => {
    mocks.rpc.mockResolvedValue({ data: false, error: null })
    expect(await validateMaticUser()).toEqual({ authorized: false, status: 403 })
    expect(mocks.from).not.toHaveBeenCalled()
  })
  it.each([null, undefined, '', 'true', 'false', 0, 1, [], {}, { permitido: true }])('resposta não booleana %j falha fechado503', async data => {
    mocks.rpc.mockResolvedValue({ data, error: null })
    expect(await validateMaticUser()).toEqual(unavailable)
  })
  it.each([true, false, null])('erro RPC prevalece sobre data %j e log não contém payload', async data => {
    mocks.rpc.mockResolvedValue({ data, error: { message: `sensitive-fixture-marker ${email}`, details: 'https://fixture.invalid/private', code: 'XX000' } })
    expect(await validateMaticUser()).toEqual(unavailable)
    const log = JSON.stringify(vi.mocked(console.error).mock.calls)
    expect(log).toContain('consulta_erro')
    for (const value of ['sensitive-fixture-marker', email, 'https://fixture.invalid', 'XX000']) expect(log).not.toContain(value)
  })
  it('exceção no transporte falha fechado503 sem raw error', async () => {
    mocks.rpc.mockRejectedValue(new Error('sensitive-fixture-marker'))
    expect(await validateMaticUser()).toEqual(unavailable)
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('sensitive-fixture-marker')
  })
  it('falha ao construir cliente serviço não permite fallback legado', async () => {
    mocks.createService.mockImplementation(() => { throw Error('sensitive-fixture-marker') })
    expect(await validateMaticUser()).toEqual(unavailable)
    expect(mocks.rpc).not.toHaveBeenCalled()
  })
  it.each([null, { id: 'auth-sem-email' }, { id: 'auth-vazio', email: '' }])('sem Auth/email %j conserva negação sem serviço', async user => {
    mocks.getUser.mockResolvedValue({ data: { user }, error: null })
    expect(await validateMaticUser()).toEqual({ authorized: false })
    expect(mocks.createService).not.toHaveBeenCalled()
  })
  it('fora da whitelist não consulta banco de atividade', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'auth-fixture', email: 'outro@example.invalid' } }, error: null })
    expect(await validateMaticUser()).toEqual({ authorized: false })
    expect(mocks.createService).not.toHaveBeenCalled()
  })
  it('body/header/metadata forjados não fornecem email/ator da RPC', async () => {
    await Reflect.apply(validateMaticUser, null, [{ email: 'forjado@example.invalid', userId: 'forjado', ativo: true, user_metadata: { email: 'forjado@example.invalid' }, headers: { email: 'forjado@example.invalid' } }])
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('verificar_usuario_matic_nao_desativado', { p_email: email })
  })
  it('cada chamada revalida atividade e usa identidade atual de getUser, sem cache global', async () => {
    expect((await validateMaticUser()).authorized).toBe(true)
    mocks.rpc.mockResolvedValue({ data: false, error: null })
    expect((await validateMaticUser()).authorized).toBe(false)
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'outro', email: 'outro@example.invalid' } }, error: null })
    expect((await validateMaticUser()).authorized).toBe(false)
    expect(mocks.getUser).toHaveBeenCalledTimes(3)
    expect(mocks.rpc).toHaveBeenCalledTimes(2)
  })
})
