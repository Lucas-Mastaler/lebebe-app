import { beforeEach, expect, it, vi } from 'vitest'
import { carregarOSRecebidas } from './os-agenda'
import { marcarOSNaAgenda } from './agenda-chegada'
import { sincronizarAgendaRecebimento } from './sincronizar-agenda'

vi.mock('./os-agenda', () => ({ carregarOSRecebidas: vi.fn() }))
vi.mock('./agenda-chegada', () => ({ marcarOSNaAgenda: vi.fn() }))
beforeEach(() => vi.resetAllMocks())
function cliente(data: unknown, error: unknown = null) {
  const chain = { select: () => chain, eq: () => chain, maybeSingle: async () => ({ data, error }) }
  return { from: () => chain } as never
}
it.each(['aberto', 'cancelado'])('não chama Calendar para recebimento %s', async status => {
  await expect(sincronizarAgendaRecebimento(cliente({ status }), 'rec')).rejects.toMatchObject({ status: 409 })
  expect(carregarOSRecebidas).not.toHaveBeenCalled()
  expect(marcarOSNaAgenda).not.toHaveBeenCalled()
})
it('distingue erro de leitura e registro inexistente', async () => {
  await expect(sincronizarAgendaRecebimento(cliente(null), 'rec')).rejects.toMatchObject({ status: 404 })
  await expect(sincronizarAgendaRecebimento(cliente(null, {}), 'rec')).rejects.toMatchObject({ status: 500 })
})
it('consulta conferência persistida e propaga simulação somente após fechamento confirmado', async () => {
  vi.mocked(carregarOSRecebidas).mockResolvedValue(['4881'])
  vi.mocked(marcarOSNaAgenda).mockResolvedValue({ status: 'dry_run', simulacao: true, resultados: [] })
  const supabase = cliente({ status: 'fechado' })
  await sincronizarAgendaRecebimento(supabase, 'rec', { simulacao: true })
  expect(carregarOSRecebidas).toHaveBeenCalledWith(supabase, 'rec')
  expect(marcarOSNaAgenda).toHaveBeenCalledWith('rec', ['4881'], { simulacao: true })
})
