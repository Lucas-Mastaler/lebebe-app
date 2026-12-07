import type { createClient } from '@/lib/supabase/server'

export interface ConferenciaOS {
  os_numero: string
  volumes_previstos: number
  volumes_recebidos: number
  divergencia_tipo: string | null
}

export interface NotaComAssistencias {
  nfe: { is_os: boolean | null; nfe_assistencias: Array<{ os_oc_numero: string }> } | null
}

export function selecionarOSRecebidas(notas: NotaComAssistencias[], conferencias: ConferenciaOS[]): string[] {
  const vinculadas = new Set(notas.flatMap(nota => nota.nfe?.is_os
    ? nota.nfe.nfe_assistencias.map(assistencia => assistencia.os_oc_numero)
    : []))
  return [...new Set(conferencias.filter(os =>
    /^\d{4}$/.test(os.os_numero) && vinculadas.has(os.os_numero) &&
    Number.isInteger(os.volumes_previstos) && os.volumes_previstos > 0 &&
    os.volumes_recebidos === os.volumes_previstos && os.divergencia_tipo === null
  ).map(os => os.os_numero))]
}

// Paginar evita que o limite da Data API omita conferências ou notas.
export async function carregarOSRecebidas(
  supabase: Awaited<ReturnType<typeof createClient>>,
  recebimentoId: string,
): Promise<string[]> {
  const notas: NotaComAssistencias[] = []
  const conferencias: ConferenciaOS[] = []
  const tamanhoPagina = 500
  for (let inicio = 0; ; inicio += tamanhoPagina) {
    const { data, error } = await supabase.from('recebimento_nfes')
      .select('nfe_id, nfe:nfe_id(is_os, nfe_assistencias(os_oc_numero))')
      .eq('recebimento_id', recebimentoId).order('nfe_id').range(inicio, inicio + tamanhoPagina - 1)
    if (error) {
      console.error('[LOG][AGENDA-OS]', { recebimentoId, etapa: 'consultar_notas', codigo: error.code })
      throw new Error('Falha ao consultar notas das assistências')
    }
    notas.push(...((data || []) as unknown as NotaComAssistencias[]))
    if (!data || data.length < tamanhoPagina) break
  }
  for (let inicio = 0; ; inicio += tamanhoPagina) {
    const { data, error } = await supabase.from('recebimento_os')
      .select('os_numero, volumes_previstos, volumes_recebidos, divergencia_tipo')
      .eq('recebimento_id', recebimentoId).order('os_numero').range(inicio, inicio + tamanhoPagina - 1)
    if (error) {
      console.error('[LOG][AGENDA-OS]', { recebimentoId, etapa: 'consultar_conferencia', codigo: error.code })
      throw new Error('Falha ao consultar conferência das assistências')
    }
    conferencias.push(...(data || []))
    if (!data || data.length < tamanhoPagina) break
  }
  return selecionarOSRecebidas(notas, conferencias)
}
