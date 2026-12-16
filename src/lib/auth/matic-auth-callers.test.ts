vi.mock('server-only', () => ({}))
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({ auth: vi.fn(), createSSR: vi.fn(), createService: vi.fn(), module: vi.fn(), fetch: vi.fn() }))
vi.mock('@/lib/auth/matic-auth', () => ({ validateMaticUser: mocks.auth }))
vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.createSSR }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.createService }))
vi.mock('@/lib/auth/module-access', () => ({ requireModuleAccess: mocks.module }))

const endpoints: { path: string; method: string; load: () => Promise<object> }[] = [
  { path: 'src/app/api/matic/importar-nfe/route.ts', method: 'POST', load: () => import('@/app/api/matic/importar-nfe/route') },
  { path: 'src/app/api/matic/importar-via-appscript/route.ts', method: 'POST', load: () => import('@/app/api/matic/importar-via-appscript/route') },
  { path: 'src/app/api/matic/sku/[codigo]/route.ts', method: 'PATCH', load: () => import('@/app/api/matic/sku/[codigo]/route') },
  { path: 'src/app/api/matic/sku/route.ts', method: 'GET', load: () => import('@/app/api/matic/sku/route') },
  { path: 'src/app/api/matic/sku/route.ts', method: 'POST', load: () => import('@/app/api/matic/sku/route') },
  { path: 'src/app/api/nfe/importar/route.ts', method: 'POST', load: () => import('@/app/api/nfe/importar/route') },
  { path: 'src/app/api/recebimento/[id]/agenda/route.ts', method: 'POST', load: () => import('@/app/api/recebimento/[id]/agenda/route') },
  { path: 'src/app/api/recebimento/[id]/cancelar/route.ts', method: 'POST', load: () => import('@/app/api/recebimento/[id]/cancelar/route') },
  { path: 'src/app/api/recebimento/[id]/check-inactivity/route.ts', method: 'POST', load: () => import('@/app/api/recebimento/[id]/check-inactivity/route') },
  { path: 'src/app/api/recebimento/[id]/finalizar/route.ts', method: 'POST', load: () => import('@/app/api/recebimento/[id]/finalizar/route') },
  { path: 'src/app/api/recebimento/[id]/item/[itemId]/route.ts', method: 'PATCH', load: () => import('@/app/api/recebimento/[id]/item/[itemId]/route') },
  { path: 'src/app/api/recebimento/[id]/os/[osNumero]/route.ts', method: 'PATCH', load: () => import('@/app/api/recebimento/[id]/os/[osNumero]/route') },
  { path: 'src/app/api/recebimento/[id]/pausas/[pausaId]/route.ts', method: 'PATCH', load: () => import('@/app/api/recebimento/[id]/pausas/[pausaId]/route') },
  { path: 'src/app/api/recebimento/[id]/recalcular/route.ts', method: 'POST', load: () => import('@/app/api/recebimento/[id]/recalcular/route') },
  { path: 'src/app/api/recebimento/[id]/route.ts', method: 'GET', load: () => import('@/app/api/recebimento/[id]/route') },
  { path: 'src/app/api/recebimento/[id]/timer/route.ts', method: 'PATCH', load: () => import('@/app/api/recebimento/[id]/timer/route') },
  { path: 'src/app/api/recebimento/categorias/historico/route.ts', method: 'GET', load: () => import('@/app/api/recebimento/categorias/historico/route') },
  { path: 'src/app/api/recebimento/categorias/route.ts', method: 'GET', load: () => import('@/app/api/recebimento/categorias/route') },
  { path: 'src/app/api/recebimento/categorias/route.ts', method: 'PUT', load: () => import('@/app/api/recebimento/categorias/route') },
  { path: 'src/app/api/recebimento/consultar-chave/route.ts', method: 'POST', load: () => import('@/app/api/recebimento/consultar-chave/route') },
  { path: 'src/app/api/recebimento/importar-xml/route.ts', method: 'POST', load: () => import('@/app/api/recebimento/importar-xml/route') },
  { path: 'src/app/api/recebimento/notas-vinculadas/route.ts', method: 'GET', load: () => import('@/app/api/recebimento/notas-vinculadas/route') },
  { path: 'src/app/api/recebimento/problemas-pendentes/resolver/route.ts', method: 'POST', load: () => import('@/app/api/recebimento/problemas-pendentes/resolver/route') },
  { path: 'src/app/api/recebimento/problemas-pendentes/route.ts', method: 'GET', load: () => import('@/app/api/recebimento/problemas-pendentes/route') },
  { path: 'src/app/api/recebimento/problemas-pendentes/route.ts', method: 'POST', load: () => import('@/app/api/recebimento/problemas-pendentes/route') },
  { path: 'src/app/api/recebimento/route.ts', method: 'GET', load: () => import('@/app/api/recebimento/route') },
  { path: 'src/app/api/recebimento/route.ts', method: 'POST', load: () => import('@/app/api/recebimento/route') },
  { path: 'src/lib/recebimento/conferencia-volumes.ts', method: 'conferirVolumes', load: () => import('@/lib/recebimento/conferencia-volumes') },
  { path: 'src/app/api/recebimento/[id]/item/[itemId]/conferir-todos/route.ts', method: 'POST', load: () => import('@/app/api/recebimento/[id]/item/[itemId]/conferir-todos/route') },
  { path: 'src/app/api/recebimento/[id]/item/[itemId]/volume/[volumeNumero]/route.ts', method: 'POST', load: () => import('@/app/api/recebimento/[id]/item/[itemId]/volume/[volumeNumero]/route') },
]
const message = 'Não foi possível confirmar o acesso. Tente novamente.'
const params = Promise.resolve({ id: 'fixture-id', itemId: 'fixture-item', volumeNumero: '1', codigo: 'fixture-sku', osNumero: '1234', pausaId: 'fixture-pausa' })
function request(method: string) {
  return new NextRequest('http://localhost/api/fixture?email=forjado@example.invalid', method === 'GET' ? {} : { method: method === 'conferirVolumes' ? 'POST' : method, body: JSON.stringify({ email: 'forjado@example.invalid', ativo: true, delta: 1 }) })
}
async function executar(endpoint: typeof endpoints[number]) {
  const handlerModule = await endpoint.load() as Record<string, (...args: unknown[]) => Promise<Response>>
  const result = await handlerModule[endpoint.method](request(endpoint.method), { params })
  return result
}
// A importação inicial do Gmail/googleapis não faz parte do tempo do guard.
// Carrega os módulos reais uma vez antes dos casos para não deixar um import
// lento continuar usando mocks já reiniciados por um caso seguinte.
beforeAll(async () => { for (const endpoint of endpoints) await endpoint.load() }, 60_000)
beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'log').mockImplementation(() => {})
  mocks.module.mockResolvedValue({ ok: true })
  mocks.createSSR.mockImplementation(() => { throw Error('consulta_comercial_indevida') })
  mocks.createService.mockImplementation(() => { throw Error('servico_comercial_indevido') })
  mocks.fetch.mockImplementation(() => { throw Error('provedor_real_proibido') })
  vi.stubGlobal('fetch', mocks.fetch)
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('AUT-002: 24 callers / 28 ramos e 2 wrappers HTTP reais com Auth/transporte fixtures', () => {
  for (const endpoint of endpoints) {
    it.each([
      { authorized: false },
      { authorized: false, status: 403, message: 'mensagem_que403_nao_deve_usar' },
      { authorized: false, status: 503, message },
    ])(endpoint.path + ':' + endpoint.method + ' preserva negação %j sem negócio/provedor', async auth => {
      mocks.auth.mockResolvedValue(auth)
      const response = await executar(endpoint)
      expect(response.status).toBe(auth.status ?? 403)
      const nfe = endpoint.path === 'src/app/api/nfe/importar/route.ts'
      const proxy = endpoint.path.includes('matic/importar-')
      const payload = { ...(nfe || proxy ? { ok: false } : {}), [nfe ? 'erro' : 'error']: auth.status === 503 ? message : 'Acesso negado' }
      expect(await response.json()).toEqual(payload)
      expect(mocks.auth).toHaveBeenCalledExactlyOnceWith()
      expect(mocks.createSSR).not.toHaveBeenCalled()
      expect(mocks.createService).not.toHaveBeenCalled()
      expect(mocks.fetch).not.toHaveBeenCalled()
    })
  }
  it('module guard anterior continua negando consultar-chave antes da atividade Matic', async () => {
    mocks.module.mockResolvedValue({ ok: false, response: Response.json({ error: 'Acesso negado' }, { status: 403 }) })
    const endpoint = endpoints.find(e => e.path.includes('/consultar-chave/'))!
    expect((await executar(endpoint)).status).toBe(403)
    expect(mocks.auth).not.toHaveBeenCalled()
  })
  it('true legado mantém validação de payload do proxy e JSON anterior', async () => {
    mocks.auth.mockResolvedValue({ authorized: true, email: 'fixture@example.invalid' })
    for (const endpoint of endpoints.filter(e => e.path.includes('matic/importar-'))) {
      const response = await executar(endpoint)
      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({ ok: false, error: 'inicio e fim são obrigatórios' })
    }
    expect(mocks.fetch).not.toHaveBeenCalled()
  })
  it('true legado mantém consulta service de categorias sem introduzir perfil/módulo', async () => {
    mocks.auth.mockResolvedValue({ authorized: true })
    const range = vi.fn().mockResolvedValue({ data: [], error: null })
    const order = vi.fn().mockReturnValue({ range })
    const select = vi.fn().mockReturnValue({ order })
    const from = vi.fn().mockReturnValue({ select })
    mocks.createService.mockReturnValue({ from })
    const endpoint = endpoints.find(e => e.path === 'src/app/api/recebimento/categorias/route.ts' && e.method === 'GET')!
    const response = await executar(endpoint)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({})
    expect(from).toHaveBeenCalledExactlyOnceWith('recebimento_categorias_decisoes')
    expect(mocks.module).not.toHaveBeenCalled()
  })
})
