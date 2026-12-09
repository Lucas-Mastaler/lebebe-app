import { beforeEach, describe, expect, it, vi } from 'vitest'
import { checkModuleAccess, requireModuleAccess, diagnosticoModuleAccess, checkModuleAndWindowAccess } from './module-access'
import { requireAuthenticatedUser } from './api-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { checkAccessWindowForUser } from './access-window'

vi.mock('./api-auth', () => ({ requireAuthenticatedUser: vi.fn() }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
vi.mock('./access-window', () => ({ checkAccessWindowForUser: vi.fn() }))
const from = vi.fn()
const auth = { ok: true, user: { id: 'auth' }, email: 'fixture@example.invalid', allowedUser: { id: 'operacional', email: 'fixture@example.invalid', ativo: true, role: 'user' } }
let override: { data: { permitido: boolean } | null; error: { code: string } | null }
let perfilAtivo = true
let perfilPermite = true
beforeEach(() => {
  vi.clearAllMocks()
  override = { data: null, error: null }; perfilAtivo = true; perfilPermite = true
  vi.mocked(requireAuthenticatedUser).mockResolvedValue(auth as never)
  vi.mocked(createServiceClient).mockReturnValue({ from } as never)
  from.mockImplementation((tabela: string) => {
    const resultado = () => tabela === 'app_modulos' ? { data: { id: 'modulo', ativo: true, publico: false, somente_superadmin: false } }
      : tabela === 'app_permissoes_usuario' ? override
      : tabela === 'app_usuarios_perfis' ? { data: { perfil_id: 'perfil', app_perfis_acesso: { id: 'perfil', chave: 'gestao', nome: 'Gestão sintética', ativo: perfilAtivo } } }
      : { data: { permitido: perfilPermite }, error: null }
    const query = { select: vi.fn(), eq: vi.fn(), single: vi.fn(async () => resultado()), maybeSingle: vi.fn(async () => resultado()) }
    query.select.mockReturnValue(query); query.eq.mockReturnValue(query)
    return query
  })
})

describe('AUT-004: erro de exceção não concede por perfil', () => {
  it('erro mesmo com data allow bloqueia e não consulta concessão do perfil', async () => {
    override = { data: { permitido: true }, error: { code: 'XX000' } }
    expect(await checkModuleAccess('dashboard')).toEqual({ ok: false, reason: 'error' })
    expect(from).not.toHaveBeenCalledWith('app_permissoes_perfil')
    const resposta = await requireModuleAccess('dashboard')
    expect(resposta.ok).toBe(false)
    if (!resposta.ok) expect(resposta.response.status).toBe(500)
  })
  it('diagnóstico também nega em erro', async () => {
    override.error = { code: 'XX000' }
    expect(await diagnosticoModuleAccess('operacional', 'user', 'dashboard')).toMatchObject({ permitido: false, origem: null, motivo: 'Erro ao consultar exceção individual' })
  })
  it.each([true, false])('override explícito %s prevalece sobre perfil oposto', async permitido => {
    override.data = { permitido }; perfilPermite = !permitido
    expect((await checkModuleAccess('dashboard')).ok).toBe(permitido)
    expect(from).not.toHaveBeenCalledWith('app_permissoes_perfil')
  })
  it.each([true, false])('ausência de override conserva decisão de perfil %s', async permitido => {
    perfilPermite = permitido
    expect((await checkModuleAccess('dashboard')).ok).toBe(permitido)
  })
  it('perfil inativo nega', async () => {
    perfilAtivo = false
    expect((await checkModuleAccess('dashboard')).ok).toBe(false)
  })
  it('superadmin conserva bypass sem queries de módulo', async () => {
    vi.mocked(requireAuthenticatedUser).mockResolvedValue({ ...auth, allowedUser: { ...auth.allowedUser, role: 'superadmin' } } as never)
    expect((await checkModuleAccess('dashboard')).ok).toBe(true)
    expect(from).not.toHaveBeenCalled()
  })
  it('wrapper conserva horário e nega antes dele quando módulo falha', async () => {
    vi.mocked(checkAccessWindowForUser).mockResolvedValue({ ok: false } as never)
    expect(await checkModuleAndWindowAccess('dashboard')).toMatchObject({ redirectTo: '/fora-do-horario' })
    vi.mocked(checkAccessWindowForUser).mockClear()
    override.error = { code: 'XX000' }
    expect(await checkModuleAndWindowAccess('dashboard')).toMatchObject({ redirectTo: '/acesso-negado' })
    expect(checkAccessWindowForUser).not.toHaveBeenCalled()
  })
})
