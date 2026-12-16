import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFile } from 'node:fs/promises'
import { createServiceClient } from '@/lib/supabase/service'
import { ambienteAmpliacoesHabilitado, exigirAlvoSinteticoAmpliacoes, listarAlvosAmpliacoesParaUI } from './ampliacoes-horario-escopo'
vi.mock('server-only', () => ({}))
vi.mock('node:fs/promises', () => ({ readFile: vi.fn() }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
const id = '00000000-0000-4000-8000-000000000002', authId = '00000000-0000-4000-8000-000000000099'
const email = 'permissoes-00000000-0000-4000-8000-000000000002@example.invalid'
const scope = () => ({ version: 1, project: 'lwsahhiivxewvwlctppx', expires: Date.now() + 60000, profile: '00000000-0000-4000-8000-000000000010', profileKey: 'teste_permissoes_abcd_1234', actors: [{ operationalId: id, authId, email }] })
const atoresExtras = (quantidade: number) => Array.from({ length: quantidade }, (_, i) => {
  const operationalId = `00000000-0000-4000-8000-${String(i + 20).padStart(12, '0')}`
  return { operationalId, authId: `00000000-0000-4000-8000-${String(i + 120).padStart(12, '0')}`, email: `permissoes-${operationalId}@example.invalid` }
})
const single = vi.fn()
const select = vi.fn(), eq = vi.fn(), from = vi.fn()
beforeEach(() => {
  vi.resetAllMocks()
  vi.unstubAllEnvs()
  for (const [k, v] of Object.entries({ NODE_ENV: 'development', VERCEL: '', VERCEL_ENV: '', LEBEBE_ENV: 'development', LEBEBE_EXPECTED_SUPABASE_REF: 'lwsahhiivxewvwlctppx',
    LEBEBE_PERFIS_EDITOR: 'true', NEXT_PUBLIC_SUPABASE_URL: 'https://lwsahhiivxewvwlctppx.supabase.co', LEBEBE_PERMISSOES_ESCOPO: '.env.permissoes-escopo.json' })) vi.stubEnv(k, v)
  vi.mocked(readFile).mockResolvedValue(JSON.stringify(scope()))
  from.mockReturnValue({ select }); select.mockReturnValue({ eq }); eq.mockReturnValue({ maybeSingle: single })
  single.mockResolvedValue({ data: { id, email }, error: null })
  vi.mocked(createServiceClient).mockReturnValue({ from } as never)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs() })
describe('D026 alvo reservado: ambiente real + manifesto servidor, mocks explícitos', () => {
  it.each([
    { NODE_ENV: 'production' }, { VERCEL_ENV: 'production' }, { VERCEL: '1', VERCEL_ENV: 'preview' }, { VERCEL_ENV: 'preview' },
    { LEBEBE_ENV: 'production' }, { LEBEBE_EXPECTED_SUPABASE_REF: 'outro' }, { LEBEBE_PERFIS_EDITOR: 'false' },
    { NEXT_PUBLIC_SUPABASE_URL: 'https://phsoawbdvhurroryfnok.supabase.co' }, { NEXT_PUBLIC_SUPABASE_URL: 'http://lwsahhiivxewvwlctppx.supabase.co' },
    { NEXT_PUBLIC_SUPABASE_URL: 'https://lwsahhiivxewvwlctppx.supabase.co.evil.invalid' }, { NEXT_PUBLIC_SUPABASE_URL: 'https://a:b@lwsahhiivxewvwlctppx.supabase.co' },
    { NEXT_PUBLIC_SUPABASE_URL: 'https://lwsahhiivxewvwlctppx.supabase.co:444' }, { NEXT_PUBLIC_SUPABASE_URL: 'inválida' },
  ])('ambiente fora do contrato %j fecha com404 sem arquivo/DB', async patch => {
    for (const [k, v] of Object.entries(patch)) vi.stubEnv(k, v)
    expect(ambienteAmpliacoesHabilitado()).toBe(false)
    const r = await exigirAlvoSinteticoAmpliacoes(id)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.response.status).toBe(404)
    expect(readFile).not.toHaveBeenCalled(); expect(createServiceClient).not.toHaveBeenCalled()
  })
  it('aceita apenas o ID público reservado e marcador DB, sem checar/ativar Auth ou perfil', async () => {
    expect((await exigirAlvoSinteticoAmpliacoes(id)).ok).toBe(true)
    expect(readFile).toHaveBeenCalledExactlyOnceWith('.env.permissoes-escopo.json', 'utf8')
    expect(from).toHaveBeenCalledExactlyOnceWith('usuarios_permitidos')
    expect(select).toHaveBeenCalledExactlyOnceWith('id,email')
    expect(eq).toHaveBeenCalledExactlyOnceWith('id', id)
    expect((await exigirAlvoSinteticoAmpliacoes(authId)).ok).toBe(false)
    expect(single).toHaveBeenCalledTimes(1)
  })
  it.each(['', 'sintetico', '../arquivo', '/etc/arquivo'])('não permite escolher arquivo pelo ambiente incorreto: %s', async config => {
    vi.stubEnv('LEBEBE_PERMISSOES_ESCOPO', config)
    const r = await exigirAlvoSinteticoAmpliacoes(id)
    if (!r.ok) expect(r.response.status).toBe(503)
    expect(readFile).not.toHaveBeenCalled(); expect(createServiceClient).not.toHaveBeenCalled()
  })
  it.each([null, {}, { project: 'outro' }, { version: 2 }, { expires: 0 }, { actors: [] }, { profile: 'inválido' }, { profileKey: 'operacional' },
    { actors: [{ operationalId: id, authId, email: 'operacional@fixture.invalid' }] },
    { actors: [{ operationalId: id, authId, email }, { operationalId: id, authId, email }] },
  ])('manifesto inválido %j falha fechado, sem DB', async patch => {
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(patch === null || Object.keys(patch).length === 0 ? patch : { ...scope(), ...patch }))
    const r = await exigirAlvoSinteticoAmpliacoes(id)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.response.status).toBe(503)
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it.each([{ data: null, error: null, status: 404 }, { data: { id, email: 'outro@fixture.invalid' }, error: null, status: 403 },
    { data: { id: authId, email }, error: null, status: 403 }, { data: null, error: { message: 'segredo-fixture' }, status: 503 },
  ])('alvo DB divergente/ausente/falha não libera RPC: %j', async ({ status, ...resultado }) => {
    single.mockResolvedValue(resultado)
    const r = await exigirAlvoSinteticoAmpliacoes(id)
    expect(r.ok).toBe(false)
    if (!r.ok) { expect(r.response.status).toBe(status); expect(JSON.stringify(await r.response.json())).not.toContain('segredo-fixture') }
  })
  it('falha/JSON quebrado no arquivo não abre acesso nem registra conteúdo', async () => {
    vi.mocked(readFile).mockResolvedValue('{segredo-fixture')
    const r = await exigirAlvoSinteticoAmpliacoes(id)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.response.status).toBe(503)
    expect(createServiceClient).not.toHaveBeenCalled()
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('segredo-fixture')
  })
  it.each(['fracao', 'mais_de_uma_hora', 'inteiro_inseguro', 'expirado_no_limite'])('expiração fora do contrato canônico nega antes do DB: %s', async caso => {
    const manifesto = scope()
    const agora = Date.now()
    vi.spyOn(Date, 'now').mockReturnValue(agora)
    manifesto.expires = caso === 'fracao' ? agora + 60_000.5 : caso === 'mais_de_uma_hora' ? agora + 3_600_001
      : caso === 'inteiro_inseguro' ? Number.MAX_SAFE_INTEGER + 1 : agora
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(manifesto))
    const r = await exigirAlvoSinteticoAmpliacoes(id)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.response.status).toBe(503)
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it.each(['teste_permissoes_fixture', 'teste_permissoes_', 'teste_permissoes_ABC', 'teste_permissoes_ab-cd'])('sufixo de profileKey inválido nega antes do DB: %s', async profileKey => {
    vi.mocked(readFile).mockResolvedValue(JSON.stringify({ ...scope(), profileKey }))
    const r = await exigirAlvoSinteticoAmpliacoes(id)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.response.status).toBe(503)
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it('cinco atores distintos são recusados mesmo com alvo reservado válido', async () => {
    const manifesto = scope()
    manifesto.actors.push(...atoresExtras(4))
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(manifesto))
    const r = await exigirAlvoSinteticoAmpliacoes(id)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.response.status).toBe(503)
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it('aceita exatamente quatro atores e uma hora usando um único snapshot do relógio', async () => {
    const manifesto = scope(), agora = Date.now()
    manifesto.actors.push(...atoresExtras(3)); manifesto.expires = agora + 3_600_000
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(manifesto))
    const relogio = vi.spyOn(Date, 'now').mockReturnValueOnce(agora).mockReturnValue(agora + 3_600_001)
    expect((await exigirAlvoSinteticoAmpliacoes(id)).ok).toBe(true)
    expect(relogio).toHaveBeenCalledTimes(1)
  })
  it('UI projeta só IDs públicos, sem Auth IDs/email/DB, pelo mesmo manifesto', async () => {
    expect(await listarAlvosAmpliacoesParaUI()).toEqual([id])
    expect(readFile).toHaveBeenCalledExactlyOnceWith('.env.permissoes-escopo.json', 'utf8')
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it.each([{ NODE_ENV: 'production' }, { VERCEL_ENV: 'production' }, { VERCEL: '1', VERCEL_ENV: 'preview' }, { LEBEBE_PERFIS_EDITOR: 'false' }])('UI fora de DEV local %j não lê manifesto', async patch => {
    for (const [k, v] of Object.entries(patch)) vi.stubEnv(k, v)
    expect(await listarAlvosAmpliacoesParaUI()).toEqual([])
    expect(readFile).not.toHaveBeenCalled(); expect(createServiceClient).not.toHaveBeenCalled()
  })
  it.each(['fracao', 'ttl', 'atores', 'chave', 'duplicado', 'arquivo', 'json', 'leitura'])('UI falha fechada usando o contrato canônico: %s', async caso => {
    const manifesto = scope()
    if (caso === 'fracao') manifesto.expires = Date.now() + 60_000.5
    if (caso === 'ttl') manifesto.expires = Date.now() + 3_700_000
    if (caso === 'atores') manifesto.actors.push(...atoresExtras(4))
    if (caso === 'chave') manifesto.profileKey = 'teste_permissoes_invalido'
    if (caso === 'duplicado') manifesto.actors.push(manifesto.actors[0])
    vi.mocked(readFile).mockResolvedValue(caso === 'json' ? '{segredo-fixture' : JSON.stringify(manifesto))
    if (caso === 'arquivo') vi.stubEnv('LEBEBE_PERMISSOES_ESCOPO', '../outro')
    if (caso === 'leitura') vi.mocked(readFile).mockRejectedValue(Error('segredo-fixture'))
    expect(await listarAlvosAmpliacoesParaUI()).toEqual([])
    expect(createServiceClient).not.toHaveBeenCalled()
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('segredo-fixture')
  })
})
