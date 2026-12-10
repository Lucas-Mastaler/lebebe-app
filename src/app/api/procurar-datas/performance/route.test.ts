import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { POST } from './route'

type Linha = Record<string, unknown>
type Filtro = { tipo: 'eq' | 'gte' | 'lte' | 'not'; campo: string; valor: unknown }
type Consulta = { tabela: string; campos: string; filtros: Filtro[]; inicio: number; fim: number }
const mocks = vi.hoisted(() => ({ auth: vi.fn(), modulo: vi.fn(), servico: vi.fn(), from: vi.fn() }))
vi.mock('@/lib/auth/api-auth', () => ({ requireAuthenticatedUser: mocks.auth }))
vi.mock('@/lib/auth/module-access', () => ({ requireModuleAccess: mocks.modulo }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.servico }))
const tabelas: Record<string, Linha[]> = {}
const consultas: Consulta[] = []
let limiteRest = 1000
let falha: (consulta: Consulta) => boolean = () => false
function query(tabela: string) {
  const estado: Consulta = { tabela, campos: '', filtros: [], inicio: 0, fim: 999 }
  let countExato = false
  const ordens: { campo: string; ascending: boolean }[] = []
  const q = {
    select(campos: string, opcoes?: { count?: string }) { estado.campos = campos; countExato = opcoes?.count === 'exact'; return q },
    order(campo: string, opcoes: { ascending: boolean }) { ordens.push({ campo, ascending: opcoes.ascending }); return q },
    gte(campo: string, valor: unknown) { estado.filtros.push({ tipo: 'gte', campo, valor }); return q },
    lte(campo: string, valor: unknown) { estado.filtros.push({ tipo: 'lte', campo, valor }); return q },
    eq(campo: string, valor: unknown) { estado.filtros.push({ tipo: 'eq', campo, valor }); return q },
    not(campo: string) { estado.filtros.push({ tipo: 'not', campo, valor: null }); return q },
    range(inicio: number, fim: number) { estado.inicio = inicio; estado.fim = fim; return q },
    then(resolve: (valor: unknown) => unknown, reject: (erro: unknown) => unknown) {
      const consulta = { ...estado, filtros: [...estado.filtros] }
      consultas.push(consulta)
      let linhas = (tabelas[tabela] ?? []).filter(row => estado.filtros.every(f => {
        if (f.tipo === 'not') return row[f.campo] !== null && row[f.campo] !== undefined
        if (f.tipo === 'eq') return row[f.campo] === f.valor
        if (f.tipo === 'gte') return String(row[f.campo]) >= String(f.valor)
        return String(row[f.campo]) <= String(f.valor)
      }))
      for (const ordem of [...ordens].reverse()) linhas = [...linhas].sort((a, b) => String(a[ordem.campo]).localeCompare(String(b[ordem.campo])) * (ordem.ascending ? 1 : -1))
      const count = linhas.length
      linhas = linhas.slice(estado.inicio, Math.min(estado.fim + 1, estado.inicio + limiteRest))
        .map(row => Object.fromEntries(estado.campos.split(',').map(c => c.trim()).map(c => [c, row[c]])))
      return Promise.resolve(falha(consulta) ? { data: null, count: null, error: { code: 'XX001', message: 'falha simulada' } }
        : { data: linhas, count: countExato ? count : null, error: null }).then(resolve, reject)
    },
  }
  return q
}
const request = (filtros = {}) => new NextRequest('http://localhost/api/procurar-datas/performance', {
  method: 'POST', body: JSON.stringify({ periodo: 'personalizado', dataInicio: '2026-12-01', dataFim: '2026-12-09', ...filtros }),
})
const instante = '2026-12-05T12:00:00Z'
function popular(total = 1) {
  tabelas.search_execution_audit = Array.from({ length: total }, (_, id) => ({ id: String(id).padStart(6, '0'), motor: 'v2', status: 'success', total_duration_ms: 10000, cep: '111', created_at: instante }))
  tabelas.geocoding_audit = Array.from({ length: total }, (_, id) => ({ id: String(id).padStart(6, '0'), provider: 'api', cache_hit: false, duration_ms: 10000, confidence: 1, created_at: instante }))
  tabelas.geo_cache = Array.from({ length: total }, (_, id) => ({ id: String(id).padStart(6, '0'), bairro: 'agua verde', cidade: 'Curitiba', uf: 'PR', provider: 'api', updated_at: instante }))
}
beforeEach(() => {
  vi.clearAllMocks(); consultas.length = 0; limiteRest = 1000; falha = () => false
  for (const chave of Object.keys(tabelas)) delete tabelas[chave]
  mocks.auth.mockResolvedValue({ ok: true }); mocks.modulo.mockResolvedValue({ ok: true })
  mocks.servico.mockReturnValue({ from: mocks.from }); mocks.from.mockImplementation(query)
})

