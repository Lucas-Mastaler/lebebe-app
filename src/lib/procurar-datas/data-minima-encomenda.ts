import { dateToBr, dateToIso, parseBrDate } from '@/lib/design-system/dates'

export const INICIO_ENCOMENDAS_APOS_FERIAS = '2027-01-25'
export const PRAZO_ENCOMENDA_DIAS = 42

export function dataMinimaEncomenda(hoje = new Date()): string {
  const data = new Date(hoje)
  data.setDate(data.getDate() + PRAZO_ENCOMENDA_DIAS)
  const prazoNormal = dateToIso(data)
  return prazoNormal > INICIO_ENCOMENDAS_APOS_FERIAS ? prazoNormal : INICIO_ENCOMENDAS_APOS_FERIAS
}

export function validarDataEncomenda(display: string, dataInicial: string, hoje = new Date()): string | null {
  const dataDigitada = parseBrDate(display)
  if (!dataDigitada || dateToIso(dataDigitada) !== dataInicial) {
    return 'Informe uma data inicial válida.'
  }
  const minimo = dataMinimaEncomenda(hoje)
  if (dataInicial < minimo) {
    return `Para encomendas, a data inicial deve ser a partir de ${dateToBr(new Date(`${minimo}T00:00:00`))}.`
  }
  return null
}
