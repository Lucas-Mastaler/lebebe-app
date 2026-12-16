import { createServiceClient } from '@/lib/supabase/service'
import type { TipoJanelaPerfil } from '@/types/supabase'

// ---------------------------------------------------------------------------
// Types públicos
// ---------------------------------------------------------------------------

export type TipoJanelaAtual = 'seg_sex' | 'sabado' | 'domingo'

export type JanelaAplicada = {
  origem: 'perfil' | 'ampliacao'
  id: string
  horaInicio: string
  horaFim: string
  timezone: string
}

export type AccessWindowCheckResult =
  | {
      ok: true
      permitido: true
      motivo: 'superadmin' | 'dentro_da_janela'
      tipoJanelaAtual: TipoJanelaAtual
      agoraLocal: string
      janelaAplicada: JanelaAplicada | null
    }
  | {
      ok: false
      permitido: false
      motivo: 'sem_perfil' | 'sem_janela_ativa' | 'fora_da_janela' | 'usuario_invalido' | 'falha_leitura_temporal'
      tipoJanelaAtual: TipoJanelaAtual
      agoraLocal: string
      janelaAplicada: JanelaAplicada | null
    }

// ---------------------------------------------------------------------------
// Helpers de data/hora em America/Sao_Paulo
// ---------------------------------------------------------------------------

const TIMEZONE_PADRAO = 'America/Sao_Paulo'

/**
 * Retorna o tipo do dia atual (seg_sex | sabado | domingo) em America/Sao_Paulo.
 * Usa Intl.DateTimeFormat para não depender do timezone do servidor.
 */
export function getTipoJanelaAtual(now: Date = new Date()): TipoJanelaAtual {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE_PADRAO,
    weekday: 'short',
  })
  const diaSemana = fmt.format(now) // 'Mon', 'Tue', ..., 'Sat', 'Sun'

  if (diaSemana === 'Sat') return 'sabado'
  if (diaSemana === 'Sun') return 'domingo'
  return 'seg_sex'
}

/**
 * Retorna hora atual em format HH:MM:SS em America/Sao_Paulo.
 * Estável para comparação com hora_inicio/hora_fim do banco (time without time zone).
 */
export function getHoraLocalString(now: Date = new Date()): string {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE_PADRAO,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
  const parts = fmt.formatToParts(now)
  const h = parts.find((p) => p.type === 'hour')?.value ?? '00'
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00'
  const s = parts.find((p) => p.type === 'second')?.value ?? '00'
  return `${h}:${m}:${s}`
}

/**
 * Retorna string legível da data/hora local: "YYYY-MM-DD HH:MM:SS BRT"
 */
