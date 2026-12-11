import { exigirPermissaoRecebimento } from '@/lib/recebimento/permissoes-servidor'
import { NextRequest, NextResponse } from 'next/server'
import { validateMaticUser } from '@/lib/auth/matic-auth'
import { createClient } from '@/lib/supabase/server'
import { ErroRecebimentoAgenda, sincronizarAgendaRecebimento } from '@/lib/recebimento/sincronizar-agenda'

// POST { simulacao: true } consulta sem escrever; {} reprocessa somente a agenda.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await validateMaticUser()
  if (!auth.authorized) return NextResponse.json({ error: auth.status === 503 ? auth.message : 'Acesso negado' }, { status: auth.status ?? 403 })
  const negativa = await exigirPermissaoRecebimento('recebimento.agenda_sincronizar','/recebimento/[id]')
  if (negativa) return negativa
  const { id } = await params
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: 'Identificador de recebimento inválido' }, { status: 400 })
  }
  let body: { simulacao?: boolean }
  try {
    body = await request.json()
    if (!body || typeof body !== 'object' || Array.isArray(body) || (body.simulacao !== undefined && typeof body.simulacao !== 'boolean')) {
      throw new Error('Corpo inválido')
    }
  } catch {
    return NextResponse.json({ error: 'Envie um objeto JSON com simulacao booleano opcional' }, { status: 400 })
  }
  try {
    const resultado = await sincronizarAgendaRecebimento(await createClient(), id, { simulacao: body.simulacao })
    return NextResponse.json({ agenda: resultado })
  } catch (erro) {
    console.error('[LOG][AGENDA-OS]', { recebimentoId: id, etapa: 'selecao', status: 'erro' })
    return NextResponse.json({ error: erro instanceof ErroRecebimentoAgenda ? erro.message : 'Falha ao consultar assistências recebidas' },
      { status: erro instanceof ErroRecebimentoAgenda ? erro.status : 500 })
  }
}
