import { previewProtegido } from '@/lib/preview/transporte'
import type { PausaRevisavel } from '@/lib/recebimento/pausas-revisao'
import type { SnapshotFinalizacao } from '@/lib/recebimento/preparar-finalizacao-local'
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
  let enviarDelta: ((config: ConfigLab, comando: ComandoDeltaContinuidade, consulta: boolean) => Promise<ResultadoDeltaContinuidade>) | undefined
  let enviarCatalogo: ((config: ConfigLab, recebimentoId: string) => Promise<ResultadoCatalogoRecebimento>) | undefined
  let enviarContexto: ((config: ConfigLab, recebimentoId: string) => Promise<ResultadoContextoRecebimento>) | undefined
  let enviarRetomada: ((config: ConfigLab, recebimentoId: string) => Promise<ResultadoRetomadaRecebimento>) | undefined
  let enviarJanela: ((config: ConfigLab) => Promise<ResultadoJanelaRecebimento>) | undefined
  let enviarControle: ((config: ConfigLab, comando: ComandoControleRecebimento) => Promise<ResultadoControleRecebimento>) | undefined
  let enviarCancelamento: ((config: ConfigLab, comando: ComandoCancelamentoRecebimento) => Promise<ResultadoCancelamentoRecebimento>) | undefined
  let enviarFinalizacao: ((config: ConfigLab, comando: ComandoFinalizacaoRecebimento) => Promise<ResultadoFinalizacaoRecebimento>) | undefined
  let enviarAuxiliar: ((config: ConfigLab, comando: ComandoAuxiliarRecebimento) => Promise<ResultadoAuxiliarRecebimento>) | undefined
  const obter = () => leitura ??= carregarSessaoConfiavel((token, exp, role) => {
    // Fora do laboratório, obter() continua sem reter JWT para transporte.
    if (!configurarLab()) return
    vigente = () => role === 'authenticated' && expValida(exp)
    enviar = (config, comando) => enviarConferenciaLab(token, exp, config, comando)
    enviarDelta = (config, comando, consulta) => enviarDeltaContinuidade(token, exp, config, comando, consulta)
    enviarCatalogo = (config, recebimentoId) => consultarCatalogoRecebimento(token, exp, config, recebimentoId)
    enviarContexto = (config, recebimentoId) => consultarContextoRecebimento(token, exp, config, recebimentoId)
    enviarRetomada = (config, recebimentoId) => consultarRetomadaRecebimento(token, exp, config, recebimentoId)
    enviarJanela = config => consultarJanelaRecebimento(token, exp, config)
    enviarControle = (config, comando) => enviarControleRecebimento(token, exp, config, comando)
    enviarCancelamento = (config, comando) => enviarCancelamentoRecebimento(token, exp, config, comando)
    enviarFinalizacao = (config, comando) => enviarFinalizacaoRecebimento(token, exp, config, comando)
    enviarAuxiliar = (config, comando) => enviarAuxiliarRecebimento(token, exp, config, comando)
  })
  async function usarDelta<T>(comando: ComandoDeltaContinuidade, consulta: boolean, callback: (capacidade: CapacidadeDeltaContinuidade) => Promise<T>): Promise<ResultadoCallbackDelta<T>> {
    const config = configurarLab(), copia = copiarDeltaContinuidade(comando)
    if (!config) return falhaLab('laboratorio_indisponivel')
    if (!copia || typeof callback !== 'function') return falhaLab('comando_invalido')
    const identidade = await obter()
    if (!identidade.ok) return identidade
    if (!enviarDelta || !vigente?.()) return negar(401) as FalhaSessao
    const enviarVinculado = enviarDelta
    let ativa = true, envio: Promise<ResultadoDeltaContinuidade> | undefined
    const capacidade = Object.freeze({ identidade, executar: () => {
      if (!ativa) return Promise.resolve(falhaLab('capacidade_encerrada'))
      return envio ??= enviarVinculado(config, copia, consulta)
    } })
    let valor: T | undefined, falhou = false
    try { valor = await callback(capacidade) } catch { falhou = true } finally { ativa = false }
    const resultado = envio ? await envio : undefined
    if (falhou) return envio ? reconciliarDelta(copia) : falhaLab('callback_nao_confirmado')
    if (resultado && !resultado.ok) return resultado
    return Object.freeze({ ok: true, valor: valor as T })
  }
  return Object.freeze({
    obter,
    async comAuxiliarAutenticado<T>(comando: ComandoAuxiliarRecebimento, callback: (capacidade: CapacidadeAuxiliarRecebimento) => Promise<T>): Promise<ResultadoCallbackAuxiliar<T>> {
      const config = configurarLab(), copia = copiarAuxiliarRecebimento(comando)
      if (!config || !copia || typeof callback !== 'function') return falhaAuxiliar()
      const identidade = await obter()
      if (!identidade.ok) return identidade
      if (!enviarAuxiliar || !vigente?.()) return negar(401) as FalhaSessao
      const enviarVinculado = enviarAuxiliar
      let ativa = true, envio: Promise<ResultadoAuxiliarRecebimento> | undefined
      const capacidade = Object.freeze({ identidade, executar: () => {
        if (!ativa) return Promise.resolve(falhaAuxiliar())
        return envio ??= enviarVinculado(config, copia)
      } })
      let valor: T | undefined, falhou = false
      try { valor = await callback(capacidade) } catch { falhou = true } finally { ativa = false }
      const resultado = envio ? await envio : undefined
      if (falhou) return falhaAuxiliar()
      if (resultado && !resultado.ok) return resultado
      return Object.freeze({ ok: true, valor: valor as T })
    },
    async comCancelamentoAutenticado<T>(comando: ComandoCancelamentoRecebimento, callback: (capacidade: CapacidadeCancelamentoRecebimento) => Promise<T>): Promise<ResultadoCallbackCancelamento<T>> {
      const config = configurarLab(), copia = copiarCancelamentoRecebimento(comando)
      if (!config || !copia || typeof callback !== 'function') return falhaCancelamento()
      const identidade = await obter()
      if (!identidade.ok) return identidade
      if (!enviarCancelamento || !vigente?.()) return negar(401) as FalhaSessao
      const enviarVinculado = enviarCancelamento
      let ativa = true, envio: Promise<ResultadoCancelamentoRecebimento> | undefined
      const capacidade = Object.freeze({ identidade, executar: () => {
        if (!ativa) return Promise.resolve(falhaCancelamento())
        return envio ??= enviarVinculado(config, copia)
      } })
      let valor: T | undefined, falhou = false
      try { valor = await callback(capacidade) } catch { falhou = true } finally { ativa = false }
      const resultado = envio ? await envio : undefined
      if (falhou) return falhaCancelamento()
      if (resultado && !resultado.ok) return resultado
      return Object.freeze({ ok: true, valor: valor as T })
    },
    async comFinalizacaoAutenticada<T>(comando: ComandoFinalizacaoRecebimento, callback: (capacidade: CapacidadeFinalizacaoRecebimento) => Promise<T>): Promise<ResultadoCallbackFinalizacao<T>> {
      const config = configurarLab(), copia = copiarFinalizacaoRecebimento(comando)
      if (!config || !copia || typeof callback !== 'function') return falhaFinalizacao()
      const identidade = await obter()
      if (!identidade.ok) return identidade
      if (!enviarFinalizacao || !vigente?.()) return negar(401) as FalhaSessao
      const enviarVinculado = enviarFinalizacao
      let ativa = true, envio: Promise<ResultadoFinalizacaoRecebimento> | undefined
      const capacidade = Object.freeze({ identidade, executar: () => {
        if (!ativa) return Promise.resolve(falhaFinalizacao())
        return envio ??= enviarVinculado(config, copia)
      } })
      let valor: T | undefined, falhou = false
      try { valor = await callback(capacidade) } catch { falhou = true } finally { ativa = false }
      const resultado = envio ? await envio : undefined
      if (falhou) return falhaFinalizacao()
      if (resultado && !resultado.ok) return resultado
      return Object.freeze({ ok: true, valor: valor as T })
    },
    async comControleRecebimentoAutenticado<T>(comando: ComandoControleRecebimento, callback: (capacidade: CapacidadeControleRecebimento) => Promise<T>): Promise<ResultadoCallbackControle<T>> {
      const config = configurarLab(), copia = copiarControleRecebimento(comando)
      if (!config || !copia || typeof callback !== 'function') return falhaControle()
      const identidade = await obter()
      if (!identidade.ok) return identidade
      if (!enviarControle || !vigente?.()) return negar(401) as FalhaSessao
      const enviarVinculado = enviarControle
      let ativa = true, envio: Promise<ResultadoControleRecebimento> | undefined
      const capacidade = Object.freeze({ identidade, executar: () => {
        if (!ativa) return Promise.resolve(falhaControle())
        return envio ??= enviarVinculado(config, copia)
      } })
      let valor: T | undefined, falhou = false
      try { valor = await callback(capacidade) } catch { falhou = true } finally { ativa = false }
      const resultado = envio ? await envio : undefined
      // A resposta pode ter sido perdida após commit. Sem retry nem fallback.
      if (falhou) return falhaControle()
      if (resultado && !resultado.ok) return resultado
      return Object.freeze({ ok: true, valor: valor as T })
    },
    async comJanelaRecebimentoAutenticada<T>(callback: (capacidade: CapacidadeJanelaRecebimento) => Promise<T>): Promise<ResultadoCallbackJanela<T>> {
      const config = configurarLab()
      if (!config || typeof callback !== 'function') return falhaJanela()
      const identidade = await obter()
      if (!identidade.ok) return identidade
      if (!enviarJanela || !vigente?.()) return negar(401) as FalhaSessao
      const enviarVinculado = enviarJanela
      let ativa = true, envio: Promise<ResultadoJanelaRecebimento> | undefined
      const capacidade = Object.freeze({ identidade, executar: () => {
        if (!ativa) return Promise.resolve(falhaJanela())
        return envio ??= enviarVinculado(config)
      } })
      let valor: T | undefined, falhou = false
      try { valor = await callback(capacidade) } catch { falhou = true } finally { ativa = false }
      const resultado = envio ? await envio : undefined
      if (falhou) return falhaJanela()
      if (resultado && !resultado.ok) return resultado
      return Object.freeze({ ok: true, valor: valor as T })
    },
    async comCatalogoAutenticado<T>(recebimentoId: string, callback: (capacidade: CapacidadeCatalogoRecebimento) => Promise<T>): Promise<ResultadoCallbackCatalogo<T>> {
      const config = configurarLab()
      if (!config || !uuidValido(recebimentoId) || typeof callback !== 'function') return falhaCatalogo()
      const id = recebimentoId.toLowerCase()
      const identidade = await obter()
      if (!identidade.ok) return identidade
      if (!enviarCatalogo || !vigente?.()) return negar(401) as FalhaSessao
      const enviarVinculado = enviarCatalogo
      let ativa = true, envio: Promise<ResultadoCatalogoRecebimento> | undefined
      const capacidade = Object.freeze({ identidade, executar: () => {
        if (!ativa) return Promise.resolve(falhaCatalogo())
        return envio ??= enviarVinculado(config, id)
      } })
      let valor: T | undefined, falhou = false
      try { valor = await callback(capacidade) } catch { falhou = true } finally { ativa = false }
      const resultado = envio ? await envio : undefined
      if (falhou) return falhaCatalogo()
      if (resultado && !resultado.ok) return resultado
      return Object.freeze({ ok: true, valor: valor as T })
    },
    async comContextoAutenticado<T>(recebimentoId: string, callback: (capacidade: CapacidadeContextoRecebimento) => Promise<T>): Promise<ResultadoCallbackContexto<T>> {
      const config = configurarLab()
      if (!config || !uuidValido(recebimentoId) || typeof callback !== 'function') return falhaContexto()
      const id = recebimentoId.toLowerCase()
      const identidade = await obter()
      if (!identidade.ok) return identidade
      if (!enviarContexto || !vigente?.()) return negar(401) as FalhaSessao
      const enviarVinculado = enviarContexto
      let ativa = true, envio: Promise<ResultadoContextoRecebimento> | undefined
      const capacidade = Object.freeze({ identidade, executar: () => {
        if (!ativa) return Promise.resolve(falhaContexto())
        return envio ??= enviarVinculado(config, id)
      } })
      let valor: T | undefined, falhou = false
      try { valor = await callback(capacidade) } catch { falhou = true } finally { ativa = false }
      const resultado = envio ? await envio : undefined
      if (falhou) return falhaContexto()
      if (resultado && !resultado.ok) return resultado
      return Object.freeze({ ok: true, valor: valor as T })
    },
    async comRetomadaAutenticada<T>(recebimentoId: string, callback: (capacidade: CapacidadeRetomadaRecebimento) => Promise<T>): Promise<ResultadoCallbackRetomada<T>> {
      const config = configurarLab()
      if (!config || !uuidValido(recebimentoId) || typeof callback !== 'function') return falhaRetomada()
      const id = recebimentoId.toLowerCase()
      const identidade = await obter()
      if (!identidade.ok) return identidade
      if (!enviarRetomada || !vigente?.()) return negar(401) as FalhaSessao
      const enviarVinculado = enviarRetomada
      let ativa = true, envio: Promise<ResultadoRetomadaRecebimento> | undefined
      const capacidade = Object.freeze({ identidade, executar: () => {
        if (!ativa) return Promise.resolve(falhaRetomada())
        return envio ??= enviarVinculado(config, id)
      } })
      let valor: T | undefined, falhou = false
      try { valor = await callback(capacidade) } catch { falhou = true } finally { ativa = false }
      const resultado = envio ? await envio : undefined
      if (falhou) return falhaRetomada()
      if (resultado && !resultado.ok) return resultado
      return Object.freeze({ ok: true, valor: valor as T })
    },
    comDeltaAutenticado: <T>(comando: ComandoDeltaContinuidade, callback: (capacidade: CapacidadeDeltaContinuidade) => Promise<T>) => usarDelta(comando, false, callback),
    comConsultaDeltaAutenticada: <T>(comando: ComandoDeltaContinuidade, callback: (capacidade: CapacidadeDeltaContinuidade) => Promise<T>) => usarDelta(comando, true, callback),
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
  if ((!(process.env.NODE_ENV === 'development' && !process.env.VERCEL && !process.env.VERCEL_ENV) && !previewProtegido())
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


// Piloto futuro: opt-in local e RPCs fixas. Não concede direitos, não ativa DB.
export const pilotoDeltaRecebimentoHabilitado = () => configurarLab() !== null
export type ComandoDeltaContinuidade = ComandoConferenciaLab & Readonly<{ contextoOperacaoId: string }>
export type ReciboDeltaContinuidade = Readonly<{
  status: 'confirmado'; efeito_novo: boolean; contexto_id: string; comando_id: string; recebimento_id: string; item_id: string
  volume_numero: number; delta: -1 | 1; fingerprint: string; resultado: ConferenciaLab
}>
type FalhaDelta = FalhaSessao | FalhaLab
  | Readonly<{ ok: false; status: 410; motivo: 'contexto_encerrado' }>
  | Readonly<{ ok: false; status: 400 | 403 | 404 | 409 | 422 | 503; motivo: 'comando_recusado' }>
  | Readonly<{ ok: false; motivo: 'reconciliar'; comandoId: string; contextoOperacaoId: string }>
export type ResultadoDeltaContinuidade = Readonly<{ ok: true; recibo: ReciboDeltaContinuidade | null; pausaCriada: PausaRevisavel | null }> | FalhaDelta
export type CapacidadeDeltaContinuidade = Readonly<{
  identidade: Extract<ResultadoSessaoConfiavel, { ok: true }>; executar: () => Promise<ResultadoDeltaContinuidade>
}>
type ResultadoCallbackDelta<T> = Readonly<{ ok: true; valor: T }> | FalhaDelta
const reconciliarDelta = (c: ComandoDeltaContinuidade): FalhaDelta => Object.freeze({ ok: false, motivo: 'reconciliar', comandoId: c.comandoId, contextoOperacaoId: c.contextoOperacaoId })
function copiarDeltaContinuidade(v: ComandoDeltaContinuidade): ComandoDeltaContinuidade | null {
  if (!registro(v) || !chaves(v, ['comandoId','contextoOperacaoId','recebimentoId','itemId','volumeNumero','delta']) || !uuidValido(v.contextoOperacaoId) || !Number.isSafeInteger(v.volumeNumero) || v.volumeNumero < 1 || v.volumeNumero > 2147483647) return null
  const c = copiarComando({ comandoId: v.comandoId, recebimentoId: v.recebimentoId, itemId: v.itemId, volumeNumero: v.volumeNumero, delta: v.delta })
  return c ? Object.freeze({ ...c, contextoOperacaoId: v.contextoOperacaoId }) : null
}
function projetarReciboDelta(v: unknown, c: ComandoDeltaContinuidade): ReciboDeltaContinuidade | null {
  if (!registro(v) || !chaves(v, ['status','efeito_novo','contexto_id','comando_id','recebimento_id','item_id','volume_numero','delta','fingerprint','resultado'])
    || v.status !== 'confirmado' || typeof v.efeito_novo !== 'boolean' || v.contexto_id !== c.contextoOperacaoId || v.comando_id !== c.comandoId || v.recebimento_id !== c.recebimentoId
    || v.item_id !== c.itemId || v.volume_numero !== c.volumeNumero || v.delta !== c.delta || typeof v.fingerprint !== 'string' || !/^[a-f0-9]{32}$/.test(v.fingerprint)) return null
  const resultado = projetarConferencia(v.resultado)
  return resultado ? Object.freeze({ status: 'confirmado', efeito_novo: v.efeito_novo as boolean, contexto_id: c.contextoOperacaoId, comando_id: c.comandoId, recebimento_id: c.recebimentoId,
    item_id: c.itemId, volume_numero: c.volumeNumero, delta: c.delta, fingerprint: v.fingerprint, resultado }) : null
}
// Projeção fechada do metadado transitório; nunca integrar ao recibo imutável.
function projetarPausaDelta(v: unknown, recebimentoId: string): PausaRevisavel | null {
  if (!registro(v) || !chaves(v, ['id','recebimento_id','ultima_atividade','inicio_pausa','fim_pausa','duracao_pausa_segundos',
    'status','decisao','periodo_trabalhado_inicio','periodo_trabalhado_fim','created_at','updated_at'])
    || !uuidValido(v.id) || v.recebimento_id !== recebimentoId
    || !Number.isSafeInteger(v.duracao_pausa_segundos) || (v.duracao_pausa_segundos as number) < 1 || (v.duracao_pausa_segundos as number) > 2147483647
    || !['pendente','revisado'].includes(v.status as string) || ![null,'trabalhando','pausado','editado'].includes(v.decisao as null | string)) return null
  const datas = ['ultima_atividade','inicio_pausa','fim_pausa','created_at','updated_at'] as const
  for (const k of datas) if (typeof v[k] !== 'string' || !Number.isFinite(Date.parse(v[k] as string))) return null
  for (const k of ['periodo_trabalhado_inicio','periodo_trabalhado_fim']) {
    if (v[k] !== null && (typeof v[k] !== 'string' || !Number.isFinite(Date.parse(v[k] as string)))) return null
  }
  if ((v.status === 'pendente') !== (v.decisao === null) || Date.parse(v.fim_pausa as string) <= Date.parse(v.inicio_pausa as string)
    || Date.parse(v.inicio_pausa as string) < Date.parse(v.ultima_atividade as string)) return null
  if (v.decisao === 'editado' && (v.periodo_trabalhado_inicio === null || v.periodo_trabalhado_fim === null
    || Date.parse(v.periodo_trabalhado_fim as string) <= Date.parse(v.periodo_trabalhado_inicio as string)
    || Date.parse(v.periodo_trabalhado_inicio as string) < Date.parse(v.inicio_pausa as string)
    || Date.parse(v.periodo_trabalhado_fim as string) > Date.parse(v.fim_pausa as string))) return null
  return Object.freeze({ ...v }) as unknown as PausaRevisavel
}
async function enviarDeltaContinuidade(token: string, exp: number, config: ConfigLab, comando: ComandoDeltaContinuidade, consulta: boolean): Promise<ResultadoDeltaContinuidade> {
  if (!configurarLab()) return falhaLab('laboratorio_indisponivel')
  if (!expValida(exp)) return negar(401) as FalhaSessao
  const rpc = consulta ? 'consultar_comando_delta_recebimento' : 'conferir_delta_recebimento_com_continuidade'
  try {
    const transporte: typeof fetch = (input, init) => {
      const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url), h = new Headers(init?.headers)
      if (!configurarLab() || !expValida(exp) || url.origin !== config.url || url.pathname !== '/rest/v1/rpc/' + rpc || url.search || url.username || url.password
        || init?.method !== 'POST' || h.get('Authorization') !== 'Bearer ' + token || h.get('apikey') !== config.chavePublica) throw Error('transporte_lab_nao_confirmado')
      return fetch(input, { ...init, redirect: 'error' })
    }
    const client = criarClienteRpc(config.url, config.chavePublica, { accessToken: async () => token,
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }, global: { fetch: transporte } })
    const { data, error, status: httpStatus } = await client.rpc(rpc, { p_contexto: comando.contextoOperacaoId, p_comando: comando.comandoId,
      p_recebimento: comando.recebimentoId, p_item: comando.itemId, p_volume: comando.volumeNumero, p_delta: comando.delta })
    if (error) {
      // Somente a mutação confirma rollback desta tentativa no contexto próprio.
      // No getter, um410 inesperado continua indeterminado, sem liberar IDs.
      if (!consulta && error.code === 'PT410' && httpStatus === 410) return Object.freeze({ ok: false, status: 410, motivo: 'contexto_encerrado' })
      const codigos: Record<string, 400 | 403 | 404 | 409 | 422 | 503 | undefined> = { PT400:400, PT403:403, PT404:404, PT409:409, PT422:422, PT503:503 }
      const status = codigos[error.code]
      return status ? Object.freeze({ ok: false, status, motivo: 'comando_recusado' }) : reconciliarDelta(comando)
    }
    if (consulta && registro(data) && chaves(data, ['status']) && data.status === 'nao_confirmado') return Object.freeze({ ok: true, recibo: null, pausaCriada: null })
    // Getter preserva os dez campos. Mutador exige o envelope NOVO: nenhum
    // wire flat antigo é aceito silenciosamente durante rollout DB/app.
    if (!consulta && (!registro(data) || !chaves(data, ['recibo','pausa_criada']))) return reconciliarDelta(comando)
    const recibo = projetarReciboDelta(consulta ? data : data.recibo, comando)
    const pausaCriada = consulta || data.pausa_criada === null ? null : projetarPausaDelta(data.pausa_criada, comando.recebimentoId)
    if (!recibo || (consulta && recibo.efeito_novo !== false)
      || (!consulta && data.pausa_criada !== null && !pausaCriada)
      || (!recibo.efeito_novo && pausaCriada !== null)) return reconciliarDelta(comando)
    return Object.freeze({ ok: true, recibo, pausaCriada })
  } catch { return reconciliarDelta(comando) }
}


// Consulta factual por entidade própria. Não cria contexto/recibo/atividade e
// não substitui a revalidação dos comandos nem torna logout+leitura atômicos.
type FalhaRetomadaRecebimento = Readonly<{ ok: false; status: 403 | 503; motivo: 'retomada_negada' | 'retomada_indisponivel' }>
export type ResultadoRetomadaRecebimento = Readonly<{ ok: true; recebimentoId: string; permitido: boolean }> | FalhaSessao | FalhaRetomadaRecebimento
export type CapacidadeRetomadaRecebimento = Readonly<{
  identidade: Extract<ResultadoSessaoConfiavel, { ok: true }>; executar: () => Promise<ResultadoRetomadaRecebimento>
}>
type ResultadoCallbackRetomada<T> = Readonly<{ ok: true; valor: T }> | FalhaSessao | FalhaRetomadaRecebimento
const falhaRetomada = (): FalhaRetomadaRecebimento => Object.freeze({ ok: false, status: 503, motivo: 'retomada_indisponivel' })
async function consultarRetomadaRecebimento(token: string, exp: number, config: ConfigLab, recebimentoId: string): Promise<ResultadoRetomadaRecebimento> {
  if (!configurarLab()) return falhaRetomada()
  if (!expValida(exp)) return negar(401) as FalhaSessao
  const rpc = 'consultar_retomada_recebimento'
  try {
    const transporte: typeof fetch = (input, init) => {
      const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url), h = new Headers(init?.headers)
      if (!configurarLab() || !expValida(exp) || url.origin !== config.url || url.pathname !== '/rest/v1/rpc/' + rpc || url.search || url.username || url.password || url.hash
        || init?.method !== 'POST' || h.get('Authorization') !== 'Bearer ' + token || h.get('apikey') !== config.chavePublica) throw Error('transporte_lab_nao_confirmado')
      return fetch(input, { ...init, redirect: 'error' })
    }
    const client = criarClienteRpc(config.url, config.chavePublica, { accessToken: async () => token,
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }, global: { fetch: transporte } })
    const { data, error, status } = await client.rpc(rpc, { p_recebimento: recebimentoId })
    if (!configurarLab()) return falhaRetomada()
    if (!expValida(exp)) return negar(401) as FalhaSessao
    if (error) {
      if (status === 403 && error.code === 'PT403') return Object.freeze({ ok: false, status: 403, motivo: 'retomada_negada' })
      return falhaRetomada()
    }
    if (!registro(data) || !chaves(data, ['recebimento_id','permitido']) || data.recebimento_id !== recebimentoId || typeof data.permitido !== 'boolean') return falhaRetomada()
    return Object.freeze({ ok: true, recebimentoId, permitido: data.permitido })
  } catch { return falhaRetomada() }
}

