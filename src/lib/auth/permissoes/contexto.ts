// 1. Uma instância por requisição; não existe cache global por usuário.
import type { ContextoPermissoes, DecisaoPermissao, PedidoPermissao } from './resolvedor'
import { resolverPermissao } from './resolvedor'
import type { ChavePermissao } from '../permissoes-app'

export function criarContextoPorRequisicao(carregar: () => Promise<ContextoPermissoes>) {
  let pendente: Promise<ContextoPermissoes> | undefined
  return {
    obter: () => pendente ??= carregar(),
    invalidar: () => { pendente = undefined },
  }
}

// 2. Adapters isolados, sem alteração dos guards existentes.
export function criarAutorizador(carregar: () => Promise<ContextoPermissoes>) {
  const contexto = criarContextoPorRequisicao(carregar)
  async function consultar(pedido: PedidoPermissao): Promise<DecisaoPermissao> {
    try { return resolverPermissao(await contexto.obter(), pedido) }
    catch { return { permitido: false, motivo: 'falha_leitura', status: 503 } }
  }
  return { consultar, exigir: consultar, invalidar: contexto.invalidar }
}

export type PermissoesDTO = {
  versao: string
  emitidoEm: number
  capacidades: readonly ChavePermissao[]
  somenteComparacao: readonly ChavePermissao[]
  modulos?: { acessoTotal: boolean; chavesPermitidas: string[]; perfilChave: string | null }
  funcionais?: Partial<Record<ChavePermissao, boolean>>
  funcionaisPorEntrada?: Record<string, Partial<Record<ChavePermissao, boolean>>>
}

export function criarDTO(versao: string, decisoes: readonly { chave: ChavePermissao; aplicada: boolean; permitido: boolean }[], agora = Date.now()): PermissoesDTO {
  return {
    versao, emitidoEm: agora,
    capacidades: decisoes.filter(d => d.aplicada && d.permitido).map(d => d.chave),
    somenteComparacao: decisoes.filter(d => !d.aplicada && d.permitido).map(d => d.chave),
  }
}
