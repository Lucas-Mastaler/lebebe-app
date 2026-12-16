import { previewProtegido } from '@/lib/preview/transporte'
import { NextResponse } from 'next/server'
import type { RequireAuthenticatedUserSuccess } from '@/lib/auth/api-auth'
import type { criarLeitorSessaoConfiavelPorRequisicao } from '@/lib/auth/sessao-confiavel'
import { isMaticEmail } from '@/lib/auth/matic-emails'

export type LeitorTemporalRecebimento = ReturnType<typeof criarLeitorSessaoConfiavelPorRequisicao>
export type EscopoTemporalRecebimento = Readonly<{ tipo: 'ordinary' }>
  | Readonly<{ tipo: 'delta6' | 'receipt6' | 'detailentity' | 'timer_sql' | 'pausa_sql' | 'finalreceipt' | 'finalizeentity'
    | 'item_sql' | 'os_sql' | 'bulk_sql' | 'recalculo_sql' | 'inatividade_sql' | 'cancel_sql' | 'cancelreceipt' | 'contextreceipt'; recebimentoId: string }>
export type ResultadoTemporalRecebimento =
  | Readonly<{ ok: true; modo: 'legado' | 'janela' | 'continuidade' | 'recibo' | 'delta_sql' | 'controle_sql' | 'recibo_final' | 'finalizacao_sql' | 'auxiliar_sql' | 'cancelamento_sql' | 'recibo_cancelamento'; horarioValidado: boolean }>
  | Readonly<{ ok: false; response: NextResponse }>

// Guard leve antes do import server-only. OFF não acrescenta Auth/queries ao legado.
// O adapter repete o gate completo, incluindo a chave pública, antes do transporte.
export function fronteiraTemporalRecebimentoHabilitada(env = process.env) {
  return ((env.NODE_ENV === 'development' && !env.VERCEL && !env.VERCEL_ENV) || previewProtegido(env))
    && env.LEBEBE_ENV === 'development' && env.LEBEBE_EXPECTED_SUPABASE_REF === 'lwsahhiivxewvwlctppx'
    && env.NEXT_PUBLIC_SUPABASE_URL === 'https://lwsahhiivxewvwlctppx.supabase.co'
    && env.LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB === 'true'
}
const negar = (status: 400 | 401 | 403 | 503): ResultadoTemporalRecebimento => ({ ok: false,
  response: NextResponse.json({ error: status === 503 ? 'Não foi possível confirmar o acesso temporal' : 'Acesso negado' }, { status, headers: { 'Cache-Control': 'no-store' } }) })
const permitir = (modo: 'legado' | 'janela' | 'continuidade' | 'recibo' | 'delta_sql' | 'controle_sql' | 'recibo_final' | 'finalizacao_sql' | 'auxiliar_sql' | 'cancelamento_sql' | 'recibo_cancelamento', horarioValidado: boolean): ResultadoTemporalRecebimento => Object.freeze({ ok: true, modo, horarioValidado })
function escopoValido(e: EscopoTemporalRecebimento) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) return false
  if (e.tipo === 'ordinary') return Object.keys(e).join(',') === 'tipo'
  return ['delta6','receipt6','detailentity','timer_sql','pausa_sql','finalreceipt','finalizeentity','item_sql','os_sql','bulk_sql','recalculo_sql','inatividade_sql','cancel_sql','cancelreceipt','contextreceipt'].includes(e.tipo) && Object.keys(e).sort().join(',') === 'recebimentoId,tipo'
    && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(e.recebimentoId)
}

