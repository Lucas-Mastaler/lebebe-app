import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from './route'
import { validateMaticUser } from '@/lib/auth/matic-auth'
import { createClient } from '@/lib/supabase/server'
import { exigirPermissaoRecebimento } from '@/lib/recebimento/permissoes-servidor'

vi.mock('@/lib/auth/matic-auth', () => ({ validateMaticUser: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/recebimento/permissoes-servidor', () => ({ exigirPermissaoRecebimento: vi.fn() }))

const id = '00000000-0000-4000-8000-000000000101'
const agora = '2026-12-10T15:00:00.000Z'
type Estado = { id: string; status: string; data_fim: string | null }
type Erro = { code: string; message: string }

// Fixture de transporte PostgREST, não ensaio SQL/Auth real. Avalia filtros
// sobre o estado atual na escrita: o preflight pode devolver snapshot anterior.
function banco(options: {
  leitura?: { data: { status: string } | null; error: Erro | null }
  antesDaEscrita?: (estado: Estado) => void
  erroEscrita?: Erro
  zeroLinhas?: boolean
} = {}) {
  const estado: Estado = { id, status: 'aberto', data_fim: null }
  const escritas: Array<{ payload: Record<string, unknown>; filtros: Array<[string, unknown]> }> = []
  const leitura = { select: vi.fn(), eq: vi.fn(), single: vi.fn() }
  leitura.select.mockReturnValue(leitura)
  leitura.eq.mockReturnValue(leitura)
  leitura.single.mockResolvedValue(options.leitura ?? { data: { status: estado.status }, error: null })
  const filtros: Array<[string, unknown]> = []
  let payload: Record<string, unknown> = {}
  const escrita = {
    update: vi.fn(), eq: vi.fn(), select: vi.fn(), maybeSingle: vi.fn(async () => {
      options.antesDaEscrita?.(estado)
      escritas.push({ payload, filtros })
      if (options.erroEscrita) return { data: null, error: options.erroEscrita }
      if (options.zeroLinhas || !filtros.every(([campo, valor]) => estado[campo as keyof Estado] === valor)) return { data: null, error: null }
      Object.assign(estado, payload)
      return { data: { id: estado.id }, error: null }
    }),
  }
  escrita.update.mockImplementation(p => { payload = p; return escrita })
  escrita.eq.mockImplementation((campo, valor) => { filtros.push([campo, valor]); return escrita })
  escrita.select.mockReturnValue(escrita)
  const from = vi.fn().mockReturnValueOnce(leitura).mockReturnValueOnce(escrita)
  vi.mocked(createClient).mockResolvedValue({ from } as never)
  return { estado, escritas, leitura, escrita, from }
}

const executar = () => POST(new Request('http://localhost/api/fixture', { method: 'POST' }) as never, { params: Promise.resolve({ id }) })

describe('Cancelar recebimento: CAS aberto preserva fechamento concorrente', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    vi.setSystemTime(new Date(agora))
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(validateMaticUser).mockResolvedValue({ authorized: true, email: 'fixture@example.invalid' })
    vi.mocked(exigirPermissaoRecebimento).mockResolvedValue(null)
  })
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

  it('sucesso mantém os dois campos DML e JSON anterior, confirmando uma linha', async () => {
    const db = banco()
    const res = await executar()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ message: 'Recebimento cancelado com sucesso' })
    expect(db.estado).toEqual({ id, status: 'cancelado', data_fim: agora })
    expect(db.escritas).toEqual([{ payload: { status: 'cancelado', data_fim: agora }, filtros: [['id', id], ['status', 'aberto']] }])
    expect(db.leitura.select).toHaveBeenCalledExactlyOnceWith('status')
    expect(db.leitura.eq).toHaveBeenCalledExactlyOnceWith('id', id)
    expect(db.escrita.select).toHaveBeenCalledExactlyOnceWith('id')
    expect(db.escrita.maybeSingle).toHaveBeenCalledTimes(1)
    expect(db.from.mock.calls).toEqual([['recebimentos'], ['recebimentos']])
    expect(exigirPermissaoRecebimento).toHaveBeenCalledExactlyOnceWith('recebimento.cancelar', '/recebimento/[id]')
  })
  it('fechamento entre SELECT e UPDATE não é sobrescrito nem anunciado como cancelado', async () => {
    const fechamento = '2026-12-10T14:59:59.000Z'
    const db = banco({ antesDaEscrita: estado => { estado.status = 'fechado'; estado.data_fim = fechamento } })
    const res = await executar()
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Recebimento não está aberto' })
    expect(db.estado).toEqual({ id, status: 'fechado', data_fim: fechamento })
    expect(db.escritas).toHaveLength(1)
    expect(db.escrita.maybeSingle).toHaveBeenCalledTimes(1)
    expect(console.log).not.toHaveBeenCalled()
  })
  it('zero linhas sem erro não declara sucesso e não tenta novamente', async () => {
    const db = banco({ zeroLinhas: true })
    const res = await executar()
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Recebimento não está aberto' })
    expect(db.estado).toEqual({ id, status: 'aberto', data_fim: null })
    expect(db.escritas).toHaveLength(1)
    expect(db.from).toHaveBeenCalledTimes(2)
    expect(console.log).not.toHaveBeenCalled()
  })
  it.each(['fechado', 'cancelado'])('preflight %s mantém400 antes da escrita', async status => {
    const db = banco({ leitura: { data: { status }, error: null } })
    const res = await executar()
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Recebimento não está aberto' })
    expect(db.escrita.update).not.toHaveBeenCalled()
  })
  it.each([null, { code: '42501', message: 'falha leitura fixture' }])('sem linha no preflight mantém404 inclusive erro legado (%j)', async error => {
    const db = banco({ leitura: { data: null, error } })
    const res = await executar()
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'Recebimento não encontrado' })
    expect(db.escrita.update).not.toHaveBeenCalled()
  })
  it('erro de escrita mantém500/mensagem anteriores sem repetir ou anunciar sucesso', async () => {
    const db = banco({ erroEscrita: { code: '42501', message: 'falha escrita fixture' } })
    const res = await executar()
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'falha escrita fixture' })
    expect(db.estado).toEqual({ id, status: 'aberto', data_fim: null })
    expect(db.escritas).toHaveLength(1)
    expect(console.log).not.toHaveBeenCalled()
  })
  it.each([
    { authorized: false },
    { authorized: false, status: 403, message: 'ignorar' },
    { authorized: false, status: 503, message: 'Indisponível fixture' },
  ] as const)('Auth negada mantém resposta anterior sem client/cap (%j)', async auth => {
    vi.mocked(validateMaticUser).mockResolvedValue(auth)
    const res = await executar()
    expect(res.status).toBe(auth.status ?? 403)
    expect(await res.json()).toEqual({ error: auth.status === 503 ? auth.message : 'Acesso negado' })
    expect(exigirPermissaoRecebimento).not.toHaveBeenCalled()
    expect(createClient).not.toHaveBeenCalled()
  })
  it.each([403, 503])('cap nega%d antes de criar client', async status => {
    vi.mocked(exigirPermissaoRecebimento).mockResolvedValue(Response.json({ error: 'Negativa fixture' }, { status }) as never)
    const res = await executar()
    expect(res.status).toBe(status)
    expect(await res.json()).toEqual({ error: 'Negativa fixture' })
    expect(createClient).not.toHaveBeenCalled()
  })
})
