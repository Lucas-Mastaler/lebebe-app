import { describe, expect, it, vi } from 'vitest'
import { criarSolicitadorControle } from './solicitar-controle'

describe('confirmação de controle administrativo', () => {
  const resposta = (status: number, body = { ok: status === 200 }) => new Response(JSON.stringify(body), { status })
  it('repete resposta incerta com a mesma chave, sem criar nova intenção', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(resposta(503)).mockImplementation(async () => resposta(200))
    const uuid = vi.fn().mockReturnValueOnce('operacao-1').mockReturnValue('operacao-2')
    const solicitar = criarSolicitadorControle(fetcher, uuid)
    await expect(solicitar('sessao', 'bloquear-24h')).rejects.toThrow()
    await solicitar('sessao', 'bloquear-24h')
    expect(fetcher.mock.calls.map(c => c[1].headers)).toEqual([{ 'Idempotency-Key': 'operacao-1' }, { 'Idempotency-Key': 'operacao-1' }])
    await solicitar('sessao', 'bloquear-24h')
    expect(fetcher.mock.calls[2][1].headers).toEqual({ 'Idempotency-Key': 'operacao-2' })
  })
  it('falha de rede e JSON de sucesso não confirmado preservam a chave', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(Error('rede')).mockResolvedValueOnce(resposta(200, { ok: false })).mockImplementation(async () => resposta(200))
    const uuid = vi.fn(() => 'operacao')
    const solicitar = criarSolicitadorControle(fetcher, uuid)
    await expect(solicitar('s', 'parar')).rejects.toThrow('rede')
    await expect(solicitar('s', 'parar')).rejects.toThrow('confirmar')
    await solicitar('s', 'parar')
    expect(uuid).toHaveBeenCalledTimes(1)
  })
  it('negação definitiva encerra a operação anterior', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(resposta(403)).mockImplementation(async () => resposta(200))
    const uuid = vi.fn().mockReturnValueOnce('a').mockReturnValue('b')
    const solicitar = criarSolicitadorControle(fetcher, uuid)
    await expect(solicitar('s', 'parar')).rejects.toThrow()
    await solicitar('s', 'parar')
    expect(uuid).toHaveBeenCalledTimes(2)
  })
  it('duplo clique compartilha o mesmo envio em andamento', async () => {
    let concluir!: (r: Response) => void
    const fetcher = vi.fn(() => new Promise<Response>(r => { concluir = r }))
    const solicitar = criarSolicitadorControle(fetcher, () => 'operacao')
    const a = solicitar('s', 'parar'), b = solicitar('s', 'parar')
    expect(a).toBe(b)
    expect(fetcher).toHaveBeenCalledTimes(1)
    concluir(resposta(200));await Promise.all([a, b])
  })
})