type FalhaJanelaRecebimento = Readonly<{ ok: false; status: 403 | 503; motivo: 'janela_negada' | 'janela_indisponivel' }>
export type ResultadoJanelaRecebimento = Readonly<{ ok: true; permitido: boolean }> | FalhaSessao | FalhaJanelaRecebimento
export type CapacidadeJanelaRecebimento = Readonly<{
  identidade: Extract<ResultadoSessaoConfiavel, { ok: true }>; executar: () => Promise<ResultadoJanelaRecebimento>
}>
type ResultadoCallbackJanela<T> = Readonly<{ ok: true; valor: T }> | FalhaSessao | FalhaJanelaRecebimento
const falhaJanela = (): FalhaJanelaRecebimento => Object.freeze({ ok: false, status: 503, motivo: 'janela_indisponivel' })
async function consultarJanelaRecebimento(token: string, exp: number, config: ConfigLab): Promise<ResultadoJanelaRecebimento> {
  if (!configurarLab()) return falhaJanela()
  if (!expValida(exp)) return negar(401) as FalhaSessao
  const rpc = 'consultar_janela_recebimento'
  try {
    const transporte: typeof fetch = (input, init) => {
      const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url), h = new Headers(init?.headers)
      if (!configurarLab() || !expValida(exp) || url.origin !== config.url || url.pathname !== '/rest/v1/rpc/' + rpc || url.search || url.username || url.password || url.hash
        || init?.method !== 'POST' || init.body !== '{}' || h.get('Authorization') !== 'Bearer ' + token || h.get('apikey') !== config.chavePublica) throw Error('transporte_lab_nao_confirmado')
      return fetch(input, { ...init, redirect: 'error' })
    }
    const client = criarClienteRpc(config.url, config.chavePublica, { accessToken: async () => token,
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }, global: { fetch: transporte } })
    const { data, error, status } = await client.rpc(rpc, {})
    if (!configurarLab()) return falhaJanela()
    if (!expValida(exp)) return negar(401) as FalhaSessao
    if (error) {
      if (status === 403 && error.code === 'PT403') return Object.freeze({ ok: false, status: 403, motivo: 'janela_negada' })
      return falhaJanela()
    }
    if (!registro(data) || !chaves(data, ['permitido']) || typeof data.permitido !== 'boolean') return falhaJanela()
    return Object.freeze({ ok: true, permitido: data.permitido })
  } catch { return falhaJanela() }
}

