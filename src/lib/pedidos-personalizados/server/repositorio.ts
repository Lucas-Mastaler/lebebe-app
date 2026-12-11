import type { SupabaseClient } from '@supabase/supabase-js'
import { escaparTermoIlike } from '@/lib/atendimento-presencial/clientes'
import type {
  ParametrosAtualizarDadosComerciaisLebebeExclusiveRpc,
  ParametrosAtualizarDadosComerciaisMoriahRpc,
  ParametrosAtualizarPedidoAdministrativoRpc,
  ParametrosAtualizarProdutosLebebeExclusiveRpc,
  ParametrosAtualizarProdutosMoriahRpc,
  ParametrosCriarPedidoPersonalizadoLebebeExclusiveRpc,
  ParametrosCriarPedidoPersonalizadoMoriahRpc,
  ParametrosTransicionarPedidoPersonalizadoRpc,
  ProdutoCatalogoMoriah,
  ProdutoCatalogoLebebeExclusive,
  StatusPedidoPersonalizado,
} from '../tipos'
import { STATUS_PEDIDO_PERSONALIZADO } from '../constantes'
import type { UnidadeEscopoPedido } from './contexto'
import { adicionarDiasIso, dataOperacionalBrasil } from '../prazo'
import type { DadosAdministrativosNormalizados, FiltrosPedidos } from './validacao-api'
import { proximoDiaIso } from './validacao-api'

type ResultadoBanco<T> = { data: T; error: null } | { data: null; error: { code?: string; message?: string } }

type ProdutoCatalogoRow = {
  id: string
  codigo: string
  descricao: string
  ordem: number
  produto_id_sgi: number | null
  sgi_produtos_cache: { preco: string | number | null; ativo: boolean | null; fora_linha: boolean | null } | null
}

/** Converte `sgi_produtos_cache.preco` (numeric do Postgres) para centavos inteiros, sem duplicar a regra de arredondamento monetário do cálculo de valor cobrado. */
function precoM2ParaCentavos(preco: string | number): number | null {
  const numero = typeof preco === 'number' ? preco : Number(preco)
  if (!Number.isFinite(numero) || numero < 0) return null
  return Math.round(numero * 100)
}

/** Preço só é considerado válido para cobrança quando o produto SGI está ativo, em linha e com preço definido. */
function produtoParaCatalogo(row: ProdutoCatalogoRow): ProdutoCatalogoMoriah {
  const sgi = row.sgi_produtos_cache
  const precoValido = sgi !== null && sgi.ativo === true && sgi.fora_linha === false && sgi.preco !== null
  return {
    id: row.id,
    codigo: row.codigo as ProdutoCatalogoMoriah['codigo'],
    descricao: row.descricao,
    produtoIdSgi: row.produto_id_sgi,
    precoM2Centavos: precoValido ? precoM2ParaCentavos(sgi.preco as string | number) : null,
  }
}

export type FornecedorCatalogo = {
  id: string
  chave: string
  nome: string
}

export type CorCatalogo = {
  id: string
  numero: string
  codigo: string
  nome: string
  ordem: number
}

export type CatalogosPedidos = {
  fornecedor: FornecedorCatalogo
  produtos: ProdutoCatalogoMoriah[]
  cores: CorCatalogo[]
}

export type PedidoEscopoRow = {
  id: string
  unidade_id: string
  status: StatusPedidoPersonalizado
  version: number
  numero_lancamento: string | null
  telefone_normalizado: string | null
  data_entrega: string | null
  data_pedido_fornecedor: string | null
  numero_pedido_compra: string | null
  comprador: string | null
  fornecedor: { chave: 'moriah_tapetes' | 'lebebe_exclusive' | 'decorisi' } | null
}

export type TapeteCriadoRow = {
  id: string
  ordem: number
}

export type ObservacaoRow = {
  id: string
  texto: string
  created_at: string
  usuario: { email: string } | null
}

export type ResultadoCriacaoRpc = {
  pedido_id: string
  version: number
  reutilizado: boolean
  tapetes: unknown
}

export type ResultadoCriacaoExclusiveRpc = {
  pedido_id: string
  version: number
  reutilizado: boolean
  itens: unknown
}

export type ResultadoAtualizacaoDadosComerciaisRpc = {
  version: number
}

export type ResultadoAtualizacaoProdutosMoriahRpc = {
  version: number
  tapetes: unknown
}

export type ResultadoAtualizacaoProdutosLebebeExclusiveRpc = {
  version: number
  itens: unknown
}

export type ResultadoAtualizacaoAdministrativaRpc = {
  version: number
}

export type ResultadoTransicaoStatusRpc = {
  evento_id: string
  status: StatusPedidoPersonalizado
  version: number
}

export type StatusIntegracaoProdutoSgi = 'PENDENTE' | 'PROCESSANDO' | 'ERRO' | 'CONCLUIDO'
export type OperacaoProdutoSgi = 'CRIAR_PRODUTO' | 'RENOMEAR_PRODUTO'

export type EtapaIntegracaoProdutoSgi =
  | 'NAO_INICIADO'
  | 'PRODUTO_DUPLICADO'
  | 'PRODUTO_RENOMEADO'
  | 'CUSTO_CRIADO'
  | 'CUSTO_FINALIZADO'
  | 'PRECO_ATUALIZADO'
  | 'CONCLUIDO'

export type IntegracaoProdutoSgiRow = {
  pedido_id: string
  status_integracao: StatusIntegracaoProdutoSgi
  etapa: EtapaIntegracaoProdutoSgi
  modelo_produto_id_sgi: string
  modelo_nome_esperado: string
  unidade_snapshot: string
  cliente_snapshot: string | null
  operacao_pendente: OperacaoProdutoSgi | null
  lancamento_aplicado_em: string | null
  numero_lancamento_snapshot: string | null
  status_renomeacao: 'NAO_SOLICITADA' | 'PENDENTE' | 'PROCESSANDO' | 'ERRO' | 'CONCLUIDO'
  erro_renomeacao_codigo: string | null
  erro_renomeacao_mensagem: string | null
  nome_produto_sgi: string
  custo_enviado: string | number
  preco_enviado: string | number
  produto_id_sgi: string | null
  codigo_sgi: string | null
  procedimento_custo_sgi: string | null
  numero_lancamento_entrada_sgi: string | null
  documento_entrada_id_sgi: string | null
  procedimento_finalizacao_sgi: string | null
  tabela_preco_id_sgi: string | null
  item_tabela_preco_id_sgi: string | null
  claim_token: string | null
  claim_expira_em: string | null
  tentativas: number
  erro_codigo: string | null
  erro_mensagem: string | null
  eventos: unknown[]
  solicitado_em: string
  iniciado_em: string | null
  concluido_em: string | null
  updated_at: string
}

