import { criarLeitorSessaoConfiavelPorRequisicao, pilotoDeltaRecebimentoHabilitado, type ComandoDeltaContinuidade } from '@/lib/auth/sessao-confiavel'
import { exigirPermissaoRecebimento } from '@/lib/recebimento/permissoes-servidor'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { validateMaticUser } from '@/lib/auth/matic-auth'
import { registrarAtividadeConferencia } from '@/lib/recebimento/timer-activity'
import type { PausaRevisavel } from '@/lib/recebimento/pausas-revisao'
import { escritasAtomicasDevAtivas, falhaEscritaAtomica } from './escritas-atomicas'
import { fronteiraTemporalRecebimentoHabilitada } from './acesso-temporal'

export interface ResultadoConferencia {
  volumes: Array<{ id: string; volume_numero: number; qtd_prevista: number; qtd_recebida: number }>
  item_total_recebido: number
  item_total_previsto: number
  item_status: string
}

// Both operations share the database transaction/row lock. Do not replay deltas
// to complete an item, or write only its cached total.
export async function conferirVolumes(
  recebimentoId: string,
  itemId: string,
  alteracao?: { volumeNumero: number; delta: number },
) {
  const auth = await validateMaticUser()
  if (!auth.authorized) return NextResponse.json({ error: auth.status === 503 ? auth.message : 'Acesso negado' }, { status: auth.status ?? 403 })

  if (!alteracao && fronteiraTemporalRecebimentoHabilitada()) {
    const auxiliar = (await import('./auxiliar-continuado')).criarAuxiliarContinuado('bulk', recebimentoId)
    const negativa = await auxiliar.exigir('recebimento.conferir','/recebimento/[id]')
    if (negativa) return negativa
    const resultado = await auxiliar.executar({tipo:'bulk',recebimentoId,itemId})
    if ('response' in resultado && resultado.response) return resultado.response
    const {data,error} = resultado
    if (error || !data || typeof data!=='object' || Array.isArray(data) || !Array.isArray(data.volumes) || !('pausa_criada' in data)) return falhaEscritaAtomica(error?.code)
    return NextResponse.json(data)
  }

  const negativa = await exigirPermissaoRecebimento('recebimento.conferir','/recebimento/[id]')
  if (negativa) return negativa

  const supabase = await createClient()
  const atomico = escritasAtomicasDevAtivas()
  let data: unknown, error: {code:string} | null
  try { ({data,error} = await supabase.rpc(atomico ? 'conferir_recebimento_item_com_atividade' : 'conferir_recebimento_item', {
    p_recebimento_id: recebimentoId,
    p_item_id: itemId,
    p_volume_numero: alteracao?.volumeNumero ?? null,
    p_delta: alteracao?.delta ?? null,
  })) } catch { return falhaEscritaAtomica() }
  if (error) {
    const mensagens: Record<string, { status: number; mensagem: string }> = {
      PT403: { status: 403, mensagem: 'Acesso negado' },
      PT404: { status: 404, mensagem: 'Produto ou volume não encontrado neste recebimento.' },
      PT409: { status: 409, mensagem: 'Recebimento não está aberto.' },
      PT422: { status: 422, mensagem: 'Revise a configuração dos volumes deste produto antes de conferir.' },
      PT400: { status: 400, mensagem: 'Quantidade fora dos limites previstos.' },
    }
    const falha = mensagens[error.code]
    if (!falha) console.error('[RECEBIMENTO] Falha na conferência de volumes', { recebimentoId, itemId, error })
    return NextResponse.json(
      { error: falha?.mensagem ?? 'Não foi possível salvar a conferência. Consulte o estado do produto antes de tentar novamente.' },
      { status: falha?.status ?? 500 },
    )
  }

  if (atomico && (!data || typeof data!=='object' || !('volumes' in data) || !Array.isArray(data.volumes)
    || !('pausa_criada' in data))) return falhaEscritaAtomica()

  const resultado = data as ResultadoConferencia & { pausa_criada?: PausaRevisavel | null }
  const volume = alteracao && resultado.volumes.find(v => v.volume_numero === alteracao.volumeNumero)
  // Quantities are committed. Never report a retryable failure for an already
  // saved delta just because activity registration failed afterwards.
  let pausaCriada: PausaRevisavel | null = resultado.pausa_criada ?? null
  try { if (!atomico) {
    const atividade = await registrarAtividadeConferencia(supabase, recebimentoId)
    pausaCriada = atividade.pausaCriada
  }
  } catch (error) {
    console.error('[RECEBIMENTO] Conferência salva; falha ao registrar atividade', { recebimentoId, itemId, error })
  }
  return NextResponse.json({
    ...resultado,
    ...(volume ? { volume_numero: volume.volume_numero, qtd_recebida: volume.qtd_recebida, qtd_prevista: volume.qtd_prevista } : {}),
    pausa_criada: pausaCriada,
  })
}


// Entrada do piloto explícita; ausência de flag nunca cai no DML legado.
export async function conferirDeltaPiloto(comando: ComandoDeltaContinuidade, consulta = false) {
  if (!pilotoDeltaRecebimentoHabilitado()) return NextResponse.json({ error: 'Piloto de conferência indisponível' }, { status: 503 })
  const auth = await validateMaticUser()
  if (!auth.authorized) return NextResponse.json({ error: auth.status === 503 ? auth.message : 'Acesso negado' }, { status: auth.status ?? 403 })
  const leitor = criarLeitorSessaoConfiavelPorRequisicao()
  const negativa = await exigirPermissaoRecebimento('recebimento.conferir', '/recebimento/[id]',
    { tipo: consulta ? 'receipt6' : 'delta6', recebimentoId: comando.recebimentoId }, leitor)
  if (negativa) return negativa
  const executar = consulta ? leitor.comConsultaDeltaAutenticada : leitor.comDeltaAutenticado
  const retorno = await executar(comando, async capacidade => {
    // O guard legado e a capacidade precisam representar o mesmo sujeito.
    if (!auth.userId || auth.userId.toLowerCase() !== capacidade.identidade.authUserId || auth.email?.toLowerCase() !== capacidade.identidade.email) {
      return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
    }
    const r = await capacidade.executar()
    if (!r.ok) return null // O resultado externo preserva a falha da capacidade.
    if (!r.recibo) return NextResponse.json({ status: 'nao_confirmado' })
    // Atividade/pausa pertencem à TX do novo efeito. Replay/getter são factuais.
    return NextResponse.json({ ...r.recibo, pausa_criada: r.pausaCriada })
  })
  if (retorno.ok && retorno.valor) return retorno.valor
  if (!retorno.ok && retorno.motivo === 'contexto_encerrado') {
    if (consulta) return NextResponse.json({ error: 'Consulte o comando antes de continuar', status: 'nao_confirmado' }, { status: 503 })
    return NextResponse.json({ error: 'Esta alteração não foi salva. Uma nova tentativa precisa estar dentro do horário permitido.', status: 'contexto_encerrado' }, { status: 410 })
  }
  if (!retorno.ok && 'status' in retorno) return NextResponse.json({ error: 'Não foi possível confirmar a conferência', status: 'recusado' }, { status: retorno.status })
  return NextResponse.json({ error: 'Consulte o comando antes de continuar', status: 'nao_confirmado' }, { status: 503 })
}
