import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import {
  atualizarAdministrativoGestao,
  atualizarComercialGestao,
  atualizarProdutosGestao,
  detalheParaAdministrativo,
  detalheParaFormulario,
  deveExibirAcaoProdutoSgi,
  listarPedidosGestao,
  payloadAtualizacaoAdministrativa,
  payloadAtualizacaoComercial,
  payloadAtualizacaoProdutos,
  gerarResumoFornecedorDetalhe,
  gerarResumoRascunhoDetalhe,
  requisitosPendentesTransicao,
  errosCamposTransicao,
  renomeacaoProdutoSgiEstaPendente,
  renomeacaoProdutoSgiFoiConcluida,
  solicitarProdutoSgiGestao,
  validarAdministrativo,
} from './gestao-modelo'
import type { PedidoDetalhe } from './gestao-modelo'

const PEDIDO = '10000000-0000-4000-8000-000000000001'
const TAPETE = '20000000-0000-4000-8000-000000000001'
const COR = '30000000-0000-4000-8000-000000000001'
const COR_15 = '30000000-0000-4000-8000-000000000015'
const COR_29 = '30000000-0000-4000-8000-000000000029'

const detalhe: PedidoDetalhe = {
  historico: [],
  observacoes: [],
  id: PEDIDO,
  fornecedor: { chave: 'moriah_tapetes', nome: 'MORIAH TAPETES' },
  unidade: { chave: 'portao', nome: 'PORTÃO' },
  consultora: 'ANA', cliente: 'CLIENTE', telefone: '41999999999', numeroLancamento: '000001',
  dataEntrega: null, dataPedidoFornecedor: null, numeroPedidoCompra: null, comprador: null,
  status: 'VENDA FECHADA', version: 4, createdAt: '2026-08-06T10:00:00Z', updatedAt: '2026-08-06T10:00:00Z',
  produtoSgi: null,
  tapetes: [{
    id: TAPETE, ordem: 1, formato: 'RETANGULAR', tipo: 'PERSONALIZADO', dimensao1Cm: 200, dimensao2Cm: 300,
    areaCobradaCentesimosM2: 600, produto: { id: 'p', codigo: '21158', descricao: 'Produto' },
    nomeColecaoCatalogo: 'COLECAO', referenciaCatalogo: 'REF-1', observacoes: 'Teste',
    teveAlteracaoLayout: true, quantidadeAlteracoesLayout: 2,
    cores: [{ id: COR, ordem: 1, numero: '01', codigo: 'K-01', nome: 'Grafite' }], anexos: [],
  }],
  itens: [],
}

