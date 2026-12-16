import { beforeEach, it, expect, vi } from 'vitest'
const m = vi.hoisted(() => ({ criar: vi.fn(), exigir: vi.fn(), controle: vi.fn(), executar: vi.fn() }))
vi.mock('@/lib/auth/sessao-confiavel', () => ({ criarLeitorSessaoConfiavelPorRequisicao: m.criar }))
vi.mock('./permissoes-servidor', () => ({ exigirPermissaoRecebimento: m.exigir }))
import { executarControleContinuado } from './controle-continuado'
const rec = '00000000-0000-4000-8000-000000000005'
beforeEach(() => {
  vi.resetAllMocks(); m.criar.mockReturnValue({ comControleRecebimentoAutenticado: m.controle }); m.exigir.mockResolvedValue(null)
  m.controle.mockImplementation(async (_comando, callback) => ({ ok: true, valor: await callback({ executar: m.executar }) })); m.executar.mockResolvedValue({ ok: true, dados: { timer_rodando: false } })
})
it.each(['timer', 'pausa'] as const)('guarda %s com entidade exata e o mesmo leitor antes de executar', async tipo => {
  const comando = tipo === 'timer' ? { tipo, recebimentoId: rec, rodando: false } as const : { tipo, recebimentoId: rec, pausaId: rec, decisao: 'sim', inicio: null, fim: null } as const
  expect(await executarControleContinuado(comando)).toEqual({ data: { timer_rodando: false }, error: null })
  expect(m.exigir).toHaveBeenCalledWith(tipo === 'timer' ? 'recebimento.timer_operar' : 'recebimento.tempo_revisar', '/recebimento/[id]', { tipo: tipo === 'timer' ? 'timer_sql' : 'pausa_sql', recebimentoId: rec }, m.criar.mock.results[0].value)
  expect(m.exigir.mock.invocationCallOrder[0]).toBeLessThan(m.controle.mock.invocationCallOrder[0])
})
it('negação do guard impede qualquer comando', async () => {
  m.exigir.mockResolvedValue(Response.json({}, { status: 403 })); const result = await executarControleContinuado({ tipo: 'timer', recebimentoId: rec, rodando: false })
  expect(result.response?.status).toBe(403); expect(m.controle).not.toHaveBeenCalled()
})
it.each([401, 403, 503])('sessão/SQL negado%d mantém resposta controlada sem fallback', async status => {
  m.controle.mockResolvedValue({ ok: false, status, codigo: status === 403 ? 'PT403' : 'PT503', mensagem: 'controle_indisponivel' })
  const result = await executarControleContinuado({ tipo: 'timer', recebimentoId: rec, rodando: false })
  if (status === 401) expect(result.response?.status).toBe(401)
  else expect(result.error?.code).toBe(status === 403 ? 'PT403' : 'PT503')
  expect(m.executar).not.toHaveBeenCalled()
})
