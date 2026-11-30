import { describe, expect, it } from 'vitest'
import { dataMinimaEncomenda, validarDataEncomenda } from './data-minima-encomenda'

describe('data mínima para encomendas', () => {
  it.each([
    [2026, 11, 30, '2027-01-25'],
    [2026, 12, 13, '2027-01-25'],
    [2026, 12, 14, '2027-01-25'],
    [2026, 12, 15, '2027-01-26'],
    [2027, 1, 25, '2027-03-08'],
    [2027, 11, 30, '2028-01-11'],
  ])('consulta em %i/%i/%i começa em %s', (ano, mes, dia, esperado) => {
    expect(dataMinimaEncomenda(new Date(ano, mes - 1, dia))).toBe(esperado)
  })

  it('não modifica a data recebida', () => {
    const hoje = new Date(2026, 10, 30, 16, 30)
    const timestamp = hoje.getTime()
    dataMinimaEncomenda(hoje)
    expect(hoje.getTime()).toBe(timestamp)
  })

  it('bloqueia data digitada antes do fim das férias', () => {
    expect(validarDataEncomenda('24/01/2027', '2027-01-24', new Date(2026, 10, 30))).toContain('25/01/2027')
  })

  it.each(['25/01/2027', '30/01/2027'])('aceita a data permitida %s', (display) => {
    const [dia, mes, ano] = display.split('/')
    expect(validarDataEncomenda(display, `${ano}-${mes}-${dia}`, new Date(2026, 10, 30))).toBeNull()
  })

  it.each(['', '25/01/202', '31/02/2027', '26/01/2027'])('rejeita digitação inválida ou divergente do formulário: %s', (display) => {
    expect(validarDataEncomenda(display, '2027-01-25', new Date(2026, 10, 30))).toBe('Informe uma data inicial válida.')
  })

  it('recalcula o prazo no envio após a virada do dia', () => {
    expect(validarDataEncomenda('25/01/2027', '2027-01-25', new Date(2026, 11, 15))).toContain('26/01/2027')
  })
})
