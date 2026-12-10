import { beforeEach, afterEach, it, expect, vi } from 'vitest'
const m = vi.hoisted(() => ({ matic: vi.fn(), legacy: vi.fn(), permission: vi.fn(), execute: vi.fn() }))
vi.mock('@/lib/auth/matic-auth', () => ({ validateMaticUser: m.matic }))
vi.mock('@/lib/supabase/server', () => ({ createClient: m.legacy }))
vi.mock('./permissoes-servidor', () => ({ exigirPermissaoRecebimento: m.permission }))
vi.mock('./controle-continuado', () => ({ executarControleContinuado: m.execute }))
import { PATCH as timer } from '@/app/api/recebimento/[id]/timer/route'
import { PATCH as pausa } from '@/app/api/recebimento/[id]/pausas/[pausaId]/route'
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const call = (tipo: 'timer' | 'pausa', body: unknown = tipo === 'timer' ? { timer_rodando: false } : { decisao: 'sim' }) => (tipo === 'timer' ? timer : pausa)(new Request('http://localhost:3104', { method: 'PATCH', body: JSON.stringify(body) }) as never, { params: Promise.resolve({ id: id(5), pausaId: id(6) }) })
beforeEach(() => {
  vi.resetAllMocks()
  for (const [key, value] of Object.entries({ NODE_ENV: 'development', VERCEL: '', VERCEL_ENV: '', LEBEBE_ENV: 'development', LEBEBE_EXPECTED_SUPABASE_REF: 'lwsahhiivxewvwlctppx', NEXT_PUBLIC_SUPABASE_URL: 'https://lwsahhiivxewvwlctppx.supabase.co', LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB: 'true' })) vi.stubEnv(key, value)
  m.matic.mockResolvedValue({ authorized: true, userId: id(1), email: 'fixture@example.invalid' })
  m.execute.mockResolvedValue({ data: { timer_rodando: false, timer_segundos_totais: 10 }, error: null })
  vi.spyOn(console, 'log').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks() })
it('timer piloto exige wrapper específico sem cliente ou guard legado', async () => {
  const result = await call('timer', { timer_rodando: false, recebimentoId: id(99), actor: 'FORGED' })
  expect(result.status).toBe(200); expect(m.execute).toHaveBeenCalledExactlyOnceWith({ tipo: 'timer', recebimentoId: id(5), rodando: false }); expect(m.legacy).not.toHaveBeenCalled(); expect(m.permission).not.toHaveBeenCalled()
})
it('pausa piloto mantém normalização e alvo da rota, não do body', async () => {
  m.execute.mockResolvedValue({ data: { id: id(6), recebimento_id: id(5), status: 'revisado' }, error: null })
  expect((await call('pausa', { decisao: 'sim', periodo_trabalhado_inicio: '2026-12-10T18:00:00Z', periodo_trabalhado_fim: null, actor: 'FORGED' })).status).toBe(200)
  expect(m.execute).toHaveBeenCalledExactlyOnceWith({ tipo: 'pausa', recebimentoId: id(5), pausaId: id(6), decisao: 'sim', inicio: '2026-12-10T18:00:00.000Z', fim: null }); expect(m.legacy).not.toHaveBeenCalled()
})
it.each(['timer', 'pausa'] as const)('negação do wrapper em %s não cai na RPC antiga', async tipo => {
  m.execute.mockResolvedValue({ response: Response.json({ error: 'Acesso negado' }, { status: 403 }) }); expect((await call(tipo)).status).toBe(403); expect(m.legacy).not.toHaveBeenCalled()
})
it.each(['timer', 'pausa'] as const)('resposta perdida em %s é 503 explícito, sem retry', async tipo => {
  m.execute.mockResolvedValue({ data: null, error: { code: 'PT503', message: 'controle_indisponivel' } }); const result = await call(tipo)
  expect(result.status).toBe(503); expect((await result.json()).error).toContain('Consulte o estado salvo'); expect(m.execute).toHaveBeenCalledTimes(1); expect(m.legacy).not.toHaveBeenCalled()
})
it.each(['timer', 'pausa'] as const)('resultado vazio em %s não confirma sucesso nem reexecuta', async tipo => {
  m.execute.mockResolvedValue({ data: null, error: null }); expect((await call(tipo)).status).toBe(503); expect(m.execute).toHaveBeenCalledTimes(1); expect(m.legacy).not.toHaveBeenCalled()
})
it.each(['timer', 'pausa'] as const)('Matic negado impede wrapper %s', async tipo => {
  m.matic.mockResolvedValue({ authorized: false }); expect((await call(tipo)).status).toBe(403); expect(m.execute).not.toHaveBeenCalled(); expect(m.legacy).not.toHaveBeenCalled()
})
