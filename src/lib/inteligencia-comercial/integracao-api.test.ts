import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
const mocks = vi.hoisted(() => ({ acesso: vi.fn(), dados: vi.fn(() => { throw new Error('consulta_nao_autorizada') }) }))
vi.mock('./acesso', () => ({ validarAcessoComercial: mocks.acesso }))
vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.dados }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.dados }))
const carregar = {
  'vendas': () => import('../../app/api/sgi/vendas/route'),
  'vendas/[numero_lancamento]': () => import('../../app/api/sgi/vendas/[numero_lancamento]/route'),
  'filtros': () => import('../../app/api/sgi/filtros/route'),
  'observacoes': () => import('../../app/api/sgi/observacoes/route'),
  'observacoes/[id]': () => import('../../app/api/sgi/observacoes/[id]/route'),
  'observacoes/cliente': () => import('../../app/api/sgi/observacoes/cliente/route'),
  'agendamentos-futuros': () => import('../../app/api/sgi/agendamentos-futuros/route'),
  'digisac/sync-status': () => import('../../app/api/sgi/digisac/sync-status/route'),
  'digisac/chamados-ciclo': () => import('../../app/api/sgi/digisac/chamados-ciclo/route'),
  'digisac/mensagens': () => import('../../app/api/sgi/digisac/mensagens/route'),
  'digisac/sincronizar-venda': () => import('../../app/api/sgi/digisac/sincronizar-venda/route'),
  'digisac/processar-fila': () => import('../../app/api/sgi/digisac/processar-fila/route'),
  'ia/analise-status': () => import('../../app/api/sgi/ia/analise-status/route'),
  'ia/iniciar-analise': () => import('../../app/api/sgi/ia/iniciar-analise/route'),
  'ia/processar-proximo': () => import('../../app/api/sgi/ia/processar-proximo/route'),
}
const cenarios = [
  ['vendas', 'POST', 'visualizar'], ['vendas/[numero_lancamento]', 'GET', 'visualizar'], ['filtros', 'GET', 'visualizar'],
  ['observacoes', 'GET', 'visualizar'], ['observacoes', 'POST', 'observacoes_criar'],
  ['observacoes/[id]', 'PUT', 'visualizar'], ['observacoes/[id]', 'DELETE', 'observacoes_excluir'],
  ['observacoes/cliente', 'GET', 'visualizar'], ['agendamentos-futuros', 'GET', 'visualizar'],
  ['digisac/sync-status', 'GET', 'conversas_visualizar'], ['digisac/chamados-ciclo', 'GET', 'conversas_visualizar'],
  ['digisac/mensagens', 'GET', 'conversas_visualizar'], ['digisac/sincronizar-venda', 'POST', 'sincronizar'],
  ['digisac/processar-fila', 'POST', 'sincronizar'], ['ia/analise-status', 'GET', 'ia_visualizar'],
  ['ia/iniciar-analise', 'POST', 'ia_executar'], ['ia/processar-proximo', 'POST', 'ia_executar'],
] as const
beforeEach(() => { vi.clearAllMocks(); mocks.acesso.mockResolvedValue({ ok: false, response: NextResponse.json({ error: 'negado' }, { status: 403 }) }) })
describe('F4F — bloquear APIs antes de dados ou provedores', () => {
  it.each(cenarios)('%s %s exige %s', async (rota, metodo, chave) => {
    const modulo = await carregar[rota]()
    const handler = (modulo as unknown as Record<string, (...args: unknown[]) => Promise<Response>>)[metodo]
    const resultado = await handler(new NextRequest('http://localhost/api/sgi/teste'), { params: Promise.resolve({ id: 'teste', numero_lancamento: 'teste' }) })
    expect(resultado.status).toBe(403)
    expect(mocks.acesso).toHaveBeenCalledWith('inteligencia_comercial.' + chave)
    expect(mocks.dados).not.toHaveBeenCalled()
  })
})
