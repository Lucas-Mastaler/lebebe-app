import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { carregarContextoServidor } from '@/lib/auth/permissoes/servidor'
import type { RequireAuthenticatedUserSuccess } from '@/lib/auth/api-auth'

vi.mock('@/lib/auth/permissoes/servidor', () => ({ carregarContextoServidor: vi.fn() }))
const auth = { ok: true, user: { id: 'fixture' }, email: 'fixture@example.invalid', allowedUser: { id: 'fixture', ativo: true, role: 'user' } } as RequireAuthenticatedUserSuccess
const entradas = [
  { chave: 'pos_venda.visualizar', modulo: 'pos_venda', rota: '/pos-venda' },
  { chave: 'pos_venda_atendimento_automatico.visualizar', modulo: 'pos_venda_atendimento_automatico', rota: '/pos-venda/atendimento-automatico' },
] as const
function snapshot(modo: 'legado' | 'comparacao' | 'aplicacao', permitido: boolean) {
  return { autenticado: true, leitura: 'ok' as const, usuario: { ativo: true, superadmin: false }, perfil: { ativo: true, chave: 'fixture' },
    registradas: entradas.map(e => e.chave), perfilConcessoes: Object.fromEntries(entradas.map(e => [e.chave, permitido])), excecoes: {},
    modulos: Object.fromEntries(entradas.map(e => [e.modulo, { ativo: true, permitido: true, somenteSuperadmin: false, modo }])), versao: 'fixture' }
}
beforeEach(() => {
  vi.clearAllMocks()
  for (const [key, value] of Object.entries({ NODE_ENV: 'development', LEBEBE_ENV: 'development', LEBEBE_EXPECTED_SUPABASE_REF: 'lwsahhiivxewvwlctppx', LEBEBE_PERMISSOES_INTEGRACAO: 'true', VERCEL: '' })) vi.stubEnv(key, value)
  vi.mocked(carregarContextoServidor).mockResolvedValue(snapshot('aplicacao', true))
})
afterEach(() => vi.unstubAllEnvs())

describe.each(entradas)('mesmo adapter central para $chave', ({ chave, modulo, rota }) => {
  it.each(['production', 'test'])('fora do DEV isolado (%s) nao acrescenta leitura nem negacao', async ambiente => {
    vi.stubEnv('NODE_ENV', ambiente)
    expect(await exigirCapacidade(auth, chave, gatesConsulta(), { modulo, rota })).toBeNull()
    expect(carregarContextoServidor).not.toHaveBeenCalled()
  })
  it.each(['legado', 'comparacao'] as const)('modo %s preserva legado sem grant funcional', async modo => {
    vi.mocked(carregarContextoServidor).mockResolvedValue(snapshot(modo, false))
    expect(await exigirCapacidade(auth, chave, gatesConsulta(), { modulo, rota })).toBeNull()
  })
  it('aplicacao concede e nega sem tocar comandos pendentes', async () => {
    expect(await exigirCapacidade(auth, chave, gatesConsulta(), { modulo, rota })).toBeNull()
    vi.mocked(carregarContextoServidor).mockResolvedValue(snapshot('aplicacao', false))
    expect((await exigirCapacidade(auth, chave, gatesConsulta(), { modulo, rota }))?.status).toBe(403)
  })
  it('falha de leitura conserva status tecnico 503', async () => {
    vi.mocked(carregarContextoServidor).mockRejectedValue(new Error('falha_de_leitura_simulada'))
    expect((await exigirCapacidade(auth, chave, gatesConsulta(), { modulo, rota }))?.status).toBe(503)
  })
})