describe('modelo da gestão de pedidos personalizados', () => {
  it('resumo Decorisi preserva composição e subtotal congelado sem fornecedor nem custo', () => {
    const pedido = { ...detalhe, fornecedor: { chave: 'decorisi', nome: 'DECORISI' }, tapetes: [], decorisiItens: [{ id: 'arte', ordem: 1, tipo: 'PAINEL' as const, classificacao: 'CATALOGO' as const, referencia: 'PF200', descricao: null, observacoes: null, layoutAlteracoes: 0, snapshotComercial: { quantidade: '1.0201', subtotalCentavos: '23462' }, medidas: [{ id: 'medida', ordem: 1, ambiente: null, larguraCm: 101, alturaCm: 101 }], anexos: [] }] }
    const texto = gerarResumoFornecedorDetalhe(pedido)
    expect(texto).not.toMatch(/FORNECEDOR|DECORISI|CUSTO/)
    expect(texto).toContain('101 × 101 cm')
    expect(texto).toContain('1.0201 m²')
    expect(texto).toContain('234,62')
    expect(texto).not.toContain('MORIAH')
    expect(gerarResumoRascunhoDetalhe(pedido)).not.toContain('SUBTOTAL')
  })
  it('exibe a criação SGI para Exclusive em Venda Fechada mesmo sem lançamento', () => {
    const exclusive = { ...detalhe, fornecedor: { chave: 'lebebe_exclusive', nome: 'LEBEBE EXCLUSIVE' } }
    expect(deveExibirAcaoProdutoSgi(exclusive)).toBe(true)
    expect(deveExibirAcaoProdutoSgi({ ...exclusive, status: 'RASCUNHO' })).toBe(false)
    expect(deveExibirAcaoProdutoSgi({ ...exclusive, numeroLancamento: null })).toBe(true)
    expect(deveExibirAcaoProdutoSgi(detalhe)).toBe(false)
    expect(deveExibirAcaoProdutoSgi({
      ...exclusive,
      produtoSgi: {
        status: 'CONCLUIDO', etapa: 'CONCLUIDO', nomeProduto: 'Produto', custo: 1, preco: 2,
        produtoIdSgi: '39880', codigoSgi: '21188', tentativas: 1, erroCodigo: null,
        erroMensagem: null, solicitadoEm: '', iniciadoEm: '', concluidoEm: '', atualizadoEm: '',
      },
    })).toBe(false)
  })
  it('solicita a criação SGI na rota específica e devolve o estado assíncrono', async () => {
    const produtoSgi = {
      status: 'PENDENTE' as const,
      etapa: 'NAO_INICIADO' as const,
      nomeProduto: 'LEBEBE EXCLUSIVE (PORTÃO 123456)',
      custo: 100,
      preco: 200,
      produtoIdSgi: null,
      codigoSgi: null,
      tentativas: 0,
      erroCodigo: null,
      erroMensagem: null,
      solicitadoEm: '2026-08-14T10:00:00Z',
      iniciadoEm: null,
      concluidoEm: null,
      atualizadoEm: '2026-08-14T10:00:00Z',
    }
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true, produtoSgi }), {
      status: 202,
      headers: { 'Content-Type': 'application/json' },
    }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(solicitarProdutoSgiGestao(PEDIDO)).resolves.toEqual(produtoSgi)
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/pedidos-personalizados/pedidos/${PEDIDO}/produto-sgi`,
      { method: 'POST' }
    )
    vi.unstubAllGlobals()
  })

  it('identifica a renomeação pendente e a conclusão devolvida no refetch', () => {
    const renomeacaoPendente = {
      status: 'CONCLUIDO' as const,
      etapa: 'CONCLUIDO' as const,
      nomeProduto: 'LEBEBE EXCLUSIVE (FEIRA LUCAS)',
      custo: 100,
      preco: 200,
      produtoIdSgi: '1',
      codigoSgi: '21265',
      operacaoPendente: 'RENOMEAR_PRODUTO' as const,
      lancamentoAplicadoEm: null,
      statusRenomeacao: 'PROCESSANDO' as const,
      tentativas: 1,
      erroCodigo: null,
      erroMensagem: null,
      solicitadoEm: '',
      iniciadoEm: '',
      concluidoEm: '',
      atualizadoEm: '',
    }
    const concluida = {
      ...renomeacaoPendente,
      nomeProduto: 'LEBEBE EXCLUSIVE (FEIRA 65459 LUCAS)',
      operacaoPendente: null,
      lancamentoAplicadoEm: '2026-09-11T12:00:00Z',
      statusRenomeacao: 'CONCLUIDO' as const,
    }
    const comErro = { ...renomeacaoPendente, statusRenomeacao: 'ERRO' as const }

    expect(renomeacaoProdutoSgiEstaPendente(renomeacaoPendente)).toBe(true)
    expect(renomeacaoProdutoSgiFoiConcluida(renomeacaoPendente)).toBe(false)
    expect(renomeacaoProdutoSgiEstaPendente(concluida)).toBe(false)
    expect(renomeacaoProdutoSgiFoiConcluida(concluida)).toBe(true)
    expect(renomeacaoProdutoSgiEstaPendente(comErro)).toBe(false)
    expect(concluida.nomeProduto).toBe('LEBEBE EXCLUSIVE (FEIRA 65459 LUCAS)')
  })

  it('mantém o polling da renomeação contido ao estado pendente e limpa o interval ao concluir ou falhar', () => {
    const componente = readFileSync(path.resolve('src/components/pedidos-personalizados/GestaoPedidosPersonalizados.tsx'), 'utf8')
    expect(componente).toContain('renomeacaoProdutoSgiEstaPendente(item.produtoSgi)')
    expect(componente).toContain('renomeacoesPendentesRef.current.add(pedido.id)')
    expect(componente).toContain("pedido.produtoSgi?.statusRenomeacao === 'ERRO'")
    expect(componente).toContain('return iniciarPollingPedidos(async signal =>')
    expect(componente).toContain("produtosSgiAtualizadosNaSessao.has(item.id) ? 'Produto SGI atualizado' : 'Produto SGI criado'")
  })
  it('converte detalhe sem perder IDs, ordem, medidas, cores e anexos', () => {
    const formulario = detalheParaFormulario(detalhe)
    expect(formulario).toMatchObject({ unidade: 'portao', consultora: 'ANA', cliente: 'CLIENTE' })
    expect(formulario.tapetes[0]).toMatchObject({ tapeteId: TAPETE, dimensao1Metros: '2,00', dimensao2Metros: '3,00', corIds: [COR] })
  })

  it('reabre o pedido com o Tipo persistido como fonte de verdade, não com base em cores.length', () => {
    const detalheCatalogo: PedidoDetalhe = {
      ...detalhe,
      tapetes: [{ ...detalhe.tapetes[0], tipo: 'CATALOGO', cores: [] }],
    }
    expect(detalheParaFormulario(detalheCatalogo).tapetes[0].tipo).toBe('CATALOGO')
    expect(detalheParaFormulario(detalhe).tapetes[0].tipo).toBe('PERSONALIZADO')
  })

  it('deriva a classificação guiada do Tipo persistido, sem exigir nova resposta ao reabrir um pedido salvo', () => {
    const detalheCatalogo: PedidoDetalhe = {
      ...detalhe,
      tapetes: [{ ...detalhe.tapetes[0], tipo: 'CATALOGO', cores: [] }],
    }
    expect(detalheParaFormulario(detalheCatalogo).tapetes[0]).toMatchObject({ existeNoCatalogo: true, identicoReferencia: true })
  })

  it('deriva "existe no catálogo = Sim, terá alterações" (cenário 3) para um Personalizado legado com coleção/referência já preenchidas', () => {
    // `detalhe` já tem tipo PERSONALIZADO com nomeColecaoCatalogo/referenciaCatalogo preenchidos.
    expect(detalheParaFormulario(detalhe).tapetes[0]).toMatchObject({ existeNoCatalogo: true, identicoReferencia: false })
  })

  it('deriva "não está no catálogo" para um Personalizado legado sem nenhum dado de catálogo', () => {
    const detalheSemCatalogo: PedidoDetalhe = {
      ...detalhe,
      tapetes: [{ ...detalhe.tapetes[0], nomeColecaoCatalogo: null, referenciaCatalogo: null }],
    }
    expect(detalheParaFormulario(detalheSemCatalogo).tapetes[0]).toMatchObject({ existeNoCatalogo: false, identicoReferencia: null })
  })

  it('valida antecipadamente os requisitos de cada transicao', () => {
    const base = { destino: 'AGUARDANDO LAYOUT' as const, numeroPedidoCompra: '', dataPedidoFornecedor: '', comprador: '', dataEntrega: '', dataRecebimento: '', justificativa: '' }
    expect(requisitosPendentesTransicao(detalhe, base)).toHaveLength(3)
    expect(requisitosPendentesTransicao(detalhe, { ...base, numeroPedidoCompra: '00123', dataPedidoFornecedor: '2026-08-07', comprador: 'ANA' })).toEqual([])
    expect(requisitosPendentesTransicao({ ...detalhe, status: 'AGUARDANDO LAYOUT' }, { ...base, destino: 'AGUARDANDO APROVAÇÃO DO CLIENTE' })).toHaveLength(1)
    const comAnexo = { ...detalhe, status: 'AGUARDANDO APROVAÇÃO DO CLIENTE' as const, tapetes: [{ ...detalhe.tapetes[0], anexos: [{ anexoId: 'a', slot: 1 as const, nomeOriginal: 'a.pdf', mime: 'application/pdf', tamanho: 1, createdAt: null }] }] }
    expect(requisitosPendentesTransicao(comAnexo, { ...base, destino: 'EM PRODUÇÃO' })).toHaveLength(1)
    expect(requisitosPendentesTransicao(comAnexo, { ...base, destino: 'EM PRODUÇÃO', dataEntrega: '2026-08-20' })).toEqual([])
    expect(requisitosPendentesTransicao({ ...detalhe, status: 'EM PRODUÇÃO' }, { ...base, destino: 'RECEBIDO' })).toHaveLength(1)
  })

  it.each([
    ['VENDA FECHADA', 'AGUARDANDO LAYOUT', ['numeroPedidoCompra', 'dataPedidoFornecedor', 'comprador']],
    ['VENDA FECHADA', 'EM PRODUÇÃO', ['numeroPedidoCompra', 'dataPedidoFornecedor', 'comprador', 'dataEntrega']],
    ['AGUARDANDO LAYOUT', 'AGUARDANDO APROVAÇÃO DO CLIENTE', []],
    ['AGUARDANDO APROVAÇÃO DO CLIENTE', 'AGUARDANDO LAYOUT', []],
    ['AGUARDANDO APROVAÇÃO DO CLIENTE', 'EM PRODUÇÃO', ['dataEntrega']],
    ['EM PRODUÇÃO', 'RECEBIDO', ['dataRecebimento']],
    ['EM PRODUÇÃO', 'CANCELADO', ['justificativa']],
  ] as const)('associa os erros aos campos de %s → %s', (status, destino, campos) => {
    const pedido = { ...detalhe, status, fornecedor: { chave: 'decorisi', nome: 'Decorisi' } }
    const transicao = { destino, numeroPedidoCompra: '', dataPedidoFornecedor: '', comprador: '', dataEntrega: '', dataRecebimento: '', justificativa: '' }
    expect(Object.keys(errosCamposTransicao(pedido, transicao))).toEqual(campos)
    const preenchida = { ...transicao, numeroPedidoCompra: '00123', dataPedidoFornecedor: '2026-08-07', comprador: 'ANA', dataEntrega: '2026-08-20', dataRecebimento: '2026-08-20', justificativa: 'Solicitação do cliente' }
    expect(errosCamposTransicao(pedido, preenchida)).toEqual({})
  })

  it('separa a pendência de anexo Moriah dos erros dos campos do modal', () => {
    const transicao = { destino: 'EM PRODUÇÃO' as const, numeroPedidoCompra: '', dataPedidoFornecedor: '', comprador: '', dataEntrega: '', dataRecebimento: '', justificativa: '' }
    expect(errosCamposTransicao({ ...detalhe, status: 'AGUARDANDO APROVAÇÃO DO CLIENTE' }, transicao)).toEqual({
      anexos: 'Adicione pelo menos um anexo ao pedido.',
      dataEntrega: 'Informe a previsão de data de entrega do fornecedor.',
    })
  })

  it.each(['moriah_tapetes', 'decorisi', 'lebebe_exclusive'])('marca lançamento na etapa correta de %s', (chave) => {
    const pedido = { ...detalhe, fornecedor: { chave, nome: chave }, status: chave === 'lebebe_exclusive' ? 'VENDA FECHADA' as const : 'RASCUNHO' as const, numeroLancamento: null }
    const transicao = { destino: chave === 'lebebe_exclusive' ? 'EM PRODUÇÃO' as const : 'VENDA FECHADA' as const, numeroPedidoCompra: '00123', dataPedidoFornecedor: '2026-08-07', comprador: 'ANA', dataEntrega: '2026-08-20', dataRecebimento: '', justificativa: '' }
    const erros = errosCamposTransicao(pedido, transicao)
    expect(erros.numeroLancamento).toBeTruthy()
    expect(errosCamposTransicao({ ...pedido, numeroLancamento: '000001' }, transicao).numeroLancamento).toBeUndefined()
  })

  it('exige lançamento antes de fechar uma venda', () => {
    const transicao = { destino: 'VENDA FECHADA' as const, numeroPedidoCompra: '', dataPedidoFornecedor: '', comprador: '', dataEntrega: '', dataRecebimento: '', justificativa: '' }
    const semLancamento = { ...detalhe, status: 'RASCUNHO' as const, numeroLancamento: null }
    expect(requisitosPendentesTransicao(semLancamento, transicao)).toEqual([
      'Informe um número de lançamento válido antes de fechar a venda.',
    ])
    expect(requisitosPendentesTransicao({ ...semLancamento, numeroLancamento: '000001' }, transicao)).toEqual([])
  })

  it('monta atualização comercial só com identificação, nunca tapetes', () => {
    const payload = payloadAtualizacaoComercial(detalheParaFormulario(detalhe), 4)
    expect(payload).toEqual({ expectedVersion: 4, unidade: 'portao', consultora: 'ANA', cliente: 'CLIENTE', telefone: '41999999999', numeroLancamento: '000001' })
    expect(payload).not.toHaveProperty('tapetes')
  })

  it('monta atualização de produtos com expectedVersion e IDs persistidos, nunca identificação', () => {
    const payload = payloadAtualizacaoProdutos(detalheParaFormulario(detalhe), 4)
    expect(payload).toMatchObject({ expectedVersion: 4, tapetes: [{ id: TAPETE, ordem: 1 }] })
    expect(payload).not.toHaveProperty('unidade')
    expect(payload).not.toHaveProperty('consultora')
    expect(payload).not.toHaveProperty('telefone')
    expect(JSON.stringify(payload)).not.toMatch(/dataEntrega|comprador|status/)
  })

  it('preserva a ordem da seleção quando a ordem global das cores é maior que o limite', () => {
    const tresCores = {
      ...detalhe,
      tapetes: [{
        ...detalhe.tapetes[0],
        cores: [
          detalhe.tapetes[0].cores[0],
          { id: COR_15, ordem: 2, numero: '15', codigo: 'K-15', nome: 'Grafite' },
          { id: COR_29, ordem: 3, numero: '29', codigo: 'K-29', nome: 'Marrom' },
        ],
      }],
    }
    const payload = payloadAtualizacaoProdutos(detalheParaFormulario(tresCores), tresCores.version)

    expect(payload.tapetes[0].cores).toEqual([
      { id: COR, ordem: 1 },
      { id: COR_15, ordem: 2 },
      { id: COR_29, ordem: 3 },
    ])
  })

  it('gera o resumo persistido pelo helper aprovado sem telefone, IDs, anexos ou controle técnico', () => {
    const resumo = gerarResumoFornecedorDetalhe(detalhe) ?? ''
    expect(resumo).toContain('UNIDADE: PORTÃO')
    expect(resumo).toContain('TAPETE 1')
    expect(resumo).toContain('01 - K-01 - Grafite')
    expect(resumo).not.toContain(detalhe.telefone ?? '')
    expect(resumo).not.toContain(PEDIDO)
    expect(resumo).not.toMatch(/ANEXO|VERSÃO|ALTERAÇÃO DE LAYOUT/i)
  })

  it('resumo de rascunho da Exclusive traz produto/referência/quantidade sem nenhum custo ou preço de venda', () => {
    const exclusive: PedidoDetalhe = {
      ...detalhe,
      fornecedor: { chave: 'lebebe_exclusive', nome: 'LEBEBE EXCLUSIVE' },
      status: 'RASCUNHO',
      itens: [{
        id: 'item-1', produtoId: 'p', ordem: 1, quantidade: 2, nomeOuLetra: 'MARIA',
        colecao: 'COLECAO', descricao: 'Produto Exclusive', referencia: 'REF-EXCLUSIVE-1',
        precoUnitario: 199.9, custoUnitario: 89.5, totalVenda: 399.8, totalCusto: 179,
      }],
    }
    const resumoRascunho = gerarResumoRascunhoDetalhe(exclusive) ?? ''
    expect(resumoRascunho).toContain('UNIDADE: PORTÃO')
    expect(resumoRascunho).toContain('CONSULTORA: ANA')
    expect(resumoRascunho).toContain('CLIENTE: CLIENTE')
    expect(resumoRascunho).toContain('PRODUTO: Produto Exclusive')
    expect(resumoRascunho).toContain('REFERÊNCIA: REF-EXCLUSIVE-1')
    expect(resumoRascunho).toContain('QUANTIDADE: 2')
    expect(resumoRascunho).not.toMatch(/CUSTO|PREÇO|FORNECEDOR|LEBEBE EXCLUSIVE|89,50|179,00|199,90|399,80|MARIA/)

    const resumoCompleto = gerarResumoFornecedorDetalhe(exclusive) ?? ''
    expect(resumoCompleto).not.toMatch(/CUSTO|PREÇO|FORNECEDOR|LEBEBE EXCLUSIVE|89,50|179,00|199,90|399,80/)
    expect(resumoCompleto).toContain('NOME OU LETRA: MARIA')
  })

  it('serializa filtros e paginação na listagem', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ ok: true, itens: [], pagina: 2, totalPaginas: 2, totalRegistros: 21, limite: 20 }), { status: 200 }))
    await listarPedidosGestao({
      fornecedor: '', cliente: 'Bebê', consultora: '', numeroLancamento: '000001', status: '', unidade: 'portao', dataInicial: '', dataFinal: '',
      dataPedidoFornecedorInicial: '2026-08-01', dataPedidoFornecedorFinal: '2026-08-15',
      dataEntregaInicial: '2026-08-20', dataEntregaFinal: '2026-08-31',
      situacaoPrazo: 'PRESTES A VENCER', tipoTapete: '',
    }, 2)
    expect(String(fetchMock.mock.calls[0][0])).toContain('page=2')
    expect(String(fetchMock.mock.calls[0][0])).toContain('numeroLancamento=000001')
    expect(String(fetchMock.mock.calls[0][0])).toContain('dataPedidoFornecedorInicial=2026-08-01')
    expect(String(fetchMock.mock.calls[0][0])).toContain('dataEntregaFinal=2026-08-31')
    expect(String(fetchMock.mock.calls[0][0])).toContain('situacaoPrazo=PRESTES+A+VENCER')
    fetchMock.mockRestore()
  })

  it('usa PATCH e expectedVersion para atualização comercial', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ ok: true, version: 5 }), { status: 200 }))
    const payload = payloadAtualizacaoComercial(detalheParaFormulario(detalhe), 4)
    await expect(atualizarComercialGestao(PEDIDO, payload)).resolves.toBe(5)
    expect(fetchMock.mock.calls[0][0]).toBe(`/api/pedidos-personalizados/pedidos/${PEDIDO}/comercial`)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'PATCH' })
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({ expectedVersion: 4 })
    fetchMock.mockRestore()
  })

  it('usa PATCH e expectedVersion para atualização de produtos, em rota própria', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ ok: true, version: 5 }), { status: 200 }))
    const payload = payloadAtualizacaoProdutos(detalheParaFormulario(detalhe), 4)
    await expect(atualizarProdutosGestao(PEDIDO, payload)).resolves.toBe(5)
    expect(fetchMock.mock.calls[0][0]).toBe(`/api/pedidos-personalizados/pedidos/${PEDIDO}/produtos`)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'PATCH' })
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({ expectedVersion: 4 })
    fetchMock.mockRestore()
  })

  it('mostra a mensagem específica devolvida nos problemas de validação', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      ok: false,
      erro: 'DADOS_INVALIDOS',
      mensagem: 'Revise os dados informados.',
      problemas: [{
        codigo: 'ORDEM_COR_INVALIDA',
        campo: 'tapetes.0.cores.1.ordem',
        mensagem: 'A ordem da cor deve estar entre 1 e 6.',
      }],
    }), { status: 422 }))
    const payload = payloadAtualizacaoProdutos(detalheParaFormulario(detalhe), 4)

    await expect(atualizarProdutosGestao(PEDIDO, payload)).rejects.toThrow(
      'A ordem da cor deve estar entre 1 e 6.'
    )
    fetchMock.mockRestore()
  })

  it('monta o formulário administrativo somente com os campos confirmados no schema', () => {
    const estado = detalheParaAdministrativo({
      ...detalhe,
      numeroLancamento: '000001',
      dataEntrega: '2026-08-20',
      dataPedidoFornecedor: '2026-08-07',
      numeroPedidoCompra: '00001',
      comprador: 'ANA SILVA',
    })
    expect(estado).toEqual({
      dataEntrega: '2026-08-20',
      dataPedidoFornecedor: '2026-08-07',
      numeroPedidoCompra: '00001',
      comprador: 'ANA SILVA',
    })
    expect(estado).not.toHaveProperty('numeroPedido')
    expect(estado).not.toHaveProperty('dataPedido')
  })

  it('valida limites e datas reais do contrato administrativo atual', () => {
    expect(validarAdministrativo({
      dataEntrega: '2028-02-29', dataPedidoFornecedor: '',
      numeroPedidoCompra: '00001', comprador: 'ANA MARIA',
    })).toEqual({})
    expect(validarAdministrativo({
      dataEntrega: '31/02/2026', dataPedidoFornecedor: '2026-08-07',
      numeroPedidoCompra: '1'.repeat(6), comprador: 'A1',
    })).toEqual({
      numeroPedidoCompra: expect.any(String),
      comprador: expect.any(String),
      dataEntrega: expect.any(String),
    })
  })

  it('rejeita data do pedido ao fornecedor futura na validação administrativa', () => {
    const erros = validarAdministrativo({
      dataEntrega: '2026-08-10', dataPedidoFornecedor: '2099-01-01',
      numeroPedidoCompra: '00001', comprador: 'ANA MARIA',
    })
    expect(erros.dataPedidoFornecedor).toContain('não pode ser futura')
  })

  it('bloqueia intervalos de filtro invertidos antes da requisição', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    await expect(listarPedidosGestao({
      fornecedor: '', cliente: '', consultora: '', numeroLancamento: '', status: '', unidade: '', dataInicial: '', dataFinal: '',
      dataPedidoFornecedorInicial: '2026-08-10', dataPedidoFornecedorFinal: '2026-08-01',
      dataEntregaInicial: '', dataEntregaFinal: '',
      situacaoPrazo: '', tipoTapete: '',
    }, 1)).rejects.toThrow('pedido ao fornecedor')
    expect(fetchMock).not.toHaveBeenCalled()
    fetchMock.mockRestore()
  })

  it('preserva zeros, status e layout atuais no payload administrativo atômico', () => {
    const payload = payloadAtualizacaoAdministrativa(detalhe, {
      dataEntrega: '', dataPedidoFornecedor: '2026-08-07',
      numeroPedidoCompra: '00012', comprador: ' ana  silva ',
    })
    expect(payload).toMatchObject({
      expectedVersion: 4,
      numeroPedidoCompra: '00012',
      comprador: 'ANA SILVA',
      status: 'VENDA FECHADA',
      layoutTapetes: [{ tapeteId: TAPETE, teveAlteracaoLayout: true, quantidadeAlteracoesLayout: 2 }],
    })
    expect(payload).not.toHaveProperty('numeroPedido')
    expect(payload).not.toHaveProperty('numeroLancamento')
    expect(payload).not.toHaveProperty('dataPedido')
    expect(payload).not.toHaveProperty('createdAt')
  })

  it('usa somente a rota administrativa aprovada, PATCH e expectedVersion', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ ok: true, version: 5 }), { status: 200 }))
    const payload = payloadAtualizacaoAdministrativa(detalhe, detalheParaAdministrativo(detalhe))
    await expect(atualizarAdministrativoGestao(PEDIDO, payload)).resolves.toBe(5)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toBe(`/api/pedidos-personalizados/pedidos/${PEDIDO}/administrativo`)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'PATCH' })
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({ expectedVersion: 4, status: 'VENDA FECHADA' })
    fetchMock.mockRestore()
  })

  it.each([
    [401, 'Sua sessão expirou. Entre novamente.'],
    [403, 'Você não possui acesso à gestão de pedidos personalizados.'],
    [404, 'Pedido não encontrado ou fora do seu escopo.'],
    [409, 'Este pedido foi alterado por outra pessoa. Recarregue os dados antes de continuar.'],
  ])('traduz HTTP %s da atualização administrativa sem expor resposta técnica', async (status, mensagem) => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ mensagem: 'select segredo' }), { status }))
    const payload = payloadAtualizacaoAdministrativa(detalhe, detalheParaAdministrativo(detalhe))
    await expect(atualizarAdministrativoGestao(PEDIDO, payload)).rejects.toThrow(mensagem)
    await expect(atualizarAdministrativoGestao(PEDIDO, payload)).rejects.not.toThrow('select segredo')
    fetchMock.mockRestore()
  })

  it('mantém detalhe/comercial responsivos e administração em modal separado', () => {
    const componente = readFileSync(path.resolve('src/components/pedidos-personalizados/GestaoPedidosPersonalizados.tsx'), 'utf8')
    const anexos = readFileSync(path.resolve('src/components/pedidos-personalizados/AnexosTapete.tsx'), 'utf8')
    expect(componente).toContain('lg:!w-[80vw]')
    expect(componente).toContain('sm:!w-[90vw]')
    expect(componente).toContain('overflow-x-hidden')
    expect(componente).toContain('Editar dados administrativos')
    expect(componente).toContain('Salvar dados administrativos')
    expect(componente).toContain('pedido de compra')
    expect(componente).toContain('dataPedidoFornecedor')
    expect(componente).toContain('dataEntrega')
    expect(componente).toContain('type="date"')
    expect(componente).toContain('maxLength={5}')
    expect(componente).toContain('bg-gradient-to-r')
    expect(componente).toContain('tomStatus(item.status)')
    expect(componente).toContain('Resumo para o fornecedor')
    expect(componente).toContain('Resumo pra por na venda')
    expect(componente).toContain("resumoEmRascunho = detalhe?.status === 'RASCUNHO'")
    expect(componente).toContain('COPIAR RESUMO')
    expect(componente).toContain('CheckCircle2')
    expect(componente).toContain('mt-6 border-t border-slate-200 pt-5')
    expect(componente).not.toContain('Não disponível no schema')
    expect(componente).not.toMatch(/label="Número do pedido"/)
    expect(componente).not.toMatch(/label="Data do pedido"/)
    expect(anexos).toContain('CheckCircle2')
    expect(anexos).toContain('border-emerald-200')
    expect(componente).toContain('id="gestao-lancamento"')
    expect(componente).not.toContain('id="admin-lancamento"')
    expect(componente).toContain('pendenciasTransicao.length > 0')
    expect(componente).toContain('id="transicao-data-recebimento"')
    expect(componente).toContain('setFiltrosAplicados({ ...filtros })')
    expect(componente).toContain('sm:h-[90vh]')
  })

  it('protege a página de gestão e mantém o item no menu central', () => {
    const page = readFileSync(path.resolve('src/app/pedidos-personalizados/page.tsx'), 'utf8')
    const catalogo = readFileSync(path.resolve('src/lib/auth/modulos-app.ts'), 'utf8')
    const menu = catalogo.slice(catalogo.indexOf('export const NAVIGATION_GROUPS'), catalogo.indexOf('export const PROFILE_CONTROLLED_MODULE_KEYS'))
    expect(page).toContain("checkModuleAndWindowAccess('pedidos_personalizados_gestao')")
    expect(menu).toContain("navigationItem('pedidos_personalizados_gestao'")
  })
})
