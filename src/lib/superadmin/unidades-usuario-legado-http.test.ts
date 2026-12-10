import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { requireSuperadminUsersAccess } from '@/lib/auth/superadmin-users-access'
import { exigirCapacidadeUsuarios } from '@/lib/superadmin/permissoes-usuarios'
import { PUT } from '@/app/api/superadmin/usuarios/[id]/unidades/route'

vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
vi.mock('@/lib/auth/superadmin-users-access', () => ({ requireSuperadminUsersAccess: vi.fn() }))
vi.mock('@/lib/superadmin/permissoes-usuarios', () => ({ exigirCapacidadeUsuarios: vi.fn() }))
const ator = '00000000-0000-4000-8000-000000000001', alvo = '00000000-0000-4000-8000-000000000002'
const a = '00000000-0000-4000-8000-000000000031', b = '00000000-0000-4000-8000-000000000032'
const params = { params: Promise.resolve({ id: alvo }) }
const auth = (limitado = true) => ({ ok: true, acessoLimitadoUsuarios: limitado, allowedUser: { id: ator, role: limitado ? 'user' : 'superadmin' }, user: { id: 'auth-nao-e-ator' }, email: 'ator@example.invalid' })
const req = (body: unknown = { unidadeIds: [a, b] }) => new Request('http://localhost/api/unidades', { method: 'PUT', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } })
const rpc = vi.fn(), from = vi.fn(), single = vi.fn()
let unidadesResultado: { data: { id: string }[] | null; error: { code: string } | null }
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(requireSuperadminUsersAccess).mockResolvedValue(auth() as never)
  vi.mocked(exigirCapacidadeUsuarios).mockResolvedValue(null)
  single.mockResolvedValue({ data: { id: alvo, email: 'alvo@example.invalid', role: 'user' }, error: null })
  unidadesResultado = { data: [{ id: a }, { id: b }], error: null }
  from.mockImplementation((tabela: string) => {
    expect(['usuarios_permitidos', 'app_unidades']).toContain(tabela)
    const q = { select: vi.fn(), eq: vi.fn(), in: vi.fn(), single,
      then: (resolve: (valor: unknown) => unknown, reject: (erro: unknown) => unknown) => Promise.resolve(unidadesResultado).then(resolve, reject) }
    q.select.mockReturnValue(q); q.eq.mockReturnValue(q); q.in.mockReturnValue(q)
    return q
  })
  vi.mocked(createServiceClient).mockReturnValue({ from, rpc } as never)
  rpc.mockResolvedValue({ data: { ok: true }, error: null })
})

