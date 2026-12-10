import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
const acesso = vi.hoisted(() => ({ check: vi.fn(), redirect: vi.fn((destino: string) => { throw new Error(`redirect:${destino}`) }), notFound: vi.fn(() => { throw new Error('notFound') }) }))
vi.mock('next/navigation', () => ({ redirect: acesso.redirect, notFound: acesso.notFound }))
vi.mock('@/lib/auth/api-auth', () => ({ requireAuthenticatedUser: acesso.check }))
vi.mock('./PageClient', () => ({ default: () => null }))
vi.mock('@/app/design-system/DesignSystemLabClient', () => ({ default: () => null }))
vi.mock('@/app/preview-pv-batido/PageClient', () => ({ default: () => null }))
import Essenciais from './page'
import DesignSystem from '@/app/design-system/page'
import PreviewPv from '@/app/preview-pv-batido/page'

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development')
  vi.stubEnv('LEBEBE_ENV', 'development')
  vi.stubEnv('LEBEBE_EXPECTED_SUPABASE_REF', 'lwsahhiivxewvwlctppx')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://lwsahhiivxewvwlctppx.supabase.co')
  vi.stubEnv('VERCEL', undefined)
  vi.stubEnv('VERCEL_ENV', undefined)
})
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks() })
describe.each([
  { nome: 'Essenciais', pagina: Essenciais, guard: { requireAllowedUser: true, requireActive: true } },
  { nome: 'DesignSystem', pagina: DesignSystem, guard: { requireActive: true, requiredRole: 'superadmin' } },
  { nome: 'PreviewPV', pagina: PreviewPv, guard: { requireAllowedUser: true, requireActive: true } },
])('acesso ao laboratório $nome D-026', ({ pagina, guard }) => {
  it('retorna 404 em Production antes de consultar Auth mesmo com configuração DEV', async () => {
    vi.stubEnv('VERCEL', '1'); vi.stubEnv('VERCEL_ENV', 'production')
    acesso.check.mockResolvedValue({ ok: true })
    await expect(pagina()).rejects.toThrow('notFound')
    expect(acesso.check).not.toHaveBeenCalled()
  })
  it('não abre em Preview conectado ao PROD', async () => {
    vi.stubEnv('VERCEL', '1'); vi.stubEnv('VERCEL_ENV', 'preview')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://phsoawbdvhurroryfnok.supabase.co')
    await expect(pagina()).rejects.toThrow('notFound')
    expect(acesso.check).not.toHaveBeenCalled()
  })
  it('exige autenticação no DEV', async () => {
    acesso.check.mockResolvedValue({ ok: false, response: { status: 401 } })
    await expect(pagina()).rejects.toThrow('redirect:/login')
  })
  it.each([403, 500])('não libera Auth negada ou falha %i', async status => {
    acesso.check.mockResolvedValue({ ok: false, response: { status } })
    await expect(pagina()).rejects.toThrow('redirect:/acesso-negado')
  })
  it.each(['dev', 'preview'])('preserva o guard autorizado em %s', async ambiente => {
    if (ambiente === 'preview') { vi.stubEnv('NODE_ENV', 'production'); vi.stubEnv('VERCEL', '1'); vi.stubEnv('VERCEL_ENV', 'preview') }
    acesso.check.mockResolvedValue({ ok: true })
    expect(await pagina()).toBeTruthy()
    expect(acesso.check).toHaveBeenCalledWith(guard)
  })
})
