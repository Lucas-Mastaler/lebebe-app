import { describe, expect, it } from 'vitest'
import { calcularRecortePdf, recortePdfCobre } from './resolucao-pdf'

const janela = { left: 0, top: 0, width: 1400, height: 800 }
const pagina = { left: 0, top: 0, width: 1400, height: 6000 }

describe('resolução do PDF na área visível', () => {
  it('mantém pixels reais da tela sem rasterizar toda a página ampliada', () => {
    const recorte = calcularRecortePdf({ ...pagina, left: -2000, top: -3000, width: 5600, height: 24000 }, janela, 2)!
    expect(recorte.fatorPixels).toBe(2)
    expect(recorte.largura).toBeLessThan(1800)
    expect(recorte.altura).toBeLessThan(1200)
    expect(recorte.visivel).toEqual({ x: 2000, y: 3000, largura: 1400, altura: 800 })
  })
  it('limita memória e dimensões mesmo em tela grande com DPR alto', () => {
    const recorte = calcularRecortePdf({ ...pagina, width: 16000, height: 16000 }, { ...janela, width: 8000, height: 4000 }, 4)!
    expect(recorte.largura * recorte.fatorPixels).toBeLessThanOrEqual(4096)
    expect(recorte.largura * recorte.altura * recorte.fatorPixels ** 2).toBeLessThanOrEqual(8_000_001)
  })
  it('não renderiza páginas fora da área de leitura', () => {
    expect(calcularRecortePdf({ ...pagina, top: 1000 }, janela, 1)).toBeNull()
    expect(calcularRecortePdf({ ...pagina, left: 2000 }, janela, 1)).toBeNull()
  })
  it('reutiliza a margem em rolagem pequena e refaz o detalhe ao mudar o zoom', () => {
    const anterior = calcularRecortePdf(pagina, janela, 1)!
    expect(recortePdfCobre(anterior, calcularRecortePdf({ ...pagina, top: -50 }, janela, 1)!)).toBe(true)
    expect(recortePdfCobre(anterior, calcularRecortePdf({ ...pagina, top: -200 }, janela, 1)!)).toBe(false)
    expect(recortePdfCobre(anterior, calcularRecortePdf({ ...pagina, width: 2800 }, janela, 1)!)).toBe(false)
  })
})
