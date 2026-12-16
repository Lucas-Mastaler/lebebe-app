import { autorizarAcessoTemporalRecebimento, fronteiraTemporalRecebimentoHabilitada, type EscopoTemporalRecebimento, type LeitorTemporalRecebimento } from './acesso-temporal'
import type { ChavePermissao } from '@/lib/auth/permissoes-app'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import { isMaticEmail } from '@/lib/auth/matic-emails'
import { criarMigracaoServidor, gatesConsulta, integracaoDevHabilitada } from '@/lib/auth/permissoes/migracao-servidor'
import { NextResponse } from 'next/server'

// Usar somente depois do guard legado Matic. A whitelist/RLS não é substituída
// por uma capacidade. Com ambos opt-ins OFF não acrescenta Auth/queries.
export function criarVerificadorPermissoesRecebimento(escopo: EscopoTemporalRecebimento = { tipo: 'ordinary' }, leitor?: LeitorTemporalRecebimento) {
  const escopoFixado = Object.freeze({ ...escopo })
  async function carregar() {
    const auth = await requireAuthenticatedUser({ requireAllowedUser:true, requireActive:true })
    if (!auth.ok) return auth
    const temporal = await autorizarAcessoTemporalRecebimento(auth, escopoFixado, leitor)
    return temporal.ok ? {ok:true as const,email:auth.email,temporal,migracao:integracaoDevHabilitada() ? criarMigracaoServidor(auth) : null} : temporal
  }
  let contexto: ReturnType<typeof carregar> | undefined
  return async (chave: ChavePermissao, rota = '/recebimento') => {
    if (!integracaoDevHabilitada() && !fronteiraTemporalRecebimentoHabilitada()) return null
    const acesso = await (contexto ??= carregar())
    if (!acesso.ok) return acesso.response
    // O horário ainda NÃO foi autorizado neste précheck. A única saída com
    // modo delta_sql é o callback conferirDeltaPiloto, que obrigatoriamente
    // usa o mutator6 SAMEJWT sem fallback4; SQL decide antes do efeito real.
    if ((acesso.temporal.modo === 'delta_sql' || acesso.temporal.modo === 'recibo')
      && (!leitor || chave !== 'recebimento.conferir' || rota !== '/recebimento/[id]')) {
      return NextResponse.json({ error: 'Acesso temporal não confirmado' }, { status: 503 })
    }
    if (acesso.temporal.modo === 'controle_sql' && (!leitor || rota !== '/recebimento/[id]'
      || (escopoFixado.tipo === 'timer_sql' ? chave !== 'recebimento.timer_operar'
        : escopoFixado.tipo === 'pausa_sql' ? chave !== 'recebimento.tempo_revisar' : true))) {
      return NextResponse.json({ error: 'Acesso temporal não confirmado' }, { status: 503 })
    }
    if ((acesso.temporal.modo === 'recibo_final' || acesso.temporal.modo === 'finalizacao_sql')
      && (!leitor || rota !== '/recebimento/[id]' || (acesso.temporal.modo === 'recibo_final'
        ? chave !== 'recebimento.finalizar'
        : !['recebimento.finalizar','recebimento.tempo_revisar','recebimento.divergencias_gerenciar'].includes(chave)))) {
      return NextResponse.json({ error: 'Acesso temporal não confirmado' }, { status: 503 })
    }
    if (['cancelamento_sql','recibo_cancelamento'].includes(acesso.temporal.modo)
      && (!leitor || rota !== '/recebimento/[id]' || chave !== 'recebimento.cancelar')) {
      return NextResponse.json({ error: 'Acesso temporal não confirmado' }, { status: 503 })
    }
    if (acesso.temporal.modo === 'auxiliar_sql') {
      const chaves: Readonly<Record<string, readonly string[]>> = {
        item_sql: ['recebimento.sku_editar','recebimento.divergencias_gerenciar','recebimento.visualizar'],
        os_sql: ['recebimento.conferir','recebimento.divergencias_gerenciar'],
        bulk_sql: ['recebimento.conferir'], recalculo_sql: ['recebimento.conferir'], inatividade_sql: ['recebimento.visualizar'],
      }
      if (!leitor || rota !== '/recebimento/[id]' || !chaves[escopoFixado.tipo]?.includes(chave)) {
        return NextResponse.json({ error: 'Acesso temporal não confirmado' }, { status: 503 })
      }
    }
    if (!acesso.migracao) return null
    const gates = { ...gatesConsulta(acesso.temporal.horarioValidado), whitelist:{aplica:true as const,permitido:isMaticEmail(acesso.email)} }
    return acesso.migracao.exigir(chave,gates,{modulo:'recebimento',rota})
  }
}

export function exigirPermissaoRecebimento(chave: ChavePermissao, rota = '/recebimento', escopo?: EscopoTemporalRecebimento, leitor?: LeitorTemporalRecebimento) {
  return criarVerificadorPermissoesRecebimento(escopo, leitor)(chave,rota)
}
