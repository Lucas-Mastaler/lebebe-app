import { integracoesExternasBloqueadasNoPreview } from '@/lib/preview-integracoes-bloqueadas'
vi.mock('@/lib/preview-integracoes-bloqueadas', () => ({ integracoesExternasBloqueadasNoPreview: vi.fn(() => false) }))
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ matic: vi.fn(), criar: vi.fn(), from: vi.fn(), rpc: vi.fn(), leitor: vi.fn(), guard: vi.fn(), exigir: vi.fn(), consultar: vi.fn(), executar: vi.fn(), sheets: vi.fn(), vps: vi.fn(), calendar: vi.fn() }))
vi.mock('@/lib/auth/matic-auth', () => ({ validateMaticUser: m.matic }))
vi.mock('@/lib/auth/sessao-confiavel', () => ({ criarLeitorSessaoConfiavelPorRequisicao: m.leitor }))
vi.mock('@/lib/supabase/server', () => ({ createClient: m.criar }))
vi.mock('@/lib/recebimento/permissoes-servidor', () => ({ criarVerificadorPermissoesRecebimento: m.guard }))
vi.mock('@/lib/recebimento/finalizacao-continuada', async original => ({ ...await original<typeof import('@/lib/recebimento/finalizacao-continuada')>(), consultarFinalizacaoContinuada: m.consultar, executarFinalizacaoContinuada: m.executar }))
vi.mock('@/lib/google/sheets-service', () => ({ enviarRecebimentoParaPlanilha: m.sheets }))
vi.mock('@/lib/integracoes/automacao-vps', () => ({ dispararAutomacaoBaixaEncomendas: m.vps }))
vi.mock('@/lib/recebimento/sincronizar-agenda', () => ({ sincronizarAgendaRecebimento: m.calendar }))
import { POST, GET } from './route'
const id = '00000000-0000-4000-8000-000000000005'
const request = () => new Request(`http://localhost:3104/api/recebimento/${id}/finalizar`, { method: 'POST', body: JSON.stringify({ duracao_manual_segundos: 3600, quem_finalizou: 'Homologação' }) }) as never
const params = () => ({ params: Promise.resolve({ id }) })
const efeitosAusentes = () => { expect(m.sheets).not.toHaveBeenCalled(); expect(m.vps).not.toHaveBeenCalled(); expect(m.calendar).not.toHaveBeenCalled() }
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(integracoesExternasBloqueadasNoPreview).mockReturnValue(false)
  for (const [key, value] of Object.entries({ NODE_ENV: 'development', VERCEL: '', VERCEL_ENV: '', LEBEBE_ENV: 'development', LEBEBE_EXPECTED_SUPABASE_REF: 'lwsahhiivxewvwlctppx', NEXT_PUBLIC_SUPABASE_URL: 'https://lwsahhiivxewvwlctppx.supabase.co', LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB: 'true', LEBEBE_RECEBIMENTO_OUTBOX_DEV: 'false' })) vi.stubEnv(key, value)
  m.matic.mockResolvedValue({ authorized: true, email: 'fixture@example.invalid' }); m.leitor.mockReturnValue({ own: 'same-request' }); m.guard.mockReturnValue(m.exigir); m.exigir.mockResolvedValue(null)
  m.consultar.mockResolvedValue({ ok: true, confirmado: false }); m.executar.mockResolvedValue({ data: { status: 'fechado', efeito_novo: true }, error: null })
  m.from.mockReturnValue({ select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), single: vi.fn().mockResolvedValue({ data: { id, status: 'aberto', data_inicio: new Date(Date.now() - 3600000).toISOString(), timer_segundos_totais: 3600, timer_rodando: false, timer_ultima_acao: null, ultima_atividade_conferencia: null } }) })
  m.rpc.mockResolvedValue({ data: [], error: null }); m.criar.mockResolvedValue({ from: m.from, rpc: m.rpc })
  m.sheets.mockResolvedValue({ sucesso: true }); m.vps.mockResolvedValue({ sucesso: true }); m.calendar.mockResolvedValue({ status: 'empty', simulacao: false, resultados: [] })
  vi.spyOn(console, 'log').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks() })