export type CheckpointProdutoSgi = {
  pedidoId: string
  claimToken: string
  statusIntegracao: 'PROCESSANDO' | 'ERRO' | 'CONCLUIDO'
  etapa: EtapaIntegracaoProdutoSgi
  produtoIdSgi?: string | null
  codigoSgi?: string | null
  procedimentoCustoSgi?: string | null
  numeroLancamentoEntradaSgi?: string | null
  documentoEntradaIdSgi?: string | null
  procedimentoFinalizacaoSgi?: string | null
  tabelaPrecoIdSgi?: string | null
  itemTabelaPrecoIdSgi?: string | null
  erroCodigo?: string | null
  erroMensagem?: string | null
  eventoDetalhes?: Record<string, unknown>
}

function primeiraLinhaRpc<T>(data: unknown): T | null {
  return Array.isArray(data) && data.length > 0 ? data[0] as T : null
}

export class RepositorioPedidosPersonalizados {
  constructor(private readonly supabase: SupabaseClient) {}

  async carregarCatalogos(): Promise<ResultadoBanco<CatalogosPedidos>> {
    const fornecedorResult = await this.supabase
      .from('pedidos_personalizados_fornecedores')
      .select('id, chave, nome')
      .eq('chave', 'moriah_tapetes')
      .eq('disponivel', true)
      .maybeSingle()

    if (fornecedorResult.error || !fornecedorResult.data) {
      return { data: null, error: fornecedorResult.error ?? { message: 'CATALOGO_INDISPONIVEL' } }
    }

    const fornecedor = fornecedorResult.data as FornecedorCatalogo
    const [produtosResult, coresResult] = await Promise.all([
      this.supabase
        .from('pedidos_personalizados_produtos')
        .select('id, codigo, descricao, ordem, produto_id_sgi, sgi_produtos_cache(preco, ativo, fora_linha)')
        .eq('fornecedor_id', fornecedor.id)
        .eq('ativo', true)
        .order('ordem', { ascending: true }),
      this.supabase
        .from('pedidos_personalizados_cores')
        .select('id, numero, codigo, nome, ordem')
        .eq('fornecedor_id', fornecedor.id)
        .eq('ativo', true)
        .order('ordem', { ascending: true }),
    ])

    if (produtosResult.error) return { data: null, error: produtosResult.error }
    if (coresResult.error) return { data: null, error: coresResult.error }

    return {
      data: {
        fornecedor,
        produtos: ((produtosResult.data ?? []) as unknown as ProdutoCatalogoRow[]).map(produtoParaCatalogo),
        cores: (coresResult.data ?? []) as CorCatalogo[],
      },
      error: null,
    }
  }

  async listarFornecedoresDisponiveis(): Promise<ResultadoBanco<FornecedorCatalogo[]>> {
    const { data, error } = await this.supabase
      .from('pedidos_personalizados_fornecedores')
      .select('id, chave, nome')
      .eq('disponivel', true)
      .in('chave', ['moriah_tapetes', 'lebebe_exclusive'])
      .order('ordem', { ascending: true })
    return error
      ? { data: null, error }
      : { data: (data ?? []) as FornecedorCatalogo[], error: null }
  }

  async buscarCatalogoLebebeExclusive(filtros: {
    colecao: string | null
    descricao: string | null
    referencia: string | null
    pagina: number
  }, registrarPerformance?: (metricas: { fornecedorMs: number; consultaMs: number; transformacaoMs: number }) => void): Promise<ResultadoBanco<{ itens: ProdutoCatalogoLebebeExclusive[]; total: number }>> {
    const inicioFornecedor = performance.now()
    const fornecedor = await this.supabase
      .from('pedidos_personalizados_fornecedores')
      .select('id')
      .eq('chave', 'lebebe_exclusive')
      .eq('disponivel', true)
      .maybeSingle()
    const fornecedorMs = performance.now() - inicioFornecedor
    if (fornecedor.error || !fornecedor.data) {
      return { data: null, error: fornecedor.error ?? { message: 'CATALOGO_INDISPONIVEL' } }
    }

    let query = this.supabase
      .from('pedidos_personalizados_produtos')
      .select(`
        id, descricao, ordem,
        catalogo:pedidos_personalizados_lebebe_exclusive_catalogo!inner(
          colecao, referencia, preco_unitario,
          colecao_busca, descricao_busca, referencia_busca
        )
      `, { count: 'exact' })
      .eq('fornecedor_id', fornecedor.data.id)
      .eq('ativo', true)

    if (filtros.colecao) {
      query = query.ilike('catalogo.colecao_busca', `%${escaparTermoIlike(filtros.colecao)}%`)
    }
    if (filtros.descricao) {
      query = query.ilike('catalogo.descricao_busca', `%${escaparTermoIlike(filtros.descricao)}%`)
    }
    if (filtros.referencia) {
      query = query.ilike('catalogo.referencia_busca', `%${escaparTermoIlike(filtros.referencia)}%`)
    }

    const inicioConsulta = performance.now()
    const limite = 30
    const inicioPagina = (filtros.pagina - 1) * limite
    const { data, error, count } = await query.order('ordem', { ascending: true }).range(inicioPagina, inicioPagina + limite - 1)
    const consultaMs = performance.now() - inicioConsulta
    if (error) return { data: null, error }
    const inicioTransformacao = performance.now()
    const itens = (data ?? []).map((row) => {
      const catalogo = (Array.isArray(row.catalogo) ? row.catalogo[0] : row.catalogo) as {
        colecao: string
        referencia: string
        preco_unitario: string | number
      }
      return {
        id: row.id,
        colecao: catalogo.colecao,
        descricao: row.descricao,
        referencia: catalogo.referencia,
        precoUnitario: Number(catalogo.preco_unitario),
      }
    })
    const transformacaoMs = performance.now() - inicioTransformacao
    registrarPerformance?.({ fornecedorMs, consultaMs, transformacaoMs })
    return {
      data: { itens, total: count ?? 0 },
      error: null,
    }
  }

  async criar(parametros: ParametrosCriarPedidoPersonalizadoMoriahRpc): Promise<ResultadoBanco<ResultadoCriacaoRpc>> {
    const { data, error } = await this.supabase.rpc('criar_pedido_personalizado_moriah', parametros)
    if (error) return { data: null, error }
    const retorno = (Array.isArray(data) ? data[0] : data) as ResultadoCriacaoRpc | null
    return retorno ? { data: retorno, error: null } : { data: null, error: { message: 'RETORNO_RPC_INVALIDO' } }
  }

