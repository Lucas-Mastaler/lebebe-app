import { afterEach, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
const mocks = vi.hoisted(() => ({ create: vi.fn(), cron: vi.fn() }))
vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.create }))
vi.mock('@/lib/auth/cron-19h-dev', () => ({ processarCron19hDev: mocks.cron }))
import { GET } from './route'
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks() })
it('recusa cron do Preview da branch antes de autenticação e de qualquer acesso ao banco', async () => {
 vi.stubEnv('VERCEL_ENV', 'preview'); vi.stubEnv('VERCEL_GIT_COMMIT_REF', 'codex/auditoria-geral-permissoes')
 vi.stubEnv('CRON_SECRET', 'fixture')
 const response = await GET(new NextRequest('https://preview.example/api/cron/auto-logout', { headers: { authorization: 'Bearer fixture' } }))
 expect(response.status).toBe(503)
 expect(mocks.cron).not.toHaveBeenCalled(); expect(mocks.create).not.toHaveBeenCalled()
})
