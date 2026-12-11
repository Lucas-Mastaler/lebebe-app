import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { GET } from './route'

const mocks = vi.hoisted(() => ({
  create: vi.fn(), from: vi.fn(), list: vi.fn(), update: vi.fn(), upsert: vi.fn(), insert: vi.fn(),
  users: [] as { id: string; email: string; role: string }[],
}))
vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.create }))
// O pacote publicado cobre o caminho legado; o piloto DEV tem suíte própria.
vi.mock('@/lib/auth/cron-19h-dev', () => ({ processarCron19hDev: vi.fn(async () => null) }))
const request = (authorization?: string) => new NextRequest('http://localhost/api/cron/auto-logout', {
  headers: authorization === undefined ? {} : { authorization },
})

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('CRON_SECRET', 'cron-secret-fixture')
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-fixture')
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  mocks.users = []
  mocks.from.mockImplementation((table: string) => {
    if (table === 'usuarios_permitidos') {
      const chain = { select: vi.fn(() => chain), eq: vi.fn(() => chain), neq: async () => ({ data: mocks.users, error: null }) }
      return chain
    }
    if (table === 'sessoes_logout_automatico') return { upsert: mocks.upsert }
    if (table === 'auditoria_acessos') return { insert: mocks.insert }
    throw new Error('Tabela inesperada no teste de cron')
  })
  mocks.list.mockResolvedValue({ data: { users: [{ id: 'auth-fixture', email: 'cron@example.invalid' }] }, error: null })
  mocks.update.mockResolvedValue({ error: null })
  mocks.upsert.mockResolvedValue({ error: null })
  mocks.insert.mockResolvedValue({ error: null })
  mocks.create.mockReturnValue({ from: mocks.from, auth: { admin: { listUsers: mocks.list, updateUserById: mocks.update } } })
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs() })

it.each([undefined, '', 'Bearer undefined', 'Bearer null', 'Bearer cron-secret-fixture'])('nega secret ausente mesmo com header %s antes de Supabase/Auth', async authorization => {
  delete process.env.CRON_SECRET
  const response = await GET(request(authorization))
  expect(response.status).toBe(401)
  expect(await response.json()).toEqual({ error: 'Unauthorized' })
  expect(mocks.create).not.toHaveBeenCalled()
  expect(mocks.from).not.toHaveBeenCalled()
  expect(mocks.list).not.toHaveBeenCalled()
  expect(mocks.update).not.toHaveBeenCalled()
})

it.each([undefined, '', 'Bearer ', 'Bearer incorreto', 'cron-secret-fixture'])('nega header ausente/divergente %s antes de Supabase/Auth', async authorization => {
  expect((await GET(request(authorization))).status).toBe(401)
  expect(mocks.create).not.toHaveBeenCalled()
  expect(mocks.list).not.toHaveBeenCalled()
  expect(mocks.update).not.toHaveBeenCalled()
})

it('nega secret configurado vazio mesmo com Bearer vazio', async () => {
  vi.stubEnv('CRON_SECRET', '')
  expect((await GET(request('Bearer '))).status).toBe(401)
  expect(mocks.create).not.toHaveBeenCalled()
})

it('mantém resposta legada sem usuários para secret configurado correto', async () => {
  const response = await GET(request('Bearer cron-secret-fixture'))
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ success: true, message: 'Nenhum usuário para desconectar', disconnected: 0, revocationConfirmed: false })
  expect(mocks.create).toHaveBeenCalledTimes(1)
  expect(mocks.list).not.toHaveBeenCalled()
})

it('mantém fluxo legado e ordem ban/unban, controle e auditoria para secret correto', async () => {
  mocks.users = [{ id: 'operational-fixture', email: 'cron@example.invalid', role: 'user' }]
  const response = await GET(request('Bearer cron-secret-fixture'))
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({ success: true, disconnected: 1, totalUsuarios: 1 })
  expect(mocks.list).toHaveBeenCalledTimes(1)
  expect(mocks.update.mock.calls).toEqual([['auth-fixture', { ban_duration: '1s' }], ['auth-fixture', { ban_duration: 'none' }]])
  expect(mocks.upsert).toHaveBeenCalledTimes(1)
  expect(mocks.insert).toHaveBeenCalledTimes(1)
  expect(mocks.update.mock.invocationCallOrder[1]).toBeLessThan(mocks.upsert.mock.invocationCallOrder[0])
  expect(mocks.upsert.mock.invocationCallOrder[0]).toBeLessThan(mocks.insert.mock.invocationCallOrder[0])
})
