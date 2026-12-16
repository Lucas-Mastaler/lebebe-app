import { NextResponse } from 'next/server'
import { criarLeitorSessaoConfiavelPorRequisicao, type ComandoAuxiliarRecebimento, type TipoAuxiliarRecebimento } from '@/lib/auth/sessao-confiavel'
import { criarVerificadorPermissoesRecebimento } from './permissoes-servidor'

// O guard e o wrapper exato compartilham um único JWT verificado/fresco. A
// decisão temporal continua no SQL, junto da prova dos efeitos desta entidade.
export function criarAuxiliarContinuado(tipo: TipoAuxiliarRecebimento, recebimentoId: string) {
  const leitor = criarLeitorSessaoConfiavelPorRequisicao()
  const escopos = { item:'item_sql', os:'os_sql', bulk:'bulk_sql', recalculo:'recalculo_sql', inatividade:'inatividade_sql' } as const
  const exigir = criarVerificadorPermissoesRecebimento({ tipo: escopos[tipo], recebimentoId }, leitor)
  return {
    exigir,
    async executar(comando: ComandoAuxiliarRecebimento) {
      if (comando.tipo !== tipo || comando.recebimentoId !== recebimentoId) return { data: null, error: { code: 'PT503' } }
      const chamada = await leitor.comAuxiliarAutenticado(comando, cap => cap.executar())
      const resultado = chamada.ok ? chamada.valor : chamada
      if (resultado.ok) return { data: resultado.dados, error: null }
      if (resultado.status === 401) return { response: NextResponse.json({ error: 'Acesso negado' }, { status: 401 }) }
      return { data: null, error: { code: 'codigo' in resultado ? resultado.codigo : 'PT503' } }
    },
  }
}
