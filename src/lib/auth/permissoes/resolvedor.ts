// 1. Contratos puros. Somente adapters de servidor podem construir este contexto.
import { obterPermissao, type ChavePermissao, type EntradaPermissao, type ModoMigracao } from '../permissoes-app'
import { podeVerCustoInterno } from '../custo-interno'
import type { AppModuleKey } from '../modulos-app'

const GESTAO_HUB: readonly ChavePermissao[] = ['hub_vendas_gestao.alerta_testar', 'hub_vendas_gestao.estado_alterar', 'hub_vendas_gestao.fila_operar', 'hub_vendas_gestao.limite_editar']

export type GateOperacional = { aplica: false } | { aplica: true; permitido: boolean }
export type GatesOperacionais = Record<'unidade' | 'autoria' | 'estado' | 'prazo' | 'horario' | 'whitelist' | 'adicional', GateOperacional>
export type ContextoPermissoes = {
  autenticado: boolean
  usuario: { ativo: boolean; superadmin: boolean } | null
  perfil: { ativo: boolean; chave: string } | null
  leitura: 'ok' | 'erro'
  registradas: readonly string[]
  perfilConcessoes: Readonly<Partial<Record<ChavePermissao, boolean>>>
  excecoes: Readonly<Partial<Record<ChavePermissao, boolean>>>
  modulos: Readonly<Partial<Record<AppModuleKey, { ativo: boolean; permitido: boolean; somenteSuperadmin: boolean; modo: ModoMigracao }>>>
}
export type PedidoPermissao = { chave: string; modulo: AppModuleKey; rota: string; gates: GatesOperacionais }
export type DecisaoPermissao = { permitido: boolean; motivo: string; status: 200 | 401 | 403 | 503 }
export type ResultadoMigracao = { modo: ModoMigracao; efetiva: DecisaoPermissao; proposta: DecisaoPermissao | null; divergencia: boolean }
const negar = (motivo: string, status: 401 | 403 | 503 = 403): DecisaoPermissao => ({ permitido: false, motivo, status })
const permitir = (): DecisaoPermissao => ({ permitido: true, motivo: 'permitido', status: 200 })

// 2. Núcleo novo: erro nunca vira concessão e capacidade não remove gates.
export function resolverPermissao(contexto: ContextoPermissoes, pedido: PedidoPermissao): DecisaoPermissao {
  if (!contexto.autenticado) return negar('sem_sessao', 401)
  if (!contexto.usuario?.ativo) return negar('usuario_inativo_ou_ausente')
  if (contexto.leitura !== 'ok') return negar('falha_leitura', 503)
  const permissao = obterPermissao(pedido.chave)
  if (!permissao) return negar('capacidade_inexistente')
  const entradas = permissao.entradas.filter(e => e.modulo === pedido.modulo && e.rota === pedido.rota)
  if (!entradas.length) return negar('contexto_invalido')
  for (const nome of ['unidade','autoria','estado','prazo','horario','whitelist','adicional'] as const) {
    const gate = pedido.gates[nome]
    if (!gate || (gate.aplica && typeof gate.permitido !== 'boolean')) return negar('gate_nao_validado', 503)
    if (gate.aplica && !gate.permitido) return negar(`gate_${nome}`)
  }
  if (pedido.modulo === 'recebimento' && !pedido.gates.whitelist.aplica) return negar('whitelist_nao_validada', 503)
  if (permissao.sensibilidade === 'custo_interno' && !podeVerCustoInterno({
    acessoTotal: contexto.usuario.superadmin,
    perfilChave: contexto.perfil?.ativo ? contexto.perfil.chave : null,
  })) return negar('sigilo_custo')

  function resolver(chave: ChavePermissao, opcoes: readonly EntradaPermissao[], pilha: Set<string>): DecisaoPermissao {
    if (pilha.has(chave)) return negar('dependencia_circular', 503)
    if (!contexto.registradas.includes(chave)) return negar('capacidade_nao_cadastrada')
    const superadmin = contexto.usuario!.superadmin
    const gestaoHub = contexto.modulos.hub_vendas_gestao
    const gestaoHabilitada = superadmin || (gestaoHub?.ativo === true && gestaoHub.permitido)
    const temConcessao = (alvo: ChavePermissao) => contexto.excecoes[alvo] ?? (contexto.perfil?.ativo === true && contexto.perfilConcessoes[alvo] === true)
    const consultaIncluida = chave === 'hub_vendas_recuperacao.visualizar' && gestaoHabilitada && GESTAO_HUB.some(temConcessao)
    if (GESTAO_HUB.includes(chave) && !gestaoHabilitada) return negar('modulo_gestao_hub_negado')
    if (!superadmin) {
      if (contexto.excecoes[chave] === false) return negar('negacao_individual')
      if (!temConcessao(chave) && !consultaIncluida) return negar('capacidade_nao_concedida')
    }
    const proximaPilha = new Set(pilha).add(chave)
    for (const entrada of opcoes) {
      const modulo = contexto.modulos[entrada.modulo]
      const moduloIncluido = entrada.modulo === 'hub_vendas_recuperacao' && gestaoHabilitada
      if (!superadmin && (!modulo?.ativo || ((!modulo.permitido && !moduloIncluido) || modulo.somenteSuperadmin))) continue
      const satisfeitas = entrada.dependencias.every(d => {
        const alvo = obterPermissao(d)
        if (!alvo) return false
        const mesmaRota = alvo.entradas.filter(e => e.modulo === entrada.modulo && e.rota === entrada.rota)
        const mesmoModulo = alvo.entradas.filter(e => e.modulo === entrada.modulo)
        const alternativas = mesmaRota.length ? mesmaRota : mesmoModulo.length ? mesmoModulo : alvo.entradas
        return resolver(d, alternativas, proximaPilha).permitido
      })
      if (satisfeitas) return permitir()
    }
    return negar('modulo_ou_dependencia_negada')
  }
  return resolver(permissao.chave, entradas, new Set())
}

// 3. Migração isolada. O legado é recebido do guard real, nunca recalculado aqui.
export function resolverMigracao(contexto: ContextoPermissoes, pedido: PedidoPermissao, legado: DecisaoPermissao): ResultadoMigracao {
  const modo = contexto.modulos[pedido.modulo]?.modo ?? 'legado'
  if (modo === 'legado') return { modo, efetiva: legado, proposta: null, divergencia: false }
  const proposta = resolverPermissao(contexto, pedido)
  return { modo, efetiva: modo === 'comparacao' ? legado : proposta, proposta, divergencia: legado.permitido !== proposta.permitido }
}

export function criarRegistroComparacao(pedido: PedidoPermissao, resultado: ResultadoMigracao, versao: string) {
  return { capacidade: pedido.chave, modulo: pedido.modulo, modo: resultado.modo, versao,
    legado: resultado.efetiva.permitido, proposta: resultado.proposta?.permitido ?? null, divergencia: resultado.divergencia }
}