export type ComandoControleRecebimento = Readonly<{ tipo: 'timer'; recebimentoId: string; rodando: boolean | null }>
  | Readonly<{ tipo: 'pausa'; recebimentoId: string; pausaId: string; decisao: string | null; inicio: string | null; fim: string | null }>
type FalhaControleRecebimento = Readonly<{ ok: false; status: 400 | 403 | 404 | 503; codigo: string; mensagem: string }>
export type ResultadoControleRecebimento = Readonly<{ ok: true; dados: Record<string, unknown> }> | FalhaSessao | FalhaControleRecebimento
export type CapacidadeControleRecebimento = Readonly<{
  identidade: Extract<ResultadoSessaoConfiavel, { ok: true }>; executar: () => Promise<ResultadoControleRecebimento>
}>
type ResultadoCallbackControle<T> = Readonly<{ ok: true; valor: T }> | FalhaSessao | FalhaControleRecebimento
const falhaControle = (): FalhaControleRecebimento => Object.freeze({ ok: false, status: 503, codigo: 'PT503', mensagem: 'controle_indisponivel' })
function copiarControleRecebimento(c: ComandoControleRecebimento): ComandoControleRecebimento | null {
  if (!registro(c) || !uuidValido(c.recebimentoId)) return null
  if (c.tipo === 'timer' && chaves(c, ['tipo','recebimentoId','rodando']) && (c.rodando === null || typeof c.rodando === 'boolean')) {
    return Object.freeze({ tipo: 'timer', recebimentoId: c.recebimentoId.toLowerCase(), rodando: c.rodando })
  }
  if (c.tipo === 'pausa' && chaves(c, ['tipo','recebimentoId','pausaId','decisao','inicio','fim']) && uuidValido(c.pausaId)
    && [c.decisao,c.inicio,c.fim].every(v => v === null || typeof v === 'string')) {
    return Object.freeze({ tipo: 'pausa', recebimentoId: c.recebimentoId.toLowerCase(), pausaId: c.pausaId.toLowerCase(), decisao: c.decisao, inicio: c.inicio, fim: c.fim })
  }
  return null
}
const ERROS_CONTROLE = new Set(['campo_ausente','recebimento_fechado','decisao_invalida','pausa_ausente','inicio_ausente','fim_ausente','inicio_invalido','fim_invalido','ordem_invalida','periodo_fora_janela'])
async function enviarControleRecebimento(token: string, exp: number, config: ConfigLab, comando: ComandoControleRecebimento): Promise<ResultadoControleRecebimento> {
  if (!configurarLab()) return falhaControle()
  if (!expValida(exp)) return negar(401) as FalhaSessao
  const rpc = comando.tipo === 'timer' ? 'controlar_timer_recebimento_com_continuidade' : 'revisar_pausa_recebimento_com_continuidade'
  const args = comando.tipo === 'timer' ? { p_recebimento: comando.recebimentoId, p_rodando: comando.rodando }
    : { p_recebimento: comando.recebimentoId, p_pausa: comando.pausaId, p_decisao: comando.decisao, p_inicio: comando.inicio, p_fim: comando.fim }
  try {
    const corpo = JSON.stringify(args)
    const transporte: typeof fetch = (input, init) => {
      const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url), h = new Headers(init?.headers)
      if (!configurarLab() || !expValida(exp) || url.origin !== config.url || url.pathname !== '/rest/v1/rpc/' + rpc || url.search || url.username || url.password || url.hash
        || init?.method !== 'POST' || init.body !== corpo || h.get('Authorization') !== 'Bearer ' + token || h.get('apikey') !== config.chavePublica) throw Error('controle_nao_confirmado')
      return fetch(input, { ...init, redirect: 'error' })
    }
    const client = criarClienteRpc(config.url, config.chavePublica, { accessToken: async () => token,
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }, global: { fetch: transporte } })
    const { data, error, status } = await client.rpc(rpc, args)
    if (!configurarLab()) return falhaControle()
    if (!expValida(exp)) return negar(401) as FalhaSessao
    if (error) {
      if (status === 403 && error.code === 'PT403') return Object.freeze({ ok: false, status: 403, codigo: 'PT403', mensagem: 'acesso_negado' })
      if (status === 404 && error.code === 'PT404') return Object.freeze({ ok: false, status: 404, codigo: 'PT404', mensagem: 'recebimento_ausente' })
      if (status === 400 && error.code === 'PT400' && ERROS_CONTROLE.has(error.message)) return Object.freeze({ ok: false, status: 400, codigo: 'PT400', mensagem: error.message })
      return falhaControle()
    }
    if (!registro(data)) return falhaControle()
    return Object.freeze({ ok: true, dados: data })
  } catch { return falhaControle() }
}

