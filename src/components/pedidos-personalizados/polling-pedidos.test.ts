import { afterEach, describe, expect, it, vi } from 'vitest'
import { iniciarPollingPedidos, reconciliarProdutoSgi } from './polling-pedidos'

describe('polling compartilhado de Pedidos', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
  const preparar = () => { vi.useFakeTimers(); vi.stubGlobal('window', globalThis) }

  it('executa um ciclo por 5s para lista e detalhe em vez de dois intervalos', async () => {
    preparar()
    const consultar = vi.fn(async () => undefined)
    const parar = iniciarPollingPedidos(consultar, vi.fn())
    await vi.advanceTimersByTimeAsync(60_000)
    expect(consultar).toHaveBeenCalledTimes(12)
    parar()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(consultar).toHaveBeenCalledTimes(12)
  })

  it('não sobrepõe ciclos com resposta maior que 5s e permite recuperar o próximo', async () => {
    preparar()
    let concluir!: () => void
    const consultar = vi.fn((signal: AbortSignal) => { expect(signal).toBeInstanceOf(AbortSignal); return new Promise<void>(resolve => { concluir = resolve }) })
    const parar = iniciarPollingPedidos(consultar, vi.fn())
    await vi.advanceTimersByTimeAsync(20_000)
    expect(consultar).toHaveBeenCalledTimes(1)
    concluir()
    await vi.advanceTimersByTimeAsync(5000)
    expect(consultar).toHaveBeenCalledTimes(2)
    parar()
    expect(consultar.mock.calls[0][0].aborted).toBe(true)
  })

  it('expõe falha e continua consultando; desmontagem ignora falha tardia', async () => {
    preparar()
    const falhar = vi.fn()
    const consultar = vi.fn(async () => { throw Error('consulta_indisponivel') })
    const parar = iniciarPollingPedidos(consultar, falhar)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(falhar).toHaveBeenCalledTimes(2)
    parar()
  })

  it('reconcilia apenas estado SGI e preserva dados e versão da edição', () => {
    const detalhe = { id: 'a', version: 7, cliente: 'EDIÇÃO LOCAL', produtoSgi: { status: 'PENDENTE' } }
    expect(reconciliarProdutoSgi(detalhe, { id: 'a', produtoSgi: { status: 'CONCLUIDO' } })).toEqual({ ...detalhe, produtoSgi: { status: 'CONCLUIDO' } })
    expect(reconciliarProdutoSgi(detalhe, { id: 'outro', produtoSgi: { status: 'OUTRO' } })).toBe(detalhe)
  })
})
