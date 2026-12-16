import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextResponse } from 'next/server'
import { readFile } from 'node:fs/promises'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { GET, PUT } from './route'
vi.mock('server-only', () => ({}))
vi.mock('node:fs/promises', () => ({ readFile: vi.fn() }))
vi.mock('@/lib/auth/api-auth', () => ({ requireAuthenticatedUser: vi.fn() }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
const ator = '00000000-0000-4000-8000-000000000001', alvo = '00000000-0000-4000-8000-000000000002', authId = '00000000-0000-4000-8000-000000000099'
const janelaId = '00000000-0000-4000-8000-000000000003', revisaoEsperada = 'a'.repeat(64)
const email = 'permissoes-00000000-0000-4000-8000-000000000002@example.invalid'
const dados = { diasSemana: [1], horaInicio: '19:00', horaFim: '21:00', vigenciaInicio: '2026-12-09', vigenciaFim: '2026-12-10' }
const body = (patch: Record<string, unknown> = {}) => ({ operacao: 'criar', janelaId, revisaoEsperada, dados, ...patch })
const contexto = (id = alvo) => ({ params: Promise.resolve({ id }) })
const request = (valor: unknown = body()) => new Request('http://localhost/api/superadmin/usuarios/fixture/ampliacoes-horario', { method: 'PUT', body: JSON.stringify(valor), headers: { 'Content-Type': 'application/json' } })
const rpc = vi.fn(), single = vi.fn(), from = vi.fn(), select = vi.fn(), eq = vi.fn()
const auth = () => ({ ok: true, user: { id: authId }, email: 'sa@fixture.invalid', allowedUser: { id: ator, email: 'sa@fixture.invalid', role: 'superadmin', ativo: true } })
beforeEach(() => {
  vi.resetAllMocks(); vi.unstubAllEnvs()
  for (const [k, v] of Object.entries({ NODE_ENV: 'development', VERCEL: '', VERCEL_ENV: '', LEBEBE_ENV: 'development', LEBEBE_EXPECTED_SUPABASE_REF: 'lwsahhiivxewvwlctppx',
    LEBEBE_PERFIS_EDITOR: 'true', NEXT_PUBLIC_SUPABASE_URL: 'https://lwsahhiivxewvwlctppx.supabase.co', LEBEBE_PERMISSOES_ESCOPO: '.env.permissoes-escopo.json' })) vi.stubEnv(k, v)
  vi.mocked(requireAuthenticatedUser).mockResolvedValue(auth() as never)
  vi.mocked(readFile).mockResolvedValue(JSON.stringify({ version: 1, project: 'lwsahhiivxewvwlctppx', expires: Date.now() + 60000,
    profile: '00000000-0000-4000-8000-000000000010', profileKey: 'teste_permissoes_abcd_1234', actors: [{ operationalId: alvo, authId, email }] }))
  from.mockReturnValue({ select }); select.mockReturnValue({ eq }); eq.mockReturnValue({ maybeSingle: single })
  single.mockResolvedValue({ data: { id: alvo, email }, error: null })
  rpc.mockResolvedValue({ data: { usuario_id: alvo, usuario_ativo: true, perfil_ativo: true, referencia: '2026-12-09T22:00:00Z', revisao: revisaoEsperada, janelas: [] }, error: null })
  vi.mocked(createServiceClient).mockReturnValue({ from, rpc } as never)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
describe('D026 HTTP completo com guards/adapters reais, transportes Auth/arquivo/DB mockados', () => {
  it.each(['production', 'preview'])('%s fecha antes de Auth/arquivo/DB', async env => {
    vi.stubEnv('VERCEL_ENV', env); vi.stubEnv('VERCEL', '1')
    expect((await GET(new Request('http://localhost'), contexto())).status).toBe(404)
    expect((await PUT(request(), contexto())).status).toBe(404)
    expect(requireAuthenticatedUser).not.toHaveBeenCalled(); expect(readFile).not.toHaveBeenCalled(); expect(createServiceClient).not.toHaveBeenCalled()
  })
  it.each([401, 403, 500, 503])('preserva Auth%s sem leitura ou escrita', async status => {
    vi.mocked(requireAuthenticatedUser).mockResolvedValue({ ok: false, response: NextResponse.json({ ok: false, message: 'guard-fixture' }, { status }) })
    const r = await PUT(request(), contexto())
    expect(r.status).toBe(status); expect(r.headers.get('Cache-Control')).toBe('no-store')
    expect(await r.json()).toEqual({ ok: false, message: 'guard-fixture' })
    expect(createServiceClient).not.toHaveBeenCalled(); expect(readFile).not.toHaveBeenCalled()
  })
  it.each([{ role: 'user' }, { ativo: false }])('não herda delegação de usuários/perfil/unidades: %j', async patch => {
    vi.mocked(requireAuthenticatedUser).mockResolvedValue({ ...auth(), allowedUser: { ...auth().allowedUser, ...patch } } as never)
    expect((await PUT(request(), contexto())).status).toBe(403)
    expect(createServiceClient).not.toHaveBeenCalled(); expect(readFile).not.toHaveBeenCalled()
  })
  it('GET usa SA público e snapshot da RPC, sem consumir a janela como permissão', async () => {
    const r = await GET(new Request('http://localhost'), contexto())
    expect(r.status).toBe(200); expect(r.headers.get('Cache-Control')).toBe('no-store')
    expect(requireAuthenticatedUser).toHaveBeenCalledExactlyOnceWith({ requireAllowedUser: true, requireActive: true, requiredRole: 'superadmin' })
    expect(rpc).toHaveBeenCalledExactlyOnceWith('consultar_ampliacoes_horario_usuario', { p_ator: ator, p_usuario: alvo })
    expect((await r.json()).snapshot).toMatchObject({ usuarioId: alvo, revisao: revisaoEsperada, janelas: [] })
  })
  it.each(['criar', 'alterar', 'revogar'])('PUT %s preserva payload/revisão/ator e exige escopo antes da RPC', async operacao => {
    const r = await PUT(request(body({ operacao, dados: operacao === 'revogar' ? null : dados })), contexto())
    expect(r.status).toBe(200)
    expect(rpc).toHaveBeenCalledExactlyOnceWith('operar_ampliacao_horario_usuario', { p_ator: ator, p_usuario: alvo, p_operacao: operacao,
      p_janela: janelaId, p_dados: operacao === 'revogar' ? null : dados, p_revisao_esperada: revisaoEsperada })
    expect(single.mock.invocationCallOrder[0]).toBeLessThan(rpc.mock.invocationCallOrder[0])
  })
  it('não impede leitura/revogação quando alvo ou perfil estão inativos; a RPC é autoridade', async () => {
    rpc.mockResolvedValue({ data: { usuario_id: alvo, usuario_ativo: false, perfil_ativo: false, referencia: '2026-12-09T22:00:00Z', revisao: revisaoEsperada, janelas: [] }, error: null })
    expect((await GET(new Request('http://localhost'), contexto())).status).toBe(200)
    expect((await PUT(request(body({ operacao: 'revogar', dados: null })), contexto())).status).toBe(200)
    expect(rpc).toHaveBeenCalledTimes(2)
  })
  it.each([null, [], {}, { operacao: ['criar'] }, { operacao: 'excluir' }, { janelaId: 'inválido' }, { revisaoEsperada: undefined },
    { revisaoEsperada: 'A'.repeat(64) }, { dados: { ...dados, autorizadoPor: ator } }, { dados: { ...dados, diasSemana: [7] } },
    { dados: { ...dados, vigenciaInicio: '2026-02-30' } }, { operacao: 'revogar', dados }, { p_ator: authId }, { escopo: 'operacional' },
  ])('payload inválido %j não executa mutação', async patch => {
    const valor = patch === null || Array.isArray(patch) || Object.keys(patch).length === 0 ? patch : { ...body(), ...patch }
    expect((await PUT(request(valor), contexto())).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })
  it('JSON quebrado e UUID inválido falham sem RPC', async () => {
    expect((await PUT(new Request('http://localhost', { method: 'PUT', body: '{' }), contexto())).status).toBe(400)
    expect((await PUT(request(), contexto('não-uuid'))).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })
  it('alvo operacional/fora do manifesto nega sem DB; marcador DB alterado nega sem RPC', async () => {
    expect((await PUT(request(), contexto(ator))).status).toBe(403)
    expect(createServiceClient).not.toHaveBeenCalled()
    single.mockResolvedValue({ data: { id: alvo, email: 'outro@fixture.invalid' }, error: null })
    expect((await PUT(request(), contexto())).status).toBe(403)
    expect(rpc).not.toHaveBeenCalled()
  })
  it.each([['40001', 409], ['42501', 403], ['PGRST202', 503], ['P0001', 422]])('falha RPC%s mantém HTTP%s sem retry/falso sucesso', async (code, status) => {
    rpc.mockResolvedValue({ data: null, error: { code, message: 'não encaminhar corpo SQL' } })
    const r = await PUT(request(), contexto())
    expect(r.status).toBe(status); expect((await r.json()).ok).toBe(false); expect(rpc).toHaveBeenCalledTimes(1)
  })
  it('falha do manifesto, leitura ou retorno SQL não confirma nenhuma escrita', async () => {
    vi.mocked(readFile).mockRejectedValue(Error('arquivo-fixture-indisponivel'))
    expect((await PUT(request(), contexto())).status).toBe(503)
    expect(rpc).not.toHaveBeenCalled()
  })
})
