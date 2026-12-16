import { confirmarTransportePreview, instalarFetchPreview, previewIsolado } from './lib/preview/transporte'

export async function register() {
  if (process.env.LEBEBE_ENV !== 'development') return
  if (process.env.NEXT_PUBLIC_SUPABASE_URL !== 'https://lwsahhiivxewvwlctppx.supabase.co') {
    throw new Error('DEV: destino Supabase recusado')
  }
  if (process.env.LEBEBE_PREVIEW_ISOLADO === 'true') {
    if (!previewIsolado()) throw new Error('Preview: configuração isolada inválida')
    instalarFetchPreview()
    if (process.env.NEXT_RUNTIME === 'nodejs') {
      const { instalarHttpPreview } = await import('./lib/preview/transporte-node')
      instalarHttpPreview()
    } else if (process.env.NEXT_RUNTIME !== 'edge') {
      throw new Error('Preview: runtime não suportado')
    }
    confirmarTransportePreview()
    return
  }
  const guarded = globalThis as typeof globalThis & { __lebebeDevTransportGuard?: boolean }
  if (process.env.NEXT_RUNTIME === 'nodejs' && !guarded.__lebebeDevTransportGuard) {
    throw new Error('DEV: iniciar com npm run dev:safe ou build:safe')
  }
}