describe('DES-005 — performance, auth e contratos legados', () => {
  it('preserva indicadores, faixas, evolução, CEPs/bairros e economia com três leituras globais', async () => {
    popular()
    tabelas.search_execution_audit.push({ id: '000001', motor: 'v2', status: 'error', total_duration_ms: 70000, cep: null, created_at: instante })
    tabelas.geocoding_audit.push({ id: '000001', provider: 'cache', cache_hit: true, duration_ms: 1000, confidence: 1, created_at: instante })
    const response = await POST(request())
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body).toEqual({
      resumo: [{ motor: 'v2', total_buscas: 2, tempo_medio_ms: 40000, tempo_tipico_ms: 70000, casos_mais_lentos_ms: 70000, erros: 1, buscas_ate_30s: 1, buscas_acima_60s: 1 }],
      faixas: [{ faixa: 'ate_15s', motor: 'v2', total: 1 }, { faixa: '15s_a_30s', motor: 'v2', total: 0 }, { faixa: '30s_a_60s', motor: 'v2', total: 0 }, { faixa: 'acima_60s', motor: 'v2', total: 1 }],
      evolucao: [{ data: '2026-12-05', motor: 'v2', total_buscas: 2, tempo_medio_ms: 40000, tempo_tipico_ms: 70000 }],
      provedores: [{ provider: 'api', cache_hit: false, chamadas: 1, tempo_medio_ms: 10000, tempo_tipico_ms: 10000, casos_mais_lentos_ms: 10000, confianca_media: 1 }, { provider: 'cache', cache_hit: true, chamadas: 1, tempo_medio_ms: 1000, tempo_tipico_ms: 1000, casos_mais_lentos_ms: 1000, confianca_media: 1 }],
      bairros: [{ bairro: 'Água Verde', total: 1, cidade: 'Curitiba', uf: 'PR', provider: 'api' }],
      ceps: [{ cep: '111', total: 1, motor: 'v2' }],
      pontos_atencao: { v2_acima_30s: 1, buscas_erro: [{ motor: 'v2', total: 1 }], cache_sem_bairro: 0, providers_lentos: [] }, total_economia_cache_sec: 9,
    })
    expect(consultas.map(c => c.tabela)).toEqual(['search_execution_audit', 'geocoding_audit', 'geo_cache'])
    expect(mocks.modulo).toHaveBeenCalledExactlyOnceWith('procurar_datas_performance')
    expect(mocks.auth).toHaveBeenCalledWith({ requireAllowedUser: true, requireActive: true })
  })
  it('provider/cache filtram provedores, mas economia continua global; motor/status só filtram buscas', async () => {
    popular()
    tabelas.geocoding_audit.push({ id: '000001', provider: 'cache', cache_hit: true, duration_ms: 1000, confidence: 1, created_at: instante })
    const body = await (await POST(request({ provider: 'api', cache: 'miss', motor: 'legado', status: 'error', cidade: 'Curitiba' }))).json()
    expect(body.resumo).toEqual([])
    expect(body.provedores).toHaveLength(1)
    expect(body.total_economia_cache_sec).toBe(9)
    expect(consultas).toHaveLength(4)
    expect(consultas[0].filtros.slice(-2)).toEqual([{ tipo: 'eq', campo: 'motor', valor: 'legado' }, { tipo: 'eq', campo: 'status', valor: 'error' }])
    expect(consultas[3].filtros.map(f => f.campo)).toEqual(['created_at', 'created_at', 'duration_ms'])
  })
  it('lê 1.501 linhas em cada uma das três bases, sem truncar nenhum bloco', async () => {
    popular(1501)
    const body = await (await POST(request())).json()
    expect(body.resumo[0].total_buscas).toBe(1501)
    expect(body.evolucao[0].total_buscas).toBe(1501)
    expect(body.ceps[0].total).toBe(1501)
    expect(body.provedores[0].chamadas).toBe(1501)
    expect(body.bairros[0].total).toBe(1501)
    expect(body.total_economia_cache_sec).toBe(0)
    expect(consultas).toHaveLength(6)
    expect(consultas.map(c => c.inicio)).toEqual([0, 1000, 0, 1000, 0, 1000])
  })
  it('respeita limite REST inferior a 1000, avançando pelas linhas realmente recebidas', async () => {
    popular(41); limiteRest = 37
    const body = await (await POST(request())).json()
    expect(body.resumo[0].total_buscas).toBe(41)
    expect(body.provedores[0].chamadas).toBe(41)
    expect(body.bairros[0].total).toBe(41)
    expect(consultas.map(c => c.inicio)).toEqual([0, 37, 0, 37, 0, 37])
  })
  it('mantém a janela assimétrica do geo_cache e exclui duration_ms nulo de geocoding', async () => {
    popular()
    tabelas.geo_cache[0].updated_at = '2027-01-01T12:00:00Z'
    tabelas.geocoding_audit[0].duration_ms = null
    const body = await (await POST(request())).json()
    expect(body.bairros[0].total).toBe(1)
    expect(body.provedores).toEqual([])
    expect(body.total_economia_cache_sec).toBeNull()
    expect(consultas[2].filtros).toEqual([{ tipo: 'gte', campo: 'updated_at', valor: '2026-12-01T03:00:00.000Z' }])
  })
  it.each(['search_execution_audit', 'geocoding_audit', 'geo_cache'])('falha em página posterior de %s não publica indicadores parciais', async tabela => {
    popular(1501); falha = c => c.tabela === tabela && c.inicio > 0
    expect((await POST(request())).status).toBe(500)
  })
  it('falha exclusiva da economia opcional mantém indicador null e os outros blocos', async () => {
    popular(); falha = c => c.tabela === 'geocoding_audit' && !c.filtros.some(f => f.tipo === 'eq')
    const response = await POST(request({ provider: 'api' }))
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.provedores).toHaveLength(1)
    expect(body.total_economia_cache_sec).toBeNull()
  })
  it.each([401, 403])('Auth %i impede qualquer leitura de indicador', async status => {
    mocks.auth.mockResolvedValue({ ok: false, response: NextResponse.json({ error: 'negado' }, { status }) })
    expect((await POST(request())).status).toBe(status)
    expect(mocks.modulo).not.toHaveBeenCalled()
    expect(mocks.servico).not.toHaveBeenCalled()
  })
  it('módulo negado impede serviço e consultas, preservando o guard legado', async () => {
    mocks.modulo.mockResolvedValue({ ok: false, response: NextResponse.json({ error: 'negado' }, { status: 403 }) })
    expect((await POST(request())).status).toBe(403)
    expect(mocks.servico).not.toHaveBeenCalled()
  })
})
