import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { GET as listar } from './route'
import { GET as detalhar } from './[id]/route'

const mocks = vi.hoisted(() => ({ auth: vi.fn(), capacidade: vi.fn(), client: vi.fn() }))
vi.mock('@/lib/auth/matic-auth', () => ({ validateMaticUser: mocks.auth }))
vi.mock('@/lib/recebimento/permissoes-servidor', () => ({ exigirPermissaoRecebimento: mocks.capacidade }))
vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.client }))

type Linha = Record<string, unknown>
type Resultado = { data: unknown; count?: number; error?: { message: string } | null }
const recebimentoId = '123e4567-e89b-12d3-a456-426614174000'
const requisicao = (query = '') => new NextRequest(`https://example.invalid/api/recebimento${query}`)

function banco(filas: Record<string, Resultado[]>) {
  const consultas: { tabela: string; select: ReturnType<typeof vi.fn>; range: ReturnType<typeof vi.fn>; gte: ReturnType<typeof vi.fn>; lte: ReturnType<typeof vi.fn> }[] = []
  const from = vi.fn((tabela: string) => {
    const resultado = filas[tabela]?.shift()
    if (!resultado) throw new Error(`Consulta sem fixture: ${tabela}`)
    const q = {
      select: vi.fn(() => q), eq: vi.fn(() => q), in: vi.fn(() => q),
      order: vi.fn(() => q), range: vi.fn(() => q), limit: vi.fn(() => q),
      gte: vi.fn(() => q), lte: vi.fn(() => q),
      single: vi.fn(async () => resultado),
      then: (resolve: (value: Resultado) => unknown, reject: (reason?: unknown) => unknown) => Promise.resolve(resultado).then(resolve, reject),
    }
    consultas.push({ tabela, select: q.select, range: q.range, gte: q.gte, lte: q.lte })
    return q
  })
  mocks.client.mockResolvedValue({ from })
  return { from, consultas }
}

function registro(id = recebimentoId) {
  return { id, status: 'fechado', recebimento_nfes: [] as Linha[], recebimento_itens: [] as Linha[], recebimento_os: [] as Linha[] }
}

