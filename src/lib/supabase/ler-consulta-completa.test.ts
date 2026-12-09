import { describe, expect, it, vi } from 'vitest'
import { lerConsultaCompleta } from './ler-consulta-completa'

describe('leitura completa sem depender do limite REST', () => {
  it('continua pelo número recebido mesmo quando o servidor limita a 37 linhas', async () => {
    const todas = Array.from({ length: 1007 }, (_, id) => ({ id }))
    const consulta = vi.fn(async (inicio: number, fim: number) => ({
      data: todas.slice(inicio, Math.min(fim + 1, inicio + 37)), count: todas.length, error: null,
    }))
    expect(await lerConsultaCompleta(consulta, 'teste')).toEqual(todas)
    expect(consulta).toHaveBeenNthCalledWith(2, 37, 1036)
    expect(consulta).toHaveBeenCalledTimes(28)
  })
  it('não publica o primeiro lote se a próxima página falhar', async () => {
    const consulta = vi.fn().mockResolvedValueOnce({ data: [{ id: 1 }], count: 2, error: null })
      .mockResolvedValueOnce({ data: null, count: null, error: { code: 'XX001', message: 'interno' } })
    await expect(lerConsultaCompleta(consulta, 'cards')).rejects.toThrow('cards: XX001')
  })
  it('diferencia resultado vazio de página truncada/inválida', async () => {
    expect(await lerConsultaCompleta(async () => ({ data: [], count: 0, error: null }), 'vazio')).toEqual([])
    await expect(lerConsultaCompleta(async () => ({ data: [], count: 2, error: null }), 'truncado')).rejects.toThrow('pagina_incompleta')
    await expect(lerConsultaCompleta(async () => ({ data: [], count: null, error: null }), 'sem_count')).rejects.toThrow('pagina_invalida')
  })
})
