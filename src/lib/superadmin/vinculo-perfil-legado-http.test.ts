import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { requireSuperadminUsersAccess } from '@/lib/auth/superadmin-users-access'
import { exigirCapacidadeUsuarios } from '@/lib/superadmin/permissoes-usuarios'
import { validarPerfilAtribuivel } from './usuarios'
import { PUT, DELETE } from '@/app/api/superadmin/usuarios/[id]/perfil/route'

vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
vi.mock('@/lib/auth/superadmin-users-access', () => ({ requireSuperadminUsersAccess: vi.fn() }))
vi.mock('@/lib/superadmin/permissoes-usuarios', () => ({ exigirCapacidadeUsuarios: vi.fn() }))
vi.mock('./usuarios', () => ({ validarPerfilAtribuivel: vi.fn() }))
const ator = '00000000-0000-4000-8000-000000000001', alvo = '00000000-0000-4000-8000-000000000002', perfil = '00000000-0000-4000-8000-000000000003'
const params = { params: Promise.resolve({ id: alvo }) }
const rpc = vi.fn(), single = vi.fn(), from = vi.fn()
const request = (body: unknown = { perfilId: perfil }) => new Request('http://localhost/api/perfil', { method: 'PUT', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } })
const auth = (limitado = true) => ({ ok: true, acessoLimitadoUsuarios: limitado, allowedUser: { id: ator, role: limitado ? 'user' : 'superadmin' }, user: { id: 'auth-nao-e-ator' }, email: 'ator@example.invalid' })
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(requireSuperadminUsersAccess).mockResolvedValue(auth() as never)
  // Gate funcional pertence ao recorte paralelo; estes contratos exercitam a transação.
  vi.mocked(exigirCapacidadeUsuarios).mockResolvedValue(null)
  single.mockResolvedValue({ data: { id: alvo, email: 'alvo@example.invalid', role: 'user' }, error: null })
  from.mockImplementation((tabela: string) => {
    expect(tabela).toBe('usuarios_permitidos')
    const q = { select: vi.fn(), eq: vi.fn(), single }
    q.select.mockReturnValue(q); q.eq.mockReturnValue(q)
    return q
  })
  vi.mocked(createServiceClient).mockReturnValue({ from, rpc } as never)
  vi.mocked(validarPerfilAtribuivel).mockResolvedValue({ ok: true, perfil: { id: perfil, chave: 'operacional', nome: 'Operacional', ativo: true } })
  rpc.mockResolvedValue({ data: { ok: true }, error: null })
})

