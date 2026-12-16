export function register() {
  if (process.env.LEBEBE_ENV !== 'development') return
  const guarded = globalThis as typeof globalThis & { __lebebeDevTransportGuard?: boolean }
  if (process.env.NEXT_PUBLIC_SUPABASE_URL !== 'https://lwsahhiivxewvwlctppx.supabase.co') {
    throw new Error('DEV: destino Supabase recusado')
  }
  if (process.env.NEXT_RUNTIME === 'nodejs' && !guarded.__lebebeDevTransportGuard) {
    throw new Error('DEV: iniciar com npm run dev:safe ou build:safe')
  }
}