  async criarLebebeExclusive(
    parametros: ParametrosCriarPedidoPersonalizadoLebebeExclusiveRpc
  ): Promise<ResultadoBanco<ResultadoCriacaoExclusiveRpc>> {
    const { data, error } = await this.supabase.rpc('criar_pedido_personalizado_lebebe_exclusive', parametros)
    if (error) return { data: null, error }
    const retorno = (Array.isArray(data) ? data[0] : data) as ResultadoCriacaoExclusiveRpc | null
    return retorno ? { data: retorno, error: null } : { data: null, error: { message: 'RETORNO_RPC_INVALIDO' } }
  }

  async atualizarDadosComerciaisLebebeExclusive(
    parametros: ParametrosAtualizarDadosComerciaisLebebeExclusiveRpc
  ): Promise<ResultadoBanco<ResultadoAtualizacaoDadosComerciaisRpc>> {
    const { data, error } = await this.supabase.rpc(
      'atualizar_pedido_personalizado_comercial_lebebe_exclusive',
      parametros
    )
    if (error) return { data: null, error }
    const retorno = (Array.isArray(data) ? data[0] : data) as ResultadoAtualizacaoDadosComerciaisRpc | null
    return retorno ? { data: retorno, error: null } : { data: null, error: { message: 'RETORNO_RPC_INVALIDO' } }
  }

  async atualizarDadosComerciais(
    parametros: ParametrosAtualizarDadosComerciaisMoriahRpc
  ): Promise<ResultadoBanco<ResultadoAtualizacaoDadosComerciaisRpc>> {
    const { data, error } = await this.supabase.rpc('atualizar_pedido_personalizado_comercial_moriah', parametros)
    if (error) return { data: null, error }
    const retorno = (Array.isArray(data) ? data[0] : data) as ResultadoAtualizacaoDadosComerciaisRpc | null
    return retorno ? { data: retorno, error: null } : { data: null, error: { message: 'RETORNO_RPC_INVALIDO' } }
  }

  async atualizarProdutosLebebeExclusive(
    parametros: ParametrosAtualizarProdutosLebebeExclusiveRpc
  ): Promise<ResultadoBanco<ResultadoAtualizacaoProdutosLebebeExclusiveRpc>> {
    const { data, error } = await this.supabase.rpc(
      'atualizar_pedido_personalizado_produtos_lebebe_exclusive',
      parametros
    )
    if (error) return { data: null, error }
    const retorno = (Array.isArray(data) ? data[0] : data) as ResultadoAtualizacaoProdutosLebebeExclusiveRpc | null
    return retorno ? { data: retorno, error: null } : { data: null, error: { message: 'RETORNO_RPC_INVALIDO' } }
  }

  async atualizarProdutos(
    parametros: ParametrosAtualizarProdutosMoriahRpc
  ): Promise<ResultadoBanco<ResultadoAtualizacaoProdutosMoriahRpc>> {
    const { data, error } = await this.supabase.rpc('atualizar_pedido_personalizado_produtos_moriah', parametros)
    if (error) return { data: null, error }
    const retorno = (Array.isArray(data) ? data[0] : data) as ResultadoAtualizacaoProdutosMoriahRpc | null
    return retorno ? { data: retorno, error: null } : { data: null, error: { message: 'RETORNO_RPC_INVALIDO' } }
  }

  async atualizarAdministrativo(params: {
    pedidoId: string
    usuarioId: string
    numeroLancamentoAtual: string | null
    dados: DadosAdministrativosNormalizados
  }): Promise<ResultadoBanco<ResultadoAtualizacaoAdministrativaRpc>> {
    const parametros: ParametrosAtualizarPedidoAdministrativoRpc = {
      p_pedido_id: params.pedidoId,
      p_expected_version: params.dados.expectedVersion,
      p_usuario_id: params.usuarioId,
      p_numero_lancamento: params.numeroLancamentoAtual,
      p_data_entrega: params.dados.dataEntrega,
      p_data_pedido_fornecedor: params.dados.dataPedidoFornecedor,
      p_numero_pedido_compra: params.dados.numeroPedidoCompra,
      p_comprador: params.dados.comprador,
      p_status: params.dados.status,
      p_layout_tapetes: params.dados.layoutTapetes,
    }
    const { data, error } = await this.supabase.rpc('atualizar_pedido_personalizado_administrativo', parametros)
    if (error) return { data: null, error }
    const retorno = (Array.isArray(data) ? data[0] : data) as ResultadoAtualizacaoAdministrativaRpc | null
    return retorno ? { data: retorno, error: null } : { data: null, error: { message: 'RETORNO_RPC_INVALIDO' } }
  }

  async transicionarStatus(
    parametros: ParametrosTransicionarPedidoPersonalizadoRpc
  ): Promise<ResultadoBanco<ResultadoTransicaoStatusRpc>> {
    const { data, error } = await this.supabase.rpc('transicionar_pedido_personalizado', parametros)
    if (error) return { data: null, error }
    const retorno = (Array.isArray(data) ? data[0] : data) as ResultadoTransicaoStatusRpc | null
    return retorno ? { data: retorno, error: null } : { data: null, error: { message: 'RETORNO_RPC_INVALIDO' } }
  }

  async transicionarStatusDecorisi(parametros: {
    p_pedido_id: string
    p_expected_version: number
    p_usuario_id: string
    p_status_destino: string
    p_numero_pedido_compra: string | null
    p_data_pedido_fornecedor: string | null
    p_comprador: string | null
    p_data_entrega: string | null
    p_data_recebimento: string | null
    p_justificativa: string | null
  }): Promise<ResultadoBanco<ResultadoTransicaoStatusRpc>> {
    const { data, error } = await this.supabase.rpc('transicionar_pedido_personalizado_decorisi', parametros)
    if (error) return { data: null, error }
    const retorno = (Array.isArray(data) ? data[0] : data) as ResultadoTransicaoStatusRpc | null
    return retorno ? { data: retorno, error: null } : { data: null, error: { message: 'RETORNO_RPC_INVALIDO' } }
  }

  async buscarPedidoNoEscopo(
    pedidoId: string,
    unidadeIds: readonly string[]
  ): Promise<ResultadoBanco<PedidoEscopoRow | null>> {
    if (unidadeIds.length === 0) return { data: null, error: null }
    const { data, error } = await this.supabase
      .from('pedidos_personalizados_pedidos')
      .select('id, unidade_id, status, version, numero_lancamento, telefone_normalizado, data_entrega, data_pedido_fornecedor, numero_pedido_compra, comprador, fornecedor:pedidos_personalizados_fornecedores!pedidos_personalizados_pedidos_fornecedor_id_fkey(chave)')
      .eq('id', pedidoId)
      .in('unidade_id', [...unidadeIds])
      .maybeSingle()
    if (error) return { data: null, error }
    return { data: data as PedidoEscopoRow | null, error: null }
  }

