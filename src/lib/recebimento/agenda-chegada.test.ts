import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { criarClienteCalendar } from '@/lib/google/calendar-service'
import { AGENDAS_ASSISTENCIAS, correspondeOS, escolherEvento, janelaAgenda, marcarOSNaAgenda, type CandidatoAgenda } from './agenda-chegada'

vi.mock('@/lib/google/calendar-service', () => ({ criarClienteCalendar: vi.fn() }))
const agora = new Date('2026-12-07T15:00:00Z')
function candidato(id: string, data: string, extra: CandidatoAgenda['evento'] = {}): CandidatoAgenda {
  return { calendarId: AGENDAS_ASSISTENCIAS[0], evento: { id, etag: 'v1', summary: 'UBERABA OS 4896',
    start: { date: data }, ...extra } }
}
const evento = candidato('e1', '2026-12-08').evento
const list = vi.fn()
const get = vi.fn()
const patch = vi.fn()

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(criarClienteCalendar).mockResolvedValue({ events: { list, get, patch } } as never)
  list.mockImplementation(async ({ calendarId }) => ({ data: { items: calendarId === AGENDAS_ASSISTENCIAS[0] ? [evento] : [] } }))
  get.mockResolvedValue({ data: evento })
  patch.mockResolvedValue({ data: { ...evento, summary: `${evento.summary} (chegou)` } })
})
afterEach(() => vi.useRealTimers())

describe('reconhecimento e prioridade de eventos', () => {
  it.each(['OS 4896', 'os nº 4896', 'OS Nº\n4896', '3 OK UBERABA OS 4896 (CENTRO)'])('aceita título %s', texto => {
    expect(correspondeOS(texto, '4896', 'titulo')).toBe(true)
  })
  it.each(['OS 14896', 'OS 48960', 'OS 4896A', 'FONES 4896', 'XOS 4896', 'OS 48 96'])('rejeita falso positivo %s', texto => {
    expect(correspondeOS(texto, '4896', 'titulo')).toBe(false)
  })
  it('aceita somente o campo estruturado na descrição, inclusive quebras de linha', () => {
    expect(correspondeOS('Emissão\nOS Nº / / 4896\nEntrega', '4896', 'descricao')).toBe(true)
    expect(correspondeOS('OS Nº\n/\n/\n0481', '0481', 'descricao')).toBe(true)
    expect(correspondeOS('produto 4896\nCPF 4896', '4896', 'descricao')).toBe(false)
    expect(correspondeOS('OS Nº / / 48960', '4896', 'descricao')).toBe(false)
    expect(correspondeOS('OS Nº / / 14896', '4896', 'descricao')).toBe(false)
  })
  it('respeita virada de dia em São Paulo e limite de 30 dias', () => {
    expect(janelaAgenda(new Date('2026-12-07T01:00:00Z'))).toEqual({
      hoje: new Date('2026-12-06T03:00:00Z'), minimo: new Date('2026-11-06T03:00:00Z'),
    })
    expect(escolherEvento([candidato('limite', '2026-11-07')], '4896', agora).escolhido?.evento.id).toBe('limite')
    expect(escolherEvento([candidato('antigo', '2026-11-06')], '4896', agora).escolhido).toBeUndefined()
  })
  it('prioriza hoje e futuro mais próximo; senão passado mais recente; sem limite futuro', () => {
    const candidatos = [candidato('passado', '2026-12-06'), candidato('longe', '2028-12-08'), candidato('amanha', '2026-12-08')]
    expect(escolherEvento(candidatos, '4896', agora).escolhido?.evento.id).toBe('amanha')
    expect(escolherEvento([...candidatos, candidato('hoje', '2026-12-07')], '4896', agora).escolhido?.evento.id).toBe('hoje')
    expect(escolherEvento([candidato('antes', '2026-12-01'), candidatos[0]], '4896', agora).escolhido?.evento.id).toBe('passado')
    expect(escolherEvento([candidatos[1]], '4896', agora).escolhido?.evento.id).toBe('longe')
  })
  it('usa descrição apenas quando nenhum título corresponde nas agendas', () => {
    const descricao = candidato('desc', '2026-12-07', { summary: 'Visita', description: 'OS Nº / / 4896' })
    expect(escolherEvento([descricao, candidato('titulo', '2026-12-08')], '4896', agora).escolhido?.evento.id).toBe('titulo')
    expect(escolherEvento([descricao], '4896', agora)).toMatchObject({ escolhido: descricao, origem: 'descricao' })
  })
  it('ignora cancelados, sinaliza empates e recorrências', () => {
    expect(escolherEvento([candidato('cancelado', '2026-12-08', { status: 'cancelled' })], '4896', agora).escolhido).toBeUndefined()
    expect(escolherEvento([candidato('a', '2026-12-08'), candidato('b', '2026-12-08')], '4896', agora).pendencia).toContain('Mais de um')
    expect(escolherEvento([candidato('serie', '2026-12-08', { recurrence: ['RRULE:FREQ=WEEKLY'] })], '4896', agora).pendencia).toContain('recorrente')
  })
})

