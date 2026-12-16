import { beforeEach, describe, expect, it, vi } from 'vitest'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import { checkModuleAccess } from '@/lib/auth/module-access'
import { listarAlvosAmpliacoesParaUI } from '@/lib/superadmin/ampliacoes-horario-escopo'
import Page from './page'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/auth/api-auth', () => ({ requireAuthenticatedUser: vi.fn() }))
vi.mock('@/lib/auth/module-access', () => ({ checkModuleAccess: vi.fn() }))
vi.mock('@/lib/auth/permissoes/editor-ambiente', () => ({ editorDevHabilitado: () => false }))
vi.mock('@/lib/superadmin/ampliacoes-horario-escopo', () => ({ listarAlvosAmpliacoesParaUI: vi.fn() }))
vi.mock('./PageClient', () => ({ default: () => null }))
vi.mock('next/navigation', () => ({ redirect: (path: string) => { throw Error('redirect:' + path) } }))
const alvo = '00000000-0000-4000-8000-000000000002'
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(requireAuthenticatedUser).mockResolvedValue({ ok: true, allowedUser: { role: 'superadmin', ativo: true } } as never)
  vi.mocked(checkModuleAccess).mockResolvedValue({ ok: true } as never)
  vi.mocked(listarAlvosAmpliacoesParaUI).mockResolvedValue([alvo])
})
describe('D026 página SSR, Auth e manifesto explicitamente simulados', () => {
  it('SA projeta IDs internos pela função servidor e mantém props legadas', async () => {
    const page = await Page({ searchParams: Promise.resolve({ tab: 'usuarios' }) })
    expect(requireAuthenticatedUser).toHaveBeenCalledExactlyOnceWith({ requireAllowedUser: true, requireActive: true })
    expect(listarAlvosAmpliacoesParaUI).toHaveBeenCalledTimes(1)
    expect(page.props).toMatchObject({ initialTab: 'usuarios', acessoTotal: true, editorCapacidadesDev: false, alvosAmpliacoes: [alvo] })
  })
  it('SA sem escopo elegível mantém UI de horários indisponível', async () => {
    vi.mocked(listarAlvosAmpliacoesParaUI).mockResolvedValue([])
    const page = await Page({ searchParams: Promise.resolve({ tab: 'usuarios' }) })
    expect(page.props.alvosAmpliacoes).toEqual([])
  })
  it('delegado conserva guard legado e nunca lê manifesto', async () => {
    vi.mocked(requireAuthenticatedUser).mockResolvedValue({ ok: true, allowedUser: { role: 'user', ativo: true } } as never)
    const page = await Page({ searchParams: Promise.resolve({ tab: 'usuarios' }) })
    expect(checkModuleAccess).toHaveBeenCalledWith('superadmin_usuarios')
    expect(page.props.alvosAmpliacoes).toEqual([])
    expect(listarAlvosAmpliacoesParaUI).not.toHaveBeenCalled()
  })
  it('Auth negado preserva redirect sem manifesto', async () => {
    vi.mocked(requireAuthenticatedUser).mockResolvedValue({ ok: false } as never)
    await expect(Page({ searchParams: Promise.resolve({ tab: 'usuarios' }) })).rejects.toThrow('redirect:/login')
    expect(listarAlvosAmpliacoesParaUI).not.toHaveBeenCalled()
  })
  it.each(['tab_invalida', 'delegado_perfis', 'modulo_negado'])('redirect legado antes do manifesto: %s', async caso => {
    if (caso !== 'tab_invalida') vi.mocked(requireAuthenticatedUser).mockResolvedValue({ ok: true, allowedUser: { role: 'user', ativo: true } } as never)
    if (caso === 'modulo_negado') vi.mocked(checkModuleAccess).mockResolvedValue({ ok: false } as never)
    await expect(Page({ searchParams: Promise.resolve({ tab: caso === 'tab_invalida' ? 'outro' : caso === 'delegado_perfis' ? 'perfis' : 'usuarios' }) })).rejects.toThrow('redirect:')
    expect(listarAlvosAmpliacoesParaUI).not.toHaveBeenCalled()
  })
})
