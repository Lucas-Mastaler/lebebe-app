import { registroPodeFinalizar } from './finalizacao'
import { calcularEncerramentoPorInatividade } from './timer-activity'
import { existePausaPendente, somarSegundosReintegrados, type PausaParaCalculo } from './pausas-revisao'
import { precisaCorrecaoManual, validarCorrecaoManual, validarDuracaoManual } from './correcao-manual-tempo'

// Contrato preparatório de snapshot, não um DTO/schema do banco. Os totais dos
// itens normais precisam vir dos volumes reais, não do cache persistido.
export interface EntradaPlanoFinalizacao {
  referenciaIso: string
  recebimento: ({ status: string; timer_rodando: boolean | null }
    & Omit<Parameters<typeof calcularEncerramentoPorInatividade>[0], 'timer_rodando'>) | null
  itensNormais: ReadonlyArray<{
    id: string
    volumes_recebidos_total: number
    volumes_previstos_total: number
    divergencia_tipo: string | null
  }>
  registrosOS: ReadonlyArray<{
    os_numero: string
    volumes_recebidos: number
    volumes_previstos: number
    divergencia_tipo: string | null
  }>
  pausas: ReadonlyArray<PausaParaCalculo>
  manual: {
    duracaoSegundos?: unknown
    inicio?: string | null
    fim?: string | null
  }
}

export type ResultadoPlanoFinalizacao = {
  ok: false
  etapa: 'duracao_manual' | 'recebimento' | 'itens' | 'os' | 'pausas' | 'tempo'
  status: 400 | 404
  resposta: {
    error: string
    itens_pendentes?: string[]
    os_pendentes?: string[]
    requer_revisao_pausas?: true
    requer_correcao_manual?: true
    tempo_calculado_segundos?: number
  }
} | {
  ok: true
  referenciaIso: string
  tempoAutomaticoSegundos: number
  segundosReintegradosPausas: number
  duracaoOficialSegundos: number
  correcaoManualAplicada: boolean
  manualInicioIso: string | null
  manualFimIso: string | null
}

/**
 * Sem I/O, Date.now() ou persistência. Consumido pela finalização local com CAS.
 * Calcula o snapshot fornecido
 * supondo reconciliação bem-sucedida e sem mudança concorrente. O helper atual
 * de timer pode reler outro estado após perder CAS ou falhar na escrita; este
 * plano não representa esses caminhos, nem constitui autorização/lock/recibo.
 */
export function planejarFinalizacao(entrada: EntradaPlanoFinalizacao): ResultadoPlanoFinalizacao {
  const duracaoManual = entrada.manual.duracaoSegundos != null
    ? validarDuracaoManual(entrada.manual.duracaoSegundos) : null
  // A duração direta já é validada antes da leitura do recebimento no handler.
  if (duracaoManual && !duracaoManual.valido) {
    return { ok: false, etapa: 'duracao_manual', status: 400, resposta: { error: duracaoManual.erro } }
  }
  if (!entrada.recebimento) {
    return { ok: false, etapa: 'recebimento', status: 404, resposta: { error: 'Recebimento não encontrado' } }
  }
  const timer = entrada.recebimento
  if (timer.status !== 'aberto') {
    return { ok: false, etapa: 'recebimento', status: 400, resposta: { error: 'Recebimento já está fechado' } }
  }

  const itens = entrada.itensNormais.filter(i => !registroPodeFinalizar(i.volumes_recebidos_total, i.volumes_previstos_total, i.divergencia_tipo))
  if (itens.length) {
    return { ok: false, etapa: 'itens', status: 400, resposta: {
      error: `Existem ${itens.length} item(ns) incompleto(s) sem divergência registrada`, itens_pendentes: itens.map(i => i.id),
    } }
  }
  const os = entrada.registrosOS.filter(i => !registroPodeFinalizar(i.volumes_recebidos, i.volumes_previstos, i.divergencia_tipo))
  if (os.length) {
    return { ok: false, etapa: 'os', status: 400, resposta: {
      error: `Existem ${os.length} OS incompleta(s) sem divergência registrada`, os_pendentes: os.map(i => i.os_numero),
    } }
  }
  if (!duracaoManual && existePausaPendente([...entrada.pausas])) {
    return { ok: false, etapa: 'pausas', status: 400, resposta: {
      error: 'Existem períodos de pausa que precisam ser revisados antes de finalizar o recebimento.', requer_revisao_pausas: true,
    } }
  }

  const referencia = new Date(entrada.referenciaIso)
  if (!Number.isFinite(referencia.getTime()) || referencia.toISOString() !== entrada.referenciaIso) {
    // Erro do contrato puro de entrada; não define uma nova resposta HTTP.
    throw new RangeError('referenciaIso precisa ser um timestamp UTC canônico')
  }
  const encerramento = calcularEncerramentoPorInatividade({ ...timer, timer_rodando: timer.timer_rodando ?? false }, referencia)
  let tempoAutomaticoSegundos = encerramento.timer_segundos_totais
  if (!encerramento.expirou && timer.timer_rodando) {
    const inicioSegmento = new Date(timer.timer_ultima_acao as string)
    tempoAutomaticoSegundos += Math.max(0, Math.floor((referencia.getTime() - inicioSegmento.getTime()) / 1000))
  }
  const segundosReintegradosPausas = somarSegundosReintegrados([...entrada.pausas])
  const tempoEfetivoSegundos = tempoAutomaticoSegundos + segundosReintegradosPausas
  let duracaoOficialSegundos = tempoEfetivoSegundos
  let correcaoManualAplicada = false
  let manualInicioIso: string | null = null
  let manualFimIso: string | null = null
  if (duracaoManual?.valido) {
    duracaoOficialSegundos = duracaoManual.segundos
    correcaoManualAplicada = true
  } else if (precisaCorrecaoManual(tempoEfetivoSegundos)) {
    const validacao = validarCorrecaoManual({ inicio: entrada.manual.inicio, fim: entrada.manual.fim })
    if (!validacao.valido) {
      return { ok: false, etapa: 'tempo', status: 400, resposta: {
        error: validacao.erro, requer_correcao_manual: true, tempo_calculado_segundos: tempoEfetivoSegundos,
      } }
    }
    duracaoOficialSegundos = validacao.segundos
    correcaoManualAplicada = true
    manualInicioIso = validacao.inicioIso
    manualFimIso = validacao.fimIso
  }
  return { ok: true, referenciaIso: referencia.toISOString(), tempoAutomaticoSegundos,
    segundosReintegradosPausas, duracaoOficialSegundos, correcaoManualAplicada, manualInicioIso, manualFimIso }
}
