import { describe, expect, it } from 'vitest'
import { expandirFiliaisVendaSgi, FILIAIS_VENDAS_SGI } from './filiais-vendas-sgi'

describe('filiais de venda SGI', () => {
  it('exibe uma única opção Hauer', () => {
    expect(FILIAIS_VENDAS_SGI).toContain('LEBEBE HAUER')
    expect(FILIAIS_VENDAS_SGI).not.toContain('LEBEBE MARECHAL')
  })
  it.each(['LEBEBE MARECHAL', 'LEBEBE HAUER', 'Le Bébé - Hauer'])('o filtro %s inclui as duas grafias históricas', nome => {
    expect(expandirFiliaisVendaSgi([nome])).toEqual(['LEBEBE HAUER', 'LEBEBE MARECHAL'])
  })
  it('deduplica aliases e preserva outras filiais e o filtro vazio', () => {
    expect(expandirFiliaisVendaSgi([])).toEqual([])
    expect(expandirFiliaisVendaSgi(['LEBEBE PORTÃO', 'LEBEBE HAUER', 'LEBEBE MARECHAL'])).toEqual(['LEBEBE PORTÃO', 'LEBEBE HAUER', 'LEBEBE MARECHAL'])
  })
})
