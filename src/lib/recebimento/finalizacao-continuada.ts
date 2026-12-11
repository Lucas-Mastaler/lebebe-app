import { NextResponse } from 'next/server'
import type { ArgumentosFinalizacaoRecebimento, criarLeitorSessaoConfiavelPorRequisicao, ResultadoFinalizacaoRecebimento } from '@/lib/auth/sessao-confiavel'

type Leitor = ReturnType<typeof criarLeitorSessaoConfiavelPorRequisicao>

function falha(resultado: Exclude<ResultadoFinalizacaoRecebimento, { ok: true }>) {
  return NextResponse.json({ error: resultado.status === 503
    ? 'Não foi possível confirmar a finalização. Consulte o estado salvo antes de tentar novamente.'
    : resultado.status === 409 ? 'O recebimento mudou ou já foi finalizado. Consulte o estado salvo.' : 'Acesso à finalização não confirmado',
  }, { status: resultado.status, headers: { 'Cache-Control': 'no-store' } })
}

// Fato próprio do fechamento anterior. Não afirma sucesso do payload atual,
// entrega de integração nem autorização para outra operação.
export function respostaFinalizacaoReconciliada() {
  return NextResponse.json({ reconciliado: true, efeito_novo: false,
    message: 'Finalização anterior confirmada. O pedido atual não foi executado; consulte as integrações pendentes.' },
  { headers: { 'Cache-Control': 'no-store' } })
}

export async function consultarFinalizacaoContinuada(recebimentoId: string, leitor: Leitor) {
  const chamada = await leitor.comFinalizacaoAutenticada({ tipo: 'consultar', recebimentoId }, cap => cap.executar())
  const resultado = chamada.ok ? chamada.valor : chamada
  return resultado.ok ? { ok: true as const, confirmado: resultado.confirmado }
    : { ok: false as const, response: falha(resultado) }
}

// O caller exige escopo finalizeentity e capacidades antes de preparar o
// Snapshot. O SQL confirma novamente identidade, entidade e efeitos no commit.
export async function executarFinalizacaoContinuada(recebimentoId: string, argumentos: ArgumentosFinalizacaoRecebimento, leitor: Leitor) {
  const chamada = await leitor.comFinalizacaoAutenticada({ tipo: 'finalizar', recebimentoId, argumentos }, cap => cap.executar())
  const resultado = chamada.ok ? chamada.valor : chamada
  if (!resultado.ok) return { data: null, error: { code: 'codigo' in resultado ? resultado.codigo : resultado.status === 401 ? 'PT401' : 'PT503' } }
  return { data: { status: 'fechado', efeito_novo: resultado.efeitoNovo }, error: null }
}
