import { integracoesExternasBloqueadasNoPreview } from '@/lib/preview-integracoes-bloqueadas'
import type { createClient } from '@/lib/supabase/server'
import { carregarOSRecebidas } from './os-agenda'
import { marcarOSNaAgenda, type ResumoAgenda } from './agenda-chegada'

export class ErroRecebimentoAgenda extends Error {
  constructor(message: string, public status: number) { super(message) }
}

export async function sincronizarAgendaRecebimento(
  supabase: Awaited<ReturnType<typeof createClient>>, recebimentoId: string,
  opcoes: { simulacao?: boolean; agora?: Date } = {},
): Promise<ResumoAgenda> {
  if (integracoesExternasBloqueadasNoPreview()) throw new ErroRecebimentoAgenda('Integração externa bloqueada na homologação', 503)
  const { data, error } = await supabase.from('recebimentos').select('id, status')
    .eq('id', recebimentoId).maybeSingle()
  if (error) {
    console.error('[LOG][AGENDA-OS]', { recebimentoId, etapa: 'consultar_recebimento', codigo: error.code })
    throw new ErroRecebimentoAgenda('Falha ao consultar recebimento', 500)
  }
  if (!data) throw new ErroRecebimentoAgenda('Recebimento não encontrado', 404)
  if (data.status !== 'fechado') throw new ErroRecebimentoAgenda('Recebimento precisa estar fechado', 409)
  const numeros = await carregarOSRecebidas(supabase, recebimentoId)
  return marcarOSNaAgenda(recebimentoId, numeros, opcoes)
}