describe('CON-001 HTTP: vínculo de perfil legado transacional', () => {
  it('PUT preserva contrato antigo e usa somente ator autenticado; não faz escrita/audit separado', async () => {
    const response = await PUT(request({ perfilId: perfil, ator: 'forjado', p_ator: 'forjado', acessoLimitadoUsuarios: false }), params)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, message: 'Perfil atribuido com sucesso' })
    expect(rpc).toHaveBeenCalledExactlyOnceWith('operar_vinculo_perfil_legado', { p_ator: ator, p_usuario: alvo, p_operacao: 'atribuir', p_perfil: perfil })
    expect(validarPerfilAtribuivel).toHaveBeenCalledWith(expect.anything(), perfil, true)
    expect(from).toHaveBeenCalledExactlyOnceWith('usuarios_permitidos')
  })
  it('DELETE preserva contrato, ignora payload e usa uma RPC para remover/auditar', async () => {
    const response = await DELETE(request({ p_ator: 'forjado', perfilId: 'forjado' }), params)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, message: 'Perfil removido com sucesso' })
    expect(rpc).toHaveBeenCalledExactlyOnceWith('operar_vinculo_perfil_legado', { p_ator: ator, p_usuario: alvo, p_operacao: 'remover', p_perfil: null })
    expect(validarPerfilAtribuivel).not.toHaveBeenCalled()
    expect(from).toHaveBeenCalledExactlyOnceWith('usuarios_permitidos')
  })
  it.each([401, 403])('Auth %i impede ambos métodos antes do serviço', async status => {
    vi.mocked(requireSuperadminUsersAccess).mockResolvedValue({ ok: false, response: NextResponse.json({ ok: false }, { status }) })
    expect((await PUT(request(), params)).status).toBe(status)
    expect((await DELETE(request(), params)).status).toBe(status)
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it.each([null, [], {}, { perfilId: 0 }, { perfilId: ' ' }])('PUT mantém 400 para payload inválido %j', async body => {
    expect((await PUT(request(body), params)).status).toBe(400)
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it('JSON quebrado e ID vazio mantêm 400', async () => {
    expect((await PUT(new Request('http://localhost', { method: 'PUT', body: '{' }), params)).status).toBe(400)
    const vazio = { params: Promise.resolve({ id: ' ' }) }
    expect((await PUT(request(), vazio)).status).toBe(400)
    expect((await DELETE(request(), vazio)).status).toBe(400)
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it('alvo ausente mantém 404 e precedência sobre validação de perfil', async () => {
    single.mockResolvedValue({ data: null, error: { code: 'PGRST116' } })
    expect((await PUT(request(), params)).status).toBe(404)
    expect((await DELETE(request(), params)).status).toBe(404)
    expect(validarPerfilAtribuivel).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })
  it.each(['proprio', 'superadmin'])('limitado não altera %s, mesmo com perfil malformado', async caso => {
    single.mockResolvedValue({ data: { id: caso === 'proprio' ? ator : alvo, role: caso === 'superadmin' ? 'superadmin' : 'user' }, error: null })
    expect((await PUT(request({ perfilId: 'invalido' }), params)).status).toBe(403)
    expect((await DELETE(request(), params)).status).toBe(403)
    expect(validarPerfilAtribuivel).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })
  it('superadmin conserva alteração própria e validação de perfil sem limite', async () => {
    vi.mocked(requireSuperadminUsersAccess).mockResolvedValue(auth(false) as never)
    single.mockResolvedValue({ data: { id: ator, role: 'superadmin' }, error: null })
    expect((await PUT(request(), { params: Promise.resolve({ id: ator }) })).status).toBe(200)
    expect(validarPerfilAtribuivel).toHaveBeenCalledWith(expect.anything(), perfil, false)
  })
  it.each([404, 422, 503])('validador mantém erro %i antes da RPC', async status => {
    vi.mocked(validarPerfilAtribuivel).mockResolvedValue({ ok: false, status, message: 'mensagem existente' })
    const response = await PUT(request(), params)
    expect(response.status).toBe(status)
    expect(await response.json()).toEqual({ ok: false, message: 'mensagem existente' })
    expect(rpc).not.toHaveBeenCalled()
  })
  it.each([
    ['vinculo_perfil_usuario_nao_encontrado', 'P0002', 404, 'Usuario nao encontrado'],
    ['vinculo_perfil_nao_encontrado', 'P0002', 404, 'Perfil não encontrado'],
    ['vinculo_perfil_ausente', 'P0002', 404, 'Usuario nao possui perfil atribuido'],
    ['vinculo_perfil_inativo', 'P0001', 422, 'Não é possível atribuir perfil inativo'],
    ['vinculo_perfil_administrativo', '42501', 403, 'Perfil não permitido para esta operação'],
    ['vinculo_perfil_acesso_negado', '42501', 403, 'Acesso negado'],
    ['audit_indisponivel', 'P0099', 500, 'Erro ao processar requisicao'],
    ['function unavailable', 'PGRST202', 500, 'Erro ao processar requisicao'],
  ])('falha SQL %s não confirma sucesso nem tenta fallback', async (message, code, status, mensagem) => {
    rpc.mockResolvedValue({ data: null, error: { message, code } })
    const response = await PUT(request(), params)
    expect(response.status).toBe(status)
    expect(await response.json()).toEqual({ ok: false, message: mensagem })
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(from).toHaveBeenCalledExactlyOnceWith('usuarios_permitidos')
  })
  it('DELETE sem vínculo mantém 404 específico', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'P0002', message: 'vinculo_perfil_ausente' } })
    const response = await DELETE(request(), params)
    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ ok: false, message: 'Usuario nao possui perfil atribuido' })
  })
  it.each([null, {}, { ok: false }, []])('resposta não confirmada da RPC %j mantém erro', async data => {
    rpc.mockResolvedValue({ data, error: null })
    expect((await PUT(request(), params)).status).toBe(500)
    expect(rpc).toHaveBeenCalledTimes(1)
  })
})
