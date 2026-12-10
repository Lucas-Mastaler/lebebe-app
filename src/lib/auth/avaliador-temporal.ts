import { getHoraLocalString, getTipoJanelaAtual, type TipoJanelaAtual } from './access-window'

// Contratos propostos para projeções confiáveis do servidor. Não são tipos de
// tabelas existentes nem prova de que um objeto recebido do browser é autêntico.
export type EscopoTemporal = Readonly<{ modulo: string; atividade: string; entidadeId: string; etapa: string }>
export type JanelaPerfilTemporal = Readonly<{
  id: string; tipo: TipoJanelaAtual; ativo: boolean
  horaInicio: string | null; horaFim: string | null; timezone: string
}>
export type AmpliacaoTemporal = Readonly<{
  id: string; usuarioId: string; ativo: boolean; dataInicio: string; dataFim: string
  diasSemana: readonly number[]; horaInicio: string; horaFim: string; timezone: string
  autorizadorId: string; autorizadaEm: string; revogadaEm: string | null
}>
export type ProvaComandoTemporal = Readonly<{
  tipo: 'comando_aceito'; eventoId: string; comando: string
  metodo: 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  efeito: 'inicio_fluxo' | 'mutacao_dominio'; aceitoEm: string; inicioPermitido: true
  janelaInicio: Readonly<{ referenciaId: string; dataLocal: string; horaInicio: string; horaFim: string; timezone: string }>
}>
export type ContextoContinuidadeTemporal = Readonly<{
  id: string; atorId: string; escopo: EscopoTemporal; prova: ProvaComandoTemporal
  origem: { tipo: 'perfil'; janelaId: string } | { tipo: 'ampliacao'; ampliacaoId: string }
  encerradoEm: string | null; revogadoEm: string | null; fluxoAindaValido: boolean
}>
export type RequisitosAtuaisTemporais = Readonly<{
  autenticado: boolean; usuarioAtivo: boolean; perfilAtivo: boolean
  moduloAtivo: boolean; moduloPermitido: boolean; restricoesOperacionaisAtendidas: boolean
}>
export type EntradaAcessoTemporal = Readonly<{
  agora: Date; leitura: 'ok' | 'falha'; atorId: string; requisitos: RequisitosAtuaisTemporais
  janelasPerfil: readonly JanelaPerfilTemporal[]; ampliacoes: readonly AmpliacaoTemporal[]
  pedido: { tipo: 'iniciar' | 'continuar'; escopo: EscopoTemporal }
  contexto: ContextoContinuidadeTemporal | null
}>
export type MotivoNegacaoTemporal = 'dados_invalidos' | 'falha_leitura' | 'restricao_atual' | 'fora_da_janela'
  | 'continuidade_ausente' | 'escopo_divergente' | 'contexto_encerrado' | 'contexto_revogado' | 'fluxo_invalido' | 'origem_revogada' | 'prova_invalida'
export type DecisaoAcessoTemporal =
  | { permitido: false; podeIniciar: false; modo: 'negado'; motivo: MotivoNegacaoTemporal }
  | { permitido: true; podeIniciar: true; modo: 'perfil' | 'ampliacao'; referenciaId: string }
  | { permitido: true; podeIniciar: false; modo: 'continuidade'; contextoId: string }

const BRT = 'America/Sao_Paulo'
const TIPOS_DIA: readonly string[] = ['seg_sex', 'sabado', 'domingo']
const REQUISITOS = ['autenticado', 'usuarioAtivo', 'perfilAtivo', 'moduloAtivo', 'moduloPermitido', 'restricoesOperacionaisAtendidas'] as const
const objeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const texto = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const umDe = (v: unknown, valores: readonly string[]) => typeof v === 'string' && valores.includes(v)

