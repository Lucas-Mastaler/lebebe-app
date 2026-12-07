import { describe, expect, it, vi } from 'vitest'
import { carregarOSRecebidas, selecionarOSRecebidas, type ConferenciaOS } from './os-agenda'

const nota = { nfe: { is_os: true, nfe_assistencias: ['4881', '0481', '4891', '4910', '4922', '12345', 'os-nf-4881'].map(os_oc_numero => ({ os_oc_numero })) } }
const completa = (os_numero: string, extra: Partial<ConferenciaOS> = {}): ConferenciaOS => ({
  os_numero, volumes_previstos: 1, volumes_recebidos: 1, divergencia_tipo: null, ...extra,
})

describe('OS elegíveis para agenda', () => {
  it('exige vínculo, quatro dígitos, conferência positiva e exata, sem divergência; deduplica', () => {
    expect(selecionarOSRecebidas([nota, nota], [
      completa('4881'), completa('4881'), completa('0481'), completa('9999'), completa('12345'), completa('os-nf-4881'),
      completa('4891', { volumes_recebidos: 2 }), completa('4910', { divergencia_tipo: 'faltou' }),
      completa('4922', { volumes_previstos: 0, volumes_recebidos: 0 }),
    ])).toEqual(['4881', '0481'])
  })
  it('exclui parcial, não conferida e nota normal, mesmo que contenha assistência', () => {
    expect(selecionarOSRecebidas([nota], [completa('4881', { volumes_recebidos: 0 })])).toEqual([])
    expect(selecionarOSRecebidas([nota], [])).toEqual([])
    expect(selecionarOSRecebidas([{ nfe: { ...nota.nfe, is_os: false } }], [completa('4881')])).toEqual([])
  })
  it('pagina as duas fontes e interrompe em erro sem selecionar dados parciais', async () => {
    const paginas = [
      { data: Array(500).fill(nota), error: null }, { data: [nota], error: null },
      { data: [completa('4881')], error: null },
    ]
    const range = vi.fn(async (inicio: number, fim: number) => {
      expect(fim - inicio).toBe(499)
      return paginas.shift()
    })
    const chain = { select: () => chain, eq: () => chain, order: () => chain, range }
    const supabase = { from: vi.fn(() => chain) }
    expect(await carregarOSRecebidas(supabase as never, 'rec')).toEqual(['4881'])
    expect(range.mock.calls).toEqual([[0, 499], [500, 999], [0, 499]])
    range.mockResolvedValueOnce({ data: null, error: { message: 'indisponível' } } as never)
    await expect(carregarOSRecebidas(supabase as never, 'rec')).rejects.toThrow('Falha ao consultar notas')
  })
})