  async buscarPedidoCriado(
    pedidoId: string,
    unidadeIds: readonly string[]
  ): Promise<ResultadoBanco<(PedidoEscopoRow & { tapetes: TapeteCriadoRow[] }) | null>> {
    const pedido = await this.buscarPedidoNoEscopo(pedidoId, unidadeIds)
    if (pedido.error || !pedido.data) return pedido as ResultadoBanco<null>
    const { data, error } = await this.supabase
      .from('pedidos_personalizados_moriah_tapetes')
      .select('id, ordem')
      .eq('pedido_id', pedidoId)
      .order('ordem', { ascending: true })
    if (error) return { data: null, error }
    return { data: { ...pedido.data, tapetes: (data ?? []) as TapeteCriadoRow[] }, error: null }
  }

  async buscarPedidoExclusiveCriado(
    pedidoId: string,
    unidadeIds: readonly string[]
  ): Promise<ResultadoBanco<(PedidoEscopoRow & { itens: TapeteCriadoRow[] }) | null>> {
    const pedido = await this.buscarPedidoNoEscopo(pedidoId, unidadeIds)
    if (pedido.error || !pedido.data) return pedido as ResultadoBanco<null>
    const { data, error } = await this.supabase
      .from('pedidos_personalizados_lebebe_exclusive_itens')
      .select('id, ordem')
      .eq('pedido_id', pedidoId)
      .order('ordem', { ascending: true })
    if (error) return { data: null, error }
    return { data: { ...pedido.data, itens: (data ?? []) as TapeteCriadoRow[] }, error: null }
  }

  async adicionarObservacao(parametros: {
    pedidoId: string
    usuarioId: string
    texto: string
  }): Promise<ResultadoBanco<ObservacaoRow>> {
    const { data, error } = await this.supabase
      .from('pedidos_personalizados_observacoes')
      .insert({
        pedido_id: parametros.pedidoId,
        usuario_id: parametros.usuarioId,
        texto: parametros.texto,
      })
      .select(`
        id, texto, created_at,
        usuario:usuarios_permitidos!pedidos_personalizados_observacoes_usuario_id_fkey(email)
      `)
      .single()
    if (error) return { data: null, error }
    return { data: data as unknown as ObservacaoRow, error: null }
  }

