import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { requireModuleAccess } from '@/lib/auth/module-access'
import { createServiceClient } from '@/lib/supabase/service'
import { COLUNAS_SESSAO_LISTAGEM } from '@/lib/atendimento-automatico/sessao-listagem-dto'
import { GET } from './route'

vi.mock('@/lib/auth/module-access', () => ({ requireModuleAccess: vi.fn() }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
const query = { select: vi.fn(), order: vi.fn(), limit: vi.fn(), eq: vi.fn(), or: vi.fn(), then: vi.fn() }
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(requireModuleAccess).mockResolvedValue({ ok: true } as never)
  for (const metodo of ['select', 'order', 'limit', 'eq', 'or'] as const) query[metodo].mockReturnValue(query)
  vi.mocked(createServiceClient).mockReturnValue({ from: vi.fn(() => query) } as never)
})
describe('lista administrativa com projeção explícita', () => {
  it.each([401, 403])('nega %i antes do serviço', async status => {
    vi.mocked(requireModuleAccess).mockResolvedValue({ ok: false, response: NextResponse.json({ ok: false, message: 'negado' }, { status }) })
    expect((await GET(new NextRequest('http://localhost/api/listar'))).status).toBe(status)
    expect(requireModuleAccess).toHaveBeenCalledWith('pos_venda_atendimento_automatico')
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it('seleciona apenas colunas do DTO, mantém filtros/ordem/limite e não devolve spread', async () => {
    query.then.mockImplementation(resolve => resolve({ data: [{ id: 'id', status: 'ativa', documento_informado: '12345678901',
      resumo_contexto: 'SEGREDO', metadata: { token: 'SEGREDO', resposta_sugerida_tipo: 'confirmacao' } }], error: null }))
    const response = await GET(new NextRequest('http://localhost/api/listar?status=ativa&tipo_solicitacao=entrega&busca=teste'))
    expect(response.status).toBe(200)
    expect(query.select).toHaveBeenCalledWith(COLUNAS_SESSAO_LISTAGEM)
    expect(COLUNAS_SESSAO_LISTAGEM).not.toContain('*')
    expect(query.order).toHaveBeenCalledWith('updated_at', { ascending: false })
    expect(query.limit).toHaveBeenCalledWith(100)
    expect(query.eq.mock.calls).toEqual([['status', 'ativa'], ['tipo_solicitacao', 'entrega']])
    expect(query.or).toHaveBeenCalledWith('telefone.ilike.%teste%,digisac_ticket_id.ilike.%teste%,digisac_contact_id.ilike.%teste%')
    const body = await response.json()
    expect(body.sessoes[0]).toMatchObject({ documento_informado: '123***', metadata: { resposta_sugerida_tipo: 'confirmacao' } })
    expect(JSON.stringify(body)).not.toContain('SEGREDO')
    expect(JSON.stringify(body)).not.toContain('12345678901')
  })
})
