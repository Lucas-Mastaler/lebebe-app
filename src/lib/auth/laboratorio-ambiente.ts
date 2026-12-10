// D-026: laboratórios somente no DEV ou Preview apontando explicitamente ao DEV.
// O ambiente não substitui a autenticação exigida por cada página.
export function laboratorioHabilitado(env = process.env) {
  if (env.VERCEL_ENV === 'production' || env.LEBEBE_ENV !== 'development'
    || env.LEBEBE_EXPECTED_SUPABASE_REF !== 'lwsahhiivxewvwlctppx') return false
  const local = !env.VERCEL && !env.VERCEL_ENV && env.NODE_ENV === 'development'
  const preview = env.VERCEL === '1' && env.VERCEL_ENV === 'preview'
  if (!local && !preview) return false
  try {
    const url = new URL(env.NEXT_PUBLIC_SUPABASE_URL ?? '')
    return url.protocol === 'https:' && url.hostname === 'lwsahhiivxewvwlctppx.supabase.co'
      && !url.username && !url.password && (!url.port || url.port === '443')
  } catch { return false }
}