  async listar(
    filtros: FiltrosPedidos,
    unidades: readonly UnidadeEscopoPedido[],
    opcoes: { incluirCusto?: boolean } = {},
  ): Promise<ResultadoBanco<{ itens: unknown[]; total: number }>> {
    const unidadeIds = unidades.map((unidade) => unidade.id)
    if (unidadeIds.length === 0) return { data: { itens: [], total: 0 }, error: null }

    let pedidoIdsProduto: string[] | null = null
    if (filtros.codigoProduto) {
      const { data: produtos, error: produtoError } = await this.supabase
        .from('pedidos_personalizados_produtos')
        .select('id, fornecedor:pedidos_personalizados_fornecedores!inner(chave)')
        .eq('codigo', filtros.codigoProduto)
        .eq('ativo', true)
        .eq('fornecedor.chave', 'moriah_tapetes')
      if (produtoError) return { data: null, error: produtoError }
      const produtoIds = (produtos ?? []).map((produto) => produto.id)
      if (produtoIds.length === 0) return { data: { itens: [], total: 0 }, error: null }

      const { data: tapetes, error: tapetesError } = await this.supabase
        .from('pedidos_personalizados_moriah_tapetes')
        .select('pedido_id')
        .in('produto_id', produtoIds)
      if (tapetesError) return { data: null, error: tapetesError }
      pedidoIdsProduto = Array.from(new Set((tapetes ?? []).map((tapete) => tapete.pedido_id)))
      if (pedidoIdsProduto.length === 0) return { data: { itens: [], total: 0 }, error: null }
    }

    let pedidoIdsTipo: string[] | null = null
    if (filtros.tipoTapete) {
      const { data: tapetesTipo, error: tapetesTipoError } = await this.supabase
        .from('pedidos_personalizados_moriah_tapetes')
        .select('pedido_id')
        .eq('tipo', filtros.tipoTapete)
      if (tapetesTipoError) return { data: null, error: tapetesTipoError }
      pedidoIdsTipo = Array.from(new Set((tapetesTipo ?? []).map((tapete) => tapete.pedido_id)))
      if (pedidoIdsTipo.length === 0) return { data: { itens: [], total: 0 }, error: null }
    }

    let query = this.supabase
      .from('pedidos_personalizados_pedidos')
      .select(`
        id, created_at, updated_at, unidade_id, consultora, cliente, telefone_normalizado,
        numero_lancamento, data_entrega, data_pedido_fornecedor,
        numero_pedido_compra, comprador, status, version,
        fornecedor:pedidos_personalizados_fornecedores!inner(chave, nome),
        unidade:app_unidades!pedidos_personalizados_pedidos_unidade_id_fkey(chave, nome)
      `, { count: 'exact' })
      .in('unidade_id', unidadeIds)

    if (filtros.fornecedor) query = query.eq('fornecedor.chave', filtros.fornecedor)

    if (filtros.unidade) {
      const unidade = unidades.find((item) => item.chave === filtros.unidade)
      if (!unidade) return { data: { itens: [], total: 0 }, error: null }
      query = query.eq('unidade_id', unidade.id)
    }
    if (filtros.cliente) query = query.ilike('cliente', `%${escaparTermoIlike(filtros.cliente)}%`)
    if (filtros.consultora) query = query.ilike('consultora', `%${escaparTermoIlike(filtros.consultora)}%`)
    if (filtros.numeroLancamento) query = query.eq('numero_lancamento', filtros.numeroLancamento)
    if (filtros.status) query = query.eq('status', filtros.status)
    if (filtros.dataInicial) query = query.gte('created_at', `${filtros.dataInicial}T00:00:00-03:00`)
    if (filtros.dataFinal) query = query.lt('created_at', `${proximoDiaIso(filtros.dataFinal)}T00:00:00-03:00`)
    if (filtros.dataPedidoFornecedorInicial) query = query.gte('data_pedido_fornecedor', filtros.dataPedidoFornecedorInicial)
    if (filtros.dataPedidoFornecedorFinal) query = query.lte('data_pedido_fornecedor', filtros.dataPedidoFornecedorFinal)
    if (filtros.dataEntregaInicial) query = query.gte('data_entrega', filtros.dataEntregaInicial)
    if (filtros.dataEntregaFinal) query = query.lte('data_entrega', filtros.dataEntregaFinal)
    if (filtros.situacaoPrazo) {
      const hoje = dataOperacionalBrasil()
      query = query.not('status', 'in', '(RECEBIDO,CANCELADO)')
      if (filtros.situacaoPrazo === 'ATRASADO') query = query.lt('data_entrega', hoje)
      if (filtros.situacaoPrazo === 'PRESTES A VENCER') {
        query = query.gte('data_entrega', hoje).lte('data_entrega', adicionarDiasIso(hoje, 7))
      }
      if (filtros.situacaoPrazo === 'NO PRAZO') query = query.gt('data_entrega', adicionarDiasIso(hoje, 7))
    }
    const pedidoIdsFiltro = pedidoIdsProduto && pedidoIdsTipo
      ? pedidoIdsProduto.filter((id) => pedidoIdsTipo!.includes(id))
      : pedidoIdsProduto ?? pedidoIdsTipo
    if (pedidoIdsFiltro) {
      if (pedidoIdsFiltro.length === 0) return { data: { itens: [], total: 0 }, error: null }
      query = query.in('id', pedidoIdsFiltro)
    }

    const inicio = (filtros.pagina - 1) * 20
    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(inicio, inicio + 19)
    if (error) return { data: null, error }

    const rows = data ?? []
    const pedidoIds = rows.map((row) => row.id)
    const resumoPorPedido = new Map<string, { quantidade: number; codigos: Set<string>; tipos: Set<string> }>()
    const resumoExclusivePorPedido = new Map<string, { quantidade: number; referencias: Set<string> }>()
    const resumoDecorisiPorPedido = new Map<string, { quantidade: number; referencias: Set<string>; valorTotalCentavos: number | null; dispensaLayout: boolean }>()
    const recebidoEmPorPedido = new Map<string, string>()
    const produtoSgiPorPedido = new Map<string, IntegracaoProdutoSgiRow>()
    if (pedidoIds.length > 0) {
      const temDecorisi = rows.some((row) => (row.fornecedor as { chave?: string } | null)?.chave === 'decorisi')
      const colunasSgiListagem: string = [
        'pedido_id', 'status_integracao', 'etapa', 'unidade_snapshot',
        'numero_lancamento_snapshot', 'nome_produto_sgi', 'cliente_snapshot', 'operacao_pendente', 'lancamento_aplicado_em', 'status_renomeacao', 'erro_renomeacao_codigo', 'erro_renomeacao_mensagem',
        ...(opcoes.incluirCusto === false ? [] : ['custo_enviado']),
        'preco_enviado', 'produto_id_sgi', 'codigo_sgi', 'tentativas',
        'erro_codigo', 'erro_mensagem', 'solicitado_em', 'iniciado_em',
        'concluido_em', 'updated_at',
      ].join(', ')
      const [tapetesResultado, itensExclusiveResultado, itensDecorisiResultado, historicoResultado, produtoSgiResultado] = await Promise.all([
        this.supabase
          .from('pedidos_personalizados_moriah_tapetes')
          .select('pedido_id, tipo, produto:pedidos_personalizados_produtos!pedidos_personalizados_moriah_tapetes_produto_id_fkey(codigo)')
          .in('pedido_id', pedidoIds),
        this.supabase
          .from('pedidos_personalizados_lebebe_exclusive_itens')
          .select('pedido_id, quantidade, referencia_snapshot')
          .in('pedido_id', pedidoIds),
        temDecorisi
          ? this.supabase
            .from('pedidos_personalizados_decorisi_itens')
            .select('pedido_id, tipo, classificacao, referencia_db_id, referencia_pf, snapshot_comercial, referencia:pedidos_personalizados_decorisi_referencias!pedidos_personalizados_decorisi_itens_referencia_db_id_fkey(referencia)')
            .in('pedido_id', pedidoIds)
          : Promise.resolve({ data: [], error: null }),
        this.supabase
          .from('pedidos_personalizados_status_historico')
          .select('pedido_id, data_recebimento, created_at')
          .in('pedido_id', pedidoIds)
          .eq('status_novo', 'RECEBIDO')
          .order('created_at', { ascending: false }),
        this.supabase
          .from('pedidos_personalizados_lebebe_exclusive_sgi')
          .select(colunasSgiListagem)
          .in('pedido_id', pedidoIds),
      ])
      if (tapetesResultado.error) return { data: null, error: tapetesResultado.error }
      if (itensExclusiveResultado.error) return { data: null, error: itensExclusiveResultado.error }
      if (itensDecorisiResultado.error) return { data: null, error: itensDecorisiResultado.error }
      if (historicoResultado.error) return { data: null, error: historicoResultado.error }
      if (produtoSgiResultado.error) return { data: null, error: produtoSgiResultado.error }
      const tapetesPagina = tapetesResultado.data
      for (const tapete of (tapetesPagina ?? []) as unknown as Array<{ pedido_id: string; tipo: string; produto: { codigo: string } }>) {
        const resumo = resumoPorPedido.get(tapete.pedido_id) ?? { quantidade: 0, codigos: new Set<string>(), tipos: new Set<string>() }
        resumo.quantidade += 1
        resumo.codigos.add(tapete.produto.codigo)
        resumo.tipos.add(tapete.tipo)
        resumoPorPedido.set(tapete.pedido_id, resumo)
      }
      for (const item of (itensExclusiveResultado.data ?? []) as Array<{
        pedido_id: string
        quantidade: number
        referencia_snapshot: string
      }>) {
        const resumo = resumoExclusivePorPedido.get(item.pedido_id)
          ?? { quantidade: 0, referencias: new Set<string>() }
        resumo.quantidade += item.quantidade
        resumo.referencias.add(item.referencia_snapshot)
        resumoExclusivePorPedido.set(item.pedido_id, resumo)
      }
      for (const item of (itensDecorisiResultado.data ?? []) as unknown as Array<{
        pedido_id: string
        tipo: string
        classificacao: string
        referencia_pf: string | null
        snapshot_comercial: { subtotalCentavos?: string | number } | null
        referencia: { referencia: string } | null
      }>) {
        const resumo = resumoDecorisiPorPedido.get(item.pedido_id)
          ?? { quantidade: 0, referencias: new Set<string>(), valorTotalCentavos: null, dispensaLayout: true }
        resumo.quantidade += 1
        resumo.dispensaLayout &&= item.tipo === 'PAPEL' && item.classificacao === 'CATALOGO'
        const referencia = item.referencia?.referencia ?? item.referencia_pf
        if (referencia) resumo.referencias.add(referencia)
        const subtotal = item.snapshot_comercial?.subtotalCentavos
        if (subtotal !== undefined && Number.isFinite(Number(subtotal))) {
          resumo.valorTotalCentavos = (resumo.valorTotalCentavos ?? 0) + Math.round(Number(subtotal))
        } else if (item.snapshot_comercial === null) {
          resumo.valorTotalCentavos = null
        }
        resumoDecorisiPorPedido.set(item.pedido_id, resumo)
      }
      for (const evento of (historicoResultado.data ?? []) as Array<{ pedido_id: string; data_recebimento: string | null; created_at: string }>) {
        if (!recebidoEmPorPedido.has(evento.pedido_id)) {
          recebidoEmPorPedido.set(evento.pedido_id, evento.data_recebimento ?? dataOperacionalBrasil(new Date(evento.created_at)))
        }
      }
      for (const produtoSgi of (produtoSgiResultado.data ?? []) as unknown as IntegracaoProdutoSgiRow[]) {
        produtoSgiPorPedido.set(produtoSgi.pedido_id, produtoSgi)
      }
    }

    return {
      data: {
        itens: rows.map((row) => ({
          ...row,
          quantidade_tapetes: resumoPorPedido.get(row.id)?.quantidade ?? 0,
          codigos_produtos: Array.from(resumoPorPedido.get(row.id)?.codigos ?? []).sort(),
          tipos_tapetes: Array.from(resumoPorPedido.get(row.id)?.tipos ?? []).sort(),
          quantidade_itens: resumoExclusivePorPedido.get(row.id)?.quantidade ?? 0,
          referencias_produtos: Array.from(resumoExclusivePorPedido.get(row.id)?.referencias ?? []).sort(),
          decorisi_dispensa_layout: resumoDecorisiPorPedido.get(row.id)?.dispensaLayout ?? false,
          quantidade_decorisi_itens: resumoDecorisiPorPedido.get(row.id)?.quantidade ?? 0,
          referencias_decorisi: Array.from(resumoDecorisiPorPedido.get(row.id)?.referencias ?? []).sort(),
          valor_total_centavos: resumoDecorisiPorPedido.get(row.id)?.valorTotalCentavos ?? null,
          recebido_em: recebidoEmPorPedido.get(row.id) ?? null,
          produto_sgi: produtoSgiPorPedido.get(row.id) ?? null,
        })),
        total: count ?? rows.length,
      },
      error: null,
    }
  }

