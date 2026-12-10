// Referências do browser não autorizam operação. Só o recibo validado pelo
// servidor confirma efeito/contexto. Storage inválido nunca dispara novo envio.
export type EscopoClienteDelta = Readonly<{ recebimentoId: string; authUserId: string; sessionId: string }>
export type ComandoClienteDelta = Readonly<{ commandId: string; operationContextId: string; recebimentoId: string; itemId: string; volumeNumero: number; delta: -1 | 1 }>
type Estado = Readonly<{ version: 1; escopo: EscopoClienteDelta; contexto: string | null; pendente: ComandoClienteDelta | null }>
type StorageDelta = Pick<Storage, 'getItem' | 'setItem'>
// p_volume é PostgreSQL integer/int4; não enviar um wire value irrepresentável.
const VOLUME_MAXIMO_INT4 = 2147483647
const volumeValido = (v: unknown) => Number.isSafeInteger(v) && (v as number) >= 1 && (v as number) <= VOLUME_MAXIMO_INT4
const uuid = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v)
const registro = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const keys = (v: Record<string, unknown>, esperado: string) => Object.keys(v).sort().join(',') === esperado
function comandoValido(v: unknown, e: EscopoClienteDelta): v is ComandoClienteDelta {
  return registro(v) && keys(v, 'commandId,delta,itemId,operationContextId,recebimentoId,volumeNumero') && uuid(v.commandId) && uuid(v.operationContextId)
    && uuid(v.itemId) && v.recebimentoId === e.recebimentoId && volumeValido(v.volumeNumero) && (v.delta === 1 || v.delta === -1)
}
export function criarControladorDelta(storage: StorageDelta, escopo: EscopoClienteDelta, gerarUuid: () => string = () => crypto.randomUUID()) {
  const chave = 'lebebe:delta-piloto:v1:' + [escopo.recebimentoId, escopo.authUserId, escopo.sessionId].join(':')
  let estado: Estado = { version: 1, escopo: { ...escopo }, contexto: null, pendente: null }, bloqueado = !Object.values(escopo).every(uuid)
  try {
    const raw = storage.getItem(chave)
    if (raw !== null) {
      const v: unknown = JSON.parse(raw)
      if (!registro(v) || !keys(v, 'contexto,escopo,pendente,version') || v.version !== 1 || !registro(v.escopo)
        || !keys(v.escopo, 'authUserId,recebimentoId,sessionId') || v.escopo.authUserId !== escopo.authUserId || v.escopo.sessionId !== escopo.sessionId || v.escopo.recebimentoId !== escopo.recebimentoId
        || !(v.contexto === null || uuid(v.contexto)) || !(v.pendente === null || comandoValido(v.pendente, escopo))
        || (v.contexto !== null && v.pendente !== null && v.pendente.operationContextId !== v.contexto)) bloqueado = true
      else estado = Object.freeze({ version: 1, escopo: Object.freeze({ ...escopo }), contexto: v.contexto, pendente: v.pendente ? Object.freeze({ ...v.pendente }) : null }) as Estado
    }
  } catch { bloqueado = true }
  const salvar = (novo: Estado) => { try { storage.setItem(chave, JSON.stringify(novo)); estado = novo } catch { bloqueado = true; throw Error('storage_delta_indisponivel') } }
  return Object.freeze({
    get pendente() { return estado.pendente },
    get bloqueado() { return bloqueado },
    get possuiContexto() { return estado.contexto !== null },
    // Apenas referência factual retornada pelo getter own/SAMEJWT. Não autoriza
    // o delta e nunca substitui a tuple de uma tentativa pendente/incerta.
    adotarContextoExistente(v: unknown) {
      if (bloqueado || estado.pendente) throw Error('delta_pendente_ou_storage_invalido')
      if (!registro(v) || !keys(v, 'contexto_id,permitido,recebimento_id') || v.recebimento_id !== escopo.recebimentoId
        || typeof v.permitido !== 'boolean' || !(v.contexto_id === null || uuid(v.contexto_id))
        || v.permitido !== (v.contexto_id !== null)) throw Error('contexto_delta_nao_confirmado')
      if (estado.contexto !== null && v.contexto_id !== estado.contexto) throw Error('contexto_delta_divergente')
      if (v.contexto_id !== null && estado.contexto === null) salvar({ ...estado, contexto: v.contexto_id })
    },
    // Chamar somente no evento deliberado, depois dos guards síncronos da UI.
    iniciar(itemId: string, volumeNumero: number, delta: -1 | 1): ComandoClienteDelta {
      if (bloqueado || estado.pendente) throw Error('delta_pendente_ou_storage_invalido')
      if (!uuid(itemId) || !volumeValido(volumeNumero) || (delta !== 1 && delta !== -1)) throw Error('comando_delta_invalido')
      const c = Object.freeze({ commandId: gerarUuid(), operationContextId: estado.contexto ?? gerarUuid(), recebimentoId: escopo.recebimentoId, itemId, volumeNumero, delta })
      if (!comandoValido(c, escopo)) throw Error('comando_delta_invalido')
      salvar({ ...estado, pendente: c }); return c
    },
    confirmar(c: ComandoClienteDelta) {
      if (bloqueado || !estado.pendente || JSON.stringify(c) !== JSON.stringify(estado.pendente)) throw Error('comando_delta_divergente')
      salvar({ ...estado, contexto: c.operationContextId, pendente: null })
    },
    // Somente o POST original com rollback próprio desta tentativa confirmado.
    // Limpa referência local; não cria tombstone nem altera histórico no servidor.
    // GET ausente/410 ou transporte incerto nunca chamam este método.
    encerrar(c: ComandoClienteDelta) {
      if (bloqueado || !estado.pendente || JSON.stringify(c) !== JSON.stringify(estado.pendente)) throw Error('comando_delta_divergente')
      salvar({ ...estado, contexto: null, pendente: null })
    },
    recusar(c: ComandoClienteDelta) {
      if (bloqueado || !estado.pendente || JSON.stringify(c) !== JSON.stringify(estado.pendente)) throw Error('comando_delta_divergente')
      salvar({ ...estado, pendente: null })
    },
  })
}

