import { afterEach, describe, expect, it, vi } from 'vitest'
import { PATCH } from './route'
import { validateMaticUser } from '@/lib/auth/matic-auth'
import { createServiceClient } from '@/lib/supabase/service'
vi.mock('@/lib/auth/matic-auth', () => ({ validateMaticUser: vi.fn() }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
const gates = vi.hoisted(() => ({ temporal: false, atomica: false }))
vi.mock('@/lib/recebimento/escritas-atomicas', () => ({ escritasAtomicasDevAtivas: () => gates.atomica, falhaEscritaAtomica: vi.fn() }))
vi.mock('@/lib/recebimento/acesso-temporal', () => ({ fronteiraTemporalRecebimentoHabilitada: () => gates.temporal }))
describe('homologação de item', () => {
  afterEach(() => vi.unstubAllEnvs())
  it('nega fallback legado antes do cliente privilegiado', async () => {
    const email = 'matic-homologacao-00000000-0000-4000-8000-000000000001@example.invalid'
    for (const [k,v] of Object.entries({ NODE_ENV: 'development', NEXT_PUBLIC_SUPABASE_URL: 'https://lwsahhiivxewvwlctppx.supabase.co', NEXT_PUBLIC_LEBEBE_ENV: 'development', NEXT_PUBLIC_MATIC_HOMOLOGACAO_EMAIL: email, NEXT_PUBLIC_MATIC_HOMOLOGACAO_ATE: new Date(Date.now()+3600000).toISOString() })) vi.stubEnv(k,v)
    vi.mocked(validateMaticUser).mockResolvedValue({ authorized: true, email })
    for (const [temporal, atomica] of [[false, false], [true, false], [false, true]]) {
    gates.temporal = temporal; gates.atomica = atomica
    const res = await PATCH(new Request('https://example.com',{method:'PATCH',body:'{}'}) as never, {params:Promise.resolve({id:'x',itemId:'y'})})
    expect(res.status).toBe(503)
    expect(createServiceClient).not.toHaveBeenCalled()
    }
  })
})
