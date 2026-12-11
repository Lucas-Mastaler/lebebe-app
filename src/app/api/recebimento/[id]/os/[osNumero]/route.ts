import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { validateMaticUser } from '@/lib/auth/matic-auth'
import { registrarAtividadeConferencia } from '@/lib/recebimento/timer-activity'
import { criarVerificadorPermissoesRecebimento } from '@/lib/recebimento/permissoes-servidor'
import { escritasAtomicasDevAtivas, falhaEscritaAtomica } from '@/lib/recebimento/escritas-atomicas'
import { fronteiraTemporalRecebimentoHabilitada } from '@/lib/recebimento/acesso-temporal'

// PATCH /api/recebimento/[id]/os/[osNumero] — update OS volumes and divergência
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; osNumero: string }> }
) {
  const auth = await validateMaticUser()
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.status === 503 ? auth.message : 'Acesso negado' }, { status: auth.status ?? 403 })
  }

  const { id, osNumero } = await params
  const auxiliar = fronteiraTemporalRecebimentoHabilitada() ? (await import('@/lib/recebimento/auxiliar-continuado')).criarAuxiliarContinuado('os', id) : null
  const exigirRecebimento = auxiliar?.exigir ?? criarVerificadorPermissoesRecebimento()
  let body: Record<string, unknown>
  try { body = await request.json() } catch {
    return NextResponse.json({ error:'Quantidade inválida' },{status:400})
  }
  if (!body || typeof body !== 'object' || !Number.isInteger(body.volumes_recebidos)) {
    return NextResponse.json({ error:'volumes_recebidos é obrigatório e deve ser inteiro' },{status:400})
  }
  const temDivergencia = 'divergencia_tipo' in body || 'divergencia_obs' in body
  let somenteDivergencia = false
  if (temDivergencia) {
    const negada = await exigirRecebimento('recebimento.divergencias_gerenciar','/recebimento/[id]')
    if (negada) return negada
    const semConferencia = await exigirRecebimento('recebimento.conferir','/recebimento/[id]')
    if (semConferencia) {
      if (semConferencia.status !== 403) return semConferencia
      somenteDivergencia = true
    }
  } else {
    const negativa = await exigirRecebimento('recebimento.conferir','/recebimento/[id]')
    if (negativa) return negativa
  }
  const alteracao: Record<string,unknown> = {
    ...body, volumes_recebidos:Math.max(0,body.volumes_recebidos as number),
    volumes_previstos:body.volumes_previstos || 0, somente_divergencia:somenteDivergencia,
  }
  if (auxiliar) {
    const resultado = await auxiliar.executar({ tipo:'os',recebimentoId:id,osNumero,alteracao })
    if ('response' in resultado && resultado.response) return resultado.response
    const {data,error} = resultado
    if (error || !data || typeof data!=='object' || Array.isArray(data) || typeof data.id!=='string' || !('pausa_criada' in data)) return falhaEscritaAtomica(error?.code)
    return NextResponse.json(data)
  }
  const supabase = await createClient()
  const atomico = escritasAtomicasDevAtivas()
  let data: Record<string,unknown> | null, error: {code:string} | null
  try { ({data,error} = await supabase.rpc(atomico ? 'salvar_recebimento_os_com_atividade' : 'salvar_recebimento_os',{
    p_recebimento_id:id,p_os_numero:osNumero,p_alteracao:alteracao,
  })) } catch { return falhaEscritaAtomica() }
  if (error) {
    const status: Record<string,number> = { PT400:400, PT403:403, PT404:404, PT409:409, '22007':400, '22008':400, '22P02':400, '22003':400, '23514':400 }
    const mensagens: Record<number,string> = {
      400:'Revise a quantidade e a divergência informadas.',403:'Acesso negado',404:'Recebimento não encontrado.',
      409:'A OS foi alterada ou o recebimento não está aberto. Consulte o estado salvo antes de continuar.',
    }
    const codigo = status[error.code] ?? 500
    if (codigo === 500) console.error('[RECEBIMENTO OS] Falha ao salvar conferência',{recebimentoId:id,osNumero,code:error.code})
    return NextResponse.json({error:mensagens[codigo] ?? 'Não foi possível confirmar o salvamento. Consulte o estado da OS antes de tentar novamente.'},{status:codigo})
  }
  // O absoluto já foi salvo. Uma falha posterior no timer não pode incentivar
  // reenvio nem esconder o estado confirmado da conferência.
  if (atomico) {
    if (!data || typeof data.id!=='string' || !('pausa_criada' in data)) return falhaEscritaAtomica()
    return NextResponse.json(data)
  }
  let pausaCriada = null
  try { pausaCriada = (await registrarAtividadeConferencia(supabase,id)).pausaCriada } catch (error) {
    console.error('[RECEBIMENTO OS] Conferência salva; atividade não confirmada',{recebimentoId:id,osNumero,error})
  }
  return NextResponse.json({...data,pausa_criada:pausaCriada})
}

export { PATCH as POST }