function dataValida(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const d = new Date(v + 'T00:00:00.000Z')
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v
}
function instanteValido(v: unknown): v is string {
  if (typeof v !== 'string') return false
  const d = new Date(v)
  // O adapter deve normalizar timestamps lidos do banco para ISO UTC canônico.
  return Number.isFinite(d.getTime()) && d.toISOString() === v
}
function horaValida(v: unknown): v is string {
  return typeof v === 'string' && (/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(v) || v === '24:00:00')
}
function escopoValido(v: unknown): v is EscopoTemporal {
  return objeto(v) && ['modulo', 'atividade', 'entidadeId', 'etapa'].every(k => texto(v[k]))
}
function janelaValida(v: unknown): v is JanelaPerfilTemporal {
  return objeto(v) && texto(v.id) && typeof v.ativo === 'boolean' && umDe(v.tipo, TIPOS_DIA) && v.timezone === BRT
    && (v.horaInicio === null || horaValida(v.horaInicio)) && (v.horaFim === null || horaValida(v.horaFim))
    && (!v.ativo || (horaValida(v.horaInicio) && horaValida(v.horaFim) && v.horaInicio < v.horaFim))
}
function ampliacaoValida(v: unknown): v is AmpliacaoTemporal {
  return objeto(v) && texto(v.id) && texto(v.usuarioId) && typeof v.ativo === 'boolean' && texto(v.autorizadorId)
    && dataValida(v.dataInicio) && dataValida(v.dataFim) && v.dataInicio <= v.dataFim
    && horaValida(v.horaInicio) && horaValida(v.horaFim) && v.horaInicio < v.horaFim && v.timezone === BRT
    && Array.isArray(v.diasSemana) && v.diasSemana.length > 0 && Array.from(v.diasSemana).every(d => Number.isInteger(d) && d >= 0 && d <= 6)
    && instanteValido(v.autorizadaEm) && (v.revogadaEm === null || (instanteValido(v.revogadaEm) && v.revogadaEm >= v.autorizadaEm))
}
function contextoValido(v: unknown): v is ContextoContinuidadeTemporal {
  if (!objeto(v) || !texto(v.id) || !texto(v.atorId) || !escopoValido(v.escopo) || typeof v.fluxoAindaValido !== 'boolean'
    || !(v.encerradoEm === null || instanteValido(v.encerradoEm)) || !(v.revogadoEm === null || instanteValido(v.revogadoEm))) return false
  const p = v.prova, o = v.origem
  if (!objeto(p) || !objeto(p.janelaInicio)) return false
  const j = p.janelaInicio
  return objeto(p) && p.tipo === 'comando_aceito' && texto(p.eventoId) && texto(p.comando)
    && umDe(p.metodo, ['POST', 'PUT', 'PATCH', 'DELETE']) && umDe(p.efeito, ['inicio_fluxo', 'mutacao_dominio'])
    && p.inicioPermitido === true && instanteValido(p.aceitoEm) && objeto(o)
    && texto(j.referenciaId) && dataValida(j.dataLocal) && horaValida(j.horaInicio) && horaValida(j.horaFim) && j.horaInicio < j.horaFim && j.timezone === BRT
    && (v.encerradoEm === null || v.encerradoEm >= p.aceitoEm) && (v.revogadoEm === null || v.revogadoEm >= p.aceitoEm)
    && ((o.tipo === 'perfil' && texto(o.janelaId)) || (o.tipo === 'ampliacao' && texto(o.ampliacaoId)))
}
function entradaValida(v: unknown): v is EntradaAcessoTemporal {
  if (!objeto(v) || !objeto(v.requisitos)) return false
  const requisitos = v.requisitos
  return v.agora instanceof Date && Number.isFinite(v.agora.getTime()) && texto(v.atorId)
    && umDe(v.leitura, ['ok', 'falha']) && REQUISITOS.every(k => typeof requisitos[k] === 'boolean')
    && Array.isArray(v.janelasPerfil) && Array.from(v.janelasPerfil).every(janelaValida)
    && new Set(v.janelasPerfil.map(j => j.tipo)).size === v.janelasPerfil.length
    && new Set(v.janelasPerfil.map(j => j.id)).size === v.janelasPerfil.length
    && Array.isArray(v.ampliacoes) && Array.from(v.ampliacoes).every(ampliacaoValida)
    && new Set(v.ampliacoes.map(a => a.id)).size === v.ampliacoes.length
    && objeto(v.pedido) && umDe(v.pedido.tipo, ['iniciar', 'continuar']) && escopoValido(v.pedido.escopo)
    && (v.contexto === null || contextoValido(v.contexto))
}
function momentoBrt(agora: Date) {
  const partes = new Intl.DateTimeFormat('en-CA', { timeZone: BRT, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(agora)
  const parte = (tipo: Intl.DateTimeFormatPartTypes) => partes.find(p => p.type === tipo)!.value
  const data = `${parte('year')}-${parte('month')}-${parte('day')}`
  // Intl en-US pode representar meia-noite como24; a data BRT já é a correta.
  const hora = getHoraLocalString(agora).replace(/^24:/, '00:')
  return { data, hora, tipo: getTipoJanelaAtual(agora), diaSemana: new Date(data + 'T12:00:00.000Z').getUTCDay() }
}
function dentroDoIntervalo(hora: string, inicio: string, fim: string) {
  // Mesma comparação [início,fim) do helper privado de access-window.ts.
  return hora >= inicio && hora < fim
}
function ampliacaoCobreInstante(a: AmpliacaoTemporal, agora: Date) {
  const m = momentoBrt(agora)
  return a.ativo && a.revogadaEm === null && new Date(a.autorizadaEm).getTime() <= agora.getTime()
    && a.dataInicio <= m.data && m.data <= a.dataFim && a.diasSemana.includes(m.diaSemana)
    && dentroDoIntervalo(m.hora, a.horaInicio, a.horaFim)
}
function mesmoEscopo(a: EscopoTemporal, b: EscopoTemporal) {
  return a.modulo === b.modulo && a.atividade === b.atividade && a.entidadeId === b.entidadeId && a.etapa === b.etapa
}
const negar = (motivo: MotivoNegacaoTemporal): DecisaoAcessoTemporal => ({ permitido: false, podeIniciar: false, modo: 'negado', motivo })

/**
 * Puro: não consulta banco/Auth, não cria contexto, não calcula permissão de
 * domínio e não altera entrada. O caller futuro fornece requisitos e recibo de
 * comando aceito de fonte confiável, nunca objetos do body como prova.
 * Superadmin continua no bypass legado; este contrato trata usuários sujeitos
 * a janela/perfil e ainda não está ligado a nenhum guard operacional.
 */
export function avaliarAcessoTemporal(entrada: unknown): DecisaoAcessoTemporal {
  if (!entradaValida(entrada)) return negar('dados_invalidos')
  if (entrada.leitura !== 'ok') return negar('falha_leitura')
  if (!REQUISITOS.every(k => entrada.requisitos[k])) return negar('restricao_atual')
  const agora = entrada.agora, m = momentoBrt(agora)
  if (!dataValida(m.data) || !horaValida(m.hora)) return negar('dados_invalidos')
  if (entrada.ampliacoes.some(a => new Date(a.autorizadaEm).getTime() > agora.getTime()
    || (a.revogadaEm !== null && new Date(a.revogadaEm).getTime() > agora.getTime()))) return negar('dados_invalidos')
  const c = entrada.contexto
  if (c && (new Date(c.prova.aceitoEm).getTime() > agora.getTime()
    || (c.encerradoEm !== null && new Date(c.encerradoEm).getTime() > agora.getTime())
    || (c.revogadoEm !== null && new Date(c.revogadoEm).getTime() > agora.getTime()))) return negar('dados_invalidos')
  if (c) {
    const inicio = momentoBrt(new Date(c.prova.aceitoEm)), j = c.prova.janelaInicio
    const referencia = c.origem.tipo === 'perfil' ? c.origem.janelaId : c.origem.ampliacaoId
    if (inicio.data !== j.dataLocal || j.referenciaId !== referencia || !dentroDoIntervalo(inicio.hora, j.horaInicio, j.horaFim)) return negar('prova_invalida')
  }
  const perfil = entrada.janelasPerfil.find(j => j.ativo && j.tipo === m.tipo && dentroDoIntervalo(m.hora, j.horaInicio!, j.horaFim!))
  if (perfil) return { permitido: true, podeIniciar: true, modo: 'perfil', referenciaId: perfil.id }
  const ampliacao = entrada.ampliacoes.find(a => a.usuarioId === entrada.atorId && ampliacaoCobreInstante(a, agora))
  if (ampliacao) return { permitido: true, podeIniciar: true, modo: 'ampliacao', referenciaId: ampliacao.id }
  if (entrada.pedido.tipo === 'iniciar') return negar('fora_da_janela')
  if (!c) return negar('continuidade_ausente')
  if (c.atorId !== entrada.atorId || !mesmoEscopo(c.escopo, entrada.pedido.escopo)) return negar('escopo_divergente')
  if (c.revogadoEm !== null) return negar('contexto_revogado')
  if (c.encerradoEm !== null) return negar('contexto_encerrado')
  if (!c.fluxoAindaValido) return negar('fluxo_invalido')
  if (c.origem.tipo === 'perfil') {
    const id = c.origem.janelaId
    const origem = entrada.janelasPerfil.find(j => j.id === id)
    const inicio = momentoBrt(new Date(c.prova.aceitoEm))
    // A identidade e o tipo da faixa continuam válidos. As horas autorizadas
    // são do recibo: editar a faixa corrente não revoga trabalho retroativamente.
    if (!origem?.ativo || origem.tipo !== inicio.tipo) return negar('origem_revogada')
  } else {
    const id = c.origem.ampliacaoId
    const origem = entrada.ampliacoes.find(a => a.id === id && a.usuarioId === entrada.atorId)
    // O recibo comprova a vigência no aceite. Expirar/editar horários e datas
    // não é revogação; ausência, retirada ou revogação explícita da origem negam.
    if (!origem || !origem.ativo || origem.revogadaEm !== null) return negar('origem_revogada')
  }
  return { permitido: true, podeIniciar: false, modo: 'continuidade', contextoId: c.id }
}
