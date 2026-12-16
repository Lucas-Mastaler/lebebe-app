import { describe, expect, it } from 'vitest'
import { periodoDe, SAUDACAO } from './periodo'

// Curitiba está em UTC-3.
const as = (hora: string) => periodoDe(new Date(`2026-12-16T${hora}:00-03:00`))

describe('periodoDe', () => {
  it.each([
    ['00:00', 'noite'],
    ['04:59', 'noite'],
    ['05:00', 'amanhecer'],
    ['11:59', 'amanhecer'],
    ['12:00', 'dia'],
    ['16:59', 'dia'],
    ['17:00', 'pordosol'],
    ['18:59', 'pordosol'],
    ['19:00', 'noite'],
    ['23:59', 'noite'],
  ])('%s em Curitiba é %s', (hora, periodo) => {
    expect(as(hora)).toBe(periodo)
  })

  it('usa o horário de Curitiba mesmo com o servidor em UTC', () => {
    expect(periodoDe(new Date('2026-12-16T01:30:00Z'))).toBe('noite')
    expect(periodoDe(new Date('2026-12-16T14:30:00Z'))).toBe('amanhecer')
  })

  it('acompanha a saudação', () => {
    expect(SAUDACAO[as('08:00')]).toBe('Bom dia!')
    expect(SAUDACAO[as('18:00')]).toBe('Boa tarde!')
    expect(SAUDACAO[as('21:00')]).toBe('Boa noite!')
  })
})
