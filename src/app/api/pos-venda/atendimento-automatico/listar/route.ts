import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { NextRequest, NextResponse } from 'next/server'
import { requireModuleAccess } from '@/lib/auth/module-access'
import { createServiceClient } from '@/lib/supabase/service'
import { COLUNAS_SESSAO_LISTAGEM, projetarSessaoListagem } from '@/lib/atendimento-automatico/sessao-listagem-dto'

export async function GET(request: NextRequest) {
  const access = await requireModuleAccess('pos_venda_atendimento_automatico')
  if (!access.ok) return access.response
  const negativa = await exigirCapacidade(access, 'pos_venda_atendimento_automatico.visualizar', gatesConsulta(), { modulo: 'pos_venda_atendimento_automatico', rota: '/pos-venda/atendimento-automatico' })
  if (negativa) return negativa

  try {
    const supabase = createServiceClient()
    const { searchParams } = new URL(request.url)
    const status = searchParams.get('status')
    const tipoSolicitacao = searchParams.get('tipo_solicitacao')
    const busca = searchParams.get('busca')

    let query = supabase
      .from('atendimento_automatico_sessoes')
      .select(COLUNAS_SESSAO_LISTAGEM)
      .order('updated_at', { ascending: false })
      .limit(100)

    if (status) query = query.eq('status', status)
    if (tipoSolicitacao) query = query.eq('tipo_solicitacao', tipoSolicitacao)
    if (busca) {
      query = query.or(`telefone.ilike.%${busca}%,digisac_ticket_id.ilike.%${busca}%,digisac_contact_id.ilike.%${busca}%`)
    }

    const { data, error } = await query

    if (error) {
      console.error('[posvenda-listar] erro:', error)
      return NextResponse.json({ ok: false, message: 'Erro ao listar sessoes' }, { status: 500 })
    }

    const sessoesMascaradas = (data ?? []).map(projetarSessaoListagem)

    return NextResponse.json({ ok: true, sessoes: sessoesMascaradas })
  } catch (err) {
    console.error('[posvenda-listar] erro inesperado:', err)
    return NextResponse.json({ ok: false, message: 'Erro interno' }, { status: 500 })
  }
}
