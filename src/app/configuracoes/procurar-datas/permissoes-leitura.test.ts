// Consulta e resolvedor reais; Auth, banco e Sheets exclusivamente em memória.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextResponse } from 'next/server'
import type { ContextoPermissoes } from '@/lib/auth/permissoes/resolvedor'
const mocks = vi.hoisted(() => ({ auth: vi.fn(), pagina: vi.fn(), contexto: vi.fn(), sheet: vi.fn(),
  configs: vi.fn(), snapshot: vi.fn(), normalizada: vi.fn(), client: vi.fn(), from: vi.fn() }))
vi.mock('@/lib/auth/module-access', () => ({ requireModuleAccess: mocks.auth, checkModuleAndWindowAccess: mocks.pagina }))
vi.mock('@/lib/auth/permissoes/servidor', () => ({ carregarContextoServidor: mocks.contexto }))
vi.mock('@/lib/procurar-datas/sheets-config', () => ({ lerConfiguracoesProcurarDatas: mocks.sheet }))
vi.mock('@/lib/procurar-datas/config-db', () => ({ buscarConfigsDb: mocks.configs, buscarUltimoSnapshot: mocks.snapshot }))
vi.mock('@/lib/procurar-datas/config-service', () => ({ buscarConfiguracoesProcurarDatas: mocks.normalizada }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.client }))
vi.mock('next/navigation', () => ({ redirect: (p: string) => { throw Error('redirect:' + p) } }))
vi.mock('./PageClient', () => ({ default: () => null }))
import Pagina from './page'
import { GET as principal } from '@/app/api/configuracoes/procurar-datas/route'
import { GET as snapshot } from '@/app/api/configuracoes/procurar-datas/snapshot/route'
import { GET as auditoria } from '@/app/api/configuracoes/procurar-datas/auditoria/route'
import { GET as normalizada } from '@/app/api/configuracoes/procurar-datas/config-normalizada/route'

