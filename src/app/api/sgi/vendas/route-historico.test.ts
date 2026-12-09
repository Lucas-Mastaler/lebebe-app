import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST } from './route'

type Linha = Record<string, unknown>
type Consulta = { tabela: string; colunas: string; filtros: [string, string, unknown][]; inicio: number; fim: number; linhas: number; iniciou: number; terminou: number }
const mocks = vi.hoisted(() => ({ auth: vi.fn(), from: vi.fn() }))
vi.mock('@/lib/auth/sgi-auth', () => ({ validateComercialUser: mocks.auth }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ from: mocks.from }) }))
const registros: Record<string, Linha[]> = {}
const consultas: Consulta[] = []
const erros = new Set<string>()
const rejeicoes = new Set<string>()
let atrasoSimulado = 0

function query(tabela: string) {
  const estado: Consulta = { tabela, colunas: '', filtros: [], inicio: 0, fim: 999, linhas: 0, iniciou: 0, terminou: 0 }
  consultas.push(estado)
  const q = {
    select(colunas: string) { estado.colunas = colunas; return q },
    order() { return q },
    range(inicio: number, fim: number) { estado.inicio = inicio; estado.fim = fim; return q },
    in(campo: string, valores: unknown[]) { estado.filtros.push(['in', campo, valores]); return q },
    eq(campo: string, valor: unknown) { estado.filtros.push(['eq', campo, valor]); return q },
    gte(campo: string, valor: unknown) { estado.filtros.push(['gte', campo, valor]); return q },
    lte(campo: string, valor: unknown) { estado.filtros.push(['lte', campo, valor]); return q },
    ilike(campo: string, valor: unknown) { estado.filtros.push(['ilike', campo, valor]); return q },
    or() { return q },
    then(resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) {
      estado.iniciou = Date.now()
      const linhas = (registros[tabela] ?? []).filter(row => estado.filtros.every(([tipo, campo, valor]) => {
        if (tipo === 'in') return (valor as unknown[]).includes(row[campo])
        if (tipo === 'eq') return row[campo] === valor
        return true // Os demais filtros são verificados pelo contrato da consulta.
      }))
      const data = linhas.slice(estado.inicio, estado.fim + 1)
      const executar = () => {
        estado.terminou = Date.now()
        estado.linhas = erros.has(tabela) ? 0 : data.length
        if (rejeicoes.has(tabela)) throw new Error(`Falha simulada: ${tabela}`)
        return erros.has(tabela) ? { data: null, error: { code: 'XX001' }, count: null }
          : { data, count: linhas.length, error: null }
      }
      return (atrasoSimulado ? new Promise<void>(r => setTimeout(r, atrasoSimulado)).then(executar)
        : Promise.resolve().then(executar)).then(resolve, reject)
    },
  }
  return q
}

const requisicao = (filtros = {}) => new NextRequest('http://localhost/api/sgi/vendas', { method: 'POST', body: JSON.stringify(filtros) })
const historico = () => consultas.find(q => q.tabela === 'digisac_cliente_historico_resumo')
const conversas = () => consultas.find(q => q.tabela === 'digisac_conversas_resumo')

