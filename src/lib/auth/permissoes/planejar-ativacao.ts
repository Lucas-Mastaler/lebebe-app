// Preparação e ensaio isolado. Nenhuma importação de banco/env ou ativação runtime.
import { obterPermissao, type ChavePermissao, type ModoMigracao } from '../permissoes-app'
import type { AppModuleKey } from '../modulos-app'
import { criarRegistroComparacao, resolverMigracao, type ContextoPermissoes, type DecisaoPermissao, type PedidoPermissao } from './resolvedor'

export type CelulaCarga = { chave: ChavePermissao; estado: 'C'|'B'|'R'|'P'; fontes: readonly string[]; restricoes: readonly string[] }
export function prepararPropostaCarga(celulas: readonly CelulaCarga[]) {
  const concessoes: Partial<Record<ChavePermissao, boolean>> = {}
  const pendentes: ChavePermissao[] = []
  const restricoes: Partial<Record<ChavePermissao, readonly string[]>> = {}
  const vistas = new Set<string>()
  for (const celula of celulas) {
    const definicao = obterPermissao(celula.chave)
    if (!definicao || vistas.has(celula.chave) || !['C','B','R','P'].includes(celula.estado)) throw Error('celula_nao_revisavel')
    vistas.add(celula.chave)
    if (celula.estado === 'P' || definicao.pendencias.length) { pendentes.push(celula.chave); continue }
    if (!celula.fontes.length) throw Error('celula_sem_evidencia')
    if (celula.estado === 'R' && !celula.restricoes.length) throw Error('restricao_nao_confirmada')
    concessoes[celula.chave] = celula.estado !== 'B'
    restricoes[celula.chave] = [...celula.restricoes]
  }
  return { somenteProposta: true as const, exigeRevisao: true as const, concessoes, pendentes, restricoes }
}

export type PlanoAtivacaoIsolada = {
  ambiente: 'isolado'
  id: string
  codigoSha: string
  versaoEsperada: string
  revisaoHumana: string
  expiraEm: number
  canarios: readonly string[]
  pendentesPorCanario: Readonly<Record<string, readonly ChavePermissao[]>>
  lotes: readonly { modulo: AppModuleKey; modo: Exclude<ModoMigracao,'legado'>; chaves: readonly ChavePermissao[]; camadasHomologadas: boolean }[]
}

const grupoGmail = [
  { modulo: 'recebimento', chave: 'recebimento.nfe_importar' },
  { modulo: 'pos_venda', chave: 'pos_venda.nfe_importar' },
] as const

// Pré-condição técnica do plano: o endpoint Gmail só aplica seu OR quando as
// duas entradas estão em aplicação. Não exige concessões nas duas entradas.
function exigirGrupoGmailPreparado(plano: PlanoAtivacaoIsolada, pendentes: readonly ChavePermissao[]) {
  if (grupoGmail.some(entrada => {
    const lote = plano.lotes.find(l => l.modulo === entrada.modulo)
    return !lote || lote.modo !== 'aplicacao' || lote.camadasHomologadas !== true
      || !lote.chaves.includes(entrada.chave) || pendentes.includes(entrada.chave)
      || new Set(lote.chaves).size !== lote.chaves.length
      || lote.chaves.some(c => !obterPermissao(c)?.entradas.some(e => e.modulo === lote.modulo))
  })) throw Error('grupo_gmail_nao_preparado')
}

// Usa o resolvedor existente com o contexto relido da operação; não cria outra
// política de autorização nem mantém grants em cache. P fica legado por chave.
export function ensaiarAtivacaoControlada(args: {
  contexto: ContextoPermissoes & { versao: string }
  pedido: PedidoPermissao
  legado: DecisaoPermissao
  usuarioId: string
  codigoSha: string
  plano?: PlanoAtivacaoIsolada | null
  agora?: number
}) {
  const { contexto, pedido, legado, plano } = args
  const agora = args.agora ?? Date.now()
  let modo: ModoMigracao = 'legado'
  if (plano) {
    if (plano.ambiente !== 'isolado' || !/^[a-f0-9]{40}$/.test(plano.codigoSha) || plano.codigoSha !== args.codigoSha
      || !plano.id || !plano.revisaoHumana || !Number.isSafeInteger(plano.expiraEm) || plano.expiraEm > agora + 3_600_000
      || !plano.canarios.length || plano.canarios.length > 20 || new Set(plano.canarios).size !== plano.canarios.length
      || new Set(plano.lotes.map(l=>l.modulo)).size !== plano.lotes.length) throw Error('plano_invalido')
    if (plano.expiraEm > agora && plano.canarios.includes(args.usuarioId)) {
      const pendentes = plano.pendentesPorCanario?.[args.usuarioId]
      if (!Array.isArray(pendentes) || pendentes.some(c=>!obterPermissao(c))) throw Error('pendencias_nao_revisadas')
      if (plano.versaoEsperada !== contexto.versao) throw Error('versao_divergente')
      const lote = plano.lotes.find(l=>l.modulo === pedido.modulo)
      if (lote) {
        if (!['comparacao','aplicacao'].includes(lote.modo) || !lote.chaves.length || new Set(lote.chaves).size !== lote.chaves.length
          || lote.chaves.some(c=>!obterPermissao(c)?.entradas.some(e=>e.modulo === lote.modulo))) throw Error('lote_invalido')
        const definicao = obterPermissao(pedido.chave)
        if (definicao && !definicao.pendencias.length && !pendentes.includes(definicao.chave) && lote.chaves.includes(definicao.chave)) {
          if (lote.modo === 'aplicacao' && !lote.camadasHomologadas) throw Error('camadas_nao_homologadas')
          if (lote.modo === 'aplicacao' && grupoGmail.some(e => e.chave === pedido.chave)) exigirGrupoGmailPreparado(plano, pendentes)
          modo = lote.modo
        }
      }
    }
  }
  const snapshot = { ...contexto, modulos:{...contexto.modulos,[pedido.modulo]:{...contexto.modulos[pedido.modulo],modo}} } as ContextoPermissoes
  const resultado = resolverMigracao(snapshot,pedido,legado)
  return { resultado, registro:{...criarRegistroComparacao(pedido,resultado,contexto.versao),legado:legado.permitido,planoId:plano?.id ?? null,codigoSha:args.codigoSha} }
}
