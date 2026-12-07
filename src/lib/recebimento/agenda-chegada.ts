import type { calendar_v3 } from 'googleapis'
import { criarClienteCalendar } from '@/lib/google/calendar-service'

export const AGENDAS_ASSISTENCIAS = [
  'lebebe.com.br_jv9ficm9er76am9kpm86t05nfo@group.calendar.google.com',
  'lebebe.com.br_r77ap0bqal0hlhijmf7ad3rq1s@group.calendar.google.com',
  'lebebe.com.br_3ng0vq680fs33qoe4r9l6bu794@group.calendar.google.com',
  'c_2ce3b2fe483298b83bfa425a3f50e928d4f75e076e693cf46a97b26d74669194@group.calendar.google.com',
  'lebebe.com.br_nf4p523dp4ul1d6717rmo3b6qk@group.calendar.google.com',
] as const

const TEMPO_LIMITE_MS = 20_000
const TIMEOUT_REQUISICAO_MS = 5_000
const MARCADOR_CHEGOU = /\(\s*chegou\s*\)/i
type Evento = calendar_v3.Schema$Event
export interface CandidatoAgenda { calendarId: string; evento: Evento }
type Origem = 'titulo' | 'descricao'
export type EstadoOSAgenda = 'atualizada' | 'ja_marcada' | 'nao_encontrada' | 'ambigua' | 'erro' | 'simulada'
export interface ResultadoOSAgenda {
  os_numero: string
  status: EstadoOSAgenda
  calendar_id?: string
  evento_id?: string
  origem?: Origem
  motivo?: string
  titulo_anterior?: string
  titulo_proposto?: string
}
export interface ResumoAgenda {
  status: 'success' | 'partial' | 'error' | 'empty' | 'dry_run'
  simulacao: boolean
  resultados: ResultadoOSAgenda[]
  erro?: string
}

export function correspondeOS(texto: string | null | undefined, numero: string, origem: Origem): boolean {
  if (!/^\d{4}$/.test(numero)) return false
  const campo = origem === 'titulo'
    ? 'OS\\s*(?:N[º°o.]?\\s*)?[:#-]?\\s*'
    : 'OS\\s*N[º°o.]?\\s*/\\s*/\\s*'
  return new RegExp(`(?:^|[^A-Z0-9_])${campo}${numero}(?![A-Z0-9_])`, 'i').test(texto || '')
}

export function janelaAgenda(agora: Date) {
  const dia = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(agora)
  const hoje = new Date(`${dia}T00:00:00-03:00`)
  const minimo = new Date(hoje)
  minimo.setUTCDate(minimo.getUTCDate() - 30)
  return { hoje, minimo }
}

function inicioEvento(evento: Evento): number {
  const inicio = evento.start?.dateTime || (evento.start?.date ? `${evento.start.date}T00:00:00-03:00` : '')
  return new Date(inicio).getTime()
}

export function escolherEvento(candidatos: CandidatoAgenda[], numero: string, agora: Date): {
  escolhido?: CandidatoAgenda; origem?: Origem; pendencia?: string
} {
  const { hoje, minimo } = janelaAgenda(agora)
  const validos = candidatos.filter(({ evento }) => evento.status !== 'cancelled' &&
    (evento.recurrence?.length || inicioEvento(evento) >= minimo.getTime()))
  const titulos = validos.filter(({ evento }) => correspondeOS(evento.summary, numero, 'titulo'))
  const origem: Origem = titulos.length ? 'titulo' : 'descricao'
  const encontrados = titulos.length ? titulos : validos.filter(({ evento }) => correspondeOS(evento.description, numero, 'descricao'))
  if (encontrados.some(({ evento }) => evento.recurrence?.length || evento.recurringEventId)) {
    return { pendencia: 'Evento recorrente exige revisão manual' }
  }
  const futuros = encontrados.filter(({ evento }) => inicioEvento(evento) >= hoje.getTime())
  const ordenados = (futuros.length ? futuros : encontrados).sort((a, b) => futuros.length
    ? inicioEvento(a.evento) - inicioEvento(b.evento)
    : inicioEvento(b.evento) - inicioEvento(a.evento))
  if (ordenados.length > 1 && inicioEvento(ordenados[0].evento) === inicioEvento(ordenados[1].evento)) {
    return { pendencia: 'Mais de um evento na mesma data e horário prioritários' }
  }
  return { escolhido: ordenados[0], origem }
}

function codigoErro(erro: unknown): string {
  const e = erro as { response?: { status?: number }; code?: string | number; name?: string }
  const codigo = e?.response?.status || e?.code
  // Nunca serializar GaxiosError: contém headers e configuração de autenticação.
  return typeof codigo === 'number' ? `HTTP ${codigo}` : 'Falha na comunicação com Google Calendar'
}

