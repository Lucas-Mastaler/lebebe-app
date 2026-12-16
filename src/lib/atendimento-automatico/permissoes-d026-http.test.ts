// Handlers e resolvedor reais; identidade, snapshot e persistência só em memória.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { CATALOGO_PERMISSOES, obterPermissao, type ChavePermissao } from '@/lib/auth/permissoes-app'
import type { ContextoPermissoes } from '@/lib/auth/permissoes/resolvedor'

const mocks = vi.hoisted(() => ({ auth: vi.fn(), snapshot: vi.fn(), client: vi.fn(), rpc: vi.fn(),
  from: vi.fn(), upsert: vi.fn(), maybeSingle: vi.fn(), editar: vi.fn(), importar: vi.fn() }))
vi.mock('@/lib/auth/api-auth', () => ({ requireAuthenticatedUser: mocks.auth }))
vi.mock('@/lib/auth/module-access', () => ({ requireModuleAccess: mocks.auth }))
vi.mock('@/lib/auth/permissoes/servidor', () => ({ carregarContextoServidor: mocks.snapshot }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.client }))
vi.mock('@/lib/procurar-datas/config-db', () => ({ editarConfigDb: mocks.editar, executarImportacao: mocks.importar }))

import { POST as observacao } from '@/app/api/usuarios-info/route'
import { PATCH as editarConfig } from '@/app/api/configuracoes/procurar-datas/[chave]/route'
import { POST as importarConfig } from '@/app/api/configuracoes/procurar-datas/importar/route'
import { POST as bloquear } from '@/app/api/pos-venda/atendimento-automatico/[id]/bloquear-cliente/route'
import { POST as desbloquear } from '@/app/api/pos-venda/atendimento-automatico/[id]/desbloquear-cliente/route'
import { POST as bloquear24h } from '@/app/api/pos-venda/atendimento-automatico/[id]/bloquear-24h/route'
import { POST as parar } from '@/app/api/pos-venda/atendimento-automatico/[id]/parar/route'

const sessao = '00000000-0000-4000-8000-000000000001'
const ator = '00000000-0000-4000-8000-000000000002'
const operacao = '00000000-0000-4000-8000-000000000003'
const auth = { ok: true, user: { id: 'auth-sintetico' }, email: 'teste@example.invalid', allowedUser: { id: ator, ativo: true, role: 'user' } }
const request = (body?: unknown) => new NextRequest('http://localhost/api/sintetico', {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': operacao },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
})
const params = () => ({ params: Promise.resolve({ id: sessao }) })
const editar = (chave = 'KM ADICIONAL MAX NA ROTA', valor: unknown = '2,5') =>
  editarConfig(request({ valor }), { params: Promise.resolve({ chave }) })
const casos: { nome: string; chave: ChavePermissao; executar: () => Promise<Response> }[] = [
  { nome: 'observação', chave: 'chamados_finalizados.observacoes_editar', executar: () => observacao(request({ contactId: 'teste_permissoes:contato', observacao: 'Sintética' })) },
  { nome: 'editar configuração', chave: 'configuracoes_procurar_datas.editar', executar: () => editar() },
  { nome: 'importar configuração', chave: 'configuracoes_procurar_datas.importar', executar: () => importarConfig() },
  { nome: 'bloquear cliente', chave: 'pos_venda_atendimento_automatico.bloqueio_cliente', executar: () => bloquear(request(), params()) },
  { nome: 'desbloquear cliente', chave: 'pos_venda_atendimento_automatico.bloqueio_cliente', executar: () => desbloquear(request(), params()) },
  { nome: 'bloquear24h', chave: 'pos_venda_atendimento_automatico.bloqueio_temporario', executar: () => bloquear24h(request(), params()) },
  { nome: 'parar', chave: 'pos_venda_atendimento_automatico.parar', executar: () => parar(request(), params()) },
]
let snapshot: ContextoPermissoes & { versao: string }

