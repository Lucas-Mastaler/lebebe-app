import { exigirPermissaoRecebimento } from '@/lib/recebimento/permissoes-servidor'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { validateMaticUser } from '@/lib/auth/matic-auth'
import { verificarInatividade } from '@/lib/recebimento/timer-activity'
import { escritasAtomicasDevAtivas, falhaEscritaAtomica } from '@/lib/recebimento/escritas-atomicas'
import { fronteiraTemporalRecebimentoHabilitada } from '@/lib/recebimento/acesso-temporal'

// POST /api/recebimento/[id]/check-inactivity
// Verifica inatividade e pausa timer se necessário
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await validateMaticUser()
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.status === 503 ? auth.message : 'Acesso negado' }, { status: auth.status ?? 403 })
  }
  const { id } = await params
  if (fronteiraTemporalRecebimentoHabilitada()) {
    const auxiliar = (await import('@/lib/recebimento/auxiliar-continuado')).criarAuxiliarContinuado('inatividade', id)
    const negativa = await auxiliar.exigir('recebimento.visualizar','/recebimento/[id]')
    if (negativa) return negativa
    const resultado = await auxiliar.executar({tipo:'inatividade',recebimentoId:id})
    if ('response' in resultado && resultado.response) return resultado.response
    const {data,error} = resultado
    if (error || typeof data!=='boolean') return falhaEscritaAtomica(error?.code)
    return NextResponse.json({auto_paused:data,message:data?'Timer pausado por inatividade':'Sem inatividade detectada'})
  }
  const negativa = await exigirPermissaoRecebimento('recebimento.visualizar','/recebimento/[id]')
  if (negativa) return negativa

  const supabase = await createClient()
  if (escritasAtomicasDevAtivas()) {
    try {
      const {data,error} = await supabase.rpc('verificar_inatividade_recebimento_atomica',{p_recebimento:id})
      if (error || typeof data!=='boolean') return falhaEscritaAtomica(error?.code)
      return NextResponse.json({auto_paused:data,message:data?'Timer pausado por inatividade':'Sem inatividade detectada'})
    } catch { return falhaEscritaAtomica() }
  }

  const wasAutoPaused = await verificarInatividade(supabase, id)

  return NextResponse.json({ 
    auto_paused: wasAutoPaused,
    message: wasAutoPaused ? 'Timer pausado por inatividade' : 'Sem inatividade detectada'
  })
}
