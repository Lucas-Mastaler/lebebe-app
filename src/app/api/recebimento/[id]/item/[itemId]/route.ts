import { criarVerificadorPermissoesRecebimento } from '@/lib/recebimento/permissoes-servidor'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { validateMaticUser } from '@/lib/auth/matic-auth'
import { isMaticHomologacaoDev } from '@/lib/auth/matic-emails'
import { registrarAtividadeConferencia } from '@/lib/recebimento/timer-activity'
import { escritasAtomicasDevAtivas, falhaEscritaAtomica } from '@/lib/recebimento/escritas-atomicas'
import { fronteiraTemporalRecebimentoHabilitada } from '@/lib/recebimento/acesso-temporal'

// PATCH /api/recebimento/[id]/item/[itemId] — update local or divergência
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; itemId: string }> }
) {
  const auth = await validateMaticUser()
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.status === 503 ? auth.message : 'Acesso negado' }, { status: auth.status ?? 403 })
  }

  if (auth.email && isMaticHomologacaoDev(auth.email) && (!fronteiraTemporalRecebimentoHabilitada() || !escritasAtomicasDevAtivas())) {
    return NextResponse.json({ error: 'Edição indisponível na homologação sem proteção transacional.' }, { status: 503 })
  }

  const { id, itemId } = await params
  const auxiliar = fronteiraTemporalRecebimentoHabilitada() ? (await import('@/lib/recebimento/auxiliar-continuado')).criarAuxiliarContinuado('item', id) : null
  const exigirRecebimento = auxiliar?.exigir ?? criarVerificadorPermissoesRecebimento()
  const body = await request.json()

  const modificaLocal = ['corredor_final','nivel_final','prateleira_final','volumes_por_item'].some(campo => body[campo] !== undefined)
  const modificaDivergencia = ['divergencia_tipo','divergencia_obs','avaria_foto_url'].some(campo => body[campo] !== undefined)
  if (modificaLocal) {
    const negativa = await exigirRecebimento('recebimento.sku_editar','/recebimento/[id]')
    if (negativa) return negativa
  }
  if (modificaDivergencia) {
    const negativa = await exigirRecebimento('recebimento.divergencias_gerenciar','/recebimento/[id]')
    if (negativa) return negativa
  }
  if (!modificaLocal && !modificaDivergencia) {
    const negativa = await exigirRecebimento('recebimento.visualizar','/recebimento/[id]')
    if (negativa) return negativa
  }
  // Build update object with only allowed fields
  const updateFields: Record<string, unknown> = {}
  if (body.corredor_final !== undefined) updateFields.corredor_final = body.corredor_final
  if (body.nivel_final !== undefined) updateFields.nivel_final = body.nivel_final
  if (body.prateleira_final !== undefined) updateFields.prateleira_final = body.prateleira_final
  if (body.divergencia_tipo !== undefined) updateFields.divergencia_tipo = body.divergencia_tipo || null
  if (body.divergencia_obs !== undefined) updateFields.divergencia_obs = body.divergencia_obs || null
  if (body.avaria_foto_url !== undefined) updateFields.avaria_foto_url = body.avaria_foto_url || null

  const newVolumesPorItem = body.volumes_por_item !== undefined 
    ? Math.max(1, parseInt(body.volumes_por_item) || 1)
    : null

  if (auxiliar) {
    const resultado = await auxiliar.executar({ tipo:'item', recebimentoId:id, itemId, campos:{ ...updateFields,...(newVolumesPorItem===null?{}:{volumes_por_item:newVolumesPorItem}) } })
    if ('response' in resultado && resultado.response) return resultado.response
    const {data,error} = resultado
    if (error || !data || typeof data!=='object' || Array.isArray(data) || typeof data.id!=='string' || !('pausa_criada' in data)) return falhaEscritaAtomica(error?.code)
    return NextResponse.json(data)
  }

  const supabase = await createClient()
  if (!escritasAtomicasDevAtivas()) {
    const { data: rec } = await supabase.from('recebimentos').select('status').eq('id', id).single()
    if (!rec || rec.status !== 'aberto') return NextResponse.json({ error: 'Recebimento não está aberto' }, { status: 400 })
  }

  if (escritasAtomicasDevAtivas()) {
    try {
      const {data,error} = await supabase.rpc('editar_recebimento_item_atomico',{
        p_recebimento:id,p_item:itemId,p_campos:{...updateFields,...(newVolumesPorItem===null?{}:{volumes_por_item:newVolumesPorItem})},
      })
      if (error || !data || typeof data.id!=='string' || !('pausa_criada' in data)) return falhaEscritaAtomica(error?.code)
      return NextResponse.json(data)
    } catch { return falhaEscritaAtomica() }
  }

  // Handle volumes_por_item change FIRST (before updating item)
  // CRITICAL: Only reset if volumes_por_item CHANGED, not just if it was sent
  if (newVolumesPorItem !== null) {
    // Get current volumes_por_item and volumes_previstos_total to check if it changed
    const { data: currentItem, error: currentItemError } = await supabase
      .from('recebimento_itens')
      .select('volumes_por_item, volumes_previstos_total')
      .eq('id', itemId)
      .eq('recebimento_id', id)
      .single()

    // Nunca excluir volumes pelo ID antes de comprovar o vínculo com o pai.
    // Leitura inconclusiva não equivale a item com configuração padrão.
    if (currentItemError || !currentItem) {
      return NextResponse.json({ error: 'Não foi possível confirmar o produto neste recebimento.' }, { status: currentItemError ? 503 : 404 })
    }

    const currentVolumesPorItem = currentItem?.volumes_por_item || 1
    const currentVolumesPrevistosTotal = currentItem?.volumes_previstos_total || 0

    // Only proceed if value actually changed
    if (newVolumesPorItem !== currentVolumesPorItem) {
      console.log('[LOG] Atualizando volumes_por_item de', currentVolumesPorItem, 'para:', newVolumesPorItem)

      // Derivar quantidade total a partir do volumes_previstos_total atual e volumes_por_item atual.
      // Isso garante que itens agrupados de múltiplas NFs usem a quantidade total real,
      // não apenas a quantidade do primeiro nfe_item referenciado por nfe_item_id.
      const quantidadeTotal = currentVolumesPorItem > 0
        ? Math.round(currentVolumesPrevistosTotal / currentVolumesPorItem)
        : 0
      const newVolumesPrevistos = quantidadeTotal * newVolumesPorItem
      console.log('[LOG] Quantidade total (derivada):', quantidadeTotal, '| Volumes previstos total:', newVolumesPrevistos)

      // Use service client for volume operations (bypass RLS)
      const serviceClient = createServiceClient()

      // CRITICAL: Delete old volume records FIRST
      const { error: deleteError, count: deletedCount } = await serviceClient
        .from('recebimento_item_volumes')
        .delete({ count: 'exact' })
        .eq('recebimento_item_id', itemId)

      if (deleteError) {
        console.error('[LOG] Erro ao deletar volumes antigos:', deleteError)
        return NextResponse.json({ error: 'Erro ao deletar volumes: ' + deleteError.message }, { status: 500 })
      } else {
        console.log('[LOG] Volumes antigos deletados:', deletedCount)
      }

      // Create new volume records (1 per volume type)
      const newVolumes = []
      for (let v = 1; v <= newVolumesPorItem; v++) {
        newVolumes.push({
          recebimento_item_id: itemId,
          volume_numero: v,
          qtd_prevista: quantidadeTotal,
          qtd_recebida: 0,
        })
      }

      console.log('[LOG] Criando', newVolumes.length, 'novos volumes:', JSON.stringify(newVolumes))

      if (newVolumes.length > 0) {
        const { error: insertError, data: insertedVolumes } = await serviceClient
          .from('recebimento_item_volumes')
          .insert(newVolumes)
          .select()

        if (insertError) {
          console.error('[LOG] ERRO ao inserir volumes:', insertError)
          return NextResponse.json({ error: 'Erro ao criar volumes: ' + insertError.message }, { status: 500 })
        } else {
          console.log('[LOG] Volumes criados com sucesso:', insertedVolumes?.length || 0)
        }
      }

      // Now add to update fields
      updateFields.volumes_por_item = newVolumesPorItem
      updateFields.volumes_previstos_total = newVolumesPrevistos
      updateFields.volumes_recebidos_total = 0 // Reset received count
    } else {
      console.log('[LOG] volumes_por_item não mudou, mantendo:', currentVolumesPorItem)
    }
  }

  if (Object.keys(updateFields).length === 0) {
    return NextResponse.json({ error: 'Nenhum campo para atualizar' }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('recebimento_itens')
    .update(updateFields)
    .eq('id', itemId)
    .eq('recebimento_id', id)
    .select()
    .single()

  if (error) {
    console.error('[LOG] Erro ao atualizar item:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Register activity and auto-resume timer if needed
  const { pausaCriada } = await registrarAtividadeConferencia(supabase, id)

  console.log('[LOG] Item atualizado com sucesso:', data.id)
  return NextResponse.json({ ...data, pausa_criada: pausaCriada })
}
