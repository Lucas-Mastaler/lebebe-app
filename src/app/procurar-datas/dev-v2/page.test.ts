import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
const acesso = vi.hoisted(() => ({ client: vi.fn(), getUser: vi.fn(), single: vi.fn() }))
vi.mock('next/navigation', () => ({
  notFound: () => { throw Error('notFound') },
  redirect: (destino: string) => { throw Error(`redirect:${destino}`) },
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: acesso.client }))
vi.mock('./DevV2PesquisarCompatClient', () => ({ default: () => null }))
import Pagina from './page'

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development'); vi.stubEnv('LEBEBE_ENV', 'development')
  vi.stubEnv('VERCEL', undefined); vi.stubEnv('VERCEL_ENV', undefined)
  vi.stubEnv('LEBEBE_EXPECTED_SUPABASE_REF', 'lwsahhiivxewvwlctppx')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://lwsahhiivxewvwlctppx.supabase.co')
  const consulta = { select: vi.fn(), eq: vi.fn(), single: acesso.single }
  consulta.select.mockReturnValue(consulta); consulta.eq.mockReturnValue(consulta)
  acesso.client.mockResolvedValue({ auth: { getUser: acesso.getUser }, from: () => consulta })
})
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks() })
describe('laboratório Datas D-026, Frente 0', () => {
  it('bloqueia Production antes de Auth ou banco', async () => {
    vi.stubEnv('VERCEL', '1'); vi.stubEnv('VERCEL_ENV', 'production')
    await expect(Pagina()).rejects.toThrow('notFound')
    expect(acesso.client).not.toHaveBeenCalled()
  })
  it('exige sessão no DEV', async () => {
    acesso.getUser.mockResolvedValue({ data: { user: null } })
    await expect(Pagina()).rejects.toThrow('redirect:/login')
  })
  it('preserva a restrição de superadmin', async () => {
    acesso.getUser.mockResolvedValue({ data: { user: { email: 'fixture@example.invalid' } } })
    acesso.single.mockResolvedValue({ data: { role: 'user' } })
    await expect(Pagina()).rejects.toThrow('redirect:/inicio')
  })
  it.each(['dev', 'preview'])('permite superadmin em %s controlado', async ambiente => {
    if (ambiente === 'preview') { vi.stubEnv('NODE_ENV', 'production'); vi.stubEnv('VERCEL', '1'); vi.stubEnv('VERCEL_ENV', 'preview') }
    acesso.getUser.mockResolvedValue({ data: { user: { email: 'fixture@example.invalid' } } })
    acesso.single.mockResolvedValue({ data: { role: 'superadmin' } })
    expect(await Pagina()).toBeTruthy()
  })
})
