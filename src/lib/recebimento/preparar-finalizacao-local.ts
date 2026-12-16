import { planejarFinalizacao, type EntradaPlanoFinalizacao } from './plano-finalizacao'
import type { SupabaseClient } from '@supabase/supabase-js'

/** Leituras fechadas do consumidor; não são autorização nem um recibo de commit. */
export const LEITURAS_FINALIZACAO = ['recebimento', 'links', 'itens', 'mapeamento_os', 'volumes', 'os', 'classificacao_itens', 'classificacao_sku', 'pausas', 'aprendizado', 'divergencias', 'codigos_divergencias', 'nfes', 'totais'] as const
export type LeituraFinalizacao = typeof LEITURAS_FINALIZACAO[number]

/** A RPC retorna UM jsonb, não um SETOF sujeito ao limite REST de linhas. */
export async function lerDadosFinalizacao<K extends LeituraFinalizacao>(client: Pick<SupabaseClient, 'rpc'>, recebimentoId: string, leitura: K, itemId: string | null = null): Promise<{ data: SnapshotFinalizacao[K] | null; error: { code?: string } | null }> {
  try {
    const { data, error } = await client.rpc('ler_dados_finalizacao_recebimento', { p_recebimento: recebimentoId, p_leitura: leitura, p_item: itemId })
    if (error || !Array.isArray(data)) return { data: null, error: { code: typeof error?.code === 'string' ? error.code : undefined } }
    return { data: data as SnapshotFinalizacao[K], error: null }
  } catch {
    // Não registrar transporte/headers/body. A leitura permanece indeterminada.
    return { data: null, error: null }
  }
}
type ItemValidacao = EntradaPlanoFinalizacao['itensNormais'][number] & { nfe_item_id: string }
type OsValidacao = EntradaPlanoFinalizacao['registrosOS'][number] & { divergencia_obs: string | null }
type NfeLink = { nfe_id: string; nfe: { is_os: boolean | null; numero_nf: string | null; volumes_total: number | null; nfe_assistencias: Array<{ id: string; os_oc_numero: string }> } | null }
export interface SnapshotFinalizacao {
  recebimento: Array<{ data_inicio: string; status: string; timer_rodando: boolean | null; timer_segundos_totais: number | null; timer_ultima_acao: string | null; ultima_atividade_conferencia: string | null }>
  links: NfeLink[]
  itens: ItemValidacao[]
  mapeamento_os: Array<{ id: string; nfe_id: string }>
  volumes: Array<{ id: string; recebimento_item_id: string; volume_numero: number; qtd_prevista: number; qtd_recebida: number }>
  os: OsValidacao[]
  classificacao_itens: Array<{ id: string; nfe_id: string; codigo_produto: string; descricao: string; quantidade: number }>
  classificacao_sku: Array<{ ref_meia: string | null; ref_inteira: string | null }>
  pausas: Array<EntradaPlanoFinalizacao['pausas'][number] & { id: string; recebimento_id: string; ultima_atividade: string; inicio_pausa: string; fim_pausa: string; created_at: string; updated_at: string }>
  aprendizado: Array<{ nfe_item_id: string; volumes_por_item: number; corredor_final: string | null; nivel_final: string | null; prateleira_final: string | null; nfe_itens: { codigo_produto: string | null } }>
  divergencias: Array<{ divergencia_tipo: string | null; divergencia_obs: string | null; nfe_item_id: string }>
  codigos_divergencias: Array<{ id: string; codigo_produto: string }>
  nfes: Array<{ nfe: { numero_nf: string; peso_total: number | null; volumes_total: number | null } | null }>
  totais: Array<{ volumes_recebidos_total: number }>
}

export function criarSnapshotFinalizacao(): SnapshotFinalizacao {
  return { recebimento: [], links: [], itens: [], mapeamento_os: [], volumes: [], os: [], classificacao_itens: [], classificacao_sku: [], pausas: [], aprendizado: [], divergencias: [], codigos_divergencias: [], nfes: [], totais: [] }
}

/** Copia imediatamente: o recálculo em RAM nunca pode alterar o CAS original. */
export function capturarLeituraFinalizacao(snapshot: SnapshotFinalizacao, nome: LeituraFinalizacao, linhas: readonly unknown[]) {
  // O SDK sem Database gerado fornece unknown. A RPC valida o conjunto e cada
  // campo contra a projeção SQL real antes do DML; o cast não é autorização.
  ;(snapshot as unknown as Record<LeituraFinalizacao, unknown[]>)[nome] = structuredClone([...linhas])
  if (nome === 'links') {
    for (const linha of snapshot.links as Array<{ nfe?: { nfe_assistencias?: Array<{ id: string }> } | null }>) {
      linha.nfe?.nfe_assistencias?.sort((a, b) => a.id.localeCompare(b.id))
    }
  }
}

export function prepararFinalizacaoLocal(entrada: EntradaPlanoFinalizacao, snapshot: SnapshotFinalizacao) {
  const plano = planejarFinalizacao(entrada)
  return { plano, snapshot }
}
