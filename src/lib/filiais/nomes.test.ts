import { describe, expect, it } from 'vitest'
import { ehNomeFilialHauer, nomeFilialAtual } from './nomes'

describe('nome comercial Hauer e alias Marechal', () => {
  it.each(['Marechal', 'HAUER', 'Loja Marechal', 'Le Bébé - Hauer', 'Lebebe Marechal', 'Hauer/Marechal'])('reconhece %s', nome => {
    expect(ehNomeFilialHauer(nome)).toBe(true)
    expect(nomeFilialAtual(nome)).not.toMatch(/marechal/i)
  })
  it('atualiza o nome sem alterar endereços ou outras filiais', () => {
    expect(nomeFilialAtual('LEBEBE MARECHAL')).toBe('LEBEBE HAUER')
    expect(nomeFilialAtual('MARECHAL')).toBe('Hauer')
    for (const nome of ['LEBEBE PORTÃO', 'Avenida Marechal Floriano Peixoto, 5636', 'Depósito Hauer', '', null, undefined]) expect(nomeFilialAtual(nome)).toBe(nome)
  })
})
