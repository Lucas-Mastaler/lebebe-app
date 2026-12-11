import { consultaDaPagina, type PaginaPermissoes } from './editor-modelo'

export const COLUNAS_MATRIZ = [
  { id: 'acesso', nome: 'Acesso' },
  { id: 'criar', nome: 'Criar' },
  { id: 'editar', nome: 'Editar' },
  { id: 'excluir', nome: 'Excluir' },
  { id: 'outras', nome: 'Outras ações' },
] as const
export type ColunaMatriz = typeof COLUNAS_MATRIZ[number]['id']
export type ItemMatriz = PaginaPermissoes['entradas'][number]

// Classificação de apresentação, nunca uma nova permissão. Operações compostas
// (cancelar, gerenciar, fechar etc.) ficam em Outras ações com seus nomes oficiais.
export function colunaDaPermissao(pagina: PaginaPermissoes, item: ItemMatriz): ColunaMatriz {
  if (item.chave === consultaDaPagina(pagina)?.chave) return 'acesso'
  const acao = item.chave.split('.').at(-1)!
  if (acao === 'criar' || acao.endsWith('_criar')) return 'criar'
  if (acao === 'editar' || acao.endsWith('_editar')) return 'editar'
  if (acao === 'excluir' || acao.endsWith('_excluir')) return 'excluir'
  return 'outras'
}

export function itensDaColuna(pagina: PaginaPermissoes, itens: ItemMatriz[], coluna: ColunaMatriz) {
  return itens.filter(item => colunaDaPermissao(pagina, item) === coluna)
}
