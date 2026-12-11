import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { POST } from './route'
type Linha = Record<string, unknown>
const mocks = vi.hoisted(() => ({ auth: vi.fn(), modulo: vi.fn(), capacidade: vi.fn(), from: vi.fn() }))
vi.mock('@/lib/auth/api-auth', () => ({ requireAuthenticatedUser: mocks.auth }))
vi.mock('@/lib/auth/module-access', () => ({ requireModuleAccess: mocks.modulo }))
vi.mock('@/lib/auth/permissoes/migracao-servidor', () => ({ exigirCapacidade: mocks.capacidade }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: () => ({ from: mocks.from }) }))
const tabelas: Record<string, Linha[]> = {}
let erroTabela = ''
const consultas: { tabela: string; filtros: [string, unknown][]; inicio: number; fim: number }[] = []
function query(tabela: string) {
  const estado = { tabela, filtros: [] as [string, unknown][], inicio: 0, fim: 999 }
  consultas.push(estado)
  const q = {
    select() { return q }, order() { return q }, gte() { return q }, lte() { return q },
    range(inicio: number, fim: number) { estado.inicio = inicio; estado.fim = fim; return q },
    not(campo: string) { estado.filtros.push([campo + ':notNull', true]); return q },
    eq(campo: string, valor: unknown) { estado.filtros.push([campo, valor]); return q },
    then(resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) {
      const linhas = (tabelas[tabela] ?? []).filter(row => estado.filtros.every(([campo, valor]) => campo.endsWith(':notNull')
        ? row[campo.replace(':notNull', '')] !== null : row[campo] === valor))
      return Promise.resolve(tabela === erroTabela ? { data: null, count: null, error: { message: 'falha', code: 'XX001' } }
        : { data: linhas.slice(estado.inicio, Math.min(estado.fim + 1, estado.inicio + 1000)), count: linhas.length, error: null }).then(resolve, reject)
    },
  }
  return q
}
beforeEach(() => {
  vi.clearAllMocks(); consultas.length = 0; erroTabela = ''
  for (const chave of Object.keys(tabelas)) delete tabelas[chave]
  mocks.auth.mockResolvedValue({ ok: true }); mocks.modulo.mockResolvedValue({ ok: true }); mocks.capacidade.mockResolvedValue(null)
  mocks.from.mockImplementation(query)
})
const request = (filtros = {}) => new NextRequest('http://localhost/api/procurar-datas/performance', { method: 'POST', body: JSON.stringify(filtros) })
describe('Performance Datas — Frente 0', () => {
  it('reutiliza o mesmo recorte de busca e geocoding global: seis leituras anteriores viram três', async () => {
    tabelas.search_execution_audit = [
      { id: 1, motor: 'v2', status: 'success', total_duration_ms: 10000, cep: '123', created_at: '2026-12-09T12:00:00Z' },
      { id: 2, motor: 'v2', status: 'error', total_duration_ms: 70000, cep: null, created_at: '2026-12-09T12:00:00Z' },
    ]
    tabelas.geocoding_audit = [{ id: 1, provider: 'api', cache_hit: false, duration_ms: 10000, confidence: 1 },
      { id: 2, provider: 'cache', cache_hit: true, duration_ms: 1000, confidence: 1 }]
    const resposta = await POST(request())
    expect(resposta.status).toBe(200)
    const json = await resposta.json()
    expect(json.resumo[0]).toMatchObject({ total_buscas: 2, erros: 1, tempo_medio_ms: 40000 })
    expect(json.evolucao[0].total_buscas).toBe(2)
    expect(json.ceps).toEqual([{ cep: '123', total: 1, motor: 'v2' }])
    expect(json.total_economia_cache_sec).toBe(9)
    expect(consultas.map(c => c.tabela)).toEqual(['search_execution_audit', 'geocoding_audit', 'geo_cache'])
  })
  it('filtros de provider/cache não vazam para economia global; motor/status permanecem no recorte de busca', async () => {
    tabelas.geocoding_audit = [{ id: 1, provider: 'api', cache_hit: false, duration_ms: 10000, confidence: 1 },
      { id: 2, provider: 'cache', cache_hit: true, duration_ms: 1000, confidence: 1 }]
    const resposta = await POST(request({ provider: 'api', cache: 'miss', motor: 'v2', status: 'error' }))
    const json = await resposta.json()
    expect(json.provedores).toHaveLength(1)
    expect(json.total_economia_cache_sec).toBe(9)
    expect(consultas).toHaveLength(4)
    expect(consultas[0].filtros).toEqual([['motor', 'v2'], ['status', 'error']])
    expect(consultas[3].filtros).toEqual([['duration_ms:notNull', true]])
  })
  it('resume mais de 1000 registros em todos os blocos do mesmo recorte', async () => {
    tabelas.search_execution_audit = Array.from({ length: 1501 }, (_, id) => ({ id, motor: 'v2', status: 'success',
      total_duration_ms: 10000, cep: '123', created_at: '2026-12-09T12:00:00Z' }))
    const json = await (await POST(request())).json()
    expect(json.resumo[0].total_buscas).toBe(1501)
    expect(json.evolucao[0].total_buscas).toBe(1501)
    expect(json.ceps[0].total).toBe(1501)
  })
  it('erro de página não retorna indicadores parciais', async () => {
    erroTabela = 'search_execution_audit'
    expect((await POST(request())).status).toBe(500)
  })
  it('capacidade negada impede qualquer leitura', async () => {
    mocks.capacidade.mockResolvedValue(NextResponse.json({}, { status: 403 }))
    expect((await POST(request())).status).toBe(403)
    expect(mocks.from).not.toHaveBeenCalled()
  })
})
