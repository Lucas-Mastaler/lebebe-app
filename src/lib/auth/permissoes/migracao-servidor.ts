import { NextResponse } from 'next/server'
import type { RequireAuthenticatedUserSuccess } from '../api-auth'
import { obterPermissao, type ChavePermissao } from '../permissoes-app'
import { criarContextoPorRequisicao } from './contexto'
import { carregarContextoServidor } from './servidor'
import { criarRegistroComparacao, resolverMigracao, type GatesOperacionais, type PedidoPermissao, type DecisaoPermissao } from './resolvedor'

export function integracaoDevHabilitada(env = process.env) {
  return env.NODE_ENV === 'development' && !env.VERCEL && env.LEBEBE_ENV === 'development'
    && env.LEBEBE_EXPECTED_SUPABASE_REF === 'lwsahhiivxewvwlctppx' && env.LEBEBE_PERMISSOES_INTEGRACAO === 'true'
}

// Gates que não se aplicam às consultas do lote inicial. Horário de API segue
// seu contrato legado (D-004); a página continua validando a janela antes daqui.
export function gatesConsulta(horario = false): GatesOperacionais {
  return { unidade:{aplica:false}, autoria:{aplica:false}, estado:{aplica:false}, prazo:{aplica:false},
    horario:horario ? {aplica:true,permitido:true} : {aplica:false}, whitelist:{aplica:false}, adicional:{aplica:false} }
}

export function criarMigracaoServidor(auth: RequireAuthenticatedUserSuccess) {
  const contexto = criarContextoPorRequisicao(() => carregarContextoServidor(auth))
  async function consultar(chave: ChavePermissao, gates: GatesOperacionais) {
      if (!integracaoDevHabilitada()) return null
      const permissao = obterPermissao(chave)!
      if (permissao.entradas.length !== 1) throw Error('entrada_explicita_necessaria')
      const entrada = permissao.entradas[0]
      const pedido: PedidoPermissao = { chave, modulo:entrada.modulo, rota:entrada.rota, gates }
      try {
        const snapshot = await contexto.obter()
        const resultado = resolverMigracao(snapshot,pedido,{permitido:true,motivo:'legado',status:200})
        if (resultado.modo === 'comparacao') console.info('[PERMISSOES COMPARACAO]',criarRegistroComparacao(pedido,resultado,'versao' in snapshot ? String(snapshot.versao) : ''))
        return { ...resultado.efetiva, modo:resultado.modo }
      } catch {
        console.error('[PERMISSOES] Falha de leitura de autorização', { capacidade:chave })
        return { permitido:false,motivo:'falha_leitura',status:503,modo:'aplicacao' } as const
      }
  }
  return { consultar, exigir: async (chave: ChavePermissao, gates = gatesConsulta()) => respostaNegada(await consultar(chave,gates)) }
}

export const CONSULTAS_LOTE_INICIAL = ['agendamentos.visualizar','horarios_agendamentos.visualizar','dashboard.visualizar','chamados_finalizados.visualizar'] as const
const CAPACIDADES_INTEGRADAS = [...CONSULTAS_LOTE_INICIAL,'promocoes_mes.visualizar','promocoes_mes.criar','promocoes_mes.editar','promocoes_mes.excluir','promocoes_mes.vigentes_visualizar','hub_vendas_recuperacao.visualizar','hub_vendas_gestao.alerta_testar','hub_vendas_gestao.estado_alterar','hub_vendas_gestao.fila_operar','hub_vendas_gestao.limite_editar','digisac_finalizacoes_automaticas.visualizar','digisac_finalizacoes_automaticas.configurar','digisac_finalizacoes_automaticas.executar','digisac_finalizacoes_automaticas.fechar','digisac_finalizacoes_automaticas.fechar_lote','digisac_finalizacoes_automaticas.sincronizar','digisac_finalizacoes_automaticas.verificar'] as const

export async function projetarCapacidades(auth: RequireAuthenticatedUserSuccess, chavesPermitidas: string[]) {
  if (!integracaoDevHabilitada()) return { chavesPermitidas }
  const migracao = criarMigracaoServidor(auth)
  const capacidades: Partial<Record<ChavePermissao, boolean>> = {}
  const bloqueados = new Set<string>()
  for (const chave of CAPACIDADES_INTEGRADAS) {
    const decisao = await migracao.consultar(chave,gatesConsulta())
    if (!decisao || decisao.modo !== 'aplicacao') continue
    if (decisao.status === 503) throw Error('capacidades_leitura')
    capacidades[chave] = decisao.permitido
    if (!decisao.permitido && obterPermissao(chave)!.categoria === 'consulta') bloqueados.add(obterPermissao(chave)!.entradas[0].modulo)
  }
  return { capacidades, chavesPermitidas:chavesPermitidas.filter(chave => !bloqueados.has(chave)) }
}

function respostaNegada(decisao: DecisaoPermissao | null) {
  return decisao && !decisao.permitido
    ? NextResponse.json({ ok:false,message:decisao.status === 503 ? 'Não foi possível validar o acesso' : 'Acesso negado' },{status:decisao.status,headers:{'Cache-Control':'no-store'}})
    : null
}
export async function exigirCapacidade(auth: RequireAuthenticatedUserSuccess, chave: ChavePermissao, gates = gatesConsulta()) {
  return criarMigracaoServidor(auth).exigir(chave,gates)
}