function semEfeitos() {
  expect(mocks.client).not.toHaveBeenCalled()
  expect(mocks.editar).not.toHaveBeenCalled()
  expect(mocks.importar).not.toHaveBeenCalled()
  expect(mocks.rpc).not.toHaveBeenCalled()
  expect(mocks.upsert).not.toHaveBeenCalled()
}

beforeEach(() => {
  vi.resetAllMocks()
  for (const [key, value] of Object.entries({ NODE_ENV: 'development', LEBEBE_ENV: 'development',
    LEBEBE_EXPECTED_SUPABASE_REF: 'lwsahhiivxewvwlctppx', LEBEBE_PERMISSOES_INTEGRACAO: 'true', VERCEL: '' })) vi.stubEnv(key, value)
  snapshot = { autenticado: true, leitura: 'ok', usuario: { ativo: true, superadmin: false },
    perfil: { ativo: true, chave: 'perfil_configuravel_sintetico' }, registradas: CATALOGO_PERMISSOES.map(p => p.chave),
    perfilConcessoes: Object.fromEntries(CATALOGO_PERMISSOES.map(p => [p.chave, true])), excecoes: {},
    modulos: Object.fromEntries(['chamados_finalizados', 'configuracoes_procurar_datas', 'pos_venda_atendimento_automatico']
      .map(m => [m, { ativo: true, permitido: true, somenteSuperadmin: false, modo: 'aplicacao' }])), versao: 'a'.repeat(32) }
  mocks.auth.mockResolvedValue(auth)
  mocks.snapshot.mockImplementation(async () => snapshot)
  mocks.rpc.mockResolvedValue({ data: { ok: true, reutilizado: false }, error: null })
  mocks.upsert.mockResolvedValue({ error: null })
  mocks.maybeSingle.mockResolvedValue({ data: { valor_tipo: 'distance_m', is_secret: false, ativo: true }, error: null })
  mocks.from.mockReturnValue({ upsert: mocks.upsert, select: () => ({ eq: () => ({ maybeSingle: mocks.maybeSingle }) }) })
  mocks.client.mockReturnValue({ from: mocks.from, rpc: mocks.rpc })
  mocks.editar.mockResolvedValue({ ok: true, chave: 'KM ADICIONAL MAX NA ROTA', chave_upper: 'KM ADICIONAL MAX NA ROTA', valor_anterior: '2000', valor_novo: '2500', valor_tipo: 'distance_m' })
  mocks.importar.mockResolvedValue({ ok: true, snapshot_id: sessao, criados: 1, alterados: 2, inalterados: 3 })
})
afterEach(() => vi.unstubAllEnvs())