export type ArgumentosFinalizacaoRecebimento = Readonly<{
  p_snapshot: SnapshotFinalizacao; p_recebimento: string; p_data_fim: string; p_duracao_segundos: number;
  p_correcao_manual: boolean; p_manual_inicio: string | null; p_manual_fim: string | null; p_problema: string | null;
  p_integracoes: Record<string, unknown> | null;
}>
export type ComandoFinalizacaoRecebimento = Readonly<{ tipo: 'consultar'; recebimentoId: string }>
  | Readonly<{ tipo: 'finalizar'; recebimentoId: string; argumentos: ArgumentosFinalizacaoRecebimento }>
type FalhaFinalizacaoRecebimento = Readonly<{ ok: false; status: 400 | 403 | 404 | 409 | 503; codigo: string }>
export type ResultadoFinalizacaoRecebimento = Readonly<{ ok: true; recebimentoId: string; confirmado: boolean; efeitoNovo: boolean }> | FalhaSessao | FalhaFinalizacaoRecebimento
export type CapacidadeFinalizacaoRecebimento = Readonly<{
  identidade: Extract<ResultadoSessaoConfiavel, { ok: true }>; executar: () => Promise<ResultadoFinalizacaoRecebimento>
}>
type ResultadoCallbackFinalizacao<T> = Readonly<{ ok: true; valor: T }> | FalhaSessao | FalhaFinalizacaoRecebimento
const falhaFinalizacao = (): FalhaFinalizacaoRecebimento => Object.freeze({ ok: false, status: 503, codigo: 'PT503' })
function copiarFinalizacaoRecebimento(comando: ComandoFinalizacaoRecebimento): ComandoFinalizacaoRecebimento | null {
  if (!registro(comando) || !uuidValido(comando.recebimentoId)) return null
  if (comando.tipo === 'consultar' && chaves(comando, ['tipo','recebimentoId'])) return Object.freeze({ tipo: 'consultar', recebimentoId: comando.recebimentoId.toLowerCase() })
  if (comando.tipo !== 'finalizar' || !chaves(comando, ['tipo','recebimentoId','argumentos'])) return null
  const a = comando.argumentos
  if (!registro(a) || !chaves(a, ['p_snapshot','p_recebimento','p_data_fim','p_duracao_segundos','p_correcao_manual','p_manual_inicio','p_manual_fim','p_problema','p_integracoes'])
    || a.p_recebimento !== comando.recebimentoId || !registro(a.p_snapshot)
    || typeof a.p_data_fim !== 'string' || !Number.isInteger(a.p_duracao_segundos) || typeof a.p_correcao_manual !== 'boolean'
    || ![a.p_manual_inicio,a.p_manual_fim,a.p_problema].every(v => v === null || typeof v === 'string')
    || !(a.p_integracoes === null || registro(a.p_integracoes))) return null
  try { return Object.freeze({ tipo: 'finalizar', recebimentoId: comando.recebimentoId.toLowerCase(), argumentos: structuredClone(a) }) } catch { return null }
}
async function enviarFinalizacaoRecebimento(token: string, exp: number, config: ConfigLab, comando: ComandoFinalizacaoRecebimento): Promise<ResultadoFinalizacaoRecebimento> {
  if (!configurarLab()) return falhaFinalizacao()
  if (!expValida(exp)) return negar(401) as FalhaSessao
  const consulta = comando.tipo === 'consultar'
  const rpc = consulta ? 'consultar_finalizacao_recebimento' : 'finalizar_recebimento_com_continuidade'
  const args = comando.tipo === 'consultar' ? { p_recebimento: comando.recebimentoId } : comando.argumentos
  try {
    const corpo = JSON.stringify(args)
    const transporte: typeof fetch = (input, init) => {
      const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url), h = new Headers(init?.headers)
      if (!configurarLab() || !expValida(exp) || url.origin !== config.url || url.pathname !== '/rest/v1/rpc/' + rpc || url.search || url.username || url.password || url.hash
        || init?.method !== 'POST' || init.body !== corpo || h.get('Authorization') !== 'Bearer ' + token || h.get('apikey') !== config.chavePublica) throw Error('finalizacao_nao_confirmada')
      return fetch(input, { ...init, redirect: 'error' })
    }
    const client = criarClienteRpc(config.url, config.chavePublica, { accessToken: async () => token,
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }, global: { fetch: transporte } })
    const { data, error, status } = await client.rpc(rpc, args)
    if (!configurarLab()) return falhaFinalizacao()
    if (!expValida(exp)) return negar(401) as FalhaSessao
    if (error) {
      console.error('[RECEBIMENTO][FINALIZACAO]', { etapa: consulta ? 'consulta_rpc' : 'fechamento_rpc',
        code: /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(error.code ?? '') ? error.code : 'RPC_ERRO', recebimentoId: comando.recebimentoId })
      if (status === 403 && error.code === 'PT403') return Object.freeze({ ok: false, status: 403, codigo: 'PT403' })
      if (status === 404 && error.code === 'PT404') return Object.freeze({ ok: false, status: 404, codigo: 'PT404' })
      if (status === 409 && error.code === 'PT409' || error.code === '40001') return Object.freeze({ ok: false, status: 409, codigo: error.code })
      return falhaFinalizacao()
    }
    if (!registro(data)) return falhaFinalizacao()
    if (consulta) {
      if (!chaves(data, ['recebimento_id','confirmado']) || data.recebimento_id !== comando.recebimentoId || typeof data.confirmado !== 'boolean') return falhaFinalizacao()
      return Object.freeze({ ok: true, recebimentoId: comando.recebimentoId, confirmado: data.confirmado, efeitoNovo: false })
    }
    if (!chaves(data, ['status','efeito_novo']) || data.status !== 'fechado' || typeof data.efeito_novo !== 'boolean') return falhaFinalizacao()
    return Object.freeze({ ok: true, recebimentoId: comando.recebimentoId, confirmado: true, efeitoNovo: data.efeito_novo })
  } catch {
    console.error('[RECEBIMENTO][FINALIZACAO]', { etapa: consulta ? 'consulta_transporte' : 'fechamento_transporte', code: 'TRANSPORTE_NAO_CONFIRMADO', recebimentoId: comando.recebimentoId })
    return falhaFinalizacao()
  }
}