it('GET retorna somente fato próprio, no-store, sem leituras comerciais ou efeitos', async () => {
  m.consultar.mockResolvedValue({ ok: true, confirmado: true }); const response = await GET(new Request('http://localhost') as never, params())
  expect(await response.json()).toEqual({ recebimento_id: id, confirmado: true }); expect(response.headers.get('Cache-Control')).toBe('no-store'); expect(m.criar).not.toHaveBeenCalled(); efeitosAusentes()
  expect(m.guard).toHaveBeenCalledWith({ tipo: 'finalreceipt', recebimentoId: id }, m.leitor.mock.results[0].value)
})
it('POST de resposta perdida reconcilia antes de rec.status fechado sem executar payload atual/cauda', async () => {
  m.consultar.mockResolvedValue({ ok: true, confirmado: true }); const response = await POST(request(), params())
  expect(response.status).toBe(200); expect(await response.json()).toMatchObject({ reconciliado: true, efeito_novo: false }); expect(m.criar).not.toHaveBeenCalled(); expect(m.executar).not.toHaveBeenCalled(); efeitosAusentes()
})
it('ausência de recibo exige autorização da entidade antes de ler o snapshot', async () => {
  m.exigir.mockResolvedValueOnce(null).mockResolvedValueOnce(Response.json({ error: 'fora' }, { status: 403 }))
  expect((await POST(request(), params())).status).toBe(403); expect(m.guard).toHaveBeenLastCalledWith({ tipo: 'finalizeentity', recebimentoId: id }, m.leitor.mock.results[0].value); expect(m.criar).not.toHaveBeenCalled(); efeitosAusentes()
})
it('novo fechamento usa wrapper e preserva ordem Sheets→VPS→Calendar uma vez', async () => {
  const response = await POST(request(), params()); expect(response.status).toBe(200); expect(m.executar).toHaveBeenCalledTimes(1)
  expect(m.executar).toHaveBeenCalledWith(id, expect.objectContaining({ p_snapshot: expect.any(Object), p_recebimento: id, p_integracoes: null }), m.leitor.mock.results[0].value)
  expect(m.rpc.mock.calls.every(([nome]) => nome === 'ler_dados_finalizacao_recebimento')).toBe(true)
  expect(m.sheets).toHaveBeenCalledTimes(1); expect(m.vps).toHaveBeenCalledTimes(1); expect(m.calendar).toHaveBeenCalledTimes(1)
  expect(m.sheets.mock.invocationCallOrder[0]).toBeLessThan(m.vps.mock.invocationCallOrder[0]); expect(m.vps.mock.invocationCallOrder[0]).toBeLessThan(m.calendar.mock.invocationCallOrder[0])
})
it('efeito_novo:false retornado pelo SQL nunca repete efeitos externos', async () => {
  m.executar.mockResolvedValue({ data: { status: 'fechado', efeito_novo: false }, error: null }); const response = await POST(request(), params())
  expect(response.status).toBe(200); expect(await response.json()).toMatchObject({ reconciliado: true, efeito_novo: false }); efeitosAusentes()
})
it.each([['PT503',503],['PT403',403],['PT409',409],['40001',409]])('erro %s é controlado sem cauda/retry', async (code, status) => {
  m.executar.mockResolvedValue({ data: null, error: { code } }); expect((await POST(request(), params())).status).toBe(status); expect(m.executar).toHaveBeenCalledTimes(1); efeitosAusentes()
})
it('consulta de recibo incerta não é tratada como ausência', async () => {
  m.consultar.mockResolvedValue({ ok: false, response: Response.json({}, { status: 503 }) }); expect((await POST(request(), params())).status).toBe(503); expect(m.criar).not.toHaveBeenCalled(); expect(m.executar).not.toHaveBeenCalled(); efeitosAusentes()
})
it.each(['production','test'])('GET fora DEV %s é404 antes Auth', async ambiente => {
  vi.stubEnv('NODE_ENV', ambiente); expect((await GET(new Request('http://localhost') as never, params())).status).toBe(404); expect(m.matic).not.toHaveBeenCalled(); expect(m.consultar).not.toHaveBeenCalled()
})
it('revogação do guard impede até consulta factual', async () => {
  m.exigir.mockResolvedValue(Response.json({}, { status: 403 })); expect((await GET(new Request('http://localhost') as never, params())).status).toBe(403); expect(m.consultar).not.toHaveBeenCalled(); efeitosAusentes()
})

it('Preview falha fechado sem escrita atomica e nao acessa banco nem integra', async () => {
  vi.mocked(integracoesExternasBloqueadasNoPreview).mockReturnValue(true)
  const response = await POST(request(), params())
  expect(response.status).toBe(503); expect(m.criar).not.toHaveBeenCalled(); expect(m.executar).not.toHaveBeenCalled(); efeitosAusentes()
})
it('Preview simula apenas apos fechamento atomico confirmado', async () => {
  vi.mocked(integracoesExternasBloqueadasNoPreview).mockReturnValue(true)
  vi.stubEnv('LEBEBE_RECEBIMENTO_ESCRITAS_ATOMICAS_DEV', 'true')
  vi.stubEnv('LEBEBE_EXTERNAL_MODE', 'blocked')
  const response = await POST(request(), params())
  expect(response.status).toBe(200); expect(await response.json()).toMatchObject({ integracoes_simuladas: true, sheets_status: 'simulado' })
  expect(m.executar).toHaveBeenCalledTimes(1); efeitosAusentes()
})

it('Preview falha fechado sem fronteira temporal', async () => {
  vi.mocked(integracoesExternasBloqueadasNoPreview).mockReturnValue(true)
  vi.stubEnv('LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB', 'false')
  expect((await POST(request(), params())).status).toBe(503)
  expect(m.criar).not.toHaveBeenCalled(); expect(m.executar).not.toHaveBeenCalled(); efeitosAusentes()
})
it('Preview nao informa simulacao quando fechamento nao foi confirmado', async () => {
  vi.mocked(integracoesExternasBloqueadasNoPreview).mockReturnValue(true)
  vi.stubEnv('LEBEBE_RECEBIMENTO_ESCRITAS_ATOMICAS_DEV', 'true'); vi.stubEnv('LEBEBE_EXTERNAL_MODE', 'blocked')
  m.executar.mockResolvedValue({ data: null, error: { code: 'PT503' } })
  const response = await POST(request(), params())
  expect(response.status).toBe(503); expect(await response.json()).not.toHaveProperty('integracoes_simuladas')
  efeitosAusentes()
})