function cenario(tipo: 'normal' | 'os' | 'avulso' | 'avulso-legado' | 'fallback' | 'misto' | 'os-obsoleto', divergencia: string | null) {
  const rec = registro()
  const nfNormal = { nfe_id: 'nf-normal', nfe: { numero_nf: '000123', is_os: false, peso_total: 10, volumes_total: 2, nfe_assistencias: [] } }
  const nfOs = { nfe_id: 'nf-os', nfe: { numero_nf: '000456', is_os: true, peso_total: 3, volumes_total: 1, nfe_assistencias: tipo === 'fallback' ? [] : [{ id: 'ass-os', os_oc_numero: '4789' }] } }
  const nfItens: Linha[] = []
  const skus: Linha[] = []
  if (tipo === 'normal' || tipo === 'misto') {
    rec.recebimento_nfes.push(nfNormal)
    rec.recebimento_itens.push({ id: 'item-normal', nfe_item_id: 'ni-normal', volumes_previstos_total: 2, volumes_recebidos_total: 1,
      volumes_por_item: 1, divergencia_tipo: divergencia, nfe_item: { codigo_produto: '99999', descricao: 'BERÇO', nfe: { is_os: false } }, recebimento_item_volumes: [] })
    nfItens.push({ id: 'ni-normal', nfe_id: 'nf-normal', nfe: { numero_nf: '000123' }, codigo_produto: '99999', descricao: 'BERÇO', quantidade: 2, volumes_por_item: 1 })
  }
  if (tipo === 'os' || tipo === 'fallback' || tipo === 'misto' || tipo === 'os-obsoleto') {
    rec.recebimento_nfes.push(nfOs)
    rec.recebimento_os.push({ os_numero: tipo === 'fallback' ? 'os-nf-000456' : '4789', volumes_previstos: 1, volumes_recebidos: 0,
      divergencia_tipo: tipo === 'os-obsoleto' ? null : divergencia })
    // Linhas antigas da NF OS não representam o item exibido: o tracking prevalece.
    rec.recebimento_itens.push({ id: 'item-os-antigo', nfe_item_id: 'ni-os', volumes_previstos_total: 99, volumes_recebidos_total: 99,
      volumes_por_item: 1, divergencia_tipo: 'avaria', nfe_item: { codigo_produto: '00011', descricao: 'ITEM ANTIGO OS', nfe: { is_os: true } }, recebimento_item_volumes: [] })
    nfItens.push({ id: 'ni-os', nfe_id: 'nf-os', nfe: { numero_nf: '000456' }, codigo_produto: '00011', descricao: 'ITEM ANTIGO OS', quantidade: 1, volumes_por_item: 1 })
  }
  if (tipo === 'avulso' || tipo === 'avulso-legado' || tipo === 'misto') {
    if (tipo !== 'misto') rec.recebimento_nfes.push(nfNormal)
    nfItens.push({ id: 'ni-avulso', nfe_id: 'nf-normal', nfe: { numero_nf: '000123' }, codigo_produto: '61714', descricao: 'VOLUME 01 OFF WHITE', quantidade: 3, volumes_por_item: 2 })
    skus.push({ codigo_produto: 'sku-berco', ref_inteira: '61714', ref_meia: null, descricao: 'BERÇO CADASTRADO', volumes_por_item: 2 })
    rec.recebimento_os.push({ os_numero: 'os-vol-ni-avulso', volumes_previstos: 3, volumes_recebidos: 1, divergencia_tipo: divergencia })
    if (tipo === 'avulso-legado') {
      // Caso legado documentado no GET detalhe: VOLUME foi gravado como produto
      // antes da exclusão desse recebimento_item duplicado na exibição.
      rec.recebimento_itens.push({ id: 'item-avulso-antigo', nfe_item_id: 'ni-avulso', volumes_previstos_total: 6, volumes_recebidos_total: 1,
        volumes_por_item: 2, divergencia_tipo: 'avaria', nfe_item: { codigo_produto: '61714', descricao: 'VOLUME 01 OFF WHITE', nfe: { is_os: false } }, recebimento_item_volumes: [] })
    }
  }
  return { rec, nfItens, skus }
}

