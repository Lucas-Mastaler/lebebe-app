type Retangulo = { left: number; top: number; width: number; height: number }
export type RecortePdf = { x: number; y: number; largura: number; altura: number; fatorPixels: number; larguraPagina: number
  visivel: { x: number; y: number; largura: number; altura: number } }

const MARGEM_RECORTE = 128
const MAX_PIXELS_RECORTE = 8_000_000
const MAX_LADO_RECORTE = 4096

/** Renderiza somente a região visível: o zoom não cria um bitmap gigante da página inteira. */
export function calcularRecortePdf(pagina: Retangulo, janela: Retangulo, dpr: number): RecortePdf | null {
  const esquerda = Math.max(0, janela.left - pagina.left)
  const topo = Math.max(0, janela.top - pagina.top)
  const direita = Math.min(pagina.width, janela.left + janela.width - pagina.left)
  const fundo = Math.min(pagina.height, janela.top + janela.height - pagina.top)
  if (direita <= esquerda || fundo <= topo) return null
  const x = Math.max(0, esquerda - MARGEM_RECORTE)
  const y = Math.max(0, topo - MARGEM_RECORTE)
  const largura = Math.min(pagina.width, direita + MARGEM_RECORTE) - x
  const altura = Math.min(pagina.height, fundo + MARGEM_RECORTE) - y
  const fatorPixels = Math.min(Math.max(dpr || 1, 1), 2,
    Math.sqrt(MAX_PIXELS_RECORTE / (largura * altura)), MAX_LADO_RECORTE / Math.max(largura, altura))
  return { x, y, largura, altura, fatorPixels, larguraPagina: pagina.width,
    visivel: { x: esquerda, y: topo, largura: direita - esquerda, altura: fundo - topo } }
}

export function recortePdfCobre(anterior: RecortePdf, atual: RecortePdf) {
  return Math.abs(anterior.larguraPagina - atual.larguraPagina) < 0.5
    && Math.abs(anterior.fatorPixels - atual.fatorPixels) < 0.001
    && anterior.x <= atual.visivel.x && anterior.y <= atual.visivel.y
    && anterior.x + anterior.largura >= atual.visivel.x + atual.visivel.largura
    && anterior.y + anterior.altura >= atual.visivel.y + atual.visivel.altura
}