beforeEach(() => {
  vi.clearAllMocks(); consultas.length = 0; erros.clear(); rejeicoes.clear(); atrasoSimulado = 0
  for (const chave of Object.keys(registros)) delete registros[chave]
  mocks.auth.mockResolvedValue({ authorized: true, userId: 'fixture' })
  mocks.from.mockImplementation(query)
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

function prepararParidade() {
  registros.sgi_documentos_saida = [{ id: 'doc-fixture', numero_lancamento: '42', cliente: 'Cliente fixture',
    filial: 'Loja fixture', operacao: 'VENDA', vendedor: 'Vendedor fixture', data_fechamento: '2026-01-10T12:00:00Z',
    valor_total: 100, valor_pago_novo: 70, valor_credito_troca: 10, valor_pendente_pagamento: 20,
    valor_frete: 5, percentual_desconto: 10, status: 'Finalizado' }]
  registros.venda_conversa_vinculos = [
    { numero_lancamento: '42', digisac_ticket_id: 'ticket-a', telefone_normalizado_ddi: '5541999999999',
      considerada_no_ciclo_venda: true, considerada_na_janela_90_dias: true, inicio_chamado: '2026-01-08T12:00:00Z', data_conversa: '2026-01-08T12:00:00Z', ordem_conversa_para_venda: 1 },
    { numero_lancamento: '42', digisac_ticket_id: 'ticket-b', telefone_normalizado_ddi: '5541999999999',
      considerada_no_ciclo_venda: false, considerada_na_janela_90_dias: true, inicio_chamado: '2026-01-09T12:00:00Z', data_conversa: '2026-01-09T12:00:00Z', ordem_conversa_para_venda: 2 },
    { numero_lancamento: '42', digisac_ticket_id: 'ticket-c', telefone_normalizado_ddi: '14155552671',
      considerada_no_ciclo_venda: true, considerada_na_janela_90_dias: false, inicio_chamado: '2026-01-09T12:00:00Z', data_conversa: '2026-01-09T12:00:00Z', ordem_conversa_para_venda: 3 },
  ]
  registros.digisac_cliente_historico_resumo = [
    { telefone_normalizado_ddi: '5541999999999', total_chamados_historico: 7 },
    { telefone_normalizado_ddi: '14155552671', total_chamados_historico: 4 },
    ...Array.from({ length: 998 }, (_, i) => ({ telefone_normalizado_ddi: `historico-alheio-${i}`, total_chamados_historico: 99 })),
  ]
  registros.digisac_conversas_resumo = [{ digisac_ticket_id: 'ticket-a', quantidade_interacoes: 2 },
    { digisac_ticket_id: 'ticket-b', quantidade_interacoes: 3 }, { digisac_ticket_id: 'ticket-c', quantidade_interacoes: 5 }]
  registros.digisac_sync_fila = [{ numero_lancamento: '42', status: 'concluido', finalizado_em: '2026-01-11T12:00:00Z' }]
  registros.venda_analise_comercial_ia = [{ numero_lancamento: '42', nome_bebe: 'Fixture', previsao_nascimento_bebe: '2026-04-01' }]
  registros.digisac_chamados_analise_ia = [{ numero_lancamento: '42', status: 'concluido', influencia_compra: 'Sim' }]
}

describe('DES-003 histórico de vendas com Auth legado', () => {
  it('paridade: preserva JSON completo, cards e contratos dos filtros', async () => {
    prepararParidade()
    const resposta = await POST(requisicao({ dataInicio: '2026-01-01', dataFim: '2026-01-31', cliente: 'Cliente fixture',
      filiais: ['Loja fixture'], vendedores: ['Vendedor fixture'], operacoes: ['VENDA'], status: ['Finalizado'], numeroLancamento: '42' }))
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({ total: 1, cards: { total_vendas: 1, valor_total: 100, valor_pago_novo: 70,
      valor_credito_troca: 10, valor_pendente_pagamento: 20, valor_frete: 5, percentual_desconto_medio: 10,
      ticket_medio: 100, total_finalizadas: 1 }, vendas: [{ ...registros.sgi_documentos_saida[0],
      digisac_chamados_ciclo: 2, digisac_interacoes_ciclo: 7, digisac_chamados_janela_90: 2, digisac_interacoes_janela_90: 5,
      digisac_primeiro_contato: '2026-01-08T12:00:00Z', digisac_status: 'concluido', digisac_ultima_sync: '2026-01-11T12:00:00Z',
      digisac_total_historico: 11, digisac_dias_ate_fechamento: 2, digisac_chamados_influentes_ia: 1,
      nome_bebe: 'Fixture', previsao_nascimento_bebe: '2026-04-01' }] })
    const [lista, cards] = consultas.filter(q => q.tabela === 'sgi_documentos_saida')
    expect(lista.filtros).toEqual(cards.filtros)
    expect(cards.colunas).toBe('valor_total, valor_pago_novo, valor_credito_troca, valor_pendente_pagamento, valor_frete, percentual_desconto, status')
    expect(lista.filtros).toEqual(expect.arrayContaining([['gte', 'data_fechamento', '2026-01-01'],
      ['lte', 'data_fechamento', '2026-01-31T23:59:59'], ['ilike', 'cliente', '%Cliente%'], ['ilike', 'cliente', '%fixture%']]))
  })

  it('medição simulada: registra requests, linhas e caminho crítico sem tráfego real', async () => {
    prepararParidade(); vi.useFakeTimers(); vi.setSystemTime(0); atrasoSimulado = 10
    const tarefa = POST(requisicao())
    await vi.runAllTimersAsync()
    expect((await tarefa).status).toBe(200)
    const medidas = { cenario: 'fixture, 10ms fixos por consulta, sem I/O real', requests: consultas.length,
      linhasHistorico: historico()?.linhas, linhasTotais: consultas.reduce((n, q) => n + q.linhas, 0), latenciaSimuladaMs: Date.now() }
    process.stdout.write(`[DES003 SIMULACAO] ${JSON.stringify(medidas)}\n`)
    expect(medidas.requests).toBe(8)
    expect(medidas.linhasHistorico).toBe(2)
    expect(medidas.latenciaSimuladaMs).toBe(40)
    expect(historico()?.iniciou).toBe(conversas()?.iniciou)
  })

  it('filtra pelo DDI exato dos vínculos e deduplica telefones e tickets compartilhados entre vendas', async () => {
    prepararParidade()
    registros.sgi_documentos_saida.push({ id: 'doc-2', numero_lancamento: '43' })
    registros.venda_conversa_vinculos.push({ ...registros.venda_conversa_vinculos[0], numero_lancamento: '43' })
    const json = await (await POST(requisicao())).json()
    expect(historico()?.filtros).toEqual([['in', 'telefone_normalizado_ddi', ['5541999999999', '14155552671']]])
    expect(conversas()?.filtros).toEqual([['in', 'digisac_ticket_id', ['ticket-a', 'ticket-b', 'ticket-c']]])
    expect(historico()?.linhas).toBe(2)
    expect(json.vendas.map((v: Linha) => v.digisac_total_historico)).toEqual([11, 7])
    expect(json.vendas.map((v: Linha) => v.digisac_interacoes_ciclo)).toEqual([7, 2])
  })

  it('sem lançamentos não consulta enriquecimentos', async () => {
    expect((await POST(requisicao())).status).toBe(200)
    expect(consultas.map(q => q.tabela)).toEqual(['sgi_documentos_saida', 'sgi_documentos_saida'])
  })

  it('sem vínculos não consulta histórico nem conversas e mantém totais zero', async () => {
    registros.sgi_documentos_saida = [{ numero_lancamento: '42' }]
    const json = await (await POST(requisicao())).json()
    expect(historico()).toBeUndefined(); expect(conversas()).toBeUndefined()
    expect(json.vendas[0].digisac_total_historico).toBe(0)
  })

  it('sem telefone ignora histórico e ainda calcula interações do ticket', async () => {
    prepararParidade()
    registros.venda_conversa_vinculos = [{ ...registros.venda_conversa_vinculos[0], telefone_normalizado_ddi: null }]
    const json = await (await POST(requisicao())).json()
    expect(historico()).toBeUndefined()
    expect(json.vendas[0]).toMatchObject({ digisac_total_historico: 0, digisac_interacoes_ciclo: 2 })
  })

  it('sem ticket mantém histórico do telefone e não consulta interações', async () => {
    prepararParidade()
    registros.venda_conversa_vinculos = [{ ...registros.venda_conversa_vinculos[0], digisac_ticket_id: null }]
    const json = await (await POST(requisicao())).json()
    expect(conversas()).toBeUndefined()
    expect(json.vendas[0]).toMatchObject({ digisac_total_historico: 7, digisac_interacoes_ciclo: 0 })
  })

  it('erro retornado pelo histórico preserva comportamento best-effort e demais campos', async () => {
    prepararParidade(); erros.add('digisac_cliente_historico_resumo')
    const resposta = await POST(requisicao())
    expect(resposta.status).toBe(200)
    expect((await resposta.json()).vendas[0]).toMatchObject({ digisac_total_historico: 0, digisac_interacoes_ciclo: 7, nome_bebe: 'Fixture' })
  })

  it('rejeição do histórico mantém resposta best-effort e processamento IA', async () => {
    prepararParidade(); rejeicoes.add('digisac_cliente_historico_resumo')
    const resposta = await POST(requisicao())
    expect(resposta.status).toBe(200)
    expect((await resposta.json()).vendas[0]).toMatchObject({ digisac_total_historico: null, digisac_interacoes_ciclo: null, nome_bebe: 'Fixture' })
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('não crítico'), expect.any(Error))
  })

  it('preserva negação do validateComercialUser legado antes de qualquer consulta', async () => {
    mocks.auth.mockResolvedValue({ authorized: false })
    const resposta = await POST(requisicao())
    expect(resposta.status).toBe(403); expect(await resposta.json()).toEqual({ error: 'Acesso negado' })
    expect(mocks.from).not.toHaveBeenCalled()
  })

  it('preserva erro de listagem antes dos enriquecimentos', async () => {
    prepararParidade(); erros.add('sgi_documentos_saida')
    const resposta = await POST(requisicao())
    expect(resposta.status).toBe(500); expect(await resposta.json()).toEqual({ error: 'Erro ao buscar vendas' })
    expect(historico()).toBeUndefined()
  })
})