// Chamado somente no clique deliberado, antes de iniciar/gerar IDs. Getter
// ausente, inválido ou incerto interrompe a preparação; não dispara POST.
export async function consultarContextoParaNovoDelta(controlador: ReturnType<typeof criarControladorDelta>, recebimentoId: string) {
  if (controlador.bloqueado || controlador.pendente) throw Error('delta_pendente_ou_storage_invalido')
  if (controlador.possuiContexto) return
  const res = await fetch(`/api/recebimento/${recebimentoId}/contexto`, { method: 'GET', cache: 'no-store' })
  if (!res.ok) throw Error('contexto_delta_nao_confirmado')
  controlador.adotarContextoExistente(await res.json())
}

// Checagem de correlação/DTO, não prova de autorização. Somente o servidor lê
// o recibo own com o mesmo JWT; o browser não fornece origem/horário/ator.
export function reciboConfirmaComando(v: unknown, c: ComandoClienteDelta): boolean {
  if (!registro(v) || v.status !== 'confirmado' || v.comando_id !== c.commandId || v.contexto_id !== c.operationContextId
    || v.recebimento_id !== c.recebimentoId || v.item_id !== c.itemId || v.volume_numero !== c.volumeNumero || v.delta !== c.delta
    || typeof v.fingerprint !== 'string' || !/^[a-f0-9]{32}$/.test(v.fingerprint) || typeof v.efeito_novo !== 'boolean' || !registro(v.resultado)) return false
  const r = v.resultado
  return Array.isArray(r.volumes) && Number.isSafeInteger(r.item_total_recebido) && Number.isSafeInteger(r.item_total_previsto)
    && ['concluido','parcial','pendente'].includes(r.item_status as string) && r.volumes.every(x => registro(x) && uuid(x.id)
      && Number.isSafeInteger(x.volume_numero) && Number.isSafeInteger(x.qtd_prevista) && Number.isSafeInteger(x.qtd_recebida))
}

// Usado somente no resultado não-ok do POST original, nunca na reconciliação.
export function classificarRecusaDelta(status: number, body: unknown): 'encerrar' | 'recusar' | 'reconciliar' {
  if (!Number.isInteger(status) || status < 400 || status > 599) return 'reconciliar'
  if (status === 410) return registro(body) && body.status === 'contexto_encerrado' ? 'encerrar' : 'reconciliar'
  return registro(body) && body.status === 'recusado' ? 'recusar' : 'reconciliar'
}