// Uma instância por request: o caller pode compartilhar o leitor com o comando,
// nunca token/client ou uma decisão booleana global entre entidades/sessões.
export async function autorizarAcessoTemporalRecebimento(
  auth: RequireAuthenticatedUserSuccess,
  escopo: EscopoTemporalRecebimento = { tipo: 'ordinary' },
  leitorRecebido?: LeitorTemporalRecebimento,
): Promise<ResultadoTemporalRecebimento> {
  if (!fronteiraTemporalRecebimentoHabilitada()) return permitir('legado', false)
  if (auth.allowedUser?.role === 'superadmin') return permitir('legado', false)
  if (!escopoValido(escopo)) return negar(400)
  // A cópia impede que o caller troque a entidade enquanto uma leitura aguarda.
  const pedido: EscopoTemporalRecebimento = escopo.tipo === 'ordinary' ? { tipo: 'ordinary' }
    : { tipo: escopo.tipo, recebimentoId: escopo.recebimentoId.toLowerCase() }
  try {
    if (!auth.allowedUser?.ativo || !isMaticEmail(auth.email)) return negar(403)
    const { checkModuleAccess } = await import('@/lib/auth/module-access')
    const modulo = await checkModuleAccess('recebimento', { ...auth, allowedUser: auth.allowedUser })
    if (!modulo.ok) return negar(modulo.reason === 'unauthenticated' ? 401 : modulo.reason === 'error' ? 503 : 403)
    const leitor = leitorRecebido ?? (await import('@/lib/auth/sessao-confiavel')).criarLeitorSessaoConfiavelPorRequisicao()
    const sessao = await leitor.obter()
    if (!sessao.ok) return negar(sessao.status)
    if (auth.user.id.toLowerCase() !== sessao.authUserId || auth.email.toLowerCase() !== sessao.email) return negar(403)
    // Recibo histórico é apenas reconciliação própria, inclusive após fechamento.
    // A RPC getter valida o par e tuple. Não é uma dispensa temporal para DML.
    if (pedido.tipo === 'contextreceipt') return permitir('recibo', false)
    if (pedido.tipo === 'receipt6') return permitir('recibo', false)
    if (pedido.tipo === 'cancelreceipt') return permitir('recibo_cancelamento', false)
    if (pedido.tipo === 'cancel_sql') return permitir('cancelamento_sql', false)
    if (pedido.tipo === 'finalreceipt') return permitir('recibo_final', false)
    // Só o mutator SAMEJWT de seis argumentos decide janela/continuidade no
    // commit. Um reader FALSE não distingue contexto próprio obsoleto (410)
    // de ausente/foreign (403). Este précheck NÃO autoriza DML nem dá horário.
    if (pedido.tipo === 'delta6') return permitir('delta_sql', false)
    // O wrapper SQL de cada controle deriva o contexto e confirma os efeitos
    // na mesma TX. Este précheck não autoriza a RPC legada nem gravação direta.
    if (pedido.tipo === 'timer_sql' || pedido.tipo === 'pausa_sql') return permitir('controle_sql', false)
    if (['item_sql','os_sql','bulk_sql','recalculo_sql','inatividade_sql'].includes(pedido.tipo)) return permitir('auxiliar_sql', false)
    const janela = await leitor.comJanelaRecebimentoAutenticada(cap => cap.executar())
    if (!janela.ok) return negar(janela.status)
    if (!janela.valor?.ok) return negar(janela.valor?.status ?? 503)
    if (janela.valor.permitido === true) return pedido.tipo === 'finalizeentity' ? permitir('finalizacao_sql', false) : permitir('janela', true)
    if (janela.valor.permitido !== false) return negar(503)
    if (pedido.tipo === 'ordinary') return negar(403)
    const retomada = await leitor.comRetomadaAutenticada(pedido.recebimentoId, cap => cap.executar())
    if (!retomada.ok) return negar(retomada.status)
    if (!retomada.valor?.ok) return negar(retomada.valor?.status ?? 503)
    return retomada.valor.permitido === true ? pedido.tipo === 'finalizeentity' ? permitir('finalizacao_sql', false) : permitir('continuidade', true) : negar(retomada.valor.permitido === false ? 403 : 503)
  } catch { return negar(503) }
}
