// O bloqueio não depende de credenciais ou de uma flag configurável.
export function integracoesExternasBloqueadasNoPreview(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.VERCEL_ENV === 'preview' && env.VERCEL_GIT_COMMIT_REF === 'codex/auditoria-geral-permissoes'
}