describe('D-026: sete operações, seis capacidades, sem concessão hardcoded por perfil', () => {
  it.each(casos)('$nome preserva Auth e não consulta capacidade/persistência se guard legado negar', async c => {
    mocks.auth.mockResolvedValue({ ok: false, response: NextResponse.json({ legado: true }, { status: 401 }) })
    const r = await c.executar()
    expect(r.status).toBe(401)
    expect(await r.json()).toEqual({ legado: true })
    expect(mocks.snapshot).not.toHaveBeenCalled()
    semEfeitos()
  })
  it.each(casos)('$nome nega ação sem capacidade antes de dados ou provedor', async c => {
    snapshot.perfilConcessoes = { ...snapshot.perfilConcessoes, [c.chave]: false }
    expect((await c.executar()).status).toBe(403)
    semEfeitos()
  })
  it.each(casos)('$nome respeita override false sobre concessão de perfil', async c => {
    snapshot.excecoes = { [c.chave]: false }
    expect((await c.executar()).status).toBe(403)
    semEfeitos()
  })
  it.each(casos)('$nome não remove dependência de consulta', async c => {
    const dependencia = obterPermissao(c.chave)!.entradas[0].dependencias[0]
    snapshot.perfilConcessoes = { ...snapshot.perfilConcessoes, [dependencia]: false }
    expect((await c.executar()).status).toBe(403)
    semEfeitos()
  })
  it.each(casos)('$nome retorna503 na falha de leitura, sem fallback permissivo', async c => {
    mocks.snapshot.mockRejectedValue(Error('falha_sintetica'))
    expect((await c.executar()).status).toBe(503)
    semEfeitos()
  })
  it.each(casos)('$nome permite perfil configurado, reutilizando a identidade do guard', async c => {
    expect((await c.executar()).status).toBe(200)
    expect(mocks.auth).toHaveBeenCalledTimes(1)
    expect(mocks.snapshot).toHaveBeenCalledWith(auth)
  })
  it.each(casos)('$nome mantém legado/comparação sem aplicar deny da proposta', async c => {
    snapshot.perfilConcessoes = {}
    for (const modo of ['legado', 'comparacao'] as const) {
      for (const modulo of Object.values(snapshot.modulos)) modulo!.modo = modo
      expect((await c.executar()).status).toBe(200)
    }
  })
  it.each(casos)('$nome em Production não lê o novo contexto nem aplica a matriz', async c => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('VERCEL', '1')
    snapshot.perfilConcessoes = {}
    expect((await c.executar()).status).toBe(200)
    expect(mocks.snapshot).not.toHaveBeenCalled()
  })
  it('preserva texto, limite de100 e upsert das observações sem mutações na negação', async () => {
    expect((await observacao(request({ contactId: 'teste_permissoes:contato', observacao: 'a'.repeat(101) }))).status).toBe(400)
    semEfeitos()
    const r = await observacao(request({ contactId: 'teste_permissoes:contato', observacao: '' }))
    expect(await r.json()).toEqual({ success: true })
    expect(mocks.from).toHaveBeenCalledExactlyOnceWith('usuarios_info')
    expect(mocks.upsert).toHaveBeenCalledExactlyOnceWith({ contact_id: 'teste_permissoes:contato', observacao: '' }, { onConflict: 'contact_id' })
  })
  it('edição preserva whitelist e normalização km→metros e ator do guard', async () => {
    expect((await editar('CHAVE_NAO_EDITAVEL')).status).toBe(403)
    semEfeitos()
    const r = await editar()
    expect(r.status).toBe(200)
    expect(mocks.editar).toHaveBeenCalledExactlyOnceWith('KM ADICIONAL MAX NA ROTA', '2500', auth.email)
  })
  it.each([[null, 404], [{ ativo: false, is_secret: false, valor_tipo: 'distance_m' }, 409],
    [{ ativo: true, is_secret: true, valor_tipo: 'secret' }, 403]] as const)('edição preserva proteção de registro %j', async (data, status) => {
    mocks.maybeSingle.mockResolvedValue({ data, error: null })
    expect((await editar()).status).toBe(status)
    expect(mocks.editar).not.toHaveBeenCalled()
  })
  it('edição inválida continua422 sem chamar persistência', async () => {
    expect((await editar(undefined, 'inválido')).status).toBe(422)
    expect(mocks.editar).not.toHaveBeenCalled()
  })
  it('importação conserva contrato, operador e erro502 sem retry', async () => {
    const r = await importarConfig()
    expect(await r.json()).toEqual({ ok: true, snapshot_id: sessao, criados: 1, alterados: 2, inalterados: 3 })
    expect(mocks.importar).toHaveBeenCalledExactlyOnceWith(auth.email)
    mocks.importar.mockResolvedValue({ ok: false, erro: 'falha_sintetica' })
    expect((await importarConfig()).status).toBe(502)
    expect(mocks.importar).toHaveBeenCalledTimes(2)
  })
  it.each([[bloquear, 'bloquear-cliente'], [desbloquear, 'desbloquear-cliente'], [bloquear24h, 'bloquear-24h'], [parar, 'parar']] as const)(
    'controle conserva uma RPC CON011 e chave de idempotência para %s/%s', async (handler, acao) => {
      expect((await handler(request(), params())).status).toBe(200)
      expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('controlar_atendimento_automatico', { p_sessao: sessao, p_executor: ator, p_acao: acao, p_operacao: operacao })
      expect(mocks.from).not.toHaveBeenCalled()
    })
})
