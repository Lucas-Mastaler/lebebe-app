// 1. Identificadores e metadados oficiais, sem dependência documental em runtime.
import { APP_MODULES, type AppModuleKey } from './modulos-app'
import { DADOS_PERMISSOES, CONTROLES_ESPECIFICOS } from './permissoes/catalogo-dados'

export type ChavePermissao = typeof DADOS_PERMISSOES[number]['chave']
export type ModoMigracao = 'legado' | 'comparacao' | 'aplicacao'
export type EntradaPermissao = {
  readonly id: string
  readonly modulo: AppModuleKey
  readonly rota: string
  readonly dependencias: readonly ChavePermissao[]
  readonly regrasPreservadas: string
}
export type DefinicaoPermissao = {
  readonly chave: ChavePermissao
  readonly nome: string
  readonly descricao: string
  readonly categoria: 'consulta' | 'acao' | 'sensivel'
  readonly sensibilidade: 'normal' | 'custo_interno' | 'conteudo_restrito'
  readonly ordem: number
  readonly estadoMigracao: ModoMigracao
  readonly entradas: readonly EntradaPermissao[]
  readonly pendencias: readonly string[]
}
export const CATALOGO_PERMISSOES: readonly DefinicaoPermissao[] = DADOS_PERMISSOES
export { CONTROLES_ESPECIFICOS }
export const CHAVES_PERMISSOES = Object.freeze(Object.fromEntries(
  DADOS_PERMISSOES.map(p => [p.chave, p.chave]),
)) as Readonly<{ [K in ChavePermissao]: K }>
const porChave = new Map<string, DefinicaoPermissao>(CATALOGO_PERMISSOES.map(p => [p.chave, p]))
export const VERSAO_CATALOGO = 1

export function obterPermissao(chave: string): DefinicaoPermissao | null {
  return porChave.get(chave) ?? null
}

// 2. Validação reutilizável: OR entre entradas, AND dentro de cada entrada.
export function validarCatalogo(catalogo: readonly DefinicaoPermissao[] = CATALOGO_PERMISSOES): string[] {
  const erros: string[] = [], chaves = new Set<string>(), ids = new Set<string>()
  const modulos = new Set<string>(APP_MODULES.map(m => m.moduleKey))
  for (const p of catalogo) {
    if (chaves.has(p.chave)) erros.push(`chave_duplicada:${p.chave}`)
    chaves.add(p.chave)
    if (!p.entradas.length) erros.push(`sem_entrada:${p.chave}`)
    for (const e of p.entradas) {
      if (ids.has(e.id)) erros.push(`entrada_duplicada:${e.id}`)
      ids.add(e.id)
      if (!modulos.has(e.modulo)) erros.push(`modulo_inexistente:${e.modulo}`)
    }
  }
  const mapa = new Map(catalogo.map(p => [p.chave, p]))
  const visitados = new Set<string>(), ativos = new Set<string>()
  function visitar(chave: ChavePermissao) {
    if (ativos.has(chave)) { erros.push(`ciclo:${chave}`); return }
    if (visitados.has(chave)) return
    ativos.add(chave)
    for (const e of mapa.get(chave)?.entradas ?? []) for (const d of e.dependencias) {
      if (!chaves.has(d)) erros.push(`dependencia_inexistente:${d}`)
      else visitar(d)
    }
    ativos.delete(chave); visitados.add(chave)
  }
  for (const p of catalogo) visitar(p.chave)
  return erros
}
