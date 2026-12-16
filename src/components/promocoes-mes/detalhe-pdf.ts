import type { PDFPageProxy, RenderTask } from 'pdfjs-dist'
import { calcularRecortePdf, recortePdfCobre, type RecortePdf } from '@/lib/promocoes-mes/resolucao-pdf'

export type FolhaPdf = { numero: number; pagina: PDFPageProxy; elemento: HTMLElement }
type EstadoFolha = { tarefa?: RenderTask; pendente?: RecortePdf; recorte?: RecortePdf; canvas?: HTMLCanvasElement }

/** A camada de leitura é refeita a partir do PDF no tamanho real do zoom, sem novo download. */
export function ativarDetalhePdf(folhas: FolhaPdf[], scroller: HTMLElement) {
  let encerrado = false
  let quadro: number | undefined
  const estados = new Map<FolhaPdf, EstadoFolha>()

  async function renderizar(folha: FolhaPdf, recorte: RecortePdf, estado: EstadoFolha) {
    estado.tarefa?.cancel()
    if (estado.canvas && estado.recorte && Math.abs(estado.recorte.larguraPagina - recorte.larguraPagina) >= 0.5) {
      estado.canvas.style.visibility = 'hidden'
    }
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(recorte.largura * recorte.fatorPixels)
    canvas.height = Math.ceil(recorte.altura * recorte.fatorPixels)
    canvas.setAttribute('aria-hidden', 'true')
    canvas.dataset.pdfDetalhe = String(folha.numero)
    Object.assign(canvas.style, { position: 'absolute', pointerEvents: 'none', zIndex: '1',
      left: `${recorte.x}px`, top: `${recorte.y}px`, width: `${recorte.largura}px`, height: `${recorte.altura}px` })
    const contexto = canvas.getContext('2d')
    if (!contexto) {
      console.error('[PROMOCOES MES] contexto indisponível para detalhe PDF', { pagina: folha.numero })
      return
    }
    const base = folha.pagina.getViewport({ scale: 1 })
    const viewport = folha.pagina.getViewport({ scale: recorte.larguraPagina / base.width * recorte.fatorPixels })
    const tarefa = folha.pagina.render({ canvas, canvasContext: contexto, viewport,
      transform: [1, 0, 0, 1, -recorte.x * recorte.fatorPixels, -recorte.y * recorte.fatorPixels] })
    estado.tarefa = tarefa
    estado.pendente = recorte
    try {
      await tarefa.promise
      if (encerrado || estado.tarefa !== tarefa) return
      estado.canvas?.remove()
      folha.elemento.appendChild(canvas)
      estado.canvas = canvas
      estado.recorte = recorte
    } catch (erro) {
      if (!encerrado && !(erro instanceof Error && erro.name === 'RenderingCancelledException')) {
        console.error('[PROMOCOES MES] falha ao renderizar detalhe PDF', { pagina: folha.numero, tipo: erro instanceof Error ? erro.name : 'desconhecido' })
      }
    } finally {
      if (estado.tarefa === tarefa) { estado.tarefa = undefined; estado.pendente = undefined }
    }
  }

  function atualizar() {
    if (encerrado || quadro !== undefined) return
    quadro = requestAnimationFrame(() => {
      quadro = undefined
      const retangulo = scroller.getBoundingClientRect()
      const janela = { left: retangulo.left + scroller.clientLeft, top: retangulo.top + scroller.clientTop,
        width: scroller.clientWidth, height: scroller.clientHeight }
      for (const folha of folhas) {
        const estado = estados.get(folha) ?? {}
        estados.set(folha, estado)
        const recorte = calcularRecortePdf(folha.elemento.getBoundingClientRect(), janela, window.devicePixelRatio)
        if (!recorte) {
          estado.tarefa?.cancel()
          estado.tarefa = undefined
          estado.pendente = undefined
          estado.canvas?.remove()
          estado.canvas = undefined
          estado.recorte = undefined
          continue
        }
        if (estado.pendente && recortePdfCobre(estado.pendente, recorte)) continue
        if (!estado.tarefa && estado.recorte && recortePdfCobre(estado.recorte, recorte)) continue
        void renderizar(folha, recorte, estado)
      }
    })
  }

  const observer = new ResizeObserver(atualizar)
  observer.observe(scroller)
  for (const folha of folhas) observer.observe(folha.elemento)
  scroller.addEventListener('scroll', atualizar, { passive: true })
  window.addEventListener('resize', atualizar)
  atualizar()
  return () => {
    encerrado = true
    if (quadro !== undefined) cancelAnimationFrame(quadro)
    observer.disconnect()
    scroller.removeEventListener('scroll', atualizar)
    window.removeEventListener('resize', atualizar)
    for (const estado of estados.values()) { estado.tarefa?.cancel(); estado.canvas?.remove() }
  }
}
