import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
const auth = vi.hoisted(() => ({ client: vi.fn(), getUser: vi.fn() }))
vi.mock('@supabase/ssr', () => ({ createServerClient: auth.client }))
import { middleware } from './middleware'

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'production'); vi.stubEnv('VERCEL', '1'); vi.stubEnv('VERCEL_ENV', 'production')
  vi.stubEnv('LEBEBE_ENV', 'development'); vi.stubEnv('LEBEBE_EXPECTED_SUPABASE_REF', 'lwsahhiivxewvwlctppx')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://lwsahhiivxewvwlctppx.supabase.co')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'offline-fixture')
  auth.getUser.mockResolvedValue({ data: { user: null } })
  auth.client.mockReturnValue({ auth: { getUser: auth.getUser } })
})
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks() })
describe('D-026 no middleware: apenas a entrada do laboratório', () => {
  it.each(['/procurar-datas/dev-v2', '/procurar-datas/dev-v2/'])('404 antes de Supabase em %s', async rota => {
    expect((await middleware(new NextRequest(`https://app.example.invalid${rota}`))).status).toBe(404)
    expect(auth.client).not.toHaveBeenCalled()
    expect(auth.getUser).not.toHaveBeenCalled()
  })
  it('Preview controlado preserva autenticação do laboratório', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    expect((await middleware(new NextRequest('https://app.example.invalid/procurar-datas/dev-v2'))).status).toBe(307)
    expect(auth.getUser).toHaveBeenCalledOnce()
  })
  it.each(['/procurar-datas', '/procurar-datas/performance', '/procurar-datas/dev-v2-outra'])('mantém o guard existente em %s', async rota => {
    const resposta = await middleware(new NextRequest(`https://app.example.invalid${rota}`))
    expect(resposta.status).toBe(307)
    expect(resposta.headers.get('location')).toBe('https://app.example.invalid/login')
    expect(auth.getUser).toHaveBeenCalledOnce()
  })
})
