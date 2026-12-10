import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { requireSuperadminUsersAccess } from '@/lib/auth/superadmin-users-access'
import { exigirCapacidade } from '@/lib/auth/permissoes/migracao-servidor'
import { createServiceClient } from '@/lib/supabase/service'
import { enviarEmail } from '@/lib/email/resend'
import { GET as usuarios } from '@/app/api/superadmin/usuarios/route'
import { GET as perfis } from '@/app/api/superadmin/usuarios/perfis-disponiveis/route'
import { GET as unidades } from '@/app/api/superadmin/unidades/route'
import { POST as criar } from '@/app/api/superadmin/adicionar-usuario/route'
import { PATCH as status } from '@/app/api/superadmin/usuarios/[id]/status/route'
import { PUT as atribuirUnidades } from '@/app/api/superadmin/usuarios/[id]/unidades/route'
import { validarPerfilAtribuivel } from './usuarios'

vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({ headers: vi.fn() }))
vi.mock('@/lib/auth/superadmin-users-access', () => ({ requireSuperadminUsersAccess: vi.fn(), SUPERADMIN_USUARIOS_MODULE_KEY: 'superadmin_usuarios' }))
vi.mock('@/lib/auth/permissoes/migracao-servidor', () => ({ exigirCapacidade: vi.fn(), gatesConsulta: () => ({ adicional: { aplica: false } }) }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
vi.mock('@/lib/auth/auditoria-servidor', () => ({ registrarAuditoria: vi.fn() }))
vi.mock('@/lib/email/resend', () => ({ enviarEmail: vi.fn(), gerarHtmlConvite: () => '<p>fixture</p>' }))
vi.mock('@/lib/crypto/tokens', () => ({ gerarTokenConvite: () => 'fixture-local-sem-valor' }))
vi.mock('./usuarios', async importar => ({ ...await importar<typeof import('./usuarios')>(), validarPerfilAtribuivel: vi.fn() }))
const auth = () => ({ ok: true, allowedUser: { id: 'executor', role: 'user' }, user: { email: 'executor@example.invalid' }, email: 'executor@example.invalid', acessoLimitadoUsuarios: true })
const alvo = { id: 'alvo', email: 'alvo@example.invalid', role: 'user', ativo: true }
const params = { params: Promise.resolve({ id: 'alvo' }) }
const req = (body: unknown) => new Request('http://localhost/api/fixture', { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } })
const casos = [
  { chave: 'superadmin_usuarios.visualizar', executar: () => usuarios() },
  { chave: 'superadmin_usuarios.visualizar', executar: () => perfis() },
  { chave: 'superadmin_usuarios.visualizar', executar: () => unidades() },
  { chave: 'usuarios.criar', executar: () => criar(req({ email: alvo.email, role: 'superadmin', perfilId: 'perfil', unidadeIds: ['unidade'] })) },
  { chave: 'usuarios.status_alterar', executar: () => status(req({ ativo: false }), params) },
  { chave: 'usuarios.unidades_atribuir', executar: () => atribuirUnidades(req({ unidadeIds: ['unidade'] }), params) },
]
const resultados: unknown[] = [], mutacoes: { tabela: string; metodo: string; valor: unknown }[] = []
const rpc = vi.fn()
const from = vi.fn((tabela: string) => {
  const q: Record<string, unknown> = {}
  for (const metodo of ['select', 'eq', 'in', 'order', 'single', 'maybeSingle']) q[metodo] = () => q
  for (const metodo of ['insert', 'update', 'upsert', 'delete']) q[metodo] = (valor: unknown) => { mutacoes.push({ tabela, metodo, valor }); return q }
  q.then = (resolve: (valor: unknown) => unknown, reject: (erro: unknown) => unknown) => Promise.resolve(resultados.shift() ?? { data: [], error: null }).then(resolve, reject)
  return q
})
beforeEach(() => {
  vi.clearAllMocks(); resultados.length = 0; mutacoes.length = 0
  vi.mocked(requireSuperadminUsersAccess).mockResolvedValue(auth() as never)
  vi.mocked(exigirCapacidade).mockResolvedValue(null)
  vi.mocked(headers).mockResolvedValue(new Headers() as never)
  vi.mocked(createServiceClient).mockReturnValue({ from, rpc } as never)
  rpc.mockResolvedValue({ data: { ok: true }, error: null })
  vi.mocked(enviarEmail).mockResolvedValue({} as never)
  vi.mocked(validarPerfilAtribuivel).mockResolvedValue({ ok: true, perfil: { id: 'perfil', chave: 'fixture', nome: 'Fixture', ativo: true } })
})
describe.each(casos)('endpoint de Usuários $chave', ({ chave, executar }) => {
  it.each([401, 403])('preserva guard legado %i antes do gate funcional ou banco', async codigo => {
    vi.mocked(requireSuperadminUsersAccess).mockResolvedValue({ ok: false, response: NextResponse.json({ ok: false }, { status: codigo }) })
    expect((await executar()).status).toBe(codigo)
    expect(exigirCapacidade).not.toHaveBeenCalled(); expect(createServiceClient).not.toHaveBeenCalled(); expect(enviarEmail).not.toHaveBeenCalled()
  })
  it.each([403, 503])('capacidade nega %i antes de qualquer query/mutação/provedor', async codigo => {
    vi.mocked(exigirCapacidade).mockResolvedValue(NextResponse.json({ ok: false, message:'Acesso negado' }, { status: codigo }))
    expect((await executar()).status).toBe(codigo)
    expect(exigirCapacidade).toHaveBeenCalledWith(expect.objectContaining({ allowedUser: { id: 'executor', role: 'user' } }), chave, expect.any(Object), { modulo: 'superadmin_usuarios', rota: '/superadmin' })
    expect(createServiceClient).not.toHaveBeenCalled(); expect(enviarEmail).not.toHaveBeenCalled(); expect(mutacoes).toEqual([]); expect(rpc).not.toHaveBeenCalled()
  })
})
describe('positivos e restrições legadas de Usuários', () => {
  it.each([usuarios, perfis, unidades])('consulta autorizada mantém resposta de lista vazia legítima', async consultar => {
    expect((await consultar()).status).toBe(200)
    expect(mutacoes).toEqual([]); expect(enviarEmail).not.toHaveBeenCalled()
  })
  it('status autorizado mantém alvo/valor e usa RPC atômica sem DML separado', async () => {
    resultados.push({ data: alvo, error: null })
    expect((await status(req({ ativo: false }), params)).status).toBe(200)
    expect(mutacoes).toEqual([])
    expect(rpc).toHaveBeenCalledExactlyOnceWith('alterar_status_usuario_legado', { p_ator: 'executor', p_email_ator: 'executor@example.invalid', p_usuario: 'alvo', p_ativo: false, p_ip: 'unknown', p_user_agent: 'unknown' })
  })
  it.each([{ ...alvo, id: 'executor' }, { ...alvo, role: 'superadmin' }])('grant funcional não permite autoalteração ou alvo administrador (%j)', async usuario => {
    resultados.push({ data: usuario, error: null })
    expect((await status(req({ ativo: false }), params)).status).toBe(403)
    expect(mutacoes).toEqual([])
  })
  it('último superadmin continua protegido mesmo com capacidade concedida', async () => {
    vi.mocked(requireSuperadminUsersAccess).mockResolvedValue({ ...auth(), acessoLimitadoUsuarios: false } as never)
    resultados.push({ data: { ...alvo, role: 'superadmin' }, error: null }, { data: [{ id: 'alvo' }], error: null })
    expect((await status(req({ ativo: false }), params)).status).toBe(409)
    expect(mutacoes).toEqual([])
  })
  it('unidades autorizadas mantêm substituição e autoria; unidade inválida não apaga vínculos', async () => {
    resultados.push({ data: alvo, error: null }, { data: [{ id: 'unidade' }], error: null })
    expect((await atribuirUnidades(req({ unidadeIds: ['unidade'] }), params)).status).toBe(200)
    expect(rpc).toHaveBeenCalledExactlyOnceWith('substituir_unidades_usuario_legado', { p_ator: 'executor', p_usuario: 'alvo', p_unidades: ['unidade'] })
    expect(mutacoes).toEqual([])
    rpc.mockClear()
    resultados.push({ data: alvo, error: null }, { data: [], error: null })
    expect((await atribuirUnidades(req({ unidadeIds: ['invalida'] }), params)).status).toBe(422)
    expect(rpc).not.toHaveBeenCalled()
    expect(mutacoes).toEqual([])
  })
  it('criação autorizada conserva role user forçada e perfil atribuível no delegado', async () => {
    resultados.push({ data: [{ id: 'unidade' }], error: null }, { data: null, error: null }, { data: { id: 'novo' }, error: null }, { data: { id: 'novo' }, error: null })
    expect((await criar(req({ email: alvo.email, role: 'user', perfilId: 'perfil', unidadeIds: ['unidade'] }))).status).toBe(200)
    expect(validarPerfilAtribuivel).toHaveBeenCalledWith(expect.any(Object), 'perfil', true)
    expect(mutacoes.find(x => x.tabela === 'usuarios_permitidos' && x.metodo === 'insert')?.valor).toMatchObject({ role: 'user', ativo: true })
    expect(enviarEmail).toHaveBeenCalledTimes(1)
  })
  it('capacidade de criar não transforma delegado em criador de superadmin', async () => {
    expect((await casos[3].executar()).status).toBe(403)
    expect(mutacoes).toEqual([])
    expect(enviarEmail).not.toHaveBeenCalled()
  })
})
