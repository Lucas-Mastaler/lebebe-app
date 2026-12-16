import { describe, expect, it, vi, afterEach } from 'vitest'
import { exigirDestinoDev, instalarFetchPreview, previewIsolado } from './transporte'
const env = { NODE_ENV:'production', LEBEBE_PREVIEW_ISOLADO:'true', VERCEL:'1', VERCEL_ENV:'preview', VERCEL_GIT_COMMIT_REF:'codex/auditoria-geral-permissoes', LEBEBE_ENV:'development', LEBEBE_EXTERNAL_MODE:'blocked', LEBEBE_EXPECTED_SUPABASE_REF:'lwsahhiivxewvwlctppx', NEXT_PUBLIC_SUPABASE_URL:'https://lwsahhiivxewvwlctppx.supabase.co' } as NodeJS.ProcessEnv
const originalFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = originalFetch })
describe('transporte de preview', () => {
 it('exige todos os limites, incluindo branch', () => {
  expect(previewIsolado(env)).toBe(true)
  for (const key of Object.keys(env)) expect(previewIsolado({ ...env, [key]: 'outro' })).toBe(false)
 })
 it('aceita somente origem DEV e bloqueia credenciais, subdomínios e porta', () => {
  expect(() => exigirDestinoDev('https://lwsahhiivxewvwlctppx.supabase.co/rest/v1/x')).not.toThrow()
  for (const url of ['http://lwsahhiivxewvwlctppx.supabase.co', 'https://lwsahhiivxewvwlctppx.supabase.co.evil.test', 'https://evil.test', 'https://u@lwsahhiivxewvwlctppx.supabase.co', 'https://lwsahhiivxewvwlctppx.supabase.co:444']) expect(() => exigirDestinoDev(url)).toThrow()
 })
 it('bloqueia fetch externo antes do transporte e impede redirect', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response('ok'))
  globalThis.fetch = fetchMock
  instalarFetchPreview()
  expect(() => fetch('https://evil.test')).toThrow()
  expect(fetchMock).not.toHaveBeenCalled()
  await fetch('https://lwsahhiivxewvwlctppx.supabase.co/auth/v1/user', { redirect: 'follow' })
  expect(fetchMock).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ redirect: 'error' }))
 })
})