async function buscarCandidatos(calendar: calendar_v3.Calendar, numero: string, agora: Date, signal: AbortSignal) {
  const paginas = await Promise.allSettled(AGENDAS_ASSISTENCIAS.map(async calendarId => {
    const candidatos: CandidatoAgenda[] = []
    let pageToken: string | undefined
    do {
      signal.throwIfAborted()
      const { data } = await calendar.events.list({
        calendarId, q: numero, timeMin: janelaAgenda(agora).minimo.toISOString(),
        singleEvents: false, showDeleted: false, maxResults: 2500, pageToken,
      }, { signal, timeout: TIMEOUT_REQUISICAO_MS, retry: false })
      candidatos.push(...(data.items || []).map(evento => ({ calendarId, evento })))
      pageToken = data.nextPageToken || undefined
    } while (pageToken)
    return candidatos
  }))
  // Qualquer agenda inacessível impede uma escolha global segura.
  const candidatos: CandidatoAgenda[] = []
  for (const [indice, pagina] of paginas.entries()) {
    if (pagina.status === 'rejected') {
      console.error('[LOG][AGENDA-OS]', { etapa: 'busca', os: numero,
        calendarId: AGENDAS_ASSISTENCIAS[indice], motivo: codigoErro(pagina.reason) })
      throw pagina.reason
    }
    candidatos.push(...pagina.value)
  }
  return candidatos
}

async function processarOS(
  calendar: calendar_v3.Calendar, numero: string, agora: Date, simulacao: boolean, signal: AbortSignal,
): Promise<ResultadoOSAgenda> {
  const base = { os_numero: numero }
  const candidatos = await buscarCandidatos(calendar, numero, agora, signal)
  const { escolhido, origem, pendencia } = escolherEvento(candidatos, numero, agora)
  if (pendencia) return { ...base, status: 'ambigua', motivo: pendencia }
  if (!escolhido) return { ...base, status: 'nao_encontrada' }
  const { calendarId, evento } = escolhido
  const referencia = { ...base, calendar_id: calendarId, evento_id: evento.id || undefined, origem }
  if (!evento.id || !evento.etag) return { ...referencia, status: 'erro', motivo: 'Evento sem identificador ou versão' }
  signal.throwIfAborted()
  const { data: atual } = await calendar.events.get({ calendarId, eventId: evento.id }, {
    signal, timeout: TIMEOUT_REQUISICAO_MS, retry: false,
  })
  if (atual.etag !== evento.etag || atual.status === 'cancelled') {
    return { ...referencia, status: 'erro', motivo: 'Evento alterado durante a busca; reprocessar' }
  }
  const titulo = atual.summary || ''
  if (MARCADOR_CHEGOU.test(titulo)) return { ...referencia, status: 'ja_marcada' }
  const tituloProposto = `${titulo} (chegou)`
  if (simulacao) return { ...referencia, status: 'simulada', titulo_anterior: titulo, titulo_proposto: tituloProposto }
  signal.throwIfAborted()
  const { data: atualizado } = await calendar.events.patch({
    calendarId, eventId: evento.id, requestBody: { summary: tituloProposto }, sendUpdates: 'none',
  }, { headers: { 'If-Match': atual.etag! }, signal, timeout: TIMEOUT_REQUISICAO_MS, retry: false })
  if (atualizado.summary !== tituloProposto) return { ...referencia, status: 'erro', motivo: 'Google não confirmou o título esperado' }
  return { ...referencia, status: 'atualizada' }
}

export async function marcarOSNaAgenda(
  recebimentoId: string, numeros: string[], opcoes: { simulacao?: boolean; agora?: Date } = {},
): Promise<ResumoAgenda> {
  const simulacao = opcoes.simulacao ?? false
  const agora = opcoes.agora ?? new Date()
  const unicos = [...new Set(numeros)]
  if (!unicos.length) return { status: 'empty', simulacao, resultados: [] }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TEMPO_LIMITE_MS)
  const resultados: ResultadoOSAgenda[] = []
  try {
    const calendar = await criarClienteCalendar({ signal: controller.signal, timeout: TIMEOUT_REQUISICAO_MS })
    for (const numero of unicos) {
      let resultado: ResultadoOSAgenda
      try {
        if (!/^\d{4}$/.test(numero)) throw new Error('Número inválido')
        resultado = await processarOS(calendar, numero, agora, simulacao, controller.signal)
      } catch (erro) {
        resultado = { os_numero: numero, status: 'erro', motivo: controller.signal.aborted
          ? 'Tempo limite da integração atingido; reprocessar' : codigoErro(erro) }
      }
      resultados.push(resultado)
      console.info('[LOG][AGENDA-OS]', { recebimentoId, os: numero, status: resultado.status,
        calendarId: resultado.calendar_id, eventoId: resultado.evento_id, motivo: resultado.motivo })
    }
  } catch (erro) {
    resultados.push(...unicos.map(os_numero => ({ os_numero, status: 'erro' as const, motivo: codigoErro(erro) })))
    console.error('[LOG][AGENDA-OS]', { recebimentoId, etapa: 'autenticacao', motivo: codigoErro(erro) })
  } finally {
    controller.abort()
    clearTimeout(timer)
  }
  const pendentes = resultados.filter(r => ['erro', 'ambigua', 'nao_encontrada'].includes(r.status)).length
  return { simulacao, resultados, status: pendentes === resultados.length ? 'error'
    : pendentes ? 'partial' : simulacao ? 'dry_run' : 'success' }
}
