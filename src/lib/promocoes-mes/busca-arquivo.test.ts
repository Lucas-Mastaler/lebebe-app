import { describe, expect, it } from 'vitest'
import { buscarNoArquivo, type TrechoArquivo } from './busca-arquivo'

const trecho = (texto: string, pagina = 1): TrechoArquivo => ({ texto, pagina, x: 0.1, y: 0.2, largura: 0.3, altura: 0.05 })

describe('pesquisa nos anexos de promoções', () => {
  it('encontra sem diferenciar acento, maiúscula ou espaços repetidos', () => {
    expect(buscarNoArquivo([trecho('POLTRONA   Amamentação')], 'poltrona amamentacao')).toHaveLength(1)
  })
  it('encontra frases divididas em itens do PDF ou palavras do OCR', () => {
    const itens = [trecho('Berço'), trecho('de'), trecho('madeira')]
    expect(buscarNoArquivo(itens, 'berco de madeira')[0].trechos).toEqual(itens)
  })
  it('preserva todas as ocorrências e suas páginas', () => {
    const resultados = buscarNoArquivo([trecho('berço e berço'), trecho('BERÇO', 2)], 'berco')
    expect(resultados.map((r) => r.pagina)).toEqual([1, 1, 2])
  })
  it('não encontra frases cruzando páginas', () => {
    expect(buscarNoArquivo([trecho('berço'), trecho('madeira', 2)], 'berço madeira')).toEqual([])
  })
  it('aceita símbolos literais, ignora consulta vazia e informa ausência', () => {
    expect(buscarNoArquivo([trecho('Modelo [A]')], '[a]')).toHaveLength(1)
    expect(buscarNoArquivo([trecho('Berço')], '  ')).toEqual([])
    expect(buscarNoArquivo([trecho('Berço')], 'poltrona')).toEqual([])
  })
})
