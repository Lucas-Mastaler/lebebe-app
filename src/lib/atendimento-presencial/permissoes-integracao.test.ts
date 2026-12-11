import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextResponse } from 'next/server'
import { requireModuleAccess } from '@/lib/auth/module-access'
import { checkAccessWindowForUser } from '@/lib/auth/access-window'
import { exigirCapacidade } from '@/lib/auth/permissoes/migracao-servidor'
import { createServiceClient } from '@/lib/supabase/service'
import { GET as clientes, POST as criarCliente } from '@/app/api/atendimento-presencial/clientes/route'
import { PATCH as editarCliente } from '@/app/api/atendimento-presencial/clientes/[id]/route'
import { GET as criancas, POST as confirmarCrianca } from '@/app/api/atendimento-presencial/clientes/[id]/criancas/route'
import { GET as rascunhos, POST as criarRascunho } from '@/app/api/atendimento-presencial/atendimentos/rascunhos/route'
import { GET as rascunho, PATCH as editarRascunho } from '@/app/api/atendimento-presencial/atendimentos/[id]/rascunho/route'
import { POST as concluir } from '@/app/api/atendimento-presencial/atendimentos/[id]/concluir/route'
import { GET as registros } from '@/app/api/atendimento-presencial/atendimentos/route'
import { GET as fluxo } from '@/app/api/atendimento-presencial/fluxo-lojas/route'
import { POST as atualizarFluxo } from '@/app/api/atendimento-presencial/fluxo-lojas/atualizar/route'

// Marcador de bundling Next; o ensaio Node mantém os guards reais dos adapters.
vi.mock('server-only', () => ({}))
vi.mock('@/lib/auth/module-access', () => ({ requireModuleAccess: vi.fn() }))
vi.mock('@/lib/auth/access-window', () => ({ checkAccessWindowForUser: vi.fn() }))
vi.mock('@/lib/auth/permissoes/migracao-servidor', async importOriginal => ({ ...await importOriginal<typeof import('@/lib/auth/permissoes/migracao-servidor')>(), exigirCapacidade: vi.fn() }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
const id = '00000000-0000-4000-8000-000000000001'
const context = { params: Promise.resolve({ id }) }
const request = (method = 'GET', body?: unknown) => new Request('http://localhost/api/teste', { method, headers: { ...(method !== 'GET' ? { Origin: 'http://localhost' } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(requireModuleAccess).mockImplementation(async moduleKey => ({ ok: true, moduleKey, allowedUser: { id, role: 'user' }, user: {}, email: 'sintetico@example.invalid', acessoTotal: false, origem: 'perfil' }) as never)
  vi.mocked(checkAccessWindowForUser).mockResolvedValue({ ok: true } as never)
  vi.mocked(exigirCapacidade).mockResolvedValue(NextResponse.json({ ok: false, message: 'Negado' }, { status: 403 }))
})
describe('4E: capacidade é validada antes de dados, RPC ou provedor', () => {
  const cenarios: Array<[string, () => Promise<Response>, string]> = [
    ['clientes', () => clientes(request()), 'atendimento_presencial.clientes_visualizar'],
    ['cadastrar cliente', () => criarCliente(request('POST', {})), 'atendimento_presencial.clientes_criar'],
    ['editar cliente', () => editarCliente(request('PATCH', {}), context), 'atendimento_presencial.clientes_editar'],
    ['crianças', () => criancas(request(), context), 'atendimento_presencial.criancas_gerenciar'],
    ['confirmar criança', () => confirmarCrianca(request('POST', {}), context), 'atendimento_presencial.criancas_gerenciar'],
    ['listar rascunhos', () => rascunhos(request()), 'atendimento_presencial.rascunhos_operar'],
    ['criar rascunho', () => criarRascunho(request('POST', {})), 'atendimento_presencial.rascunhos_operar'],
    ['retomar rascunho', () => rascunho(request(), context), 'atendimento_presencial.rascunhos_operar'],
    ['editar rascunho', () => editarRascunho(request('PATCH', { version: 1, dadosRascunho: {} }), context), 'atendimento_presencial.rascunhos_operar'],
    ['concluir', () => concluir(request('POST', { version: 1 }), context), 'atendimento_presencial.concluir'],
    ['registros', () => registros(request()), 'atendimento_presencial_registros.visualizar'],
    ['fluxo', () => fluxo(request()), 'atendimento_presencial_fluxo_lojas.visualizar'],
    ['atualizar fluxo', () => atualizarFluxo(request('POST')), 'atendimento_presencial_fluxo_lojas.atualizar'],
  ]
  it('POST de atualização sem Origin continua negado antes da autorização e do banco', async () => {
    expect((await atualizarFluxo(new Request('http://localhost/api/teste', { method: 'POST' }))).status).toBe(403)
    expect(exigirCapacidade).not.toHaveBeenCalled()
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it.each(cenarios)('%s negado não cria cliente de dados', async (_nome, executar, chave) => {
    expect((await executar()).status).toBe(403)
    expect(exigirCapacidade).toHaveBeenCalledWith(expect.anything(), chave, expect.anything(), expect.objectContaining({ modulo: expect.any(String), rota: expect.any(String) }))
    expect(createServiceClient).not.toHaveBeenCalled()
  })
})
