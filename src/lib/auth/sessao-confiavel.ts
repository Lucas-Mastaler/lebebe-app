import 'server-only'
import { isAuthError } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'

export type ResultadoSessaoConfiavel =
  | Readonly<{ ok: true; authUserId: string; email: string; sessionId: string }>
  | Readonly<{ ok: false; status: 401 | 503; motivo: 'sessao_invalida' | 'auth_indisponivel' }>

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const uuidValido = (value: unknown): value is string => typeof value === 'string' && UUID.test(value)
const expValida = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > Math.floor(Date.now() / 1000)
function negar(status: 401 | 503): ResultadoSessaoConfiavel {
  return Object.freeze({ ok: false, status, motivo: status === 401 ? 'sessao_invalida' : 'auth_indisponivel' })
}
function erroAuth(error: unknown): ResultadoSessaoConfiavel {
  return negar(isAuthError(error) && [400, 401, 403].includes(error.status ?? 0) ? 401 : 503)
}

async function carregarSessaoConfiavel(): Promise<ResultadoSessaoConfiavel> {
  try {
    const { auth } = await createClient()
    // getSession pode renovar internamente pelo SDK antes desta captura. Só o
    // access_token é transporte; session.user/metadata nunca dão identidade.
    const session = await auth.getSession()
    if (session.error) return erroAuth(session.error)
    const token = session.data.session?.access_token
    if (typeof token !== 'string' || !token.trim()) return negar(401)

    // Sem allowExpired/decode manual/fallback: o SDK verifica o mesmo JWT que
    // será consultado no Auth. Claims/JWKS sozinhos não demonstram logout atual.
    const verified = await auth.getClaims(token)
    if (verified.error) return erroAuth(verified.error)
    const claims = verified.data?.claims
    if (!claims || typeof claims !== 'object' || Array.isArray(claims)) return negar(503)
    if (!uuidValido(claims.sub) || !uuidValido(claims.session_id) || !expValida(claims.exp)) return negar(401)

    // Leitura fresca por último: sessão revogada pode conservar JWT assinado.
    const fresh = await auth.getUser(token)
    if (fresh.error) return erroAuth(fresh.error)
    const user = fresh.data.user
    if (!user) return negar(401)
    if (!uuidValido(user.id) || user.id.toLowerCase() !== claims.sub.toLowerCase()) return negar(503)
    if (typeof user.email !== 'string' || !user.email.trim()) return negar(401)
    if (!expValida(claims.exp)) return negar(401)

    // Email autenticado fresco; não exige email_confirmed_at nem cria direitos.
    return Object.freeze({ ok: true, authUserId: user.id.toLowerCase(), email: user.email.toLowerCase(), sessionId: claims.session_id.toLowerCase() })
  } catch {
    // Inclusive Error opaco de expiração no SDK instalado: não casar mensagens
    // cruas nem transformar indisponibilidade em sessão válida. Sem logs/token.
    return negar(503)
  }
}

/**
 * Adapter isolado, sem consumidor: criar UMA instância no início de cada pedido
 * HTTP e descartá-la no fim. Nunca guardar a fábrica retornada em escopo global.
 * Deduplica leituras concorrentes desse pedido, inclusive negações/503; não há
 * retry nem cache entre pedidos. Confirma o instante da leitura fresca, sem
 * atomicidade com logout posterior ou comandos futuros. Guards antigos intactos.
 */
export function criarLeitorSessaoConfiavelPorRequisicao() {
  let leitura: Promise<ResultadoSessaoConfiavel> | undefined
  return Object.freeze({ obter: () => leitura ??= carregarSessaoConfiavel() })
}
