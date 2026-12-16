import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/preview/transporte', () => ({ previewProtegido: (env: NodeJS.ProcessEnv) => env.VERCEL_ENV === 'preview' && env.VERCEL_GIT_COMMIT_REF === 'codex/auditoria-geral-permissoes' && env.LEBEBE_PREVIEW_ISOLADO === 'true' }))
import { demonstracaoHabilitada } from './editor-ambiente'

describe('demonstração de perfis no Preview', () => {
  const env = { NODE_ENV: 'production', VERCEL: '1', VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'codex/auditoria-geral-permissoes', VERCEL_URL: 'preview.vercel.app', LEBEBE_PREVIEW_ISOLADO: 'true', LEBEBE_ENV: 'development', LEBEBE_EXPECTED_SUPABASE_REF: 'lwsahhiivxewvwlctppx', LEBEBE_PERFIS_EDITOR: 'true', LEBEBE_PERFIS_DEMO: 'true', LEBEBE_PERFIS_DEMO_PREVIEW: 'true' } as NodeJS.ProcessEnv
  it('exige deployment, branch e flags explícitos', () => {
    expect(demonstracaoHabilitada('preview.vercel.app', env)).toBe(true)
    expect(demonstracaoHabilitada('outro.vercel.app', env)).toBe(false)
    for (const key of ['VERCEL_ENV', 'VERCEL_GIT_COMMIT_REF', 'LEBEBE_PREVIEW_ISOLADO', 'LEBEBE_PERFIS_DEMO_PREVIEW', 'LEBEBE_PERFIS_DEMO', 'LEBEBE_PERFIS_EDITOR', 'LEBEBE_EXPECTED_SUPABASE_REF']) {
      expect(demonstracaoHabilitada('preview.vercel.app', { ...env, [key]: '' })).toBe(false)
    }
  })
})
