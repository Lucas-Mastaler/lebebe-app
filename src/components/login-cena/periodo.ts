/** Períodos do dia da tela de login, sempre pelo horário de Curitiba. */
export const PERIODOS = ['amanhecer', 'dia', 'pordosol', 'noite'] as const

export type Periodo = (typeof PERIODOS)[number]

export const SAUDACAO: Record<Periodo, string> = {
  amanhecer: 'Bom dia!',
  dia: 'Boa tarde!',
  pordosol: 'Boa tarde!',
  noite: 'Boa noite!',
}

/** Cor do topo do céu de cada arte; preenche o que sobra acima da ilustração no celular. */
export const COR_TOPO: Record<Periodo, string> = {
  amanhecer: '#13c0f4',
  dia: '#0393e0',
  pordosol: '#415fb1',
  noite: '#081439',
}

const horaCuritiba = new Intl.DateTimeFormat('en-US', {
  hour: '2-digit',
  hourCycle: 'h23',
  timeZone: 'America/Sao_Paulo',
})

/** 05h-12h amanhecer, 12h-17h dia, 17h-19h pôr do sol, 19h-05h noite. */
export function periodoDe(data: Date): Periodo {
  const hora = Number(horaCuritiba.format(data))
  if (hora < 5 || hora >= 19) return 'noite'
  if (hora < 12) return 'amanhecer'
  if (hora < 17) return 'dia'
  return 'pordosol'
}
