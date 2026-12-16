import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'preview.vercel.app' }) }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('notFound') }, redirect: (path: string) => { throw new Error(`redirect:${path}`) } }))
vi.mock('@/lib/auth/permissoes/editor-ambiente', () => ({ demonstracaoHabilitada: () => true }))
const auth = vi.hoisted(() => vi.fn())
vi.mock('@/lib/auth/api-auth', () => ({ requireAuthenticatedUser: auth }))
vi.mock('@/app/demonstracao-perfis/PageClient', () => ({ default: () => null }))
import Page from '@/app/demonstracao-perfis/page'

afterEach(() => { vi.unstubAllEnvs(); auth.mockReset() })
describe('sessão para demonstração no Preview', () => {
  it('recusa usuário anônimo e usuário inativo', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    auth.mockResolvedValueOnce({ ok: false, response: { status: 401 } })
    await expect(Page()).rejects.toThrow('redirect:/login/homologacao')
    auth.mockResolvedValueOnce({ ok: false, response: { status: 403 } })
    await expect(Page()).rejects.toThrow('redirect:/acesso-negado')
    expect(auth).toHaveBeenCalledWith({ requireActive: true })
  })
  it('renderiza para sessão ativa', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    auth.mockResolvedValueOnce({ ok: true })
    expect(await Page()).toBeTruthy()
  })
})
