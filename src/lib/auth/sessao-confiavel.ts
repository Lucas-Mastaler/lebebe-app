import 'server-only'
import { createClient as criarClienteRpc, isAuthError } from '@supabase/supabase-js'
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

async function carregarSessaoConfiavel(aoVerificar: (token: string, exp: number, role: unknown) => void): Promise<ResultadoSessaoConfiavel> {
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

    aoVerificar(token, claims.exp, claims.role)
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
  let vigente: (() => boolean) | undefined
  let enviar: ((config: ConfigLab, comando: ComandoConferenciaLab) => Promise<ResultadoConferenciaLab>) | undefined
  const obter = () => leitura ??= carregarSessaoConfiavel((token, exp, role) => {
    // Fora do laboratório, obter() continua sem reter JWT para transporte.
    if (!configurarLab()) return
    vigente = () => role === 'authenticated' && expValida(exp)
    enviar = (config, comando) => enviarConferenciaLab(token, exp, config, comando)
  })
  return Object.freeze({
    obter,
    // Preparatório e sem consumidor. O wrapper LAB não está publicado. O
    // transporte SAMEJWT não substitui guards/RLS nem torna logout+RPC atômicos.
    async comConferenciaAutenticada<T>(comando: ComandoConferenciaLab, callback: (capacidade: CapacidadeConferenciaLab) => Promise<T>): Promise<ResultadoCallbackLab<T>> {
      const config = configurarLab()
      if (!config) return falhaLab('laboratorio_indisponivel')
      const copia = copiarComando(comando)
      if (!copia || typeof callback !== 'function') return falhaLab('comando_invalido')
      const identidade = await obter()
      if (!identidade.ok) return identidade
      if (!enviar || !vigente?.()) return negar(401) as FalhaSessao
      const envioVinculado = enviar
      let ativa = true
      let envio: Promise<ResultadoConferenciaLab> | undefined
      const capacidade = Object.freeze({ identidade, executar: () => {
        if (!ativa) return Promise.resolve(falhaLab('capacidade_encerrada'))
        return envio ??= envioVinculado(config, copia)
      } })
      let valor: T | undefined
      let callbackFalhou = false
      try { valor = await callback(capacidade) } catch { callbackFalhou = true } finally { ativa = false }
      // Mesmo um callback que esqueça await não deixa envio pendente depois da
      // resposta deste método. Isso não cancela nem desfaz um commit em curso.
      const resultado = envio ? await envio : undefined
      // Falha do callback depois de iniciar envio não desfaz o comando.
      if (callbackFalhou) return envio ? reconciliarLab(copia, 'callback') : falhaLab('callback_nao_confirmado')
      if (resultado && !resultado.ok) return resultado
      return Object.freeze({ ok: true, valor: valor as T })
    },
  })
}

type FalhaSessao = Extract<ResultadoSessaoConfiavel, { ok: false }>
type MotivoLab = 'laboratorio_indisponivel' | 'comando_invalido' | 'capacidade_encerrada' | 'callback_nao_confirmado'
type FalhaLab = Readonly<{ ok: false; motivo: MotivoLab }>
  | Readonly<{ ok: false; motivo: 'reconciliar'; comandoId: string; etapa: 'rpc' | 'callback' }>
export type ComandoConferenciaLab = Readonly<{
  comandoId: string; recebimentoId: string; itemId: string; volumeNumero: number; delta: -1 | 1
}>
export type ConferenciaLab = Readonly<{
  volumes: ReadonlyArray<Readonly<{ id: string; volume_numero: number; qtd_prevista: number; qtd_recebida: number }>>
  item_total_recebido: number; item_total_previsto: number; item_status: 'concluido' | 'parcial' | 'pendente'
}>
export type ResultadoConferenciaLab = Readonly<{ ok: true; resultado: ConferenciaLab }> | FalhaSessao | FalhaLab
export type CapacidadeConferenciaLab = Readonly<{
  identidade: Extract<ResultadoSessaoConfiavel, { ok: true }>
  executar: () => Promise<ResultadoConferenciaLab>
}>
type ResultadoCallbackLab<T> = Readonly<{ ok: true; valor: T }> | FalhaSessao | FalhaLab
type ConfigLab = Readonly<{ url: string; chavePublica: string }>
const falhaLab = (motivo: MotivoLab): FalhaLab => Object.freeze({ ok: false, motivo })
const reconciliarLab = (comando: ComandoConferenciaLab, etapa: 'rpc' | 'callback'): FalhaLab =>
  Object.freeze({ ok: false, motivo: 'reconciliar', comandoId: comando.comandoId, etapa })
const DEV_ORIGIN = 'https://lwsahhiivxewvwlctppx.supabase.co'
// Nome existente SOMENTE no protótipo f6b local, não uma RPC publicada.
const RPC_LAB = 'laboratorio_conferir_delta_com_recibo'

