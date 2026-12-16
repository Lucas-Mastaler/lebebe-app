import { previewProtegido } from '@/lib/preview/transporte'
import type { createServiceClient } from '@/lib/supabase/service'

export type DestinoRecebimento = 'sheets' | 'vps' | 'calendar'
type Cliente = Pick<ReturnType<typeof createServiceClient>, 'rpc'>

// Piloto local DEV apenas. Nunca transportar a ativação ao runtime de produção.
export function integracoesDuraveisDevAtivas(): boolean {
  return process.env.LEBEBE_RECEBIMENTO_OUTBOX_DEV === 'true'
    && ((process.env.NODE_ENV === 'development' && !process.env.VERCEL) || previewProtegido())
    && process.env.LEBEBE_ENV === 'development'
    && process.env.LEBEBE_EXTERNAL_MODE === 'blocked'
    && process.env.NEXT_PUBLIC_SUPABASE_URL === 'https://lwsahhiivxewvwlctppx.supabase.co'
}

export type EntregaDuravel<T> = {
  estado: 'confirmado' | 'incerto' | 'nao_executada'
  resultado?: T
}

/** O commit do claim precede a chamada externa. Não repetir após transporte
 * incerto nem recuperar automaticamente processando: reconciliar no provedor.
 * O payload persistido (não o request atual) é a fonte para a entrega. */
export async function executarEntregaDuravel<T>(
  cliente: Cliente, recebimentoId: string, destino: DestinoRecebimento,
  enviar: (payload: Record<string, unknown>) => Promise<T>,
  confirmado: (resultado: T) => boolean,
): Promise<EntregaDuravel<T>> {
  let claim: { status?: unknown; tentativa?: unknown; payload?: unknown }
  try {
    const { data, error } = await cliente.rpc('iniciar_entrega_recebimento', {
      p_recebimento: recebimentoId, p_destino: destino,
    })
    if (error || !data || typeof data !== 'object' || Array.isArray(data)) return { estado: 'nao_executada' }
    claim = data as typeof claim
  } catch { return { estado: 'nao_executada' } }
  if (claim.status !== 'iniciada' || typeof claim.tentativa !== 'string'
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(claim.tentativa)
    || !claim.payload || typeof claim.payload !== 'object' || Array.isArray(claim.payload)) {
    return { estado: 'nao_executada' }
  }
  let resultado: T | undefined
  let sucesso = false
  try {
    resultado = await enviar(claim.payload as Record<string, unknown>)
    sucesso = confirmado(resultado)
  } catch {
    // Nenhum erro do provedor é serializado: pode conter credenciais/payload.
    console.error('[RECEBIMENTO][OUTBOX]', { recebimentoId, destino, etapa: 'entrega_incerta' })
  }
  try {
    const { data, error } = await cliente.rpc('concluir_entrega_recebimento', {
      p_recebimento: recebimentoId, p_destino: destino, p_tentativa: claim.tentativa,
      p_confirmada: sucesso, p_referencia: sucesso ? 'resposta_confirmada' : 'reconciliacao_necessaria',
    })
    if (error || data !== true) return { estado: 'incerto', resultado }
  } catch { return { estado: 'incerto', resultado } }
  return { estado: sucesso ? 'confirmado' : 'incerto', resultado }
}
