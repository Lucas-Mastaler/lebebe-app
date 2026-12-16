export function loginHomologacaoDisponivel(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.VERCEL_ENV === 'preview'
    && env.VERCEL_GIT_COMMIT_REF === 'codex/auditoria-geral-permissoes'
    && env.LEBEBE_LOGIN_HOMOLOGACAO === 'true'
    && env.NEXT_PUBLIC_SUPABASE_URL === 'https://lwsahhiivxewvwlctppx.supabase.co'
}
