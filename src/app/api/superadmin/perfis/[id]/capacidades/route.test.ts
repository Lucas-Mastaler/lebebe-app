import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET, PUT } from './route'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { salvarPermissoesFuncionais } from '@/lib/auth/permissoes/servidor'
vi.mock('@/lib/auth/api-auth', () => ({ requireAuthenticatedUser: vi.fn() }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
vi.mock('@/lib/auth/permissoes/servidor', () => ({ salvarPermissoesFuncionais: vi.fn() }))
const id = '00000000-0000-4000-8000-000000000004'
const contexto = { params: Promise.resolve({ id }) }
const request = () => new Request('http://127.0.0.1:3104/api/superadmin/perfis/' + id + '/capacidades', { method: 'PUT', body: JSON.stringify({ versaoEsperada: 0, concessoes: { 'dashboard.visualizar': true } }), headers: { 'Content-Type': 'application/json' } })
const resultados: Array<{ data: unknown; error: unknown; count?: number }> = []
const from = vi.fn(() => {
  const fim = () => Promise.resolve(resultados.shift() ?? { data: null, error: null })
  const b = { select: vi.fn(), eq: vi.fn(), order: vi.fn(), limit: fim, maybeSingle: fim, then: (resolve: (v: unknown) => unknown) => fim().then(resolve) }
  b.select.mockReturnValue(b); b.eq.mockReturnValue(b); b.order.mockReturnValue(b)
  return b
})
beforeEach(() => {
  vi.clearAllMocks(); resultados.length = 0
  for (const [k, v] of Object.entries({ NODE_ENV: 'development', VERCEL: '', LEBEBE_ENV: 'development', LEBEBE_EXPECTED_SUPABASE_REF: 'lwsahhiivxewvwlctppx', LEBEBE_PERFIS_EDITOR: 'true', LEBEBE_PERFIS_ALVO_SINTETICO: '' })) vi.stubEnv(k, v)
  vi.mocked(requireAuthenticatedUser).mockResolvedValue({ ok: true, allowedUser: { id: 'ator', role: 'superadmin', ativo: true } } as never)
  vi.mocked(createServiceClient).mockReturnValue({ from } as never)
})
afterEach(() => vi.unstubAllEnvs())
describe('Administração de capacidades isolada', () => {
  it.each([401, 403])('nega GET e PUT com autenticação %s sem consultar dados', async status => {
    vi.mocked(requireAuthenticatedUser).mockResolvedValue({ ok: false, response: new Response(null, { status }) } as never)
    expect((await GET(request(), contexto)).status).toBe(status)
    expect((await PUT(request(), contexto)).status).toBe(status)
    expect(from).not.toHaveBeenCalled()
  })
  it('exige superadmin ativo e não amplia delegação de usuários', async () => {
    await PUT(request(), contexto)
    expect(requireAuthenticatedUser).toHaveBeenCalledWith({ requireAllowedUser: true, requireActive: true, requiredRole: 'superadmin' })
    expect(salvarPermissoesFuncionais).not.toHaveBeenCalled()
  })
  it('produção e configuração desativada retornam 404 antes de Auth', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    expect((await GET(request(), contexto)).status).toBe(404)
    expect((await PUT(request(), contexto)).status).toBe(404)
    expect(requireAuthenticatedUser).not.toHaveBeenCalled()
  })
  it('perfil operacional é somente leitura mesmo com aplicação desativada', async () => {
    expect((await PUT(request(), contexto)).status).toBe(403)
    expect(from).not.toHaveBeenCalled(); expect(salvarPermissoesFuncionais).not.toHaveBeenCalled()
  })
  it('allowlist não basta: chave precisa ser de teste e sem vínculos de usuário', async () => {
    vi.stubEnv('LEBEBE_PERFIS_ALVO_SINTETICO', id)
    resultados.push({ data: { chave: 'consultora' }, error: null }, { data: null, error: null, count: 0 })
    expect((await PUT(request(), contexto)).status).toBe(403)
    expect(salvarPermissoesFuncionais).not.toHaveBeenCalled()
  })
  it('perfil sintético vinculado a usuário também é bloqueado', async () => {
    vi.stubEnv('LEBEBE_PERFIS_ALVO_SINTETICO', id)
    resultados.push({ data: { chave: 'teste_permissoes_fixture' }, error: null }, { data: null, error: null, count: 1 })
    expect((await PUT(request(), contexto)).status).toBe(403)
    expect(salvarPermissoesFuncionais).not.toHaveBeenCalled()
  })
  it('lê configuração sem PII e somente para o perfil selecionado', async () => {
    resultados.push({ data: { id }, error: null }, { data: { id: 'config', versao: 2 }, error: null }, { data: [{ permissao_chave: 'dashboard.visualizar', permitido: true }], error: null }, { data: [{ versao_resultante: 2, adicionadas: ['dashboard.visualizar'], removidas: [], criado_em: '2026-12-09T12:00:00Z', email: 'nao_expor' }], error: null }, { data: { versao: 2 }, error: null })
    const r = await GET(request(), contexto), dados = await r.json()
    expect(r.status).toBe(200); expect(r.headers.get('cache-control')).toBe('no-store')
    expect(dados.snapshot).toMatchObject({ perfilId: id, versao: 2, somenteLeitura: true, concessoes: { 'dashboard.visualizar': true } })
    expect(JSON.stringify(dados)).not.toContain('nao_expor')
  })
  it('mudança durante leitura retorna 409 em vez de snapshot misturado', async () => {
    resultados.push({ data: { id }, error: null }, { data: null, error: null }, { data: [], error: null }, { data: { versao: 1 }, error: null })
    expect((await GET(request(), contexto)).status).toBe(409)
  })
  it.each([409, 503])('encaminha resultado da RPC %s para o editor, com versão esperada', async status => {
    vi.stubEnv('LEBEBE_PERFIS_ALVO_SINTETICO', id)
    resultados.push({ data: { chave: 'teste_permissoes_fixture' }, error: null }, { data: null, error: null, count: 0 })
    vi.mocked(salvarPermissoesFuncionais).mockResolvedValue({ ok: false, status, motivo: 'conflito_versao' })
    expect((await PUT(request(), contexto)).status).toBe(status)
    expect(salvarPermissoesFuncionais).toHaveBeenCalledWith({ tipo: 'perfil', alvoId: id, versaoEsperada: 0, concessoes: { 'dashboard.visualizar': true } })
  })
})
