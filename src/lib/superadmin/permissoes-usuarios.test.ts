import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { carregarContextoServidor } from '@/lib/auth/permissoes/servidor'
import type { SuperadminUsersAccessSuccess } from '@/lib/auth/superadmin-users-access'
import { exigirCapacidadeUsuarios, type CapacidadeUsuarios } from './permissoes-usuarios'

vi.mock('@/lib/auth/permissoes/servidor', () => ({ carregarContextoServidor: vi.fn() }))
const auth = { ok: true, allowedUser: { id: 'fixture-local' } } as SuperadminUsersAccessSuccess
const chaves: CapacidadeUsuarios[] = ['superadmin_usuarios.visualizar', 'usuarios.criar', 'usuarios.perfil_atribuir', 'usuarios.status_alterar', 'usuarios.unidades_atribuir']
const contexto = () => ({ autenticado: true, leitura: 'ok' as const, usuario: { ativo: true, superadmin: false }, perfil: { ativo: true, chave: 'gestao' },
  registradas: chaves, perfilConcessoes: Object.fromEntries(chaves.map(chave => [chave, true])), excecoes: {},
  modulos: { superadmin_usuarios: { ativo: true, permitido: true, somenteSuperadmin: false, modo: 'aplicacao' as const } }, versao: 'fixture' })
beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('NODE_ENV', 'development'); vi.stubEnv('VERCEL', '')
  vi.stubEnv('LEBEBE_ENV', 'development'); vi.stubEnv('LEBEBE_EXPECTED_SUPABASE_REF', 'lwsahhiivxewvwlctppx'); vi.stubEnv('LEBEBE_PERMISSOES_INTEGRACAO', 'true')
  vi.mocked(carregarContextoServidor).mockResolvedValue(contexto())
})
afterEach(() => vi.unstubAllEnvs())
describe('Usuários reutiliza o resolvedor único', () => {
  it.each(chaves)('permite %s no contexto isolado autorizado, com identidade já confirmada', async chave => {
    expect(await exigirCapacidadeUsuarios(auth, chave)).toBeNull()
    expect(carregarContextoServidor).toHaveBeenCalledExactlyOnceWith(auth)
  })
  it('deny individual e dependência de consulta continuam valendo para a ação', async () => {
    vi.mocked(carregarContextoServidor).mockResolvedValueOnce({ ...contexto(), excecoes: { 'usuarios.criar': false } })
    expect((await exigirCapacidadeUsuarios(auth, 'usuarios.criar'))?.status).toBe(403)
    const semConsulta = contexto(); semConsulta.perfilConcessoes['superadmin_usuarios.visualizar'] = false
    vi.mocked(carregarContextoServidor).mockResolvedValueOnce(semConsulta)
    expect((await exigirCapacidadeUsuarios(auth, 'usuarios.criar'))?.status).toBe(403)
  })
  it('falha de leitura bloqueia com 503, sem fallback permissivo', async () => {
    vi.mocked(carregarContextoServidor).mockRejectedValue(Error('fixture_indisponivel'))
    expect((await exigirCapacidadeUsuarios(auth, 'usuarios.unidades_atribuir'))?.status).toBe(503)
  })
  it.each(['production', 'test'])('fora do isolamento (%s) retorna ao legado sem carregar contexto funcional', async ambiente => {
    vi.stubEnv('NODE_ENV', ambiente)
    expect(await exigirCapacidadeUsuarios(auth, 'usuarios.criar')).toBeNull()
    expect(carregarContextoServidor).not.toHaveBeenCalled()
  })
})