export type TipoAuxiliarRecebimento = 'item' | 'os' | 'bulk' | 'recalculo' | 'inatividade'
export type ComandoAuxiliarRecebimento = Readonly<{ tipo: 'item'; recebimentoId: string; itemId: string; campos: Record<string, unknown> }>
  | Readonly<{ tipo: 'os'; recebimentoId: string; osNumero: string; alteracao: Record<string, unknown> }>
  | Readonly<{ tipo: 'bulk'; recebimentoId: string; itemId: string }>
  | Readonly<{ tipo: 'recalculo' | 'inatividade'; recebimentoId: string }>
type FalhaAuxiliarRecebimento = Readonly<{ ok: false; status: 400 | 403 | 404 | 409 | 422 | 503; codigo: string }>
export type ResultadoAuxiliarRecebimento = Readonly<{ ok: true; dados: Record<string, unknown> | boolean }> | FalhaSessao | FalhaAuxiliarRecebimento
export type CapacidadeAuxiliarRecebimento = Readonly<{
  identidade: Extract<ResultadoSessaoConfiavel, { ok: true }>; executar: () => Promise<ResultadoAuxiliarRecebimento>
}>
type ResultadoCallbackAuxiliar<T> = Readonly<{ ok: true; valor: T }> | FalhaSessao | FalhaAuxiliarRecebimento
const falhaAuxiliar = (): FalhaAuxiliarRecebimento => Object.freeze({ ok: false, status: 503, codigo: 'PT503' })
function copiarAuxiliarRecebimento(c: ComandoAuxiliarRecebimento): ComandoAuxiliarRecebimento | null {
 try {
  if (!registro(c) || !uuidValido(c.recebimentoId)) return null
  if (c.tipo === 'item' && chaves(c, ['tipo','recebimentoId','itemId','campos']) && uuidValido(c.itemId) && registro(c.campos)) {
    return Object.freeze({ tipo: 'item', recebimentoId: c.recebimentoId.toLowerCase(), itemId: c.itemId.toLowerCase(), campos: structuredClone(c.campos) })
  }
  if (c.tipo === 'os' && chaves(c, ['tipo','recebimentoId','osNumero','alteracao']) && typeof c.osNumero === 'string' && c.osNumero.length > 0 && registro(c.alteracao)) {
    return Object.freeze({ tipo: 'os', recebimentoId: c.recebimentoId.toLowerCase(), osNumero: c.osNumero, alteracao: structuredClone(c.alteracao) })
  }
  if (c.tipo === 'bulk' && chaves(c, ['tipo','recebimentoId','itemId']) && uuidValido(c.itemId)) return Object.freeze({ tipo: 'bulk', recebimentoId: c.recebimentoId.toLowerCase(), itemId: c.itemId.toLowerCase() })
  if ((c.tipo === 'recalculo' || c.tipo === 'inatividade') && chaves(c, ['tipo','recebimentoId'])) return Object.freeze({ tipo: c.tipo, recebimentoId: c.recebimentoId.toLowerCase() })
  return null
 } catch { return null }
}
async function enviarAuxiliarRecebimento(token: string, exp: number, config: ConfigLab, comando: ComandoAuxiliarRecebimento): Promise<ResultadoAuxiliarRecebimento> {
  if (!configurarLab()) return falhaAuxiliar()
  if (!expValida(exp)) return negar(401) as FalhaSessao
  const rpc = { item: 'editar_recebimento_item_com_continuidade', os: 'salvar_recebimento_os_com_continuidade', bulk: 'conferir_todos_recebimento_com_continuidade',
    recalculo: 'recalcular_recebimento_com_continuidade', inatividade: 'verificar_inatividade_recebimento_com_continuidade' }[comando.tipo]
  const args = comando.tipo === 'item' ? { p_recebimento: comando.recebimentoId, p_item: comando.itemId, p_campos: comando.campos }
    : comando.tipo === 'os' ? { p_recebimento_id: comando.recebimentoId, p_os_numero: comando.osNumero, p_alteracao: comando.alteracao }
      : comando.tipo === 'bulk' ? { p_recebimento: comando.recebimentoId, p_item: comando.itemId } : { p_recebimento: comando.recebimentoId }
  try {
    const corpo = JSON.stringify(args)
    const transporte: typeof fetch = (input, init) => {
      const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url), h = new Headers(init?.headers)
      if (!configurarLab() || !expValida(exp) || url.origin !== config.url || url.pathname !== '/rest/v1/rpc/' + rpc || url.search || url.username || url.password || url.hash
        || init?.method !== 'POST' || init.body !== corpo || h.get('Authorization') !== 'Bearer ' + token || h.get('apikey') !== config.chavePublica) throw Error('auxiliar_nao_confirmado')
      return fetch(input, { ...init, redirect: 'error' })
    }
    const client = criarClienteRpc(config.url, config.chavePublica, { accessToken: async () => token,
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }, global: { fetch: transporte } })
    const { data, error, status } = await client.rpc(rpc, args)
    if (!configurarLab()) return falhaAuxiliar()
    if (!expValida(exp)) return negar(401) as FalhaSessao
    if (error) {
      console.error('[RECEBIMENTO][AUXILIAR]', { etapa: comando.tipo, code: /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(error.code ?? '') ? error.code : 'RPC_ERRO', recebimentoId: comando.recebimentoId })
      const esperado = { PT400: 400, PT403: 403, PT404: 404, PT409: 409, PT422: 422 } as const
      const codigo = error.code as keyof typeof esperado
      if (esperado[codigo] === status) return Object.freeze({ ok: false, status: esperado[codigo], codigo })
      return falhaAuxiliar()
    }
    if (comando.tipo === 'inatividade' ? typeof data !== 'boolean' : !registro(data)) return falhaAuxiliar()
    return Object.freeze({ ok: true, dados: data as Record<string, unknown> | boolean })
  } catch { return falhaAuxiliar() }
}

