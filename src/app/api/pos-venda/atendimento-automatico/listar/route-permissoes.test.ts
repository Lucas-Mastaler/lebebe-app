import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { requireModuleAccess } from '@/lib/auth/module-access'
import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { createServiceClient } from '@/lib/supabase/service'
import { GET } from './route'

vi.mock('@/lib/auth/module-access', () => ({ requireModuleAccess: vi.fn() }))
vi.mock('@/lib/auth/permissoes/migracao-servidor', async original => ({ ...await original<typeof import('@/lib/auth/permissoes/migracao-servidor')>(), exigirCapacidade: vi.fn() }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
const auth = { ok: true, user: { id: 'fixture' }, email: 'fixture@example.invalid', allowedUser: { id: 'fixture', ativo: true, role: 'user' } }
const query = { select: vi.fn(), order: vi.fn(), limit: vi.fn(), eq: vi.fn(), or: vi.fn(), then: vi.fn() }
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(requireModuleAccess).mockResolvedValue(auth as never)
  vi.mocked(exigirCapacidade).mockResolvedValue(null)
  for (const method of ['select', 'order', 'limit', 'eq', 'or'] as const) query[method].mockReturnValue(query)
  query.then.mockImplementation(resolve => resolve({ data: [], error: null }))
  vi.mocked(createServiceClient).mockReturnValue({ from: vi.fn(() => query) } as never)
})

describe('leitura funcional apos guard legado de sessoes', () => {
  it.each([401, 403])('preserva negacao legada %i sem iniciar adapter ou servico', async status => {
    const response = NextResponse.json({ ok: false, message: 'legado' }, { status })
    vi.mocked(requireModuleAccess).mockResolvedValue({ ok: false, response })
    expect(await GET(new NextRequest('http://localhost/api/listar'))).toBe(response)
    expect(exigirCapacidade).not.toHaveBeenCalled()
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it.each([403, 503])('preserva resposta funcional %i antes de qualquer dado', async status => {
    const response = NextResponse.json({ ok: false, message: 'funcional' }, { status })
    vi.mocked(exigirCapacidade).mockResolvedValue(response)
    expect(await GET(new NextRequest('http://localhost/api/listar'))).toBe(response)
    expect(exigirCapacidade).toHaveBeenCalledWith(auth, 'pos_venda_atendimento_automatico.visualizar', gatesConsulta(), { modulo: 'pos_venda_atendimento_automatico', rota: '/pos-venda/atendimento-automatico' })
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it('reutiliza identidade confirmada e conserva a resposta de leitura', async () => {
    const response = await GET(new NextRequest('http://localhost/api/listar'))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, sessoes: [] })
    expect(requireModuleAccess).toHaveBeenCalledExactlyOnceWith('pos_venda_atendimento_automatico')
    expect(exigirCapacidade).toHaveBeenCalledWith(auth, 'pos_venda_atendimento_automatico.visualizar', gatesConsulta(), { modulo: 'pos_venda_atendimento_automatico', rota: '/pos-venda/atendimento-automatico' })
  })
})
