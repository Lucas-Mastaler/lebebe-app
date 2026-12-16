import type { Periodo } from './periodo'
import type { Cor } from './pintor'

type Tinta = readonly [number, number, number, number]

/** Luz, vento e cores de cada período. Posições em pixels da arte. */
export interface Clima {
  /** Centro x, centro y, raio e força da luz do sol (ou da lua). */
  sol: readonly [number, number, number, number]
  solCor: Cor
  raios: number
  sombra: number
  brisa: number
  noite: 0 | 1
  /** Cor (e quanto dela) que cobre o bando distante, as aves próximas e as borboletas. */
  bando: Tinta
  ave: Tinta
  borboleta: Tinta
  petalas: readonly Cor[]
}

const SEM_TINTA: Tinta = [0, 0, 0, 0]

export const CLIMA: Record<Periodo, Clima> = {
  amanhecer: {
    sol: [1616, 318, 37, 1.15], solCor: [1, 0.86, 0.52], raios: 0.62, sombra: 0.1, brisa: 0.17, noite: 0,
    bando: [0.36, 0.6, 0.74, 0.35], ave: SEM_TINTA, borboleta: SEM_TINTA,
    petalas: [[255, 150, 186], [255, 198, 214], [255, 236, 160]],
  },
  dia: {
    sol: [952, 160, 40, 1], solCor: [1, 0.97, 0.78], raios: 0.42, sombra: 0.17, brisa: 0.18, noite: 0,
    bando: [0.3, 0.55, 0.74, 0.35], ave: SEM_TINTA, borboleta: SEM_TINTA,
    petalas: [[255, 146, 184], [255, 196, 214], [255, 255, 255]],
  },
  pordosol: {
    sol: [1392, 296, 44, 1.2], solCor: [1, 0.74, 0.36], raios: 0.55, sombra: 0.08, brisa: 0.2, noite: 0,
    bando: [0.3, 0.16, 0.34, 0.72], ave: [0.42, 0.16, 0.3, 0.22], borboleta: [0.8, 0.35, 0.2, 0.2],
    petalas: [[255, 150, 150], [255, 190, 140], [255, 214, 150]],
  },
  noite: {
    sol: [952, 160, 41, 0.8], solCor: [0.62, 0.78, 1], raios: 0, sombra: 0, brisa: 0.16, noite: 1,
    bando: SEM_TINTA, ave: SEM_TINTA, borboleta: SEM_TINTA, petalas: [],
  },
}
