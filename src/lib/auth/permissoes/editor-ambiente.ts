import { previewProtegido } from '@/lib/preview/transporte'
export function editorDevHabilitado(env = process.env) {
  return ((env.NODE_ENV === 'development' && !env.VERCEL) || previewProtegido(env)) && env.LEBEBE_ENV === 'development'
    && env.LEBEBE_EXPECTED_SUPABASE_REF === 'lwsahhiivxewvwlctppx' && env.LEBEBE_PERFIS_EDITOR === 'true'
}
export function demonstracaoHabilitada(host: string | null, env = process.env) {
  return editorDevHabilitado(env) && env.LEBEBE_PERFIS_DEMO === 'true'
    && ['127.0.0.1:3104', 'localhost:3104'].includes(host ?? '')
}