  /**
   * Conta pedidos por status sob os mesmos filtros de `listar`, mas com
   * consultas `head: true` (sem hidratar tapetes/itens/histórico) — cabe numa
   * única requisição autenticada em vez de uma por status, evitando repetir
   * autenticação/permissão e a hidratação cara por página.
   */
  async contarPorStatus(
    filtros: Omit<FiltrosPedidos, 'pagina' | 'status'>,
    unidades: readonly UnidadeEscopoPedido[]
  ): Promise<ResultadoBanco<Record<StatusPedidoPersonalizado, number>>> {
    const vazio = Object.fromEntries(
      STATUS_PEDIDO_PERSONALIZADO.map((status) => [status, 0])
    ) as Record<StatusPedidoPersonalizado, number>
    const unidadeIds = unidades.map((unidade) => unidade.id)
    if (unidadeIds.length === 0) return { data: vazio, error: null }

    let pedidoIdsProduto: string[] | null = null
    if (filtros.codigoProduto) {
      const { data: produtos, error: produtoError } = await this.supabase
        .from('pedidos_personalizados_produtos')
        .select('id, fornecedor:pedidos_personalizados_fornecedores!inner(chave)')
        .eq('codigo', filtros.codigoProduto)
        .eq('ativo', true)
        .eq('fornecedor.chave', 'moriah_tapetes')
      if (produtoError) return { data: null, error: produtoError }
      const produtoIds = (produtos ?? []).map((produto) => produto.id)
      if (produtoIds.length === 0) return { data: vazio, error: null }
      const { data: tapetes, error: tapetesError } = await this.supabase
        .from('pedidos_personalizados_moriah_tapetes')
        .select('pedido_id')
        .in('produto_id', produtoIds)
      if (tapetesError) return { data: null, error: tapetesError }
      pedidoIdsProduto = Array.from(new Set((tapetes ?? []).map((tapete) => tapete.pedido_id)))
      if (pedidoIdsProduto.length === 0) return { data: vazio, error: null }
    }

    let pedidoIdsTipo: string[] | null = null
    if (filtros.tipoTapete) {
      const { data: tapetesTipo, error: tapetesTipoError } = await this.supabase
        .from('pedidos_personalizados_moriah_tapetes')
        .select('pedido_id')
        .eq('tipo', filtros.tipoTapete)
      if (tapetesTipoError) return { data: null, error: tapetesTipoError }
      pedidoIdsTipo = Array.from(new Set((tapetesTipo ?? []).map((tapete) => tapete.pedido_id)))
      if (pedidoIdsTipo.length === 0) return { data: vazio, error: null }
    }

    const pedidoIdsFiltro = pedidoIdsProduto && pedidoIdsTipo
      ? pedidoIdsProduto.filter((id) => pedidoIdsTipo!.includes(id))
      : pedidoIdsProduto ?? pedidoIdsTipo
    if (pedidoIdsFiltro && pedidoIdsFiltro.length === 0) return { data: vazio, error: null }

    let unidadeIdFiltrado: string | null = null
    if (filtros.unidade) {
      const unidade = unidades.find((item) => item.chave === filtros.unidade)
      if (!unidade) return { data: vazio, error: null }
      unidadeIdFiltrado = unidade.id
    }

    const hoje = filtros.situacaoPrazo ? dataOperacionalBrasil() : null

    const resultados = await Promise.all(STATUS_PEDIDO_PERSONALIZADO.map(async (status) => {
      if (filtros.situacaoPrazo && (status === 'RECEBIDO' || status === 'CANCELADO')) {
        return { status, count: 0, error: null as { code?: string; message?: string } | null }
      }
      let query = this.supabase
        .from('pedidos_personalizados_pedidos')
        .select('id, fornecedor:pedidos_personalizados_fornecedores!inner(chave)', { count: 'exact', head: true })
        .in('unidade_id', unidadeIdFiltrado ? [unidadeIdFiltrado] : unidadeIds)
        .eq('status', status)
      if (filtros.fornecedor) query = query.eq('fornecedor.chave', filtros.fornecedor)
      if (filtros.cliente) query = query.ilike('cliente', `%${escaparTermoIlike(filtros.cliente)}%`)
      if (filtros.consultora) query = query.ilike('consultora', `%${escaparTermoIlike(filtros.consultora)}%`)
      if (filtros.numeroLancamento) query = query.eq('numero_lancamento', filtros.numeroLancamento)
      if (filtros.dataInicial) query = query.gte('created_at', `${filtros.dataInicial}T00:00:00-03:00`)
      if (filtros.dataFinal) query = query.lt('created_at', `${proximoDiaIso(filtros.dataFinal)}T00:00:00-03:00`)
      if (filtros.dataPedidoFornecedorInicial) query = query.gte('data_pedido_fornecedor', filtros.dataPedidoFornecedorInicial)
      if (filtros.dataPedidoFornecedorFinal) query = query.lte('data_pedido_fornecedor', filtros.dataPedidoFornecedorFinal)
      if (filtros.dataEntregaInicial) query = query.gte('data_entrega', filtros.dataEntregaInicial)
      if (filtros.dataEntregaFinal) query = query.lte('data_entrega', filtros.dataEntregaFinal)
      if (filtros.situacaoPrazo && hoje) {
        if (filtros.situacaoPrazo === 'ATRASADO') query = query.lt('data_entrega', hoje)
        if (filtros.situacaoPrazo === 'PRESTES A VENCER') query = query.gte('data_entrega', hoje).lte('data_entrega', adicionarDiasIso(hoje, 7))
        if (filtros.situacaoPrazo === 'NO PRAZO') query = query.gt('data_entrega', adicionarDiasIso(hoje, 7))
      }
      if (pedidoIdsFiltro) query = query.in('id', pedidoIdsFiltro)
      const { count, error } = await query
      return { status, count: count ?? 0, error }
    }))

    const comErro = resultados.find((item) => item.error)
    if (comErro?.error) return { data: null, error: comErro.error }

    const contagens = { ...vazio }
    for (const item of resultados) contagens[item.status] = item.count
    return { data: contagens, error: null }
  }

