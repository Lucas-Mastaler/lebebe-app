import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
const m = vi.hoisted(() => ({ create: vi.fn(), getUser: vi.fn(), getClaims: vi.fn(), getSession: vi.fn(), signOut: vi.fn(), single: vi.fn(), deve: vi.fn() }))
vi.mock('@supabase/ssr', () => ({ createServerClient: m.create }))
vi.mock('@/lib/auth/auto-logout', () => ({ deveDesconectarPorHorario: m.deve, getDataHojeBRT: () => '2033-05-18' }))
import { middleware } from './middleware'

const id = '00000000-0000-4000-8000-000000000001'
const rec = '00000000-0000-4000-8000-000000000005'
const user = { id, email: 'fixture@example.invalid' }
const fetchMock = vi.fn<typeof fetch>()
const run = (path = `/recebimento/${rec}`, method = 'GET') => middleware(new NextRequest(`http://localhost:3104${path}`, { method }))
beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(Date, 'now').mockReturnValue(2_000_000_000_000)
  for (const [key, value] of Object.entries({ NODE_ENV: 'development', VERCEL: '', VERCEL_ENV: '', LEBEBE_ENV: 'development', LEBEBE_EXPECTED_SUPABASE_REF: 'lwsahhiivxewvwlctppx', NEXT_PUBLIC_SUPABASE_URL: 'https://lwsahhiivxewvwlctppx.supabase.co', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_fixture', LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB: 'true' })) vi.stubEnv(key, value)
  m.getUser.mockResolvedValue({ data: { user }, error: null })
  m.getSession.mockResolvedValue({ data: { session: { access_token: 'token' } } })
  m.getClaims.mockResolvedValue({ data: { claims: { sub: id, session_id: '00000000-0000-4000-8000-000000000002', exp: 2_000_000_060, role: 'authenticated' } } })
  m.single.mockResolvedValue({ data: { ativo: true, role: 'consultora' }, error: null })
  const query = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), single: m.single }
  m.create.mockReturnValue({ auth: m, from: () => query })
  m.deve.mockReturnValue(true)
  fetchMock.mockImplementation(async url => new Response(JSON.stringify(String(url).endsWith('consultar_janela_recebimento') ? { permitido: false } : { recebimento_id: rec, permitido: true }), { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

it('middleware real não derruba sessão própria comprovada do detalhe após 19h', async () => {
  const result = await run()
  expect(result.status).toBe(200); expect(m.signOut).not.toHaveBeenCalled()
  expect(result.cookies.has('auto_logout_date')).toBe(false)
  expect(fetchMock).toHaveBeenCalledTimes(2)
})
it('indisponibilidade fecha somente a requisição sem logout nem cookie de concessão', async () => {
  fetchMock.mockRejectedValue(Error('SECRET'))
  const result = await run()
  expect(result.status).toBe(503); expect(result.headers.get('Cache-Control')).toBe('no-store'); expect(m.signOut).not.toHaveBeenCalled(); expect(result.cookies.has('auto_logout_date')).toBe(false)
})
it('503 conserva cookies que o SDK renovou neste mesmo contexto', async () => {
  m.getSession.mockImplementation(async () => {
    m.create.mock.calls[0][2].cookies.setAll([{ name: 'sb-fixture-auth-token', value: 'refreshed-fixture', options: { httpOnly: true, path: '/' } }])
    return { data: { session: { access_token: 'token' } } }
  })
  fetchMock.mockRejectedValue(Error('transport'))
  const result = await run()
  expect(result.status).toBe(503); expect(result.cookies.get('sb-fixture-auth-token')?.value).toBe('refreshed-fixture'); expect(m.signOut).not.toHaveBeenCalled()
})
it('contexto negado recusa requisição e preserva sessão sem marcador autorizador', async () => {
  fetchMock.mockResolvedValue(new Response('{"permitido":false}', { status: 200 }))
  fetchMock.mockResolvedValueOnce(new Response('{"permitido":false}', { status: 200 })).mockResolvedValueOnce(new Response(JSON.stringify({ recebimento_id: rec, permitido: false }), { status: 200 }))
  const result = await run()
  expect(result.status).toBe(403); expect(result.headers.get('Cache-Control')).toBe('no-store'); expect(m.signOut).not.toHaveBeenCalled(); expect(result.cookies.has('auto_logout_date')).toBe(false)
})
it.each(['/recebimento', '/inicio', `/recebimento/${rec}/other`])('outra rota %s não herda o contexto', async path => {
  expect((await run(path)).status).toBe(403); expect(m.signOut).not.toHaveBeenCalled(); expect(fetchMock).toHaveBeenCalledTimes(1)
})
it('POST/Server Action do detalhe não herda autorização de navegação', async () => {
  expect((await run(undefined, 'POST')).status).toBe(403); expect(m.signOut).not.toHaveBeenCalled(); expect(fetchMock).toHaveBeenCalledTimes(1)
})
it('listagem depois19h mas dentro da janela atual é avaliada sem contexto global',async()=>{
 fetchMock.mockResolvedValue(Response.json({permitido:true}));expect((await run('/recebimento')).status).toBe(200);expect(m.signOut).not.toHaveBeenCalled();expect(fetchMock).toHaveBeenCalledTimes(1)
})
it('usuário explicitamente inativo é desconectado antes de qualquer consulta de continuidade', async () => {
  m.single.mockResolvedValue({ data: { ativo: false, role: 'consultora' }, error: null })
  expect((await run()).status).toBe(307); expect(m.signOut).toHaveBeenCalledTimes(1); expect(fetchMock).not.toHaveBeenCalled()
})
it('Auth revogado nunca usa contexto como identidade alternativa', async () => {
  m.getUser.mockResolvedValue({ data: { user: null }, error: null })
  expect((await run()).status).toBe(307); expect(fetchMock).not.toHaveBeenCalled()
})
it.each([['NODE_ENV', 'production'], ['VERCEL', '1'], ['LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB', 'false']])('produção/OFF %s preserva logout sem consulta extra', async (key, value) => {
  vi.stubEnv(key, value); expect((await run()).status).toBe(307); expect(fetchMock).not.toHaveBeenCalled(); expect(m.getSession).not.toHaveBeenCalled()
})
it('antes do gatilho não acrescenta consultas', async () => {
  m.deve.mockReturnValue(false); expect((await run()).status).toBe(200); expect(fetchMock).not.toHaveBeenCalled(); expect(m.getSession).not.toHaveBeenCalled()
})
