import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { isMaticEmail, isMaticHomologacaoDev, MATIC_ALLOWED_EMAILS } from './matic-emails'

const email = 'matic-homologacao-00000000-0000-4000-8000-000000000001@example.invalid'
const now = Date.parse('2026-12-10T23:00:00.000Z')
beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://lwsahhiivxewvwlctppx.supabase.co')
  vi.stubEnv('NEXT_PUBLIC_LEBEBE_ENV', 'development')
  vi.stubEnv('VERCEL_ENV', '')
  vi.stubEnv('NEXT_PUBLIC_MATIC_HOMOLOGACAO_EMAIL', email)
  vi.stubEnv('NEXT_PUBLIC_MATIC_HOMOLOGACAO_ATE', '2026-12-11T00:00:00.000Z')
})
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers() })
it('aceita somente o alvo explícito dentro da vigência DEV', () => {
  expect(isMaticHomologacaoDev(email, now)).toBe(true)
  expect(isMaticHomologacaoDev('outro@example.invalid', now)).toBe(false)
  expect(isMaticHomologacaoDev(email, Date.parse('2026-12-11T00:00:00.000Z'))).toBe(false)
  expect(isMaticHomologacaoDev(email, now - 25 * 3600000)).toBe(false)
})
it.each([
  ['NODE_ENV', 'production'], ['NODE_ENV', 'test'], ['VERCEL_ENV', 'production'],
  ['NEXT_PUBLIC_SUPABASE_URL', 'https://phsoawbdvhurroryfnok.supabase.co'],
  ['NEXT_PUBLIC_LEBEBE_ENV', 'production'], ['NEXT_PUBLIC_MATIC_HOMOLOGACAO_EMAIL', 'funcionario@example.invalid'],
  ['NEXT_PUBLIC_MATIC_HOMOLOGACAO_ATE', ''], ['NEXT_PUBLIC_MATIC_HOMOLOGACAO_ATE', '2026-99-99T00:00:00.000Z'],
])('nega configuração fora do contrato %s', (key, value) => {
  vi.stubEnv(key, value)
  expect(isMaticHomologacaoDev(email, now)).toBe(false)
})
it('mantém whitelist operacional e não a amplia por referência', () => {
  vi.useFakeTimers(); vi.setSystemTime(now)
  expect(isMaticEmail(email)).toBe(true)
  expect(MATIC_ALLOWED_EMAILS).not.toContain(email)
  expect(isMaticEmail(null)).toBe(false)
  vi.stubEnv('NODE_ENV', 'production')
  expect(isMaticEmail(email)).toBe(false)
  for (const value of MATIC_ALLOWED_EMAILS) expect(isMaticEmail(value.toUpperCase())).toBe(true)
})
it('admite Preview DEV somente com flag pública explícita e continua negando produção com banco PROD', () => {
  vi.stubEnv('NODE_ENV', 'production')
  vi.stubEnv('NEXT_PUBLIC_MATIC_PREVIEW_DEV', 'true')
  expect(isMaticHomologacaoDev(email, now)).toBe(true)
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://phsoawbdvhurroryfnok.supabase.co')
  expect(isMaticHomologacaoDev(email, now)).toBe(false)
})
