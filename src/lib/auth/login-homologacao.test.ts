import { describe, expect, it } from 'vitest'
import { loginHomologacaoDisponivel } from './login-homologacao'
const valido = { VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'codex/auditoria-geral-permissoes', LEBEBE_LOGIN_HOMOLOGACAO: 'true', NEXT_PUBLIC_SUPABASE_URL: 'https://lwsahhiivxewvwlctppx.supabase.co' }
describe('login de homologação', () => {
  it('restringe o formulário ao preview e banco previstos', () => {
    expect(loginHomologacaoDisponivel(valido)).toBe(true)
    for (const alteracao of [{ VERCEL_ENV: 'production' }, { VERCEL_GIT_COMMIT_REF: 'main' }, { LEBEBE_LOGIN_HOMOLOGACAO: 'false' }, { NEXT_PUBLIC_SUPABASE_URL: 'https://outro.supabase.co' }]) {
      expect(loginHomologacaoDisponivel({ ...valido, ...alteracao })).toBe(false)
    }
    expect(loginHomologacaoDisponivel({})).toBe(false)
  })
})