function bancoComDetalhe(fixture: ReturnType<typeof cenario>) {
  const { rec, nfItens, skus } = fixture
  return banco({
    recebimentos: [{ data: [rec], count: 1, error: null }, { data: rec, error: null }],
    recebimento_nfes: [{ data: rec.recebimento_nfes }],
    recebimento_itens: [{ data: rec.recebimento_itens, error: null }],
    matic_sku: [{ data: skus }, { data: skus }],
    nfe_itens: [{ data: nfItens }, { data: nfItens }],
    recebimento_os: [{ data: rec.recebimento_os }],
    recebimento_pausas: [{ data: [] }],
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.auth.mockResolvedValue({ authorized: true, userId: 'matic-sintetico' })
  mocks.capacidade.mockResolvedValue(null)
  vi.spyOn(console, 'log').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

describe('DES001 — resumo de divergências na listagem de Recebimento', () => {
  it.each([0, 1, 20])('lista %i recebimentos em uma consulta sem buscar detalhes individuais', async quantidade => {
    const registros = Array.from({ length: quantidade }, (_, i) => registro(`recebimento-${i}`))
    const db = banco({ recebimentos: [{ data: registros, count: quantidade, error: null }] })
    const response = await listar(requisicao())
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.data).toHaveLength(quantidade)
    expect(body.data.every((rec: { tem_divergencias: boolean }) => rec.tem_divergencias === false)).toBe(true)
    expect(body.pagination).toEqual({ page: 1, limit: 20, total: quantidade, totalPages: quantidade ? 1 : 0 })
    expect(db.from).toHaveBeenCalledExactlyOnceWith('recebimentos')
    expect(db.consultas[0].range).toHaveBeenCalledWith(0, 19)
    const campos = db.consultas[0].select.mock.calls[0][0] as string
    expect(campos).toContain('recebimento_os')
    expect(campos.match(/divergencia_tipo/g)).toHaveLength(2)
    expect(mocks.capacidade).toHaveBeenCalledWith('recebimento.visualizar', '/recebimento')
  })

  it.each([
    ['normal', 'faltou', true], ['normal', null, false],
    ['os', 'avaria', true], ['os', null, false],
    ['avulso', 'faltou', true], ['avulso', null, false],
    ['fallback', 'avaria', true], ['misto', 'avaria', true], ['os-obsoleto', null, false], ['avulso-legado', null, false],
  ] as const)('preserva indicador da consulta de detalhe: %s / %s', async (tipo, divergencia, esperado) => {
    const fixture = cenario(tipo, divergencia)
    const db = bancoComDetalhe(fixture)
    const responseLista = await listar(requisicao())
    const lista = await responseLista.json()
    expect(responseLista.status).toBe(200)
    expect(db.from.mock.calls.map(([tabela]) => tabela)).toEqual(tipo === 'avulso-legado' ? ['recebimentos', 'matic_sku'] : ['recebimentos'])
    const responseDetalhe = await detalhar(requisicao(`/${recebimentoId}`), { params: Promise.resolve({ id: recebimentoId }) })
    const detalhe = await responseDetalhe.json()
    expect(responseDetalhe.status).toBe(200)
    const divergenciasExibidas = detalhe.itens.filter((item: { divergencia_tipo?: string | null }) => Boolean(item.divergencia_tipo))
    expect(divergenciasExibidas.length > 0).toBe(esperado)
    expect(lista.data[0].tem_divergencias).toBe(divergenciasExibidas.length > 0)
    if (tipo === 'normal') expect(lista.data[0]).toMatchObject({ total_previsto: 2, total_recebido: 1, total_itens: 1 })
    if (tipo === 'os' || tipo === 'os-obsoleto') expect(lista.data[0]).toMatchObject({ total_previsto: 1, total_recebido: 0, total_itens: 0, numeros_os: ['4789'] })
    if (tipo === 'avulso') expect(detalhe.itens[0]).toMatchObject({ os_numero: 'os-vol-ni-avulso', is_os: true, volumes_previstos_total: 3 })
  })

  it.each(['ref_meia', 'sem-sku'] as const)('classifica avulso legado sem confundir regex com vínculo SKU: %s', async modo => {
    const fixture = cenario('avulso-legado', null)
    fixture.skus = modo === 'sem-sku' ? [] : [{ ref_meia: '0061714', ref_inteira: null }]
    bancoComDetalhe(fixture)
    const lista = await (await listar(requisicao())).json()
    const detalhe = await (await detalhar(requisicao(`/${recebimentoId}`), { params: Promise.resolve({ id: recebimentoId }) })).json()
    expect(lista.data[0].tem_divergencias).toBe(modo === 'sem-sku')
    expect(lista.data[0].tem_divergencias).toBe(detalhe.itens.some((item: { divergencia_tipo?: string }) => Boolean(item.divergencia_tipo)))
  })

  it('não publica indicador não confirmado se a classificação SKU falhar', async () => {
    const { rec } = cenario('avulso-legado', null)
    banco({ recebimentos: [{ data: [rec], count: 1, error: null }], matic_sku: [{ data: null, error: { message: 'falha sintética' } }] })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const response = await listar(requisicao())
    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ error: 'Erro ao classificar divergências' })
  })

  it('preserva filtros e faixa da página sem mudar o indicador', async () => {
    const fixture = cenario('normal', 'avaria')
    const db = banco({ recebimentos: [{ data: [fixture.rec], count: 41, error: null }] })
    const response = await listar(requisicao('?page=2&limit=20&data_inicio=2026-12-01&data_fim=2026-12-09&numero_nf=0012'))
    const body = await response.json()
    expect(body.data[0].tem_divergencias).toBe(true)
    expect(body.pagination).toEqual({ page: 2, limit: 20, total: 41, totalPages: 3 })
    expect(db.consultas[0].range).toHaveBeenCalledWith(20, 39)
    expect(db.consultas[0].gte).toHaveBeenCalledWith('data_inicio', '2026-12-01')
    expect(db.consultas[0].lte).toHaveBeenCalledWith('data_inicio', '2026-12-09')
  })
})