export type ComandoCancelamentoRecebimento = Readonly<{ tipo: 'consultar' | 'cancelar'; recebimentoId: string }>
type FalhaCancelamentoRecebimento = Readonly<{ ok: false; status: 400 | 403 | 404 | 409 | 503; codigo: string }>
export type ResultadoCancelamentoRecebimento = Readonly<{ ok: true; recebimentoId: string; confirmado: boolean; efeitoNovo: boolean }> | FalhaSessao | FalhaCancelamentoRecebimento
export type CapacidadeCancelamentoRecebimento = Readonly<{
  identidade: Extract<ResultadoSessaoConfiavel, { ok: true }>; executar: () => Promise<ResultadoCancelamentoRecebimento>
}>
type ResultadoCallbackCancelamento<T> = Readonly<{ ok: true; valor: T }> | FalhaSessao | FalhaCancelamentoRecebimento
const falhaCancelamento = (): FalhaCancelamentoRecebimento => Object.freeze({ ok: false, status: 503, codigo: 'PT503' })
function copiarCancelamentoRecebimento(comando: ComandoCancelamentoRecebimento): ComandoCancelamentoRecebimento | null {
  if (!registro(comando) || !uuidValido(comando.recebimentoId)) return null
  if (!['consultar','cancelar'].includes(comando.tipo) || !chaves(comando, ['tipo','recebimentoId'])) return null
  return Object.freeze({ tipo: comando.tipo, recebimentoId: comando.recebimentoId.toLowerCase() })
}
async function enviarCancelamentoRecebimento(token: string, exp: number, config: ConfigLab, comando: ComandoCancelamentoRecebimento): Promise<ResultadoCancelamentoRecebimento> {
  if (!configurarLab()) return falhaCancelamento()
  if (!expValida(exp)) return negar(401) as FalhaSessao
  const consulta = comando.tipo === 'consultar'
  const rpc = consulta ? 'consultar_cancelamento_recebimento' : 'cancelar_recebimento_com_continuidade'
  const args = { p_recebimento: comando.recebimentoId }
  try {
    const corpo = JSON.stringify(args)
    const transporte: typeof fetch = (input, init) => {
      const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url), h = new Headers(init?.headers)
      if (!configurarLab() || !expValida(exp) || url.origin !== config.url || url.pathname !== '/rest/v1/rpc/' + rpc || url.search || url.username || url.password || url.hash
        || init?.method !== 'POST' || init.body !== corpo || h.get('Authorization') !== 'Bearer ' + token || h.get('apikey') !== config.chavePublica) throw Error('cancelamento_nao_confirmada')
      return fetch(input, { ...init, redirect: 'error' })
    }
    const client = criarClienteRpc(config.url, config.chavePublica, { accessToken: async () => token,
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }, global: { fetch: transporte } })
    const { data, error, status } = await client.rpc(rpc, args)
    if (!configurarLab()) return falhaCancelamento()
    if (!expValida(exp)) return negar(401) as FalhaSessao
    if (error) {
      console.error('[RECEBIMENTO][CANCELAMENTO]', { etapa: consulta ? 'consulta_rpc' : 'cancelamento_rpc',
        code: /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(error.code ?? '') ? error.code : 'RPC_ERRO', recebimentoId: comando.recebimentoId })
      if (status === 403 && error.code === 'PT403') return Object.freeze({ ok: false, status: 403, codigo: 'PT403' })
      if (status === 404 && error.code === 'PT404') return Object.freeze({ ok: false, status: 404, codigo: 'PT404' })
      if (status === 409 && error.code === 'PT409' || error.code === '40001') return Object.freeze({ ok: false, status: 409, codigo: error.code })
      return falhaCancelamento()
    }
    if (!registro(data)) return falhaCancelamento()
    if (consulta) {
      if (!chaves(data, ['recebimento_id','confirmado']) || data.recebimento_id !== comando.recebimentoId || typeof data.confirmado !== 'boolean') return falhaCancelamento()
      return Object.freeze({ ok: true, recebimentoId: comando.recebimentoId, confirmado: data.confirmado, efeitoNovo: false })
    }
    if (!chaves(data, ['status','efeito_novo']) || data.status !== 'cancelado' || typeof data.efeito_novo !== 'boolean') return falhaCancelamento()
    return Object.freeze({ ok: true, recebimentoId: comando.recebimentoId, confirmado: true, efeitoNovo: data.efeito_novo })
  } catch {
    console.error('[RECEBIMENTO][CANCELAMENTO]', { etapa: consulta ? 'consulta_transporte' : 'cancelamento_transporte', code: 'TRANSPORTE_NAO_CONFIRMADO', recebimentoId: comando.recebimentoId })
    return falhaCancelamento()
  }
}

