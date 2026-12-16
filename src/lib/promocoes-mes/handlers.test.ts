import { NextResponse } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const requireModuleAccess = vi.hoisted(() => vi.fn())
const requireAuthenticatedUser = vi.hoisted(() => vi.fn())
const createServiceClient = vi.hoisted(() => vi.fn())
const exigirCapacidade = vi.hoisted(() => vi.fn())

vi.mock('@/lib/auth/module-access', () => ({ requireModuleAccess }))
vi.mock('@/lib/auth/api-auth', () => ({ requireAuthenticatedUser }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient }))
vi.mock('@/lib/auth/permissoes/migracao-servidor', () => ({ exigirCapacidade }))

import { atualizar, criar, excluir, listarAdmin, obter, reconciliar, vigentes } from './handlers'

const negado = () => ({ ok: false, response: NextResponse.json({ ok: false, message: 'Acesso negado' }, { status: 403 }) })
const ID = '11111111-1111-4111-8111-111111111111'

describe('permissões da API de promoções', () => {
  beforeEach(() => {
    requireModuleAccess.mockReset()
    exigirCapacidade.mockReset(); exigirCapacidade.mockResolvedValue(null)
    requireAuthenticatedUser.mockReset()
    requireAuthenticatedUser.mockResolvedValue(negado())
    createServiceClient.mockReset()
    requireModuleAccess.mockResolvedValue(negado())
  })

  it('bloqueia toda a administração sem o módulo promocoes_mes e nem toca o banco', async () => {
    const req = new Request('http://x', { method: 'POST' })
    const respostas = await Promise.all([listarAdmin(), criar(req), obter(ID), atualizar(req, ID), excluir(ID), reconciliar(true)])
    expect(respostas.map((r) => r.status)).toEqual([403, 403, 403, 403, 403, 403])
    expect(requireModuleAccess.mock.calls.every(([chave]) => chave === 'promocoes_mes')).toBe(true)
    expect(createServiceClient).not.toHaveBeenCalled()
  })

  it('a consulta de vigentes exige usuário ativo autenticado', async () => {
    expect((await vigentes()).status).toBe(403)
    expect(requireAuthenticatedUser).toHaveBeenCalledWith({ requireAllowedUser: true, requireActive: true })
    expect(requireModuleAccess).not.toHaveBeenCalled()
    expect(createServiceClient).not.toHaveBeenCalled()
  })

  it('id inválido vira 404 sem consultar o banco', async () => {
    requireModuleAccess.mockResolvedValue({ ok: true, email: 'g@x.com' })
    expect((await obter('abc')).status).toBe(404)
    expect((await excluir('abc')).status).toBe(404)
    expect(createServiceClient).not.toHaveBeenCalled()
  })

  it('cada operação exige sua capacidade antes do banco, formulário ou URL privada', async () => {
    requireModuleAccess.mockResolvedValue({ok:true,email:'fixture@example.invalid'})
    requireAuthenticatedUser.mockResolvedValue({ok:true,email:'fixture@example.invalid'})
    exigirCapacidade.mockResolvedValue(NextResponse.json({ok:false},{status:403}))
    const req=new Request('http://localhost',{method:'POST'})
    const respostas=await Promise.all([listarAdmin(),criar(req),obter(ID),atualizar(req,ID),excluir(ID),vigentes()])
    expect(respostas.map(r=>r.status)).toEqual([403,403,403,403,403,403])
    expect(exigirCapacidade.mock.calls.map(([,chave])=>chave)).toEqual(['promocoes_mes.visualizar','promocoes_mes.criar','promocoes_mes.visualizar','promocoes_mes.editar','promocoes_mes.excluir','promocoes_mes.vigentes_visualizar'])
    expect(createServiceClient).not.toHaveBeenCalled()
  })
})
