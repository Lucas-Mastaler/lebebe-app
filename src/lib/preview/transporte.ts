const DEV_URL = 'https://lwsahhiivxewvwlctppx.supabase.co'
const BRANCH = 'codex/auditoria-geral-permissoes'

export function previewIsolado(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === 'production' && env.LEBEBE_PREVIEW_ISOLADO === 'true'
    && env.VERCEL === '1' && env.VERCEL_ENV === 'preview'
    && env.VERCEL_GIT_COMMIT_REF === BRANCH
    && env.LEBEBE_ENV === 'development'
    && env.LEBEBE_EXTERNAL_MODE === 'blocked'
    && env.LEBEBE_EXPECTED_SUPABASE_REF === 'lwsahhiivxewvwlctppx'
    && env.NEXT_PUBLIC_SUPABASE_URL === DEV_URL
}

export function exigirDestinoDev(address: string | URL): void {
  let url: URL
  try { url = new URL(address) } catch { throw new Error('Preview: destino inválido') }
  if (url.protocol !== 'https:' || url.hostname !== 'lwsahhiivxewvwlctppx.supabase.co'
    || url.username || url.password || (url.port && url.port !== '443')) {
    throw new Error('Preview: transporte externo bloqueado')
  }
}

export function instalarFetchPreview(): void {
  const original = globalThis.fetch
  if (typeof original !== 'function') throw new Error('Preview: fetch indisponível')
  globalThis.fetch = function(input: RequestInfo | URL, init?: RequestInit) {
    exigirDestinoDev(typeof input === 'string' || input instanceof URL ? input : input.url)
    // Nunca seguir redirecionamento para outro destino sem validar.
    return original(input, { ...init, redirect: 'error' })
  }
}

// O marker contém a função instalada, não apenas uma variável de ambiente.
// Ele é definido só após a instalação para o runtime correspondente.
const estado = globalThis as typeof globalThis & { __lebebePreviewFetch?: typeof fetch }
export function confirmarTransportePreview(): void { estado.__lebebePreviewFetch = globalThis.fetch }
function fetchProtegido(): boolean {
  if (typeof estado.__lebebePreviewFetch !== 'function') return false
  let atual = globalThis.fetch as typeof fetch & { __nextPatched?: boolean; _nextOriginalFetch?: typeof fetch }
  const vistos = new Set<typeof fetch>()
  while (typeof atual === 'function' && !vistos.has(atual)) {
    if (atual === estado.__lebebePreviewFetch) return true
    vistos.add(atual)
    if (atual.__nextPatched !== true || typeof atual._nextOriginalFetch !== 'function') return false
    atual = atual._nextOriginalFetch as typeof atual
  }
  return false
}
export function previewProtegido(env: NodeJS.ProcessEnv = process.env): boolean {
  const alvo = env.VERCEL_ENV === 'preview' && env.VERCEL_GIT_COMMIT_REF === BRANCH
  if (!alvo) return false
  if (!previewIsolado(env) || !fetchProtegido()) {
    const atual = globalThis.fetch as typeof fetch & { __nextPatched?: boolean; _nextOriginalFetch?: typeof fetch }
    throw new Error(`Preview: transporte não confirmado (config=${previewIsolado(env)}, registrado=${typeof estado.__lebebePreviewFetch === 'function'}, next=${atual.__nextPatched === true}, encadeado=${atual._nextOriginalFetch === estado.__lebebePreviewFetch})`)
  }
  return true
}

