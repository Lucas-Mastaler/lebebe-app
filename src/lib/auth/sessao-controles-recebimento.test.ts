import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import { criarLeitorSessaoConfiavelPorRequisicao, type ComandoControleRecebimento, type CapacidadeControleRecebimento } from './sessao-confiavel'
const m = vi.hoisted(() => ({ create: vi.fn(), getSession: vi.fn(), getClaims: vi.fn(), getUser: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: m.create }))
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const fetchMock = vi.fn<typeof fetch>()
const timer = (): ComandoControleRecebimento => ({ tipo: 'timer', recebimentoId: id(5), rodando: false })
const pausa = (): ComandoControleRecebimento => ({ tipo: 'pausa', recebimentoId: id(5), pausaId: id(6), decisao: 'sim', inicio: null, fim: null })
const run = (comando = timer()) => criarLeitorSessaoConfiavelPorRequisicao().comControleRecebimentoAutenticado(comando, cap => cap.executar())
beforeEach(() => {
  vi.resetAllMocks(); vi.spyOn(Date, 'now').mockReturnValue(2_000_000_000_000)
  for (const [key, value] of Object.entries({ NODE_ENV: 'development', VERCEL: '', VERCEL_ENV: '', LEBEBE_ENV: 'development', LEBEBE_EXPECTED_SUPABASE_REF: 'lwsahhiivxewvwlctppx', NEXT_PUBLIC_SUPABASE_URL: 'https://lwsahhiivxewvwlctppx.supabase.co', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_fixture', LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB: 'true' })) vi.stubEnv(key, value)
  m.create.mockResolvedValue({ auth: m }); m.getSession.mockResolvedValue({ data: { session: { access_token: 'fixed-own-fixture' } }, error: null })
  m.getClaims.mockResolvedValue({ data: { claims: { sub: id(1), session_id: id(2), exp: 2_000_000_060, role: 'authenticated' } }, error: null })
  m.getUser.mockResolvedValue({ data: { user: { id: id(1), email: 'fixture@example.invalid' } }, error: null })
  fetchMock.mockResolvedValue(new Response('{"timer_rodando":false,"timer_segundos_totais":10}', { status: 200 })); vi.spyOn(globalThis, 'fetch').mockImplementation(fetchMock)
})
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks() })

it.each([true, false, null])('timer SAMEJWT usa apenas wrapper exato e booleano=%j', async rodando => {
  expect(await run({ ...timer(), rodando } as ComandoControleRecebimento)).toMatchObject({ ok: true, valor: { ok: true, dados: { timer_rodando: false } } })
  const [url, init] = fetchMock.mock.calls[0]
  expect(String(url)).toBe('https://lwsahhiivxewvwlctppx.supabase.co/rest/v1/rpc/controlar_timer_recebimento_com_continuidade')
  expect(init).toMatchObject({ method: 'POST', redirect: 'error', body: JSON.stringify({ p_recebimento: id(5), p_rodando: rodando }) })
  expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer fixed-own-fixture')
  expect(m.getClaims).toHaveBeenCalledExactlyOnceWith('fixed-own-fixture'); expect(m.getUser).toHaveBeenCalledExactlyOnceWith('fixed-own-fixture')
})
it('pausa mantém a ABI e não transmite ator/horário/capacidade do cliente', async () => {
  await run(pausa()); expect(String(fetchMock.mock.calls[0][0])).toContain('/revisar_pausa_recebimento_com_continuidade')
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ p_recebimento: id(5), p_pausa: id(6), p_decisao: 'sim', p_inicio: null, p_fim: null })
})
it('uma promise por capacidade, lifetime encerrado e identidade imutável', async () => {
  let capturada: CapacidadeControleRecebimento | undefined
  const resultado = await criarLeitorSessaoConfiavelPorRequisicao().comControleRecebimentoAutenticado(timer(), async cap => {
    capturada = cap; expect(Object.isFrozen(cap)).toBe(true); const first = cap.executar(); expect(cap.executar()).toBe(first); return first
  })
  expect(resultado.ok).toBe(true); expect(await capturada!.executar()).toMatchObject({ ok: false, status: 503 }); expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(JSON.stringify(resultado)).not.toContain('fixed-own-fixture')
})
it('comando é copiado antes do await; caller não troca entidade/rodando', async () => {
  const comando = timer() as { tipo: 'timer'; recebimentoId: string; rodando: boolean }
  m.getSession.mockImplementation(async () => { comando.recebimentoId = id(99); comando.rodando = true; return { data: { session: { access_token: 'fixed-own-fixture' } } } })
  await run(comando); expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ p_recebimento: id(5), p_rodando: false })
})
it.each([{}, { ...timer(), extra: 'forged' }, { ...timer(), rodando: 'true' }, { ...timer(), recebimentoId: 'bad' }, { ...pausa(), pausaId: 'bad' }, { ...pausa(), decisao: true }])('comando inválido %j não cria Auth ou RPC', async comando => {
  expect(await run(comando as ComandoControleRecebimento)).toMatchObject({ ok: false, status: 503 }); expect(m.create).not.toHaveBeenCalled(); expect(fetchMock).not.toHaveBeenCalled()
})
it.each([['NODE_ENV', 'production'], ['VERCEL', '1'], ['VERCEL_ENV', 'preview'], ['LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB', 'false'], ['NEXT_PUBLIC_SUPABASE_URL', 'https://foreign.supabase.co']])('produção/OFF %s nunca usa RPC legada como fallback', async (key, value) => {
  vi.stubEnv(key, value); expect(await run()).toMatchObject({ ok: false, status: 503 }); expect(m.create).not.toHaveBeenCalled(); expect(fetchMock).not.toHaveBeenCalled()
})
it.each([['PT403', 403, 'PRIVATE', 403], ['PT404', 404, 'PRIVATE', 404], ['PT400', 400, 'recebimento_fechado', 400], ['PT400', 400, 'SECRET_SQL', 503], ['PT400', 503, 'recebimento_fechado', 503], ['PT503', 503, 'SECRET_SQL', 503], ['42501', 403, 'SECRET_SQL', 503]])('erro %s/%d preserva apenas contrato conhecido', async (code, http, message, status) => {
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ code, message, details: 'PRIVATE' }), { status: http as number }))
  const resultado = await run(); expect(resultado).toMatchObject({ ok: false, status }); expect(JSON.stringify(resultado)).not.toMatch(/SECRET_SQL|PRIVATE/); expect(fetchMock).toHaveBeenCalledTimes(1)
})
it.each([null, [], true, 'SECRET'])('resultado inválido %j não confirma persistência', async data => {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(data), { status: 200 })); expect(await run()).toMatchObject({ ok: false, status: 503 })
})
it('resposta perdida exige reconciliação, sem retry ou RPC legada', async () => {
  fetchMock.mockRejectedValue(Error('SECRET')); expect(await run()).toMatchObject({ ok: false, status: 503 }); expect(fetchMock).toHaveBeenCalledTimes(1)
})
it('callback falha depois do envio não repete operação', async () => {
  const resultado = await criarLeitorSessaoConfiavelPorRequisicao().comControleRecebimentoAutenticado(timer(), async cap => { await cap.executar(); throw Error('SECRET') })
  expect(resultado).toMatchObject({ ok: false, status: 503 }); expect(fetchMock).toHaveBeenCalledTimes(1)
})
it('sessão revogada impede a RPC mesmo com claims assinadas', async () => {
  m.getUser.mockResolvedValue({ data: { user: null }, error: null }); expect(await run()).toMatchObject({ ok: false, status: 401 }); expect(fetchMock).not.toHaveBeenCalled()
})
it('controle e guard compartilham exatamente uma leitura de identidade no request', async () => {
  const leitor = criarLeitorSessaoConfiavelPorRequisicao(); await leitor.obter(); await leitor.comControleRecebimentoAutenticado(timer(), cap => cap.executar())
  expect(m.create).toHaveBeenCalledTimes(1); expect(m.getClaims).toHaveBeenCalledTimes(1); expect(m.getUser).toHaveBeenCalledTimes(1)
})
