import { previewProtegido } from '@/lib/preview/transporte'
import { NextResponse } from 'next/server'
import { isMaticEmail } from '../matic-emails'
import type { RequireAuthenticatedUserSuccess } from '../api-auth'
import { obterPermissao, type ChavePermissao, type EntradaPermissao } from '../permissoes-app'
import { CAPACIDADES_INTEGRADAS } from './capacidades-integradas'
export { CAPACIDADES_INTEGRADAS, CONSULTAS_LOTE_INICIAL } from './capacidades-integradas'
import { criarContextoPorRequisicao } from './contexto'
import { carregarContextoServidor } from './servidor'
import { criarRegistroComparacao, resolverMigracao, type GatesOperacionais, type PedidoPermissao, type DecisaoPermissao } from './resolvedor'

export function integracaoDevHabilitada(env = process.env) {
  return ((env.NODE_ENV === 'development' && !env.VERCEL) || previewProtegido(env)) && env.LEBEBE_ENV === 'development'
    && env.LEBEBE_EXPECTED_SUPABASE_REF === 'lwsahhiivxewvwlctppx' && env.LEBEBE_PERMISSOES_INTEGRACAO === 'true'
}

// Gates que não se aplicam às consultas do lote inicial. Horário de API segue
// seu contrato legado (D-004); a página continua validando a janela antes daqui.
export function gatesConsulta(horario = false): GatesOperacionais {
  return { unidade:{aplica:false}, autoria:{aplica:false}, estado:{aplica:false}, prazo:{aplica:false},
    horario:horario ? {aplica:true,permitido:true} : {aplica:false}, whitelist:{aplica:false}, adicional:{aplica:false} }
}

export type ContextoEntrada = Pick<EntradaPermissao, 'modulo' | 'rota'>

function selecionarEntrada(chave: ChavePermissao, contexto?: ContextoEntrada) {
  const permissao = obterPermissao(chave)
  if (!permissao) throw Error('capacidade_inexistente')
  const entradas = permissao.entradas.filter((entrada, indice, todas) =>
    todas.findIndex(e => e.modulo === entrada.modulo && e.rota === entrada.rota) === indice)
  if (contexto) {
    const entrada = entradas.find(e => e.modulo === contexto.modulo && e.rota === contexto.rota)
    if (!entrada) throw Error('entrada_invalida')
    return entrada
  }
  if (entradas.length !== 1) throw Error('entrada_explicita_necessaria')
  return entradas[0]
}

export function criarMigracaoServidor(auth: RequireAuthenticatedUserSuccess) {
  const contexto = criarContextoPorRequisicao(() => carregarContextoServidor(auth))
  async function consultar(chave: ChavePermissao, gates: GatesOperacionais, contextoEntrada?: ContextoEntrada, permitidoLegado = true) {
      if (!integracaoDevHabilitada()) return null
      try {
        const entrada = selecionarEntrada(chave, contextoEntrada)
        const pedido: PedidoPermissao = { chave, modulo:entrada.modulo, rota:entrada.rota, gates }
        const snapshot = await contexto.obter()
        const resultado = resolverMigracao(snapshot,pedido,{permitido:permitidoLegado,motivo:'legado',status:permitidoLegado ? 200 : 403})
        if (resultado.modo === 'comparacao') console.info('[PERMISSOES COMPARACAO]',criarRegistroComparacao(pedido,resultado,'versao' in snapshot ? String(snapshot.versao) : ''))
        return { ...resultado.efetiva, modo:resultado.modo }
      } catch (erro) {
        const codigo = erro instanceof Error && ['capacidade_inexistente','entrada_invalida','entrada_explicita_necessaria'].includes(erro.message) ? erro.message : 'falha_leitura'
        console.error('[PERMISSOES] Autorização não confirmada', { capacidade:chave, entrada:contextoEntrada, codigo })
        return { permitido:false,motivo:'falha_leitura',status:503,modo:'aplicacao' } as const
      }
  }
  return { consultar, obterContexto:contexto.obter, exigir: async (chave: ChavePermissao, gates = gatesConsulta(), entrada?: ContextoEntrada) => respostaNegada(await consultar(chave,gates,entrada)) }
}

