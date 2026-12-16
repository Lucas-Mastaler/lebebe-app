import { exigirPermissaoRecebimento } from '@/lib/recebimento/permissoes-servidor'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { validateMaticUser } from '@/lib/auth/matic-auth'
import { fronteiraTemporalRecebimentoHabilitada } from '@/lib/recebimento/acesso-temporal'
import { criarVerificadorPermissoesRecebimento } from '@/lib/recebimento/permissoes-servidor'

async function executarPiloto(id: string, consulta: boolean) {
  const leitor = (await import('@/lib/auth/sessao-confiavel')).criarLeitorSessaoConfiavelPorRequisicao()
  const negativa = await criarVerificadorPermissoesRecebimento({ tipo: consulta ? 'cancelreceipt' : 'cancel_sql', recebimentoId: id }, leitor)('recebimento.cancelar', '/recebimento/[id]')
  if (negativa) return negativa
  const chamada = await leitor.comCancelamentoAutenticado({ tipo: consulta ? 'consultar' : 'cancelar', recebimentoId: id }, cap => cap.executar())
  const resultado = chamada.ok ? chamada.valor : chamada
  if (!resultado.ok) return NextResponse.json({ error: resultado.status === 503
    ? 'Não foi possível confirmar o cancelamento. Consulte o estado salvo antes de tentar novamente.'
    : 'Cancelamento não confirmado. Consulte o estado salvo.' }, { status: resultado.status, headers: { 'Cache-Control': 'no-store' } })
  return NextResponse.json(consulta ? { recebimento_id: resultado.recebimentoId, confirmado: resultado.confirmado }
    : { status: 'cancelado', efeito_novo: resultado.efeitoNovo, reconciliado: !resultado.efeitoNovo,
      message: resultado.efeitoNovo ? 'Recebimento cancelado com sucesso' : 'Cancelamento anterior confirmado; nenhum novo efeito foi executado.' },
  { headers: { 'Cache-Control': 'no-store' } })
}

// Fato próprio, não concede detalhes nem autoriza outra operação.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!fronteiraTemporalRecebimentoHabilitada()) return new NextResponse(null, { status: 404 })
  const auth = await validateMaticUser()
  if (!auth.authorized) return NextResponse.json({ error: 'Acesso não confirmado' }, { status: auth.status ?? 403 })
  return executarPiloto((await params).id, true)
}

// POST /api/recebimento/[id]/cancelar
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await validateMaticUser()
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.status === 503 ? auth.message : 'Acesso negado' }, { status: auth.status ?? 403 })
  }
  if (fronteiraTemporalRecebimentoHabilitada()) return executarPiloto((await params).id, false)
  const negativa = await exigirPermissaoRecebimento('recebimento.cancelar','/recebimento/[id]')
  if (negativa) return negativa

  const { id } = await params
  const supabase = await createClient()

  // Verify recebimento exists and is open
  const { data: rec } = await supabase
    .from('recebimentos')
    .select('status')
    .eq('id', id)
    .single()

  if (!rec) {
    return NextResponse.json({ error: 'Recebimento não encontrado' }, { status: 404 })
  }

  if (rec.status !== 'aberto') {
    return NextResponse.json({ error: 'Recebimento não está aberto' }, { status: 400 })
  }

  // Revalidar na escrita: um fechamento pode ter vencido depois do preflight.
  const { data: cancelado, error } = await supabase
    .from('recebimentos')
    .update({
      status: 'cancelado',
      data_fim: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('status', 'aberto')
    .select('id')
    .maybeSingle()

  if (error) {
    console.error('[LOG] Erro ao cancelar recebimento:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (!cancelado) {
    return NextResponse.json({ error: 'Recebimento não está aberto' }, { status: 400 })
  }

  console.log(`[LOG] Recebimento ${id} cancelado por ${auth.email}`)

  return NextResponse.json({ message: 'Recebimento cancelado com sucesso' })
}
