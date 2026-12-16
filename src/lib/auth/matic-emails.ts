export const MATIC_ALLOWED_EMAILS = [
  'posvenda@lebebe.com.br',
  'lucas@lebebe.com.br',
]

export function isMaticEmail(email: string | undefined | null): boolean {
  if (!email) return false
  return MATIC_ALLOWED_EMAILS.includes(email.toLowerCase()) || isMaticHomologacaoDev(email)
}

// D-030: autorização temporária de uma identidade própria, somente no servidor
// local/cliente DEV. O banco valida independentemente Auth, sessão e expiração.
// Estes valores públicos identificam o ensaio; nunca são credenciais.
export function isMaticHomologacaoDev(email: string, now = Date.now()): boolean {
  const alvo = process.env.NEXT_PUBLIC_MATIC_HOMOLOGACAO_EMAIL
  const ate = process.env.NEXT_PUBLIC_MATIC_HOMOLOGACAO_ATE
  const preview = process.env.NODE_ENV === 'production'
    && process.env.NEXT_PUBLIC_MATIC_PREVIEW_DEV === 'true'
  if ((process.env.NODE_ENV !== 'development' && !preview)
    || process.env.NEXT_PUBLIC_SUPABASE_URL !== 'https://lwsahhiivxewvwlctppx.supabase.co'
    || process.env.NEXT_PUBLIC_LEBEBE_ENV !== 'development'
    || process.env.VERCEL_ENV === 'production'
    || !alvo || !/^matic-homologacao-[a-f0-9-]{36}@example\.invalid$/.test(alvo)
    || !ate || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(ate)) return false
  const fim = Date.parse(ate)
  return Number.isFinite(fim) && now < fim && fim - now <= (preview ? 30 : 1) * 24 * 60 * 60 * 1000
    && email.toLowerCase() === alvo
}
