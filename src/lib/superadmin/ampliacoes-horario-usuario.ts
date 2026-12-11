import 'server-only'
import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'

export type OperacaoAmpliacao = 'criar' | 'alterar' | 'revogar'
export type DadosAmpliacao = { diasSemana: number[]; horaInicio: string; horaFim: string; vigenciaInicio: string; vigenciaFim: string }
export type SnapshotAmpliacoes = {
  usuarioId: string; usuarioAtivo: boolean; perfilAtivo: boolean; referencia: string; revisao: string
  janelas: { id: string; diasSemana: number[]; horaInicio: string; horaFim: string; timezone: string; ativo: boolean
    vigenciaInicio: string | null; vigenciaFim: string | null; autorizadorId: string | null; autorizadoEm: string | null
    revogadoEm: string | null; contratoTemporalCompleto: boolean; vigente: boolean }[]
}
export const respostaAmpliacoes = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const falha = (message: string, status: number, conflito = false) => ({ ok: false as const,
  response: respostaAmpliacoes({ ok: false, message, ...(conflito ? { conflito: true } : {}) }, status) })
export const uuidAmpliacaoValido = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v)
export const revisaoAmpliacaoValida = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v)
export const objetoAmpliacao = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const horaValida = (v: unknown): v is string => typeof v === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$|^24:00(?::00)?$/.test(v)
const dataValida = (v: unknown): v is string => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || v < '0001-01-01') return false
  const instante = Date.parse(v + 'T00:00:00.000Z')
  return Number.isFinite(instante) && new Date(instante).toISOString().slice(0, 10) === v
}
const instanteValido = (v: unknown): v is string => typeof v === 'string'
  && /^\d{4}-\d{2}-\d{2}T[0-2]\d:[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(v)
  && dataValida(v.slice(0, 10)) && Number.isFinite(Date.parse(v))
const horaComSegundos = (v: string) => v.length === 5 ? v + ':00' : v

export function dadosAmpliacaoValidos(v: unknown): v is DadosAmpliacao {
  return objetoAmpliacao(v) && Object.keys(v).length === 5
    && Object.keys(v).every(k => ['diasSemana', 'horaInicio', 'horaFim', 'vigenciaInicio', 'vigenciaFim'].includes(k))
    && Array.isArray(v.diasSemana) && v.diasSemana.length > 0 && v.diasSemana.length <= 7
    && Array.from(v.diasSemana).every(d => Number.isInteger(d) && d >= 0 && d <= 6)
    && horaValida(v.horaInicio) && horaValida(v.horaFim) && dataValida(v.vigenciaInicio) && dataValida(v.vigenciaFim)
    && horaComSegundos(v.horaInicio) < horaComSegundos(v.horaFim) && v.vigenciaInicio <= v.vigenciaFim
  // Datas reais/ordem/intervalo e estado são revalidados pela RPC, sob lock.
}

function normalizarSnapshot(v: unknown, usuario: string): SnapshotAmpliacoes {
  if (!objetoAmpliacao(v) || v.usuario_id !== usuario || typeof v.usuario_ativo !== 'boolean' || typeof v.perfil_ativo !== 'boolean'
    || !instanteValido(v.referencia) || !revisaoAmpliacaoValida(v.revisao) || !Array.isArray(v.janelas)) throw Error('snapshot_invalido')
  const ids = new Set<string>()
  const janelas = v.janelas.map(j => {
    if (!objetoAmpliacao(j) || !uuidAmpliacaoValido(j.id) || ids.has(j.id) || j.usuario_id !== usuario
      || !Array.isArray(j.dias_semana) || j.dias_semana.length === 0 || !Array.from(j.dias_semana).every(d => Number.isInteger(d) && d >= 0 && d <= 6)
      || !horaValida(j.hora_inicio) || !horaValida(j.hora_fim) || j.timezone !== 'America/Sao_Paulo' || typeof j.ativo !== 'boolean'
      || !(j.vigencia_inicio === null || dataValida(j.vigencia_inicio)) || !(j.vigencia_fim === null || dataValida(j.vigencia_fim))
      || !(j.autorizado_por === null || uuidAmpliacaoValido(j.autorizado_por)) || !(j.autorizado_em === null || instanteValido(j.autorizado_em))
      || !(j.revogado_em === null || instanteValido(j.revogado_em)) || typeof j.contrato_temporal_completo !== 'boolean' || typeof j.vigente !== 'boolean') throw Error('snapshot_invalido')
    ids.add(j.id)
    const completos = [j.vigencia_inicio, j.vigencia_fim, j.autorizado_por, j.autorizado_em]
    if (!completos.every(x => x === null) && !completos.every(x => x !== null)) throw Error('snapshot_invalido')
    if (j.contrato_temporal_completo !== completos.every(x => x !== null) || horaComSegundos(j.hora_inicio) >= horaComSegundos(j.hora_fim)
      || (j.contrato_temporal_completo && String(j.vigencia_inicio) > String(j.vigencia_fim))
      || (j.vigente && (!j.contrato_temporal_completo || !j.ativo || j.revogado_em !== null || !v.usuario_ativo || !v.perfil_ativo))) throw Error('snapshot_invalido')
    return { id: j.id, diasSemana: [...j.dias_semana] as number[], horaInicio: j.hora_inicio, horaFim: j.hora_fim, timezone: j.timezone, ativo: j.ativo,
      vigenciaInicio: j.vigencia_inicio as string | null, vigenciaFim: j.vigencia_fim as string | null, autorizadorId: j.autorizado_por as string | null,
      autorizadoEm: j.autorizado_em as string | null, revogadoEm: j.revogado_em as string | null, contratoTemporalCompleto: j.contrato_temporal_completo, vigente: j.vigente }
  })
  // Projeção administrativa; não é decisão de acesso temporal de consumidor.
  return { usuarioId: v.usuario_id, usuarioAtivo: v.usuario_ativo, perfilAtivo: v.perfil_ativo, referencia: v.referencia, revisao: v.revisao, janelas }
}

function erroRpc(codigo: string) {
  if (codigo === '40001') return falha('As ampliações foram alteradas. Recarregue os dados antes de salvar novamente.', 409, true)
  if (codigo === '23505') return falha('O identificador da ampliação já está em uso. Recarregue os dados.', 409, true)
  if (codigo === '42501') return falha('Acesso negado', 403)
  if (codigo === 'P0002') return falha('Usuário ou ampliação não encontrado', 404)
  if (codigo === 'P0001') return falha('Cadastro inativo ou ampliação revogada', 422)
  if (codigo === '22023' || codigo === '22P02') return falha('Dados de ampliação inválidos', 400)
  return falha('Alteração ou leitura não confirmada', 503)
}

export async function operarAmpliacoesUsuario(ator: string, usuario: string, comando?: {
  operacao: OperacaoAmpliacao; janelaId: string; revisaoEsperada: string; dados: DadosAmpliacao | null
}) {
  if (!uuidAmpliacaoValido(ator) || !uuidAmpliacaoValido(usuario)) return falha('Dados de ampliação inválidos', 400)
  ator = ator.toLowerCase()
  usuario = usuario.toLowerCase()
  const operacao = comando?.operacao ?? 'consultar'
  try {
    const db = createServiceClient()
    const resultado = comando
      ? await db.rpc('operar_ampliacao_horario_usuario', { p_ator: ator, p_usuario: usuario, p_operacao: comando.operacao,
        p_janela: comando.janelaId, p_dados: comando.dados, p_revisao_esperada: comando.revisaoEsperada })
      : await db.rpc('consultar_ampliacoes_horario_usuario', { p_ator: ator, p_usuario: usuario })
    if (resultado.error) {
      const codigo = /^[A-Z0-9]{5,8}$/.test(resultado.error.code ?? '') ? resultado.error.code : 'indisponivel'
      console.error('[SUPERADMIN AMPLIACOES] Operação não confirmada', { operacao, codigo })
      return erroRpc(codigo)
    }
    return { ok: true as const, snapshot: normalizarSnapshot(resultado.data, usuario) }
  } catch {
    console.error('[SUPERADMIN AMPLIACOES] Operação não confirmada', { operacao, codigo: 'transporte_ou_snapshot_invalido' })
    return falha('Alteração ou leitura não confirmada', 503)
  }
}
