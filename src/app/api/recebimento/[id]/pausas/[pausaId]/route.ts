import { exigirPermissaoRecebimento } from '@/lib/recebimento/permissoes-servidor'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { validateMaticUser } from '@/lib/auth/matic-auth'
// Normalização de Date mantém os formatos aceitos pelo helper legado.
// É período editado, nunca fonte do relógio de atualização do banco.
function periodoParaRpc(valor: unknown): string | null {
  if (!valor) return null
  try { const d = new Date(valor as string); return Number.isNaN(d.getTime()) ? 'invalido' : d.toISOString() } catch { return 'invalido' }
}

// PATCH /api/recebimento/[id]/pausas/[pausaId] — aplica ou muda a decisão do
// operador sobre uma pausa revisável (SIM / NÃO / EDITAR PERÍODO).
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; pausaId: string }> }
) {
  const auth = await validateMaticUser()
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.status === 503 ? auth.message : 'Acesso negado' }, { status: auth.status ?? 403 })
  }
  const negativa = await exigirPermissaoRecebimento('recebimento.tempo_revisar','/recebimento/[id]')
  if (negativa) return negativa

  const { id, pausaId } = await params
  const body = await request.json().catch(() => ({}))
  const supabase = await createClient()

  const { data, error } = await supabase.rpc('revisar_pausa_recebimento', {
    p_recebimento:id, p_pausa:pausaId, p_decisao:typeof body.decisao === 'string' ? body.decisao : null,
    p_inicio:periodoParaRpc(body.periodo_trabalhado_inicio), p_fim:periodoParaRpc(body.periodo_trabalhado_fim),
  })
  if (error) {
    const mensagens: Record<string,string> = {
      recebimento_fechado:'Recebimento já está fechado', decisao_invalida:'Decisão inválida', pausa_ausente:'Pausa não encontrada.',
      inicio_ausente:'Informe o início do período trabalhado.', fim_ausente:'Informe o fim do período trabalhado.',
      inicio_invalido:'Início do período inválido.', fim_invalido:'Fim do período inválido.',
      ordem_invalida:'O fim precisa ser posterior ao início.', periodo_fora_janela:'O período informado precisa estar dentro da janela da pausa.',
    }
    if (error.code === 'PT404') return NextResponse.json({ error:'Recebimento não encontrado' }, { status:404 })
    if (error.code === 'PT403') return NextResponse.json({ error:'Acesso negado' }, { status:403 })
    if (error.code === 'PT400' && mensagens[error.message]) return NextResponse.json({ error:mensagens[error.message] }, { status:400 })
    console.error('[RECEBIMENTO PAUSA] Decisão não confirmada', { code: /^[A-Z0-9]{5}$/.test(error.code ?? '') ? error.code : 'RPC_ERRO' })
    return NextResponse.json({ error:'Erro ao salvar a decisão.' }, { status:400 })
  }
  if (!data || typeof data !== 'object' || Array.isArray(data) || data.id !== pausaId || data.recebimento_id !== id || data.status !== 'revisado') {
    return NextResponse.json({ error:'Erro ao salvar a decisão.' }, { status:400 })
  }

  console.log(`[LOG] Pausa ${pausaId} do recebimento ${id} atualizada por ${auth.email}`)
  return NextResponse.json(data)
}