  async carregarDetalhe(
    pedidoId: string,
    unidadeIds: readonly string[],
    usuarioId?: string,
    opcoes: { incluirCusto?: boolean; incluirAnexos?: boolean } = {},
  ): Promise<ResultadoBanco<{ pedido: unknown; tapetes: unknown[]; itens: unknown[]; decorisiItens: unknown[]; cotacaoDecorisi: unknown; historico: unknown[]; observacoes: unknown[]; produtoSgi: IntegracaoProdutoSgiRow | null } | null>> {
    const incluirCusto = opcoes.incluirCusto !== false
    const incluirAnexos = opcoes.incluirAnexos !== false
    if (unidadeIds.length === 0) return { data: null, error: null }
    const { data: pedido, error: pedidoError } = await this.supabase
      .from('pedidos_personalizados_pedidos')
      .select(`
        id, fornecedor_id, unidade_id, consultora, cliente, telefone_normalizado, numero_lancamento,
        data_entrega, data_pedido_fornecedor, numero_pedido_compra, comprador,
        status, version, created_at, updated_at,
        fornecedor:pedidos_personalizados_fornecedores!pedidos_personalizados_pedidos_fornecedor_id_fkey(chave, nome),
        unidade:app_unidades!pedidos_personalizados_pedidos_unidade_id_fkey(chave, nome)
      `)
      .eq('id', pedidoId)
      .in('unidade_id', [...unidadeIds])
      .maybeSingle()
    if (pedidoError) return { data: null, error: pedidoError }
    if (!pedido) return { data: null, error: null }

    const { data: tapetes, error: tapetesError } = await this.supabase
      .from('pedidos_personalizados_moriah_tapetes')
      .select(`
        id, ordem, formato, tipo, dimensao_1_cm, dimensao_2_cm,
        area_cobrada_centesimos_m2, nome_colecao_catalogo, referencia_catalogo,
        observacoes, teve_alteracao_layout, quantidade_alteracoes_layout,
        produto:pedidos_personalizados_produtos!pedidos_personalizados_moriah_tapetes_produto_id_fkey(id, codigo, descricao)
      `)
      .eq('pedido_id', pedidoId)
      .order('ordem', { ascending: true })
    if (tapetesError) return { data: null, error: tapetesError }

    const colunasItens: string = [
      'id', 'ordem', 'quantidade', 'nome_ou_letra', 'colecao_snapshot',
      'descricao_snapshot', 'referencia_snapshot', 'preco_unitario_snapshot',
      ...(incluirCusto ? ['custo_unitario_snapshot'] : []),
      'total_venda',
      ...(incluirCusto ? ['total_custo'] : []),
      'produto_id',
    ].join(', ')
    const { data: itens, error: itensError } = await this.supabase
      .from('pedidos_personalizados_lebebe_exclusive_itens')
      .select(colunasItens)
      .eq('pedido_id', pedidoId)
      .order('ordem', { ascending: true })
    if (itensError) return { data: null, error: itensError }

    const fornecedorPedido = (pedido.fornecedor as { chave?: string } | null)?.chave
    const { data: decorisiItens, error: decorisiItensError } = fornecedorPedido === 'decorisi'
      ? await this.supabase
        .from('pedidos_personalizados_decorisi_itens')
        .select(`
          id, ordem, tipo, classificacao, referencia_pf, descricao, observacoes,
          layout_alteracoes, snapshot_comercial,
          referencia:pedidos_personalizados_decorisi_referencias!pedidos_personalizados_decorisi_itens_referencia_db_id_fkey(referencia),
          medidas:pedidos_personalizados_decorisi_medidas(id, ordem, ambiente, largura_cm, altura_cm)
          ${incluirAnexos ? ', anexos:pedidos_personalizados_decorisi_anexos(id, slot, nome_original, mime_type, tamanho_bytes, created_at)' : ''}
        `)
        .eq('pedido_id', pedidoId)
        .order('ordem', { ascending: true })
      : { data: [], error: null }
    if (decorisiItensError) return { data: null, error: decorisiItensError }

    let cotacaoDecorisi: unknown = null
    if (fornecedorPedido === 'decorisi' && usuarioId) {
      const cotacao = await this.supabase.rpc('cotar_pedido_personalizado_decorisi', { p_pedido_id: pedidoId, p_usuario_id: usuarioId })
      // A RPC exige escopo; a gestão já comprovou a unidade acima. Para não expor erro
      // técnico em pedidos antigos, a cotação fica ausente quando o pedido não está cotável.
      if (!cotacao.error) cotacaoDecorisi = cotacao.data
    }

    const colunasSgiDetalhe: string = [
      'pedido_id', 'status_integracao', 'etapa', 'modelo_produto_id_sgi', 'modelo_nome_esperado',
      'unidade_snapshot', 'numero_lancamento_snapshot', 'nome_produto_sgi', 'cliente_snapshot', 'operacao_pendente', 'lancamento_aplicado_em', 'status_renomeacao', 'erro_renomeacao_codigo', 'erro_renomeacao_mensagem',
      ...(incluirCusto ? ['custo_enviado', 'procedimento_custo_sgi'] : []),
      'preco_enviado', 'produto_id_sgi', 'codigo_sgi',
      'numero_lancamento_entrada_sgi', 'documento_entrada_id_sgi',
      'procedimento_finalizacao_sgi', 'tabela_preco_id_sgi', 'item_tabela_preco_id_sgi',
      'tentativas', 'erro_codigo', 'erro_mensagem', 'eventos', 'solicitado_em',
      'iniciado_em', 'concluido_em', 'updated_at',
    ].join(', ')
    const { data: produtoSgi, error: produtoSgiError } = await this.supabase
      .from('pedidos_personalizados_lebebe_exclusive_sgi')
      .select(colunasSgiDetalhe)
      .eq('pedido_id', pedidoId)
      .maybeSingle()
    if (produtoSgiError) return { data: null, error: produtoSgiError }

    const tapeteIds = (tapetes ?? []).map((tapete) => tapete.id)
    let cores: Array<{ tapete_id: string; ordem: number; cor: unknown }> = []
    let anexos: Array<{ tapete_id: string; id: string; slot: number; nome_original: string; mime_type: string; tamanho_bytes: number; created_at: string }> = []
    if (tapeteIds.length > 0) {
      const [coresResult, anexosResult] = await Promise.all([
        this.supabase
          .from('pedidos_personalizados_tapete_cores')
          .select('tapete_id, ordem, cor:pedidos_personalizados_cores!pedidos_personalizados_tapete_cores_cor_id_fkey(id, numero, codigo, nome)')
          .in('tapete_id', tapeteIds)
          .order('ordem', { ascending: true }),
        incluirAnexos ? this.supabase
          .from('pedidos_personalizados_anexos')
          .select('tapete_id, id, slot, nome_original, mime_type, tamanho_bytes, created_at')
          .in('tapete_id', tapeteIds)
          .order('slot', { ascending: true }) : Promise.resolve({ data: [], error: null }),
      ])
      const { data: coresData, error: coresError } = coresResult
      if (coresError) return { data: null, error: coresError }
      if (anexosResult.error) return { data: null, error: anexosResult.error }
      cores = (coresData ?? []) as unknown as typeof cores
      anexos = (anexosResult.data ?? []) as typeof anexos
    }

    const { data: historico, error: historicoError } = await this.supabase
      .from('pedidos_personalizados_status_historico')
      .select(`
        id, status_anterior, status_novo, version_anterior, version_nova,
        justificativa, created_at,
        usuario:usuarios_permitidos!pedidos_personalizados_status_historico_usuario_id_fkey(email),
        unidade:app_unidades!pedidos_personalizados_status_historico_unidade_id_fkey(chave, nome)
      `)
      .eq('pedido_id', pedidoId)
      .order('created_at', { ascending: false })
    if (historicoError) return { data: null, error: historicoError }

    const { data: observacoes, error: observacoesError } = await this.supabase
      .from('pedidos_personalizados_observacoes')
      .select(`
        id, texto, created_at,
        usuario:usuarios_permitidos!pedidos_personalizados_observacoes_usuario_id_fkey(email)
      `)
      .eq('pedido_id', pedidoId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
    if (observacoesError) return { data: null, error: observacoesError }

    return {
      data: {
        pedido,
        tapetes: (tapetes ?? []).map((tapete) => ({
          ...tapete,
          cores: cores
            .filter((item) => item.tapete_id === tapete.id)
            .sort((a, b) => a.ordem - b.ordem)
            .map((item) => ({ ordem: item.ordem, ...(item.cor as Record<string, unknown>) })),
          anexos: anexos
            .filter((item) => item.tapete_id === tapete.id)
            .map((anexo) => ({
              id: anexo.id,
              slot: anexo.slot,
              nome_original: anexo.nome_original,
              mime_type: anexo.mime_type,
              tamanho_bytes: anexo.tamanho_bytes,
              created_at: anexo.created_at,
            })),
        })),
        itens: itens ?? [],
        decorisiItens: decorisiItens ?? [],
        cotacaoDecorisi,
        historico: historico ?? [],
        observacoes: observacoes ?? [],
        produtoSgi: produtoSgi as IntegracaoProdutoSgiRow | null,
      },
      error: null,
    }
  }

  async listarTapeteIds(pedidoId: string): Promise<ResultadoBanco<string[]>> {
    const { data, error } = await this.supabase
      .from('pedidos_personalizados_moriah_tapetes')
      .select('id')
      .eq('pedido_id', pedidoId)
    if (error) return { data: null, error }
    return { data: (data ?? []).map((tapete) => tapete.id), error: null }
  }

  async solicitarProdutoSgi(
    pedidoId: string,
    usuarioId: string
  ): Promise<ResultadoBanco<IntegracaoProdutoSgiRow>> {
    const { data, error } = await this.supabase.rpc('solicitar_produto_sgi_lebebe_exclusive', {
      p_pedido_id: pedidoId,
      p_usuario_id: usuarioId,
    })
    if (error) return { data: null, error }
    const row = primeiraLinhaRpc<IntegracaoProdutoSgiRow>(data)
    return row
      ? { data: row, error: null }
      : { data: null, error: { message: 'INTEGRACAO_NAO_CONFIRMADA' } }
  }

  async reivindicarProdutoSgi(): Promise<ResultadoBanco<IntegracaoProdutoSgiRow | null>> {
    const { data, error } = await this.supabase.rpc('reivindicar_produto_sgi_lebebe_exclusive')
    if (error) return { data: null, error }
    return { data: primeiraLinhaRpc<IntegracaoProdutoSgiRow>(data), error: null }
  }

  async registrarCheckpointProdutoSgi(
    checkpoint: CheckpointProdutoSgi
  ): Promise<ResultadoBanco<IntegracaoProdutoSgiRow>> {
    const { data, error } = await this.supabase.rpc('registrar_checkpoint_produto_sgi_lebebe_exclusive', {
      p_pedido_id: checkpoint.pedidoId,
      p_claim_token: checkpoint.claimToken,
      p_status_integracao: checkpoint.statusIntegracao,
      p_etapa: checkpoint.etapa,
      p_produto_id_sgi: checkpoint.produtoIdSgi ?? null,
      p_codigo_sgi: checkpoint.codigoSgi ?? null,
      p_procedimento_custo_sgi: checkpoint.procedimentoCustoSgi ?? null,
      p_numero_lancamento_entrada_sgi: checkpoint.numeroLancamentoEntradaSgi ?? null,
      p_documento_entrada_id_sgi: checkpoint.documentoEntradaIdSgi ?? null,
      p_procedimento_finalizacao_sgi: checkpoint.procedimentoFinalizacaoSgi ?? null,
      p_tabela_preco_id_sgi: checkpoint.tabelaPrecoIdSgi ?? null,
      p_item_tabela_preco_id_sgi: checkpoint.itemTabelaPrecoIdSgi ?? null,
      p_erro_codigo: checkpoint.erroCodigo ?? null,
      p_erro_mensagem: checkpoint.erroMensagem ?? null,
      p_evento_detalhes: checkpoint.eventoDetalhes ?? {},
    })
    if (error) return { data: null, error }
    const row = primeiraLinhaRpc<IntegracaoProdutoSgiRow>(data)
    return row
      ? { data: row, error: null }
      : { data: null, error: { message: 'CHECKPOINT_NAO_CONFIRMADO' } }
  }
}