const chave = 'configuracoes_procurar_datas.visualizar'
const auth = { ok: true, user: { id: 'auth-sintetico' }, email: 'teste@example.invalid', allowedUser: { id: 'usuario-sintetico', ativo: true, role: 'user' } }
const query = { select: vi.fn(), eq: vi.fn(), order: vi.fn(), limit: vi.fn(),
  then: (resolve: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(resolve) }
let contexto: ContextoPermissoes
const req = () => new Request('http://localhost/api/configuracoes/procurar-datas/auditoria?chave=km%20adicional%20max%20na%20rota&limite=999')
const casos = [{ nome: 'principal', executar: principal }, { nome: 'snapshot', executar: snapshot },
  { nome: 'auditoria', executar: () => auditoria(req()) }, { nome: 'normalizada', executar: normalizada }]
function semConsulta() {
  for (const mock of [mocks.client, mocks.from, mocks.sheet, mocks.configs, mocks.snapshot, mocks.normalizada]) expect(mock).not.toHaveBeenCalled()
}
beforeEach(() => {
  vi.resetAllMocks()
  for (const [k, v] of Object.entries({ NODE_ENV: 'development', LEBEBE_ENV: 'development', VERCEL: '',
    LEBEBE_EXPECTED_SUPABASE_REF: 'lwsahhiivxewvwlctppx', LEBEBE_PERMISSOES_INTEGRACAO: 'true' })) vi.stubEnv(k, v)
  contexto = { autenticado: true, leitura: 'ok', usuario: { ativo: true, superadmin: false }, perfil: { ativo: true, chave: 'configuravel' },
    registradas: [chave], perfilConcessoes: { [chave]: true }, excecoes: {}, modulos: {
      configuracoes_procurar_datas: { ativo: true, permitido: true, somenteSuperadmin: false, modo: 'aplicacao' } } }
  mocks.auth.mockResolvedValue(auth)
  mocks.pagina.mockResolvedValue({ ok: true, moduleAccess: auth, windowAccess: { ok: true } })
  mocks.contexto.mockImplementation(async () => contexto)
  mocks.sheet.mockResolvedValue({ ok: true, origem: 'planilha', lido_em: '2026-12-09T00:00:00Z', secoes: {
    geral: [{ chave: 'SINTETICA', tipo: 'text', valor: 'valor' }], rota: [], candidatos_precos: [], equipes: [], frete: [],
    provedores: [{ chave: 'SECRET SINTETICO', tipo: 'secret', valor: '***...demo' }], outros: [] } })
  mocks.configs.mockResolvedValue(new Map([['SINTETICA', { valor: 'valor', is_secret: false }],
    ['SECRET SINTETICO', { valor: 'nao_expor_fixture', is_secret: true }]]))
  mocks.snapshot.mockResolvedValue(null)
  mocks.normalizada.mockResolvedValue({ ok: true, origem: 'supabase', config: { sintetica: 1 } })
  for (const fn of [query.select, query.eq, query.order, query.limit]) fn.mockReturnValue(query)
  mocks.from.mockReturnValue(query)
  mocks.client.mockReturnValue({ from: mocks.from })
})
afterEach(() => vi.unstubAllEnvs())

describe.each(casos)('consulta ConfigDatas $nome', c => {
  it('preserva negação do módulo antes do resolvedor/dados', async () => {
    mocks.auth.mockResolvedValue({ ok: false, response: NextResponse.json({ legado: true }, { status: 403 }) })
    expect((await c.executar()).status).toBe(403)
    expect(mocks.contexto).not.toHaveBeenCalled(); semConsulta()
  })
  it('nega consulta funcional antes de Sheets, banco ou normalização', async () => {
    contexto.perfilConcessoes = { [chave]: false }
    expect((await c.executar()).status).toBe(403); semConsulta()
  })
  it('override false não recorre à concessão de perfil', async () => {
    contexto.excecoes = { [chave]: false }
    expect((await c.executar()).status).toBe(403); semConsulta()
  })
  it('falha de autorização retorna503 antes de dados', async () => {
    mocks.contexto.mockRejectedValue(Error('fixture'))
    expect((await c.executar()).status).toBe(503); semConsulta()
  })
  it('permite perfil configurável com a identidade já autenticada', async () => {
    expect((await c.executar()).status).toBe(200)
    expect(mocks.auth).toHaveBeenCalledExactlyOnceWith('configuracoes_procurar_datas')
    expect(mocks.contexto).toHaveBeenCalledExactlyOnceWith(auth)
  })
  it.each(['legado', 'comparacao'] as const)('modo%s não aplica deny da proposta', async modo => {
    contexto.modulos.configuracoes_procurar_datas!.modo = modo
    contexto.perfilConcessoes = {}
    expect((await c.executar()).status).toBe(200)
  })
  it('Production mantém o guard legado sem ler contexto novo', async () => {
    vi.stubEnv('NODE_ENV', 'production'); vi.stubEnv('VERCEL', '1')
    contexto.perfilConcessoes = {}
    expect((await c.executar()).status).toBe(200)
    expect(mocks.contexto).not.toHaveBeenCalled()
  })
})
describe('contratos de leitura preservados', () => {
  it('principal conserva comparação, valor ativo e omissão de secret do banco', async () => {
    const r = await principal(), body = await r.json()
    expect(r.headers.get('Cache-Control')).toBe('private, no-store')
    expect(body.secoes.geral[0]).toEqual({ chave: 'SINTETICA', tipo: 'text', valor: 'valor', status_comparacao: 'igual', valor_supabase: 'valor' })
    expect(body.secoes.provedores[0].valor_supabase).toBeNull()
    expect(JSON.stringify(body)).not.toContain('nao_expor_fixture')
    expect(body.comparacao).toEqual({ iguais: 1, diferentes: 0, ausentes_no_banco: 0, ausentes_na_planilha: 0, banco_vazio: false })
  })
  it('snapshot vazio e contrato positivo permanecem', async () => {
    expect(await (await snapshot()).json()).toEqual({ ok: true, banco_vazio: true, snapshot: null })
    const s = { id: 'sintetico', origem: 'planilha_importacao_manual', total_chaves: 2 }
    mocks.snapshot.mockResolvedValue(s)
    expect(await (await snapshot()).json()).toEqual({ ok: true, banco_vazio: false, snapshot: s })
  })
  it('auditoria mantém ação manual, filtro uppercase e limite200', async () => {
    expect(await (await auditoria(req())).json()).toEqual({ ok: true, total: 0, registros: [] })
    expect(mocks.from).toHaveBeenCalledExactlyOnceWith('procurar_datas_config_auditoria')
    expect(query.eq).toHaveBeenCalledWith('acao', 'EDITADO_MANUALMENTE')
    expect(query.eq).toHaveBeenCalledWith('chave', 'KM ADICIONAL MAX NA ROTA')
    expect(query.limit).toHaveBeenCalledExactlyOnceWith(200)
  })
  it('falha da planilha mantém502 sem retry', async () => {
    mocks.sheet.mockResolvedValue({ ok: false, erro: 'fixture' })
    expect((await principal()).status).toBe(502); expect(mocks.sheet).toHaveBeenCalledTimes(1)
  })
  it('normalização mantém retorno503 e origem de erro', async () => {
    mocks.normalizada.mockResolvedValue({ ok: false, erro: 'fixture', origemErro: 'supabase' })
    const r = await normalizada()
    expect(r.status).toBe(503); expect(await r.json()).toEqual({ ok: false, error: 'fixture', origemErro: 'supabase' })
  })
})
describe('wrapper ConfigDatas', () => {
  it.each(['/acesso-negado', '/fora-do-horario'])('preserva redirect legado%s', async redirectTo => {
    mocks.pagina.mockResolvedValue({ ok: false, redirectTo })
    await expect(Pagina()).rejects.toThrow('redirect:' + redirectTo)
    expect(mocks.contexto).not.toHaveBeenCalled(); semConsulta()
  })
  it('nega capacidade na página sem montar o cliente', async () => {
    contexto.perfilConcessoes = { [chave]: false }
    await expect(Pagina()).rejects.toThrow('redirect:/acesso-negado'); semConsulta()
  })
  it('preserva o cliente existente para consulta permitida', async () => {
    expect((await Pagina()).type).toBeTypeOf('function')
    expect(mocks.pagina).toHaveBeenCalledExactlyOnceWith('configuracoes_procurar_datas')
    expect(mocks.contexto).toHaveBeenCalledExactlyOnceWith(auth)
  })
})