// Apenas a consulta que abre a página pode removê-la do menu. Negar uma
// consulta complementar (IA, métricas, anexos) não bloqueia o módulo inteiro.
const CONSULTA_PAGINA: Partial<Record<ContextoEntrada['modulo'], ChavePermissao>> = {
  configuracoes_procurar_datas:'configuracoes_procurar_datas.visualizar',
  pos_venda:'pos_venda.visualizar', pos_venda_atendimento_automatico:'pos_venda_atendimento_automatico.visualizar', superadmin_usuarios:'superadmin_usuarios.visualizar',
  agendamentos:'agendamentos.visualizar', horarios_agendamentos:'horarios_agendamentos.visualizar', dashboard:'dashboard.visualizar', chamados_finalizados:'chamados_finalizados.visualizar',
  promocoes_mes:'promocoes_mes.visualizar',promocoes_mes_view:'promocoes_mes.vigentes_visualizar',hub_vendas_recuperacao:'hub_vendas_recuperacao.visualizar',digisac_finalizacoes_automaticas:'digisac_finalizacoes_automaticas.visualizar',
  pedidos_personalizados_gestao:'pedidos_personalizados_gestao.visualizar',pedidos_personalizados_novo:'pedidos_personalizados_novo.visualizar',
  atendimento_presencial_ficha:'atendimento_presencial_ficha.visualizar',atendimento_presencial_clientes:'atendimento_presencial.clientes_visualizar',atendimento_presencial_registros:'atendimento_presencial_registros.visualizar',atendimento_presencial_fluxo_lojas:'atendimento_presencial_fluxo_lojas.visualizar',
  inteligencia_comercial:'inteligencia_comercial.visualizar',procurar_datas:'procurar_datas.visualizar',procurar_datas_auditoria:'procurar_datas_auditoria.visualizar',procurar_datas_performance:'procurar_datas_performance.visualizar',recebimento:'recebimento.visualizar',
}

export async function projetarCapacidades(auth: RequireAuthenticatedUserSuccess, chavesPermitidas: string[]) {
  if (!integracaoDevHabilitada()) return { chavesPermitidas }
  const migracao = criarMigracaoServidor(auth)
  const capacidades: Partial<Record<ChavePermissao, boolean>> = {}
  const capacidadesPorEntrada: Record<string, Partial<Record<ChavePermissao, boolean>>> = {}
  const bloqueados = new Set<string>()
  for (const chave of CAPACIDADES_INTEGRADAS) {
    const permissao = obterPermissao(chave)!
    const entradas = permissao.entradas.filter((entrada, indice, todas) => todas.findIndex(e => e.modulo === entrada.modulo && e.rota === entrada.rota) === indice)
    const decisoes = []
    for (const entrada of entradas) {
      const gates = gatesConsulta()
      if (entrada.modulo === 'recebimento') gates.whitelist = {aplica:true,permitido:isMaticEmail(auth.email)}
      const legado = auth.allowedUser?.role === 'superadmin' || chavesPermitidas.includes(entrada.modulo)
      const decisao = await migracao.consultar(chave,gates,entrada,legado)
      if (!decisao) continue
      if (decisao.status === 503) throw Error('capacidades_leitura')
      decisoes.push(decisao)
      if (decisao.modo !== 'aplicacao') continue
      const contexto = `${entrada.modulo}:${entrada.rota}`
      capacidadesPorEntrada[contexto] ??= {}
      capacidadesPorEntrada[contexto][chave] = legado && decisao.permitido
      if (!decisao.permitido && CONSULTA_PAGINA[entrada.modulo] === chave) bloqueados.add(entrada.modulo)
    }
    if (decisoes.some(d => d.modo === 'aplicacao')) capacidades[chave] = decisoes.some(d => d.permitido)
  }
  return { capacidades, capacidadesPorEntrada, chavesPermitidas:chavesPermitidas.filter(chave => !bloqueados.has(chave)) }
}

function respostaNegada(decisao: DecisaoPermissao | null) {
  return decisao && !decisao.permitido
    ? NextResponse.json({ ok:false,message:decisao.status === 503 ? 'Não foi possível validar o acesso' : 'Acesso negado' },{status:decisao.status,headers:{'Cache-Control':'no-store'}})
    : null
}
export async function exigirCapacidade(auth: RequireAuthenticatedUserSuccess, chave: ChavePermissao, gates = gatesConsulta(), entrada?: ContextoEntrada) {
  return criarMigracaoServidor(auth).exigir(chave,gates,entrada)
}
