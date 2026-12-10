import { exigirPermissaoRecebimento } from '@/lib/recebimento/permissoes-servidor'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { validateMaticUser } from '@/lib/auth/matic-auth'
import { fronteiraTemporalRecebimentoHabilitada } from '@/lib/recebimento/acesso-temporal'

// UUID input/output equivalentes ao tipo PG: caixa, braces e hífens opcionais.
// Inválido vira NULL para manter a prioridade de erros dentro da RPC sob lock.
function uuidParaRpc(valor: unknown): string | null {
  if (typeof valor !== 'string') return null
  const raw = valor.startsWith('{') && valor.endsWith('}') ? valor.slice(1,-1) : valor
  if (!/^[a-f0-9]{4}(?:-?[a-f0-9]{4}){7}$/i.test(raw)) return null
  const hex = raw.replaceAll('-','').toLowerCase()
  return hex.slice(0,8)+'-'+hex.slice(8,12)+'-'+hex.slice(12,16)+'-'+hex.slice(16,20)+'-'+hex.slice(20)
}

// PATCH /api/recebimento/[id]/timer - update timer state
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await validateMaticUser()
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.status === 503 ? auth.message : 'Acesso negado' }, { status: auth.status ?? 403 })
  }
  const piloto = fronteiraTemporalRecebimentoHabilitada()
  const negativa = piloto ? null : await exigirPermissaoRecebimento('recebimento.timer_operar','/recebimento/[id]')
  if (negativa) return negativa

  const { id } = await params
  const recebimentoUuid = uuidParaRpc(id)
  const body = await request.json()
  // Uma TX: pai aberto sob lock, clock do banco e fórmula legada.
  const resultado = piloto
    ? await (await import('@/lib/recebimento/controle-continuado')).executarControleContinuado({ tipo: 'timer', recebimentoId: recebimentoUuid ?? id, rodando: body.timer_rodando === undefined ? null : body.timer_rodando === true })
    : await (await createClient()).rpc('controlar_timer_recebimento', {
    p_recebimento: recebimentoUuid, p_rodando: body.timer_rodando === undefined ? null : body.timer_rodando === true,
  })
  if ('response' in resultado && resultado.response) return resultado.response
  const { data, error } = resultado
  if (error) {
    const mensagens: Record<string, string> = { recebimento_fechado:'Recebimento já está fechado', campo_ausente:'Nenhum campo para atualizar' }
    if (error.code === 'PT404') return NextResponse.json({ error:'Recebimento não encontrado' }, { status:404 })
    if (error.code === 'PT403') return NextResponse.json({ error:'Acesso negado' }, { status:403 })
    if (error.code === 'PT400' && mensagens[error.message]) return NextResponse.json({ error:mensagens[error.message] }, { status:400 })
    console.error('[RECEBIMENTO TIMER] Controle não confirmado', { code: /^[A-Z0-9]{5}$/.test(error.code ?? '') ? error.code : 'RPC_ERRO' })
    return NextResponse.json({ error:'Não foi possível confirmar o timer. Consulte o estado salvo antes de tentar novamente.' }, { status:503 })
  }
  if (!recebimentoUuid || !data || typeof data !== 'object' || Array.isArray(data) || !Object.hasOwn(data,'timer_rodando') || !Number.isInteger(data.timer_segundos_totais)) {
    return NextResponse.json({ error:'Não foi possível confirmar o timer. Consulte o estado salvo antes de tentar novamente.' }, { status:503 })
  }

  console.log(`[LOG] Timer do recebimento ${id} atualizado por ${auth.email}`)
  return NextResponse.json(data)
}
