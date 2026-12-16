import { NextRequest, NextResponse } from 'next/server'
import { requireModuleAccess } from '@/lib/auth/module-access'
import { exigirCapacidade } from '@/lib/auth/permissoes/migracao-servidor'
import { createServiceClient } from '@/lib/supabase/service'
import { CAPACIDADES_CONTROLE, type AcaoControleAdministrativo } from './permissoes-controle'

export type { AcaoControleAdministrativo } from './permissoes-controle'
const uuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v)

export async function controlarAtendimentoAdministrativo(request: NextRequest, sessaoId: string, acao: AcaoControleAdministrativo) {
  const access = await requireModuleAccess('pos_venda_atendimento_automatico')
  if (!access.ok) return access.response
  const negada = await exigirCapacidade(access, CAPACIDADES_CONTROLE[acao])
  if (negada) return negada
  const operacao = request.headers.get('Idempotency-Key') ?? crypto.randomUUID()
  if (!uuid(sessaoId) || !uuid(operacao)) return NextResponse.json({ ok: false, message: 'Identificação inválida.' }, { status: 400 })
  try {
    const { data, error } = await createServiceClient().rpc('controlar_atendimento_automatico', {
      p_sessao: sessaoId, p_executor: access.allowedUser.id, p_acao: acao, p_operacao: operacao,
    })
    if (error) {
      const status = error.code === '42501' ? 403 : error.code === 'P0002' ? 404 : error.code === '22023' ? 400 : 503
      console.error('[ATENDIMENTO CONTROLE] Operação não confirmada', { sessaoId, acao, codigo: error.code })
      return NextResponse.json({ ok: false, message: status === 404 ? 'Sessão não encontrada.' : status === 400 ? 'A operação não corresponde ao estado atual da sessão.' : 'Não foi possível confirmar a operação. Tente novamente.' }, { status })
    }
    if (data?.ok !== true) throw Error('controle_retorno_invalido')
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    console.error('[ATENDIMENTO CONTROLE] Resposta não confirmada', { sessaoId, acao })
    return NextResponse.json({ ok: false, message: 'Não foi possível confirmar a operação. Tente novamente.' }, { status: 503 })
  }
}