describe('integração Calendar com cliente simulado', () => {
  it('consulta todas as agendas e páginas, atualiza apenas summary com If-Match e deduplica OS', async () => {
    list.mockImplementation(async ({ calendarId, pageToken }) => ({ data: calendarId !== AGENDAS_ASSISTENCIAS[0]
      ? { items: [] } : pageToken ? { items: [evento] } : { items: [], nextPageToken: 'pagina2' } }))
    const resumo = await marcarOSNaAgenda('rec', ['4896', '4896'], { agora })
    expect(resumo.status).toBe('success')
    expect(list).toHaveBeenCalledTimes(6)
    expect(list).toHaveBeenCalledWith(expect.objectContaining({ timeMin: '2026-11-07T03:00:00.000Z', singleEvents: false, q: '4896' }), expect.anything())
    expect(patch).toHaveBeenCalledExactlyOnceWith({ calendarId: AGENDAS_ASSISTENCIAS[0], eventId: 'e1',
      requestBody: { summary: 'UBERABA OS 4896 (chegou)' }, sendUpdates: 'none' },
    expect.objectContaining({ headers: { 'If-Match': 'v1' }, retry: false }))
  })
  it('simulação apresenta a mudança sem escrever', async () => {
    const resumo = await marcarOSNaAgenda('rec', ['4896'], { agora, simulacao: true })
    expect(resumo).toMatchObject({ status: 'dry_run', resultados: [{ status: 'simulada', titulo_proposto: 'UBERABA OS 4896 (chegou)' }] })
    expect(patch).not.toHaveBeenCalled()
  })
  it('marcador já existente em maiúsculas é idempotente', async () => {
    const marcado = { ...evento, summary: 'OS 4896 (CHEGOU)' }
    list.mockResolvedValue({ data: { items: [] } }).mockResolvedValueOnce({ data: { items: [marcado] } })
    get.mockResolvedValue({ data: marcado })
    expect((await marcarOSNaAgenda('rec', ['4896'], { agora })).resultados[0].status).toBe('ja_marcada')
    expect(patch).not.toHaveBeenCalled()
  })
  it('não escolhe por resultado parcial se qualquer agenda falhar; continua as outras OS', async () => {
    list.mockRejectedValueOnce({ response: { status: 403 }, config: { secret: 'nao-expor' } })
    const resumo = await marcarOSNaAgenda('rec', ['4896', '4881'], { agora })
    expect(resumo.resultados[0]).toMatchObject({ status: 'erro', motivo: 'HTTP 403' })
    expect(resumo.resultados).toHaveLength(2)
    expect(JSON.stringify(resumo)).not.toContain('nao-expor')
    expect(patch).not.toHaveBeenCalled()
  })
  it('rejeita evento alterado entre busca e leitura', async () => {
    get.mockResolvedValue({ data: { ...evento, etag: 'v2' } })
    expect((await marcarOSNaAgenda('rec', ['4896'], { agora })).resultados[0].motivo).toContain('alterado')
    expect(patch).not.toHaveBeenCalled()
  })
  it('registra conflito 412 sem tentar sobrescrever', async () => {
    patch.mockRejectedValue({ response: { status: 412 } })
    expect((await marcarOSNaAgenda('rec', ['4896'], { agora })).resultados[0]).toMatchObject({ status: 'erro', motivo: 'HTTP 412' })
    expect(patch).toHaveBeenCalledTimes(1)
  })
  it('sem OS não autentica; falha de OAuth vira resultado sem expor credencial', async () => {
    expect((await marcarOSNaAgenda('rec', [])).status).toBe('empty')
    expect(criarClienteCalendar).not.toHaveBeenCalled()
    vi.mocked(criarClienteCalendar).mockRejectedValue(new Error('segredo'))
    const resumo = await marcarOSNaAgenda('rec', ['4896'], { agora })
    expect(resumo.status).toBe('error')
    expect(JSON.stringify(resumo)).not.toContain('segredo')
  })
  it('respeita o tempo total e não escreve após esgotar o prazo', async () => {
    vi.useFakeTimers()
    list.mockImplementation((_params, options) => new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(new Error('abort')), { once: true })
    }))
    const promessa = marcarOSNaAgenda('rec', ['4896', '4881'], { agora })
    await vi.advanceTimersByTimeAsync(20_001)
    const resumo = await promessa
    expect(resumo.resultados.every(r => r.status === 'erro' && r.motivo?.includes('Tempo limite'))).toBe(true)
    expect(patch).not.toHaveBeenCalled()
  })
})