describe('CON-001 HTTP: unidades legadas transacionais', () => {
  it('preserva resposta, guard/gate e envia ator autenticado à única RPC, sem DML separado', async () => {
    const response = await PUT(req({ unidadeIds: [a, b], ator: 'forjado', p_ator: 'forjado', acessoLimitadoUsuarios: false }), params)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, message: 'Unidades atualizadas com sucesso' })
    expect(exigirCapacidadeUsuarios).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ allowedUser: { id: ator, role: 'user' } }), 'usuarios.unidades_atribuir')
    expect(rpc).toHaveBeenCalledExactlyOnceWith('substituir_unidades_usuario_legado', { p_ator: ator, p_usuario: alvo, p_unidades: [a, b] })
    expect(from.mock.calls.map(([tabela]) => tabela)).toEqual(['usuarios_permitidos', 'app_unidades'])
  })
  it('deduplicação do payload preserva primeira ocorrência e ordem', async () => {
    expect((await PUT(req({ unidadeIds: [b, a, b] }), params)).status).toBe(200)
    expect(rpc.mock.calls[0][1].p_unidades).toEqual([b, a])
  })
  it('array vazio é válido, pula validação de catálogo e chama RPC para limpar/auditar', async () => {
    expect((await PUT(req({ unidadeIds: [] }), params)).status).toBe(200)
    expect(from).toHaveBeenCalledExactlyOnceWith('usuarios_permitidos')
    expect(rpc.mock.calls[0][1].p_unidades).toEqual([])
  })
  it.each([401, 403])('guard legado %i impede gate funcional e serviço', async status => {
    vi.mocked(requireSuperadminUsersAccess).mockResolvedValue({ ok: false, response: NextResponse.json({ ok: false }, { status }) })
    expect((await PUT(req(), params)).status).toBe(status)
    expect(exigirCapacidadeUsuarios).not.toHaveBeenCalled(); expect(createServiceClient).not.toHaveBeenCalled()
  })
  it.each([403, 503])('gate funcional %i bloqueia antes de query ou RPC', async status => {
    vi.mocked(exigirCapacidadeUsuarios).mockResolvedValue(NextResponse.json({ ok: false, message: 'fixture negada' }, { status }))
    expect((await PUT(req(), params)).status).toBe(status)
    expect(createServiceClient).not.toHaveBeenCalled(); expect(rpc).not.toHaveBeenCalled()
  })
  it.each([null, [], {}, { unidadeIds: null }, { unidadeIds: 'id' }, { unidadeIds: [a, 1] }, { unidadeIds: [null] }])('payload inválido %j mantém 400 antes do banco', async body => {
    expect((await PUT(req(body), params)).status).toBe(400)
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it('ID vazio e JSON inválido preservam mensagens', async () => {
    const vazio = await PUT(req(), { params: Promise.resolve({ id: ' ' }) })
    expect(vazio.status).toBe(400)
    expect(await vazio.json()).toEqual({ ok: false, message: 'ID do usuário é obrigatório' })
    const json = await PUT(new Request('http://localhost', { method: 'PUT', body: '{' }), params)
    expect(json.status).toBe(400)
    expect(await json.json()).toEqual({ ok: false, message: 'Payload inválido' })
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it('alvo ausente mantém 404 antes de validar unidades', async () => {
    single.mockResolvedValue({ data: null, error: { code: 'PGRST116' } })
    const response = await PUT(req(), params)
    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ ok: false, message: 'Usuário não encontrado' })
    expect(from).toHaveBeenCalledExactlyOnceWith('usuarios_permitidos'); expect(rpc).not.toHaveBeenCalled()
  })
  it.each(['proprio', 'superadmin'])('delegado não altera %s, mesmo com unidades inválidas', async caso => {
    single.mockResolvedValue({ data: { id: caso === 'proprio' ? ator : alvo, role: caso === 'superadmin' ? 'superadmin' : 'user' }, error: null })
    expect((await PUT(req({ unidadeIds: ['invalida'] }), params)).status).toBe(403)
    expect(from).toHaveBeenCalledExactlyOnceWith('usuarios_permitidos'); expect(rpc).not.toHaveBeenCalled()
  })
  it('superadmin conserva alteração própria', async () => {
    vi.mocked(requireSuperadminUsersAccess).mockResolvedValue(auth(false) as never)
    single.mockResolvedValue({ data: { id: ator, role: 'superadmin' }, error: null })
    expect((await PUT(req(), { params: Promise.resolve({ id: ator }) })).status).toBe(200)
  })
  it('unidade ausente/inativa mantém 422 e não inicia substituição', async () => {
    unidadesResultado = { data: [{ id: a }], error: null }
    const response = await PUT(req(), params)
    expect(response.status).toBe(422)
    expect(await response.json()).toEqual({ ok: false, message: 'Uma ou mais unidades são inválidas ou inativas' })
    expect(rpc).not.toHaveBeenCalled()
  })
  it('erro técnico do catálogo mantém 500 antes de qualquer RPC', async () => {
    unidadesResultado = { data: null, error: { code: 'XX000' } }
    const response = await PUT(req(), params)
    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ ok: false, message: 'Erro ao processar requisição' })
    expect(rpc).not.toHaveBeenCalled()
  })
  it.each([
    ['unidades_usuario_nao_encontrado', 'P0002', 404, 'Usuário não encontrado'],
    ['unidades_usuario_acesso_negado', '42501', 403, 'Acesso negado'],
    ['unidades_usuario_invalidas', 'P0001', 422, 'Uma ou mais unidades são inválidas ou inativas'],
    ['insert_indisponivel', 'P0098', 500, 'Erro ao processar requisição'],
    ['audit_indisponivel', 'P0099', 500, 'Erro ao processar requisição'],
    ['function unavailable', 'PGRST202', 500, 'Erro ao processar requisição'],
  ])('falha SQL %s preserva erro e não tenta gravação separada/retry', async (message, code, status, texto) => {
    rpc.mockResolvedValue({ data: null, error: { message, code } })
    const response = await PUT(req(), params)
    expect(response.status).toBe(status)
    expect(await response.json()).toEqual({ ok: false, message: texto })
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(from.mock.calls.map(([tabela]) => tabela)).toEqual(['usuarios_permitidos', 'app_unidades'])
  })
  it.each([null, {}, [], { ok: false }])('resposta da transação não confirmada %j não vira sucesso', async data => {
    rpc.mockResolvedValue({ data, error: null })
    expect((await PUT(req(), params)).status).toBe(500)
    expect(rpc).toHaveBeenCalledTimes(1)
  })
})
