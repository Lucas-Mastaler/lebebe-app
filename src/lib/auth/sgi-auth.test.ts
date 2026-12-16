import { beforeEach, expect, it, vi } from 'vitest'
import { validateComercialUser } from './sgi-auth'
const mocks = vi.hoisted(() => ({ user: vi.fn(), from: vi.fn(), select: vi.fn(), eq: vi.fn(), single: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: mocks.user }, from: mocks.from }) }))
beforeEach(() => {
  vi.clearAllMocks(); mocks.from.mockReturnValue({ select: mocks.select }); mocks.select.mockReturnValue({ eq: mocks.eq }); mocks.eq.mockReturnValue({ single: mocks.single })
  mocks.user.mockResolvedValue({ data: { user: { id: 'auth', email: 'SINTETICO@example.invalid' } } })
  mocks.single.mockResolvedValue({ data: { id: 'permitido', role: 'user', ativo: true }, error: null })
})
it('transporta somente a identidade confirmada sem repetir Auth ou consulta de usuário', async () => {
  expect(await validateComercialUser()).toMatchObject({ authorized: true, userId: 'auth', autenticacao: {
    ok: true, email: 'sintetico@example.invalid', allowedUser: { id: 'permitido', email: 'sintetico@example.invalid', role: 'user', ativo: true },
  } })
  expect(mocks.user).toHaveBeenCalledTimes(1); expect(mocks.from).toHaveBeenCalledTimes(1)
  expect(mocks.select).toHaveBeenCalledWith('id, role, ativo')
})
it('mantém negação de usuário inativo', async () => {
  mocks.single.mockResolvedValue({ data: { ativo: false } })
  expect(await validateComercialUser()).toEqual({ authorized: false })
})
it('mantém negação quando a leitura de usuário falha', async () => {
  mocks.single.mockResolvedValue({ data: null, error: { code: 'XX001' } })
  expect(await validateComercialUser()).toEqual({ authorized: false })
})
it('identidade ausente não consulta dados operacionais', async () => {
  mocks.user.mockResolvedValue({ data: { user: null } })
  expect(await validateComercialUser()).toEqual({ authorized: false })
  expect(mocks.from).not.toHaveBeenCalled()
})
