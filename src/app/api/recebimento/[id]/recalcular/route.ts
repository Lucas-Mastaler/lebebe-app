import { exigirPermissaoRecebimento } from '@/lib/recebimento/permissoes-servidor'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { validateMaticUser } from '@/lib/auth/matic-auth'
import { escritasAtomicasDevAtivas, falhaEscritaAtomica } from '@/lib/recebimento/escritas-atomicas'
import { fronteiraTemporalRecebimentoHabilitada } from '@/lib/recebimento/acesso-temporal'

// POST /api/recebimento/[id]/recalcular — recalculate volumes_recebidos_total for all items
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
    const auxiliar = (await import('@/lib/recebimento/auxiliar-continuado')).criarAuxiliarContinuado('recalculo', id)
    const negativa = await auxiliar.exigir('recebimento.conferir','/recebimento/[id]')
    if (negativa) return negativa
    const resultado = await auxiliar.executar({tipo:'recalculo',recebimentoId:id})
    if ('response' in resultado && resultado.response) return resultado.response
    const {data,error} = resultado
    if (error || !data || typeof data!=='object' || Array.isArray(data) || typeof data.itens_atualizados!=='number' || !Number.isInteger(data.itens_atualizados) || data.itens_atualizados<0 || data.erros!==0) return falhaEscritaAtomica(error?.code)
    return NextResponse.json(data)
  }
  const negativa = await exigirPermissaoRecebimento('recebimento.conferir','/recebimento/[id]')
  if (negativa) return negativa

  const supabase = await createClient()
  if (escritasAtomicasDevAtivas()) {
    try {
      const {data,error} = await supabase.rpc('recalcular_recebimento_atomico',{p_recebimento:id})
      if (error || !data || typeof data!=='object' || Array.isArray(data)
        || !Number.isInteger(data.itens_atualizados) || data.itens_atualizados<0 || data.erros!==0) return falhaEscritaAtomica(error?.code)
      return NextResponse.json(data)
    } catch { return falhaEscritaAtomica() }
  }

  // Get all items from this recebimento
  const { data: itens, error: itensError } = await supabase
    .from('recebimento_itens')
    .select('id')
    .eq('recebimento_id', id)

  if (itensError) {
    console.error('[LOG] Erro ao buscar itens:', itensError)
    return NextResponse.json({ error: itensError.message }, { status: 500 })
  }

  let updated = 0
  let errors = 0

  for (const item of (itens || [])) {
    // Get all volumes for this item
    const { data: volumes } = await supabase
      .from('recebimento_item_volumes')
      .select('qtd_recebida')
      .eq('recebimento_item_id', item.id)

    // Calculate total received
    const totalRecebido = (volumes || []).reduce((sum, v) => sum + v.qtd_recebida, 0)

    // Update item
    const { error: updateError } = await supabase
      .from('recebimento_itens')
      .update({ volumes_recebidos_total: totalRecebido })
      .eq('id', item.id)

    if (updateError) {
      console.error('[LOG] Erro ao atualizar item:', item.id, updateError)
      errors++
    } else {
      updated++
      console.log('[LOG] Item atualizado:', item.id, '→ volumes_recebidos_total:', totalRecebido)
    }
  }

  console.log(`[LOG] Recálculo concluído: ${updated} itens atualizados, ${errors} erros`)

  return NextResponse.json({
    message: 'Recálculo concluído',
    itens_atualizados: updated,
    erros: errors,
  })
}