function configurarLab(): ConfigLab | null {
  if (process.env.NODE_ENV !== 'development' || process.env.VERCEL || process.env.VERCEL_ENV
    || process.env.LEBEBE_ENV !== 'development' || process.env.LEBEBE_EXPECTED_SUPABASE_REF !== 'lwsahhiivxewvwlctppx'
    || process.env.LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB !== 'true'
    || process.env.NEXT_PUBLIC_SUPABASE_URL !== DEV_ORIGIN) return null
  const chavePublica = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!chavePublicaValida(chavePublica)) return null
  return Object.freeze({ url: DEV_ORIGIN, chavePublica })
}

// Só classifica configuração pública; não verifica identidade por decode.
function chavePublicaValida(value: unknown): value is string {
  if (typeof value !== 'string') return false
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(value)) return true
  try {
    const partes = value.split('.')
    if (partes.length !== 3) return false
    const payload = JSON.parse(Buffer.from(partes[1], 'base64url').toString('utf8'))
    return payload.role === 'anon' && payload.ref === 'lwsahhiivxewvwlctppx'
  } catch { return false }
}

function copiarComando(value: ComandoConferenciaLab): ComandoConferenciaLab | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || Object.keys(value).sort().join(',') !== 'comandoId,delta,itemId,recebimentoId,volumeNumero'
    || !uuidValido(value.comandoId) || !uuidValido(value.recebimentoId) || !uuidValido(value.itemId)
    || !Number.isSafeInteger(value.volumeNumero) || value.volumeNumero < 1 || ![-1, 1].includes(value.delta)) return null
  return Object.freeze({ comandoId: value.comandoId, recebimentoId: value.recebimentoId,
    itemId: value.itemId, volumeNumero: value.volumeNumero, delta: value.delta })
}

const registro = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const chaves = (value: Record<string, unknown>, esperado: string[]) => Object.keys(value).sort().join(',') === [...esperado].sort().join(',')
function projetarConferencia(value: unknown): ConferenciaLab | null {
  if (!registro(value) || !chaves(value, ['volumes', 'item_total_recebido', 'item_total_previsto', 'item_status'])
    || !Array.isArray(value.volumes) || !Number.isSafeInteger(value.item_total_recebido) || !Number.isSafeInteger(value.item_total_previsto)
    || !['concluido', 'parcial', 'pendente'].includes(value.item_status as string)) return null
  const volumes: Array<ConferenciaLab['volumes'][number]> = []
  for (const volume of value.volumes) {
    if (!registro(volume) || !chaves(volume, ['id', 'volume_numero', 'qtd_prevista', 'qtd_recebida']) || !uuidValido(volume.id)
      || !Number.isSafeInteger(volume.volume_numero) || !Number.isSafeInteger(volume.qtd_prevista) || !Number.isSafeInteger(volume.qtd_recebida)) return null
    volumes.push(Object.freeze({ id: volume.id, volume_numero: volume.volume_numero as number,
      qtd_prevista: volume.qtd_prevista as number, qtd_recebida: volume.qtd_recebida as number }))
  }
  return Object.freeze({ volumes: Object.freeze(volumes), item_total_recebido: value.item_total_recebido as number,
    item_total_previsto: value.item_total_previsto as number, item_status: value.item_status as ConferenciaLab['item_status'] })
}

async function enviarConferenciaLab(token: string, exp: number, config: ConfigLab, comando: ComandoConferenciaLab): Promise<ResultadoConferenciaLab> {
  if (!configurarLab()) return falhaLab('laboratorio_indisponivel')
  if (!expValida(exp)) return negar(401) as FalhaSessao
  try {
    const transporte: typeof fetch = (input, init) => {
      const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url)
      const headers = new Headers(init?.headers)
      if (!configurarLab() || !expValida(exp) || url.origin !== config.url || url.pathname !== `/rest/v1/rpc/${RPC_LAB}`
        || url.search || url.username || url.password || init?.method !== 'POST'
        || headers.get('Authorization') !== `Bearer ${token}` || headers.get('apikey') !== config.chavePublica) {
        throw new Error('transporte_lab_nao_confirmado')
      }
      return fetch(input, { ...init, redirect: 'error' })
    }
    const client = criarClienteRpc(config.url, config.chavePublica, {
      accessToken: async () => token,
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
      global: { fetch: transporte },
    })
    const { data, error } = await client.rpc(RPC_LAB, { p_comando: comando.comandoId,
      p_recebimento: comando.recebimentoId, p_item: comando.itemId, p_volume: comando.volumeNumero, p_delta: comando.delta })
    if (error) return reconciliarLab(comando, 'rpc')
    const resultado = projetarConferencia(data)
    return resultado ? Object.freeze({ ok: true, resultado }) : reconciliarLab(comando, 'rpc')
  } catch {
    // Não projetar erros SQL/SDK, headers, URLs, JWT, hint/details/stack. Uma
    // resposta perdida pode já ter commitado: nenhuma repetição automática.
    return reconciliarLab(comando, 'rpc')
  }
}
