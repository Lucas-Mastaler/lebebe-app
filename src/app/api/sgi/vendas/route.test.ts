import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { POST } from './route'

type Linha = Record<string, unknown>
const mocks = vi.hoisted(() => ({ acesso: vi.fn(), consultar: vi.fn(), from: vi.fn() }))
vi.mock('@/lib/inteligencia-comercial/acesso', () => ({ validarAcessoComercial: mocks.acesso }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ from: mocks.from }) }))
const registros: Record<string, Linha[]> = {}
let cards: Linha[] = []
let erroCards = false
const consultas: { tabela: string; colunas: string; filtros: [string, string, unknown][]; inicio: number; fim: number }[] = []

function query(tabela: string) {
  const estado = { tabela, colunas: '', filtros: [] as [string, string, unknown][], inicio: 0, fim: 999 }
  consultas.push(estado)
  const q = {
    select(colunas: string) { estado.colunas = colunas; return q },
    order() { return q }, range(inicio: number, fim: number) { estado.inicio = inicio; estado.fim = fim; return q },
    in(campo: string, valores: unknown[]) { estado.filtros.push(['in', campo, valores]); return q },
    eq(campo: string, valor: unknown) { estado.filtros.push(['eq', campo, valor]); return q },
    gte(campo: string, valor: unknown) { estado.filtros.push(['gte', campo, valor]); return q },
    lte(campo: string, valor: unknown) { estado.filtros.push(['lte', campo, valor]); return q },
    ilike(campo: string, valor: unknown) { estado.filtros.push(['ilike', campo, valor]); return q },
    or() { return q },
    then(resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) {
      const isCards = tabela === 'sgi_documentos_saida' && estado.colunas.startsWith('valor_total,')
      const linhas = isCards ? cards : registros[tabela] ?? []
      return Promise.resolve(isCards && erroCards ? { data: null, error: { code: 'XX001' }, count: null }
        : { data: linhas.slice(estado.inicio, Math.min(estado.fim + 1, estado.inicio + 1000)), count: linhas.length, error: null }).then(resolve, reject)
    },
  }
  return q
}
beforeEach(() => {
  vi.clearAllMocks(); consultas.length = 0; cards = []; erroCards = false
  for (const chave of Object.keys(registros)) delete registros[chave]
  mocks.consultar.mockResolvedValue(null)
  mocks.acesso.mockResolvedValue({ ok: true, auth: {}, migracao: { consultar: mocks.consultar } })
  mocks.from.mockImplementation(query)
})
const requisicao = (filtros = {}) => new NextRequest('http://localhost/api/sgi/vendas', { method: 'POST', body: JSON.stringify(filtros) })

describe('SGI cards e enriquecimento', () => {
  it('contabiliza mais de 1000 documentos mantendo filtros e metodologia existentes', async () => {
    cards = Array.from({ length: 2507 }, (_, i) => ({ valor_total: 10, valor_pago_novo: 6, valor_credito_troca: 2,
      valor_pendente_pagamento: 2, valor_frete: 1, percentual_desconto: i ? 20 : null, status: i % 2 ? 'aberto' : 'Finalizado' }))
    registros.sgi_documentos_saida = cards.map((row, id) => ({ ...row, id: String(id), numero_lancamento: String(id), filial: 'Filial A', operacao: 'DEVOLUCAO' }))
    const resposta = await POST(requisicao({ filiais: ['Filial A'], operacoes: ['DEVOLUCAO'], status: ['Finalizado', 'aberto'] }))
    expect(resposta.status).toBe(200)
    const json = await resposta.json()
    expect(json.total).toBe(2507)
    expect(json.vendas.length).toBeGreaterThan(0)
    expect(json.cards).toEqual({ total_vendas: 2507, valor_total: 25070, valor_pago_novo: 15042,
      valor_credito_troca: 5014, valor_pendente_pagamento: 5014, valor_frete: 2507, percentual_desconto_medio: 20,
      ticket_medio: 10, total_finalizadas: 1254 })
    const c = consultas.find(q => q.colunas.startsWith('valor_total,'))!
    expect(c.filtros).toEqual(expect.arrayContaining([['in', 'filial', ['Filial A']], ['in', 'operacao', ['DEVOLUCAO']], ['in', 'status', ['Finalizado', 'aberto']]]))
    expect(c.inicio).toBe(2000)
  })
  it('falha explicitamente se somente a consulta dos cards falhar', async () => {
    erroCards = true
    const resposta = await POST(requisicao())
    expect(resposta.status).toBe(500)
    expect(await resposta.json()).toEqual({ error: 'Erro ao buscar indicadores de vendas' })
  })
  it('carrega somente os telefones DDI dos vínculos e deduplica o lote', async () => {
    registros.sgi_documentos_saida = [{ id: 'doc', numero_lancamento: '42' }]
    registros.venda_conversa_vinculos = [
      { numero_lancamento: '42', telefone_normalizado_ddi: '5541999999999' },
      { numero_lancamento: '42', telefone_normalizado_ddi: '5541999999999' },
      { numero_lancamento: '42', telefone_normalizado_ddi: '5511988888888' },
    ]
    expect((await POST(requisicao())).status).toBe(200)
    expect(consultas.find(q => q.tabela === 'digisac_cliente_historico_resumo')?.filtros)
      .toEqual([['in', 'telefone_normalizado_ddi', ['5541999999999', '5511988888888']]])
  })
  it('não consulta nem envia dados de IA/conversas quando essas capacidades são negadas', async () => {
    registros.sgi_documentos_saida = [{ id: 'doc', numero_lancamento: '42' }]
    mocks.consultar.mockResolvedValue({ permitido: false, status: 403, modo: 'aplicacao' })
    const resposta = await POST(requisicao())
    const data = await resposta.json()
    expect(data.vendas).toEqual([{ id: 'doc', numero_lancamento: '42' }])
    expect(consultas.map(q => q.tabela)).toEqual(['sgi_documentos_saida', 'sgi_documentos_saida'])
  })
  it('nega antes de banco e preserva erro do guard', async () => {
    mocks.acesso.mockResolvedValue({ ok: false, response: NextResponse.json({ error: 'negado' }, { status: 403 }) })
    expect((await POST(requisicao())).status).toBe(403)
    expect(mocks.from).not.toHaveBeenCalled()
  })
})