type FalhaContextoRecebimento = Readonly<{ ok: false; status: 403 | 503; motivo: 'contexto_negada' | 'contexto_indisponivel' }>
export type ResultadoContextoRecebimento = Readonly<{ ok: true; recebimentoId: string; contextoId: string | null; permitido: boolean }> | FalhaSessao | FalhaContextoRecebimento
export type CapacidadeContextoRecebimento = Readonly<{
  identidade: Extract<ResultadoSessaoConfiavel, { ok: true }>; executar: () => Promise<ResultadoContextoRecebimento>
}>
type ResultadoCallbackContexto<T> = Readonly<{ ok: true; valor: T }> | FalhaSessao | FalhaContextoRecebimento
const falhaContexto = (): FalhaContextoRecebimento => Object.freeze({ ok: false, status: 503, motivo: 'contexto_indisponivel' })
async function consultarContextoRecebimento(token: string, exp: number, config: ConfigLab, recebimentoId: string): Promise<ResultadoContextoRecebimento> {
  if (!configurarLab()) return falhaContexto()
  if (!expValida(exp)) return negar(401) as FalhaSessao
  const rpc = 'consultar_contexto_continuidade_recebimento'
  try {
    const corpo = JSON.stringify({ p_recebimento: recebimentoId })
    const transporte: typeof fetch = (input, init) => {
      const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url), h = new Headers(init?.headers)
      if (!configurarLab() || !expValida(exp) || url.origin !== config.url || url.pathname !== '/rest/v1/rpc/' + rpc || url.search || url.username || url.password || url.hash
        || init?.method !== 'POST' || init.body !== corpo || h.get('Authorization') !== 'Bearer ' + token || h.get('apikey') !== config.chavePublica) throw Error('transporte_lab_nao_confirmado')
      return fetch(input, { ...init, redirect: 'error' })
    }
    const client = criarClienteRpc(config.url, config.chavePublica, { accessToken: async () => token,
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }, global: { fetch: transporte } })
    const { data, error, status } = await client.rpc(rpc, { p_recebimento: recebimentoId })
    if (!configurarLab()) return falhaContexto()
    if (!expValida(exp)) return negar(401) as FalhaSessao
    if (error) {
      if (status === 403 && error.code === 'PT403') return Object.freeze({ ok: false, status: 403, motivo: 'contexto_negada' })
      return falhaContexto()
    }
    if (!registro(data) || !chaves(data, ['recebimento_id','contexto_id','permitido']) || data.recebimento_id !== recebimentoId || typeof data.permitido !== 'boolean' || !(data.contexto_id === null || uuidValido(data.contexto_id)) || data.permitido !== (data.contexto_id !== null)) return falhaContexto()
    return Object.freeze({ ok: true, recebimentoId, contextoId: data.contexto_id, permitido: data.permitido })
  } catch { return falhaContexto() }
}

