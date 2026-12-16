import { previewProtegido } from '@/lib/preview/transporte'
import type { SupabaseClient, User } from '@supabase/supabase-js'

const DEV_URL = 'https://lwsahhiivxewvwlctppx.supabase.co'
const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'
const uuid = new RegExp(`^${UUID}$`, 'i')
const detalhe = new RegExp(`^/recebimento/(${UUID})/?$`, 'i')

// Classificação de configuração pública, nunca autenticação por decode.
function chavePublicaValida(chave: string | undefined): chave is string {
  if (!chave) return false
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(chave)) return true
  try {
    const partes = chave.split('.')
    if (partes.length !== 3) return false
    const payload = JSON.parse(atob(partes[1].replaceAll('-', '+').replaceAll('_', '/')))
    return payload.role === 'anon' && payload.ref === 'lwsahhiivxewvwlctppx'
  } catch { return false }
}

export type DecisaoMiddlewareRecebimento = 'legado' | 'permitido' | 'negado' | 'fora_do_escopo' | 'indisponivel'

// Janela atual legítima evita o corte fixo das19h; fora dela somente GET da
// entidade comprovada pode avançar. Outra rota/comando recebe403 sem destruir
// uma sessão que ainda pode servir à conclusão. Nenhuma busca global de contexto.
export async function consultarContinuidadeMiddleware(
  method: string,
  pathname: string,
  usuario: Pick<User, 'id' | 'email'>,
  auth: Pick<SupabaseClient['auth'], 'getSession' | 'getClaims' | 'getUser'>,
): Promise<DecisaoMiddlewareRecebimento> {
  const env = process.env
  if ((!(env.NODE_ENV === 'development' && !env.VERCEL && !env.VERCEL_ENV) && !previewProtegido(env))
    || env.LEBEBE_ENV !== 'development' || env.LEBEBE_EXPECTED_SUPABASE_REF !== 'lwsahhiivxewvwlctppx'
    || env.NEXT_PUBLIC_SUPABASE_URL !== DEV_URL || env.LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB !== 'true') return 'legado'
  const match = detalhe.exec(pathname)
  const chave = env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!chavePublicaValida(chave) || !usuario.email || !uuid.test(usuario.id)) return 'indisponivel'
  try {
    const sessao = await auth.getSession()
    const token = sessao.data.session?.access_token
    if (sessao.error || !token) return 'negado'
    const verificacao = await auth.getClaims(token)
    const claims = verificacao.data?.claims
    const vigente = () => typeof claims?.exp === 'number' && Number.isFinite(claims.exp) && claims.exp > Math.floor(Date.now() / 1000)
    if (verificacao.error || !claims || claims.role !== 'authenticated'
      || typeof claims.sub !== 'string' || claims.sub.toLowerCase() !== usuario.id.toLowerCase()
      || typeof claims.session_id !== 'string' || !uuid.test(claims.session_id) || !vigente()) return 'negado'
    // Mesmo token no Auth fresco e nas duas RPCs. Claims assinadas sozinhas
    // não detectam logout, e session.user não é identidade confirmada.
    const fresco = await auth.getUser(token)
    if (fresco.error || !fresco.data.user || fresco.data.user.id.toLowerCase() !== usuario.id.toLowerCase()
      || fresco.data.user.email?.toLowerCase() !== usuario.email.toLowerCase() || !vigente()) return 'negado'
    async function consultar(rpc: string, body: Record<string, string>) {
      if (!vigente()) throw Error('sessao_expirada')
      const response = await fetch(`${DEV_URL}/rest/v1/rpc/${rpc}`, {
        method: 'POST', redirect: 'error', cache: 'no-store',
        headers: { Authorization: `Bearer ${token}`, apikey: chave as string, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!vigente()) return null
      if (!response.ok) return null
      const data: unknown = await response.json()
      return data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : null
    }
    const janela = await consultar('consultar_janela_recebimento', {})
    if (!janela || Object.keys(janela).join(',') !== 'permitido' || typeof janela.permitido !== 'boolean') return 'indisponivel'
    if (janela.permitido) return 'permitido'
    if (method !== 'GET' || !match) return 'fora_do_escopo'
    const recebimento = match[1].toLowerCase()
    const retomada = await consultar('consultar_retomada_recebimento', { p_recebimento: recebimento })
    if (!retomada || Object.keys(retomada).sort().join(',') !== 'permitido,recebimento_id'
      || retomada.recebimento_id !== recebimento || typeof retomada.permitido !== 'boolean') return 'indisponivel'
    return retomada.permitido ? 'permitido' : 'fora_do_escopo'
  } catch {
    // Nenhum token, SQL ou resposta bruta em logs. Falha fecha a requisição,
    // preservando a sessão para reconciliar sem perder trabalho em andamento.
    return 'indisponivel'
  }
}
