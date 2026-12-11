import { NextResponse } from 'next/server'
import { criarLeitorSessaoConfiavelPorRequisicao, type ComandoControleRecebimento } from '@/lib/auth/sessao-confiavel'
import { exigirPermissaoRecebimento } from './permissoes-servidor'

// Cada chamada cria seu leitor e capacidade. Os dois wrappers são os únicos
// destinos; não aceita nome de RPC, autorização booleana ou JWT do caller.
export async function executarControleContinuado(comando: ComandoControleRecebimento) {
  const leitor = criarLeitorSessaoConfiavelPorRequisicao()
  const timer = comando.tipo === 'timer'
  const negativa = await exigirPermissaoRecebimento(timer ? 'recebimento.timer_operar' : 'recebimento.tempo_revisar',
    '/recebimento/[id]', { tipo: timer ? 'timer_sql' : 'pausa_sql', recebimentoId: comando.recebimentoId }, leitor)
  if (negativa) return { response: negativa } as const
  const chamada = await leitor.comControleRecebimentoAutenticado(comando, cap => cap.executar())
  const resultado = chamada.ok ? chamada.valor : chamada
  if (resultado.ok) return { data: resultado.dados, error: null } as const
  if (resultado.status === 401) return { response: NextResponse.json({ error: 'Acesso negado' }, { status: 401 }) } as const
  return { data: null, error: { code: 'codigo' in resultado ? resultado.codigo : 'PT503', message: 'mensagem' in resultado ? resultado.mensagem : 'controle_indisponivel' } } as const
}