export type SkuDetalheRecebimento = Readonly<{codigo_produto:string;ref_meia:string|null;ref_inteira:string|null;descricao:string;corredor_sugerido:string|null;nivel_sugerido:string|null;prateleira_sugerida:string|null;volumes_por_item:number}>
type FalhaCatalogoRecebimento = Readonly<{ ok: false; status: 403 | 503; motivo: 'catalogo_negada' | 'catalogo_indisponivel' }>
export type ResultadoCatalogoRecebimento = Readonly<{ ok: true; recebimentoId: string; dados: readonly SkuDetalheRecebimento[] }> | FalhaSessao | FalhaCatalogoRecebimento
export type CapacidadeCatalogoRecebimento = Readonly<{
  identidade: Extract<ResultadoSessaoConfiavel, { ok: true }>; executar: () => Promise<ResultadoCatalogoRecebimento>
}>
type ResultadoCallbackCatalogo<T> = Readonly<{ ok: true; valor: T }> | FalhaSessao | FalhaCatalogoRecebimento
const falhaCatalogo = (): FalhaCatalogoRecebimento => Object.freeze({ ok: false, status: 503, motivo: 'catalogo_indisponivel' })
async function consultarCatalogoRecebimento(token: string, exp: number, config: ConfigLab, recebimentoId: string): Promise<ResultadoCatalogoRecebimento> {
  if (!configurarLab()) return falhaCatalogo()
  if (!expValida(exp)) return negar(401) as FalhaSessao
  const rpc = 'consultar_catalogo_detalhe_recebimento'
  try {
    const corpo = JSON.stringify({ p_recebimento: recebimentoId })
    const transporte: typeof fetch = (input, init) => {
      const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url), h = new Headers(init?.headers)
      if (!configurarLab() || !expValida(exp) || url.origin !== config.url || url.pathname !== '/rest/v1/rpc/' + rpc || url.search || url.username || url.password || url.hash
        || init?.method !== 'POST' || init.body !== corpo || h.get('Authorization') !== 'Bearer ' + token || h.get('apikey') !== config.chavePublica) throw Error('transporte_lab_nao_confirmado')
      return fetch(input, { ...init, redirect: 'error' })
    }
    const client = criarClienteRpc(config.url, config.chavePublica, { accessToken: async () => token,
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }, global: { fetch: transporte } })
    const { data, error, status } = await client.rpc(rpc, { p_recebimento: recebimentoId })
    if (!configurarLab()) return falhaCatalogo()
    if (!expValida(exp)) return negar(401) as FalhaSessao
    if (error) {
      if (status === 403 && error.code === 'PT403') return Object.freeze({ ok: false, status: 403, motivo: 'catalogo_negada' })
      return falhaCatalogo()
    }
    if (!Array.isArray(data) || !data.every(v => registro(v)
      && chaves(v,['codigo_produto','ref_meia','ref_inteira','descricao','corredor_sugerido','nivel_sugerido','prateleira_sugerida','volumes_por_item'])
      && typeof v.codigo_produto === 'string' && typeof v.descricao === 'string' && Number.isSafeInteger(v.volumes_por_item)
      && [v.ref_meia,v.ref_inteira,v.corredor_sugerido,v.nivel_sugerido,v.prateleira_sugerida].every(c => c === null || typeof c === 'string'))) return falhaCatalogo()
    return Object.freeze({ ok: true, recebimentoId, dados: Object.freeze(data.map(v => Object.freeze({ ...v }))) })
  } catch { return falhaCatalogo() }
}
