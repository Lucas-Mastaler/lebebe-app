import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { consultarContinuidadeMiddleware } from './continuidade-middleware'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const usuario = { id: id(1), email: 'homologacao@example.invalid' }
const auth = { getSession: vi.fn(), getClaims: vi.fn(), getUser: vi.fn() }
const request = vi.fn<typeof fetch>()
const run = (path = `/recebimento/${id(5)}`, method = 'GET') => consultarContinuidadeMiddleware(method, path, usuario, auth as unknown as SupabaseClient['auth'])
const json = (data: unknown) => new Response(JSON.stringify(data), { status: 200 })
beforeEach(() => {
  vi.resetAllMocks()
  for (const [key, value] of Object.entries({ NODE_ENV: 'development', VERCEL: '', VERCEL_ENV: '', LEBEBE_ENV: 'development', LEBEBE_EXPECTED_SUPABASE_REF: 'lwsahhiivxewvwlctppx', NEXT_PUBLIC_SUPABASE_URL: 'https://lwsahhiivxewvwlctppx.supabase.co', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_fixture', LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB: 'true' })) vi.stubEnv(key, value)
  vi.spyOn(Date, 'now').mockReturnValue(2_000_000_000_000)
  auth.getSession.mockResolvedValue({ data: { session: { access_token: 'fixture-token' } }, error: null })
  auth.getClaims.mockResolvedValue({ data: { claims: { sub: id(1), session_id: id(2), exp: 2_000_000_060, role: 'authenticated' } }, error: null })
  auth.getUser.mockResolvedValue({ data: { user: usuario }, error: null })
  request.mockResolvedValue(json({ permitido: true }))
  vi.stubGlobal('fetch', request)
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

it('janela ordinária preserva só a navegação pedida, SAMEJWT e sem buscar contexto', async () => {
  expect(await run()).toBe('permitido')
  expect(auth.getClaims).toHaveBeenCalledExactlyOnceWith('fixture-token')
  expect(auth.getUser).toHaveBeenCalledExactlyOnceWith('fixture-token')
  expect(request).toHaveBeenCalledExactlyOnceWith('https://lwsahhiivxewvwlctppx.supabase.co/rest/v1/rpc/consultar_janela_recebimento', expect.objectContaining({ body: '{}', redirect: 'error', cache: 'no-store', headers: expect.objectContaining({ Authorization: 'Bearer fixture-token' }) }))
})
it.each([true, false])('fora da janela consulta somente a entidade exata e retorna contexto=%j', async permitido => {
  request.mockResolvedValueOnce(json({ permitido: false })).mockResolvedValueOnce(json({ recebimento_id: id(5), permitido }))
  expect(await run()).toBe(permitido ? 'permitido' : 'fora_do_escopo')
  expect(request).toHaveBeenLastCalledWith(expect.stringContaining('/consultar_retomada_recebimento'), expect.objectContaining({ body: JSON.stringify({ p_recebimento: id(5) }), headers: expect.objectContaining({ Authorization: 'Bearer fixture-token' }) }))
})
it.each(['/recebimento', '/recebimento/novo', '/recebimento/garbage', `/recebimento/${id(5)}/editar`, `/api/recebimento/${id(5)}`, '/inicio', '/pedidos'])('rota %s fora da janela é negada sem procurar contexto global', async path => {
  request.mockResolvedValue(json({ permitido: false }))
  expect(await run(path)).toBe('fora_do_escopo'); expect(auth.getSession).toHaveBeenCalledTimes(1); expect(request).toHaveBeenCalledTimes(1)
})
it.each(['POST', 'PATCH', 'DELETE', 'HEAD'])('%s nunca herda a autorização da página', async method => {
  request.mockResolvedValue(json({ permitido: false }))
  expect(await run(undefined, method)).toBe('fora_do_escopo'); expect(request).toHaveBeenCalledTimes(1)
})
it('listagem dentro da janela verdadeira evita corte fixo sem consultar contexto',async()=>{
 expect(await run('/recebimento')).toBe('permitido');expect(request).toHaveBeenCalledTimes(1);expect(String(request.mock.calls[0][0])).toContain('/consultar_janela_recebimento')
})
it.each([['NODE_ENV', 'production'], ['VERCEL', '1'], ['VERCEL_ENV', 'preview'], ['LEBEBE_ENV', 'production'], ['LEBEBE_EXPECTED_SUPABASE_REF', 'foreign'], ['NEXT_PUBLIC_SUPABASE_URL', 'https://foreign.supabase.co'], ['LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB', 'false']])('gate %s impede transporte inclusive produção', async (key, value) => {
  vi.stubEnv(key, value); expect(await run()).toBe('legado'); expect(auth.getSession).not.toHaveBeenCalled(); expect(request).not.toHaveBeenCalled()
})
it.each([{}, { session_id: id(2), exp: 2_000_000_060, role: 'authenticated', sub: id(9) }, { session_id: 'not-uuid', exp: 2_000_000_060, role: 'authenticated', sub: id(1) }, { session_id: id(2), exp: 2_000_000_000, role: 'authenticated', sub: id(1) }, { session_id: id(2), exp: 2_000_000_060, role: 'service_role', sub: id(1) }])('claims inválidas nunca chegam ao banco %j', async claims => {
  auth.getClaims.mockResolvedValue({ data: { claims }, error: null }); expect(await run()).toBe('negado'); expect(request).not.toHaveBeenCalled()
})
it.each([null, { id: id(9), email: usuario.email }, { id: id(1), email: 'other@example.invalid' }])('getUser revogado/trocado nega sem usar claims isoladas %j', async user => {
  auth.getUser.mockResolvedValue({ data: { user }, error: null }); expect(await run()).toBe('negado'); expect(request).not.toHaveBeenCalled()
})
it.each([null, [], true, {}, { permitido: 'true' }, { permitido: true, extra: 'SECRET' }])('shape de janela inválido falha fechado %j', async data => {
  request.mockResolvedValue(json(data)); expect(await run()).toBe('indisponivel'); expect(request).toHaveBeenCalledTimes(1)
})
it.each([null, { recebido: id(5), permitido: true }, { recebimento_id: id(9), permitido: true }, { recebimento_id: id(5), permitido: 'true' }, { recebimento_id: id(5), permitido: true, extra: 'SECRET' }])('shape/entidade de retomada inválido falha fechado %j', async data => {
  request.mockResolvedValueOnce(json({ permitido: false })).mockResolvedValueOnce(json(data)); expect(await run()).toBe('indisponivel')
})
it('falha de rede não repete request nem concede continuidade', async () => {
  request.mockRejectedValue(Error('SECRET')); expect(await run()).toBe('indisponivel'); expect(request).toHaveBeenCalledTimes(1)
})
it('OFF ou função ausente não se transforma em contexto autorizado', async () => {
  request.mockResolvedValue(new Response('{"code":"PT503"}', { status: 503 })); expect(await run()).toBe('indisponivel'); expect(request).toHaveBeenCalledTimes(1)
})
it.each(['', 'sb_secret_private', 'not-a-key', `e30.${btoa(JSON.stringify({ role: 'service_role', ref: 'lwsahhiivxewvwlctppx' }))}.fake`, `e30.${btoa(JSON.stringify({ role: 'anon', ref: 'foreign' }))}.fake`])('configuração de chave não pública é recusada sem transporte %s', async key => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', key); expect(await run()).toBe('indisponivel'); expect(auth.getSession).not.toHaveBeenCalled(); expect(request).not.toHaveBeenCalled()
})
it('chave anon legada DEV é somente classificação de configuração e não muda o JWT de ator', async () => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', `e30.${btoa(JSON.stringify({ role: 'anon', ref: 'lwsahhiivxewvwlctppx' }))}.fake`)
  expect(await run()).toBe('permitido'); expect(auth.getClaims).toHaveBeenCalledExactlyOnceWith('fixture-token')
})
it('expiração durante Auth fresco impede RPC', async () => {
  auth.getUser.mockImplementation(async () => { vi.mocked(Date.now).mockReturnValue(2_000_000_060_000); return { data: { user: usuario } } })
  expect(await run()).toBe('negado'); expect(request).not.toHaveBeenCalled()
})
it('expiração durante RPC nunca aceita resposta positiva', async () => {
  request.mockImplementation(async () => { vi.mocked(Date.now).mockReturnValue(2_000_000_060_000); return json({ permitido: true }) })
  expect(await run()).toBe('indisponivel'); expect(request).toHaveBeenCalledTimes(1)
})
