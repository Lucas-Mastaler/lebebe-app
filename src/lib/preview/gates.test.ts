import { describe, expect, it, vi, afterEach } from 'vitest'
import { confirmarTransportePreview, instalarFetchPreview, previewProtegido } from './transporte'
import { fronteiraTemporalRecebimentoHabilitada } from '../recebimento/acesso-temporal'
const original = globalThis.fetch
const env = { NODE_ENV:'production', LEBEBE_PREVIEW_ISOLADO:'true', VERCEL:'1', VERCEL_ENV:'preview', VERCEL_GIT_COMMIT_REF:'codex/auditoria-geral-permissoes', LEBEBE_ENV:'development', LEBEBE_EXTERNAL_MODE:'blocked', LEBEBE_EXPECTED_SUPABASE_REF:'lwsahhiivxewvwlctppx', NEXT_PUBLIC_SUPABASE_URL:'https://lwsahhiivxewvwlctppx.supabase.co', LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB:'true' } as NodeJS.ProcessEnv
afterEach(() => { globalThis.fetch = original })
describe('gate Preview', () => {
 it('não ativa sem transporte instalado e comprovado', () => {
  expect(() => previewProtegido(env)).toThrow()
  expect(() => fronteiraTemporalRecebimentoHabilitada(env)).toThrow()
 })
 it('ativa após instalação e desativa se fetch for substituído ou ambiente divergente', () => {
  globalThis.fetch = vi.fn().mockResolvedValue(new Response())
  instalarFetchPreview(); confirmarTransportePreview()
  expect(previewProtegido(env)).toBe(true)
  expect(fronteiraTemporalRecebimentoHabilitada(env)).toBe(true)
  expect(previewProtegido({ ...env, VERCEL_ENV:'production' })).toBe(false)
  expect(previewProtegido({ ...env, VERCEL_GIT_COMMIT_REF:'outra' })).toBe(false)
  const protegido = globalThis.fetch
  const nextFetch = vi.fn() as typeof fetch & { __nextPatched?: boolean; _nextOriginalFetch?: typeof fetch }
  nextFetch.__nextPatched = true
  nextFetch._nextOriginalFetch = protegido
  globalThis.fetch = nextFetch
  expect(previewProtegido(env)).toBe(true)
  const nextFetch2 = vi.fn() as typeof fetch & { __nextPatched?: boolean; _nextOriginalFetch?: typeof fetch }
  nextFetch2.__nextPatched = true
  nextFetch2._nextOriginalFetch = nextFetch
  globalThis.fetch = nextFetch2
  expect(previewProtegido(env)).toBe(true)
  nextFetch._nextOriginalFetch = vi.fn()
  expect(() => previewProtegido(env)).toThrow()
  globalThis.fetch = vi.fn()
  expect(() => previewProtegido(env)).toThrow()
 })
})