export function getAgoraLocalString(now: Date = new Date()): string {
  const fmt = new Intl.DateTimeFormat('pt-BR', {
    timeZone: TIMEZONE_PADRAO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
  return fmt.format(now) + ' BRT'
}

/**
 * Compara HH:MM:SS strings.
 * Retorna true se horaAtual >= horaInicio e horaAtual < horaFim (intervalo inclusivo/exclusivo).
 */
function dentroDoIntervalo(horaAtual: string, horaInicio: string, horaFim: string): boolean {
  return horaAtual >= horaInicio && horaAtual < horaFim
}

export function ampliacoesIndividuaisDevHabilitadas(env = process.env): boolean {
  return env.NODE_ENV === 'development' && !env.VERCEL && !env.VERCEL_ENV
    && env.LEBEBE_ENV === 'development'
    && env.LEBEBE_EXPECTED_SUPABASE_REF === 'lwsahhiivxewvwlctppx'
    && env.NEXT_PUBLIC_SUPABASE_URL === 'https://lwsahhiivxewvwlctppx.supabase.co'
    && env.LEBEBE_JANELAS_INDIVIDUAIS_DEV === 'true'
}

// Predicado temporal, sem criar atividade/grant. Chamado só depois de confirmar
// perfil ativo; Auth, módulo e demais restrições continuam nos callers atuais.
async function considerarAmpliacaoIndividual(
  legado: AccessWindowCheckResult,
  usuarioId: string,
  now: Date,
  supabaseAdmin: ReturnType<typeof createServiceClient>,
): Promise<AccessWindowCheckResult> {
  if (!ampliacoesIndividuaisDevHabilitadas()) return legado
  const negarLeitura = (): AccessWindowCheckResult => ({
    ok: false, permitido: false, motivo: 'falha_leitura_temporal',
    tipoJanelaAtual: legado.tipoJanelaAtual, agoraLocal: legado.agoraLocal, janelaAplicada: null,
  })
  try {
    // Lazy import evita ciclo de inicialização: o avaliador reutiliza os
    // helpers BRT deste módulo e já distingue fim exclusivo e meia-noite.
    const { avaliarAcessoTemporal } = await import('./avaliador-temporal')
    const entrada = {
      agora: now, atorId: usuarioId, leitura: 'ok' as const,
      requisitos: { autenticado: true, usuarioAtivo: true, perfilAtivo: true,
        moduloAtivo: true, moduloPermitido: true, restricoesOperacionaisAtendidas: true },
      janelasPerfil: legado.janelaAplicada ? [{
        ...legado.janelaAplicada, tipo: legado.tipoJanelaAtual, ativo: true,
      }] : [],
      pedido: { tipo: 'iniciar' as const,
        escopo: { modulo: 'janela', atividade: 'acesso', entidadeId: usuarioId, etapa: 'inicio' } },
      contexto: null,
    }
    const perfil = avaliarAcessoTemporal({ ...entrada, ampliacoes: [] })
    if (perfil.permitido) return {
      ...legado, ok: true, permitido: true, motivo: 'dentro_da_janela',
    }
    const { data, error } = await supabaseAdmin.from('app_janelas_acesso_usuario')
      .select('id,usuario_id,dias_semana,hora_inicio,hora_fim,timezone,ativo,vigencia_inicio,vigencia_fim,autorizado_por,autorizado_em,revogado_em')
      .eq('usuario_id', usuarioId).eq('ativo', true)
    if (error || !Array.isArray(data)) {
      console.error('[ACCESS WINDOW D026] Ampliação não confirmada', { codigo: error ? 'consulta_erro' : 'resposta_invalida' })
      return negarLeitura()
    }
    const instante = (v: unknown) => typeof v === 'string' && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : v
    // Linhas legadas sem contrato completo não ganham datas/autor por default.
    const ampliacoes = data.filter(a => a.vigencia_inicio !== null && a.vigencia_fim !== null
      && a.autorizado_por !== null && a.autorizado_em !== null).map(a => ({
      id: a.id, usuarioId: a.usuario_id, ativo: a.ativo,
      dataInicio: a.vigencia_inicio, dataFim: a.vigencia_fim, diasSemana: a.dias_semana,
      horaInicio: a.hora_inicio, horaFim: a.hora_fim, timezone: a.timezone,
      autorizadorId: a.autorizado_por, autorizadaEm: instante(a.autorizado_em),
      revogadaEm: a.revogado_em === null ? null : instante(a.revogado_em),
    }))
    const decisao = avaliarAcessoTemporal({ ...entrada, ampliacoes })
    if (!decisao.permitido) {
      if (decisao.motivo === 'dados_invalidos' || decisao.motivo === 'falha_leitura') {
        console.error('[ACCESS WINDOW D026] Ampliação não confirmada', { codigo: 'contrato_temporal_invalido' })
        return negarLeitura()
      }
      return legado
    }
    if (decisao.modo !== 'ampliacao') return negarLeitura()
    const aplicada = ampliacoes.find(a => a.id === decisao.referenciaId)
    if (!aplicada) return negarLeitura()
    return {
      ok: true, permitido: true, motivo: 'dentro_da_janela',
      tipoJanelaAtual: legado.tipoJanelaAtual, agoraLocal: legado.agoraLocal,
      janelaAplicada: { origem: 'ampliacao', id: aplicada.id, horaInicio: aplicada.horaInicio,
        horaFim: aplicada.horaFim, timezone: aplicada.timezone },
    }
  } catch {
    console.error('[ACCESS WINDOW D026] Ampliação não confirmada', { codigo: 'consulta_falhou' })
    return negarLeitura()
  }
}

// ---------------------------------------------------------------------------
// Função principal
// ---------------------------------------------------------------------------

/**
 * Avalia se um usuário está dentro da janela de horário permitida.
 *
 * Regras:
 * - Superadmin: sempre permitido, ignora janela (motivo: 'superadmin').
 * - Usuário sem perfil ativo: bloqueado (motivo: 'sem_perfil').
 * - Sem janela ativa para o tipo do dia: bloqueado (motivo: 'sem_janela_ativa').
 * - Fora do intervalo da janela: bloqueado (motivo: 'fora_da_janela').
 * - Dentro do intervalo: permitido (motivo: 'dentro_da_janela').
 *
 * Padrão legado: janelas individuais não são avaliadas. O piloto DEV fechado
 * LEBEBE_JANELAS_INDIVIDUAIS_DEV soma ampliações completas à janela do perfil,
 * sem criar contexto de continuidade ou alterar middleware/cron.
 *
 * @param params.usuarioId  ID do usuário em usuarios_permitidos
 * @param params.role       Role do usuário ('user' | 'superadmin')
 * @param params.now        Momento a avaliar (útil para diagnóstico; padrão: Date.now())
 */
export async function checkAccessWindowForUser(params: {
  usuarioId: string
  role: 'user' | 'superadmin'
  now?: Date
}): Promise<AccessWindowCheckResult> {
  const now = params.now ?? new Date()
  const tipoJanelaAtual = getTipoJanelaAtual(now)
  const agoraLocal = getAgoraLocalString(now)

  // 1. Superadmin ignora janela de horário
  if (params.role === 'superadmin') {
    return {
      ok: true,
      permitido: true,
      motivo: 'superadmin',
      tipoJanelaAtual,
      agoraLocal,
      janelaAplicada: null,
    }
  }

  const supabaseAdmin = createServiceClient()

  // 2. Buscar perfil ativo do usuário
  const { data: perfilRow, error: perfilError } = await supabaseAdmin
    .from('app_usuarios_perfis')
    .select('perfil_id, app_perfis_acesso!inner(id, chave, nome, ativo)')
    .eq('usuario_id', params.usuarioId)
    .single()

  if (perfilError || !perfilRow) {
    return {
      ok: false,
      permitido: false,
      motivo: 'sem_perfil',
      tipoJanelaAtual,
      agoraLocal,
      janelaAplicada: null,
    }
  }

  type PerfilInfo = { id: string; chave: string; nome: string; ativo: boolean }
  const perfilInfo = (perfilRow as unknown as { perfil_id: string; app_perfis_acesso: PerfilInfo }).app_perfis_acesso
  const perfilAtivo = perfilInfo?.ativo === true ? perfilInfo : null

  if (!perfilAtivo) {
    return {
      ok: false,
      permitido: false,
      motivo: 'sem_perfil',
      tipoJanelaAtual,
      agoraLocal,
      janelaAplicada: null,
    }
  }

  // 3. Buscar janela do perfil para o tipo do dia atual
  const { data: janelaRow, error: janelaError } = await supabaseAdmin
    .from('app_janelas_acesso_perfil')
    .select('id, tipo, ativo, hora_inicio, hora_fim, timezone')
    .eq('perfil_id', perfilAtivo.id)
    .eq('tipo', tipoJanelaAtual as TipoJanelaPerfil)
    .maybeSingle()

  if (janelaError) {
    console.error('[ACCESS WINDOW] Erro ao buscar janela do perfil:', janelaError)
    return {
      ok: false,
      permitido: false,
      motivo: 'sem_janela_ativa',
      tipoJanelaAtual,
      agoraLocal,
      janelaAplicada: null,
    }
  }

  // Sem linha ou linha inativa → sem janela ativa para este tipo de dia
  if (!janelaRow || !janelaRow.ativo || !janelaRow.hora_inicio || !janelaRow.hora_fim) {
    return considerarAmpliacaoIndividual({
      ok: false,
      permitido: false,
      motivo: 'sem_janela_ativa',
      tipoJanelaAtual,
      agoraLocal,
      janelaAplicada: null,
    }, params.usuarioId, now, supabaseAdmin)
  }

  const janelaAplicada: JanelaAplicada = {
    origem: 'perfil',
    id: janelaRow.id,
    horaInicio: janelaRow.hora_inicio,
    horaFim: janelaRow.hora_fim,
    timezone: janelaRow.timezone ?? TIMEZONE_PADRAO,
  }

  // 4. Verificar se está dentro do intervalo
  const horaAtual = getHoraLocalString(now)
  const dentro = dentroDoIntervalo(horaAtual, janelaRow.hora_inicio, janelaRow.hora_fim)

  if (dentro) {
    return {
      ok: true,
      permitido: true,
      motivo: 'dentro_da_janela',
      tipoJanelaAtual,
      agoraLocal,
      janelaAplicada,
    }
  }

  return considerarAmpliacaoIndividual({
    ok: false,
    permitido: false,
    motivo: 'fora_da_janela',
    tipoJanelaAtual,
    agoraLocal,
    janelaAplicada,
  }, params.usuarioId, now, supabaseAdmin)
}
