import { exigirPermissaoRecebimento } from '@/lib/recebimento/permissoes-servidor'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { validateMaticUser } from '@/lib/auth/matic-auth'

// PATCH /api/recebimento/[id]/timer - update timer state
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await validateMaticUser()
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.status === 503 ? auth.message : 'Acesso negado' }, { status: auth.status ?? 403 })
  }
  const negativa = await exigirPermissaoRecebimento('recebimento.timer_operar','/recebimento/[id]')
  if (negativa) return negativa

  const { id } = await params
  const body = await request.json()
  const supabase = await createClient()

  // Uma TX: pai aberto sob lock, clock do banco e fórmula legada.
  const { data, error } = await supabase.rpc('controlar_timer_recebimento', {
    p_recebimento: id, p_rodando: body.timer_rodando === undefined ? null : body.timer_rodando === true,
  })
  if (error) {
    const mensagens: Record<string, string> = { recebimento_fechado:'Recebimento já está fechado', campo_ausente:'Nenhum campo para atualizar' }
    if (error.code === 'PT404') return NextResponse.json({ error:'Recebimento não encontrado' }, { status:404 })
    if (error.code === 'PT403') return NextResponse.json({ error:'Acesso negado' }, { status:403 })
    if (error.code === 'PT400' && mensagens[error.message]) return NextResponse.json({ error:mensagens[error.message] }, { status:400 })
    console.error('[RECEBIMENTO TIMER] Controle não confirmado', { code: /^[A-Z0-9]{5}$/.test(error.code ?? '') ? error.code : 'RPC_ERRO' })
    return NextResponse.json({ error:'Não foi possível confirmar o timer. Consulte o estado salvo antes de tentar novamente.' }, { status:503 })
  }
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Object.hasOwn(data,'timer_rodando') || !Number.isInteger(data.timer_segundos_totais)) {
    return NextResponse.json({ error:'Não foi possível confirmar o timer. Consulte o estado salvo antes de tentar novamente.' }, { status:503 })
  }

  console.log(`[LOG] Timer do recebimento ${id} atualizado por ${auth.email}`)
  return NextResponse.json(data)
}
