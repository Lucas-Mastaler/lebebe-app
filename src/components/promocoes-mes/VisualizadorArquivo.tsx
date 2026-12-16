'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { PDFDocumentLoadingTask, RenderTask } from 'pdfjs-dist'
import { Minus, Plus } from 'lucide-react'
import { Button, LoadingLeBebe } from '@/components/design-system'
import { BuscaArquivo, DestaquesBusca, type PaginaBuscavel } from './BuscaArquivo'
import type { ResultadoArquivo, TrechoArquivo } from '@/lib/promocoes-mes/busca-arquivo'
import { ativarDetalhePdf, type FolhaPdf } from './detalhe-pdf'

const ZOOM_MIN = 0.5
const ZOOM_MAX = 4
const limitarZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z))

/**
 * Zoom por pinça (touch), Ctrl+roda / pinça do trackpad (desktop), botões +/− e
 * duplo clique. O conteúdo cresce em largura; o scroller rola nos dois eixos.
 * Até 100% só rola na vertical (a troca de slide por swipe horizontal continua livre).
 */
function ZoomArea({ children, ajustarAltura = false }: {
  children: (zoom: number) => ReactNode
  ajustarAltura?: boolean
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  const zoomRef = useRef(1)
  // rolagem a aplicar depois do render para manter o ponto focal sob os dedos/cursor
  const pendente = useRef<{ x: number; y: number } | null>(null)

  const aplicarZoom = useCallback((novo: number, focoX?: number, focoY?: number) => {
    const el = scroller.current
    const alvo = limitarZoom(novo)
    const atual = zoomRef.current
    if (!el || alvo === atual) return
    const rect = el.getBoundingClientRect()
    const fx = focoX === undefined ? el.clientWidth / 2 : focoX - rect.left
    const fy = focoY === undefined ? el.clientHeight / 2 : focoY - rect.top
    const razao = alvo / atual
    pendente.current = alvo <= 1
      ? { x: 0, y: (el.scrollTop + fy) * razao - fy }
      : { x: (el.scrollLeft + fx) * razao - fx, y: (el.scrollTop + fy) * razao - fy }
    zoomRef.current = alvo
    setZoom(alvo)
  }, [])

  useLayoutEffect(() => {
    const el = scroller.current
    const p = pendente.current
    if (el && p) { el.scrollLeft = p.x; el.scrollTop = p.y }
    pendente.current = null
  }, [zoom])

  useEffect(() => {
    const el = scroller.current
    if (!el) return
    let distInicial = 0
    let zoomInicial = 1
    const distancia = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
    const aoTocar = (e: TouchEvent) => {
      if (e.touches.length === 2) { distInicial = distancia(e.touches); zoomInicial = zoomRef.current }
    }
    const aoMover = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !distInicial) return
      e.preventDefault() // impede o zoom da página e a troca de slide durante a pinça
      aplicarZoom(zoomInicial * (distancia(e.touches) / distInicial),
        (e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2)
    }
    const aoSoltar = (e: TouchEvent) => { if (e.touches.length < 2) distInicial = 0 }
    const aoRolar = (e: WheelEvent) => {
      if (!e.ctrlKey) return // sem Ctrl a roda rola o conteúdo normalmente
      e.preventDefault()
      aplicarZoom(zoomRef.current * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY)
    }
    el.addEventListener('touchstart', aoTocar, { passive: true })
    el.addEventListener('touchmove', aoMover, { passive: false })
    el.addEventListener('touchend', aoSoltar, { passive: true })
    el.addEventListener('touchcancel', aoSoltar, { passive: true })
    el.addEventListener('wheel', aoRolar, { passive: false })
    return () => {
      el.removeEventListener('touchstart', aoTocar)
      el.removeEventListener('touchmove', aoMover)
      el.removeEventListener('touchend', aoSoltar)
      el.removeEventListener('touchcancel', aoSoltar)
      el.removeEventListener('wheel', aoRolar)
    }
  }, [aplicarZoom])

  return (
    <div className="relative h-full">
      <div
        ref={scroller}
        data-zoom-scroller
        onDoubleClick={(e) => aplicarZoom(zoomRef.current > 1 ? 1 : 2, e.clientX, e.clientY)}
        className={`h-full overflow-auto bg-white ${zoom > 1 ? 'touch-pan-x touch-pan-y overscroll-contain' : 'touch-pan-y'}`}
      >
        <div
          className="mx-auto min-h-full p-2 pb-14"
          style={{ width: `${zoom * 100}%`, height: ajustarAltura && zoom <= 1 ? '100%' : undefined }}
        >
          {children(zoom)}
        </div>
      </div>
      <div className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-background/90 p-1 shadow">
        <Button type="button" variant="secondary" size="icon" aria-label="Diminuir zoom" disabled={zoom <= ZOOM_MIN} onClick={() => aplicarZoom(zoomRef.current / 1.5)}><Minus /></Button>
        <button type="button" aria-label="Zoom 100%" disabled={zoom === 1} onClick={() => aplicarZoom(1)} className="min-w-12 text-xs font-semibold tabular-nums disabled:opacity-60">{Math.round(zoom * 100)}%</button>
        <Button type="button" variant="secondary" size="icon" aria-label="Aumentar zoom" disabled={zoom >= ZOOM_MAX} onClick={() => aplicarZoom(zoomRef.current * 1.5)}><Plus /></Button>
      </div>
    </div>
  )
}

type Props = {
  arquivoId?: string
  url: string
  nome: string
  mimeType: string
  /** Pede novos links (URLs assinadas expiram). Chamado ao "Tentar novamente". */
  aoTentarNovamente: () => void | Promise<void>
}

function Falha({ aoTentarNovamente }: { aoTentarNovamente: () => void | Promise<void> }) {
  const [tentando, setTentando] = useState(false)
  return (
    <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center">
      <p className="text-sm">Não foi possível carregar este arquivo.</p>
      <Button type="button" variant="secondary" loading={tentando} onClick={async () => {
        setTentando(true)
        try { await aoTentarNovamente() } finally { setTentando(false) }
      }}>Tentar novamente</Button>
    </div>
  )
}

function PdfPaginas({ url, nome, aoFalhar, aoPreparar, resultados, atual }: {
  url: string; nome: string; aoFalhar: () => void; aoPreparar: (paginas: PaginaBuscavel[]) => void
  resultados: ResultadoArquivo[]; atual: number
}) {
  const raiz = useRef<HTMLDivElement>(null)
  const [carregando, setCarregando] = useState(true)
  const [camadas, setCamadas] = useState<FolhaPdf[]>([])
  // ref: a identidade de aoFalhar muda a cada render e não pode reiniciar a renderização do PDF
  const aoFalharRef = useRef(aoFalhar)
  useEffect(() => { aoFalharRef.current = aoFalhar })

  useEffect(() => {
    const scroller = raiz.current?.closest<HTMLElement>('[data-zoom-scroller]')
    if (scroller && camadas.length) return ativarDetalhePdf(camadas, scroller)
  }, [camadas])

  useEffect(() => {
    let cancelado = false
    const abort = new AbortController()
    let tarefa: PDFDocumentLoadingTask | undefined
    let render: RenderTask | undefined
    const container = raiz.current
    if (!container) return
    container.replaceChildren()
    setCarregando(true)
    ;(async () => {
      try {
        const resposta = await fetch(url, { signal: abort.signal })
        if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`)
        const dados = new Uint8Array(await resposta.arrayBuffer())
        // O build legacy inclui as APIs ausentes em Safari/iOS anteriores (ex.: Promise.withResolvers).
        const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
        pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString()
        tarefa = pdfjs.getDocument({ data: dados })
        const pdf = await tarefa.promise
        const paginas: PaginaBuscavel[] = []
        const novasCamadas: FolhaPdf[] = []
        for (let n = 1; n <= pdf.numPages; n++) {
          if (cancelado) return
          const pagina = await pdf.getPage(n)
          const base = pagina.getViewport({ scale: 1 })
          const larguraDisponivel = Math.max(container.clientWidth, 280)
          // 100% corresponde à largura útil em desktop e mobile.
          const larguraAlvo = larguraDisponivel
          const escala = larguraAlvo / base.width
          // resolução extra para o zoom não ficar borrado, limitada para não estourar memória no celular
          const fatorPixels = Math.min(Math.max(window.devicePixelRatio || 1, 1) * 1.5, 3)
          const viewport = pagina.getViewport({ scale: escala * Math.min(fatorPixels, 1800 / Math.max(larguraAlvo, 1)) })
          const canvas = document.createElement('canvas')
          canvas.width = Math.floor(viewport.width)
          canvas.height = Math.floor(viewport.height)
          canvas.style.width = '100%'
          canvas.style.height = 'auto'
          canvas.className = 'block bg-white shadow-sm'
          canvas.setAttribute('role', 'img')
          canvas.setAttribute('aria-label', `${nome}, página ${n} de ${pdf.numPages}`)
          const contexto = canvas.getContext('2d')
          if (!contexto) throw new Error('canvas')
          render = pagina.render({ canvasContext: contexto, canvas, viewport })
          await render.promise
          if (cancelado) return
          const folha = document.createElement('div')
          folha.className = 'relative mx-auto mb-2'
          folha.style.width = `${larguraAlvo / larguraDisponivel * 100}%`
          folha.appendChild(canvas)
          container.appendChild(folha)
          novasCamadas.push({ numero: n, pagina, elemento: folha })
          const texto = await pagina.getTextContent()
          if (cancelado) return
          const trechos: TrechoArquivo[] = texto.items.flatMap((item) => {
            if (!('str' in item) || !item.str.trim()) return []
            const tx = pdfjs.Util.transform(viewport.transform, item.transform)
            const altura = Math.hypot(tx[2], tx[3])
            const angulo = Math.atan2(tx[1], tx[0])
            const dx = Math.cos(angulo) * item.width * viewport.scale
            const dy = Math.sin(angulo) * item.width * viewport.scale
            const xs = [tx[4], tx[4] + dx, tx[4] + tx[2], tx[4] + dx + tx[2]]
            const ys = [tx[5], tx[5] + dy, tx[5] + tx[3], tx[5] + dy + tx[3]]
            return [{ texto: item.str, pagina: n, x: Math.min(...xs) / viewport.width, y: Math.min(...ys) / viewport.height,
              largura: Math.max(Math.max(...xs) - Math.min(...xs), altura * 0.2) / viewport.width,
              altura: Math.max(Math.max(...ys) - Math.min(...ys), altura * 0.2) / viewport.height }]
          })
          paginas.push({ numero: n, imagem: canvas, trechos })
          if (n === 1) setCarregando(false)
        }
        if (cancelado) return
        setCamadas(novasCamadas)
        aoPreparar(paginas)
        setCarregando(false)
      } catch (erro) {
        if (!cancelado) {
          console.error('[PROMOCOES MES] falha ao exibir PDF', { tipo: erro instanceof Error ? erro.name : 'desconhecido' })
          aoFalharRef.current()
        }
      }
    })()
    return () => { cancelado = true; abort.abort(); render?.cancel(); void tarefa?.destroy() }
  }, [url, nome, aoPreparar])

  return (
    <div className="relative min-h-full">
      {carregando && <div className="absolute inset-0 flex items-center justify-center"><LoadingLeBebe /></div>}
      <div ref={raiz} className="p-1" />
      {camadas.map((camada) => createPortal(<DestaquesBusca pagina={camada.numero} resultados={resultados} atual={atual} />, camada.elemento, String(camada.numero)))}
    </div>
  )
}

function ImagemBuscavel({ url, nome, zoom, aoFalhar, aoPreparar, resultados, atual }: {
  url: string; nome: string; zoom: number; aoFalhar: () => void; aoPreparar: (paginas: PaginaBuscavel[]) => void
  resultados: ResultadoArquivo[]; atual: number
}) {
  const imagem = useRef<HTMLImageElement>(null)
  const [area, setArea] = useState({ left: 0, top: 0, width: 0, height: 0 })
  useLayoutEffect(() => {
    const el = imagem.current
    if (!el) return
    const medir = () => {
      if (!el.naturalWidth) return
      const escala = Math.min(el.clientWidth / el.naturalWidth, el.clientHeight / el.naturalHeight)
      const width = el.naturalWidth * escala
      const height = el.naturalHeight * escala
      setArea({ left: el.offsetLeft + (el.clientWidth - width) / 2, top: el.offsetTop + (el.clientHeight - height) / 2, width, height })
    }
    const observer = new ResizeObserver(medir)
    observer.observe(el)
    el.addEventListener('load', medir)
    medir()
    return () => { observer.disconnect(); el.removeEventListener('load', medir) }
  }, [zoom])
  return <div className={`relative w-full ${zoom <= 1 ? 'h-full' : ''}`}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img ref={imagem} src={url} alt={nome} draggable={false}
      className={zoom <= 1 ? 'mx-auto block h-full w-full object-contain' : 'block h-auto w-full max-w-none'}
      style={zoom < 1 ? { height: `${zoom * 100}%` } : undefined}
      onLoad={() => { if (imagem.current) aoPreparar([{ numero: 1, imagem: imagem.current, trechos: [] }]) }} onError={aoFalhar} />
    <div className="pointer-events-none absolute" style={area}><DestaquesBusca pagina={1} resultados={resultados} atual={atual} /></div>
  </div>
}

function ArquivoComBusca({ url: urlAtual, nome, mimeType, aoTentarNovamente }: Props) {
  // O ID do anexo é estável; renovar sua URL assinada não deve reiniciar a leitura.
  // Reabrir/trocar o arquivo ou tentar novamente usa o link mais recente do pai.
  const [url] = useState(urlAtual)
  const [urlComFalha, setUrlComFalha] = useState<string | null>(null)
  const [paginas, setPaginas] = useState<PaginaBuscavel[]>([])
  const [busca, setBusca] = useState<{ resultados: ResultadoArquivo[]; atual: number }>({ resultados: [], atual: 0 })
  const aoResultados = useCallback((resultados: ResultadoArquivo[], atual: number) => setBusca({ resultados, atual }), [])
  if (urlComFalha === url) return <Falha aoTentarNovamente={aoTentarNovamente} />
  return <div className="flex h-full min-h-0 flex-col">
    <BuscaArquivo paginas={paginas} aoResultados={aoResultados} />
    <div className="min-h-0 flex-1">
      {mimeType === 'application/pdf'
        ? <ZoomArea>{() => <PdfPaginas url={url} nome={nome} aoFalhar={() => setUrlComFalha(url)} aoPreparar={setPaginas} {...busca} />}</ZoomArea>
        : <ZoomArea ajustarAltura>{(zoom) => <ImagemBuscavel url={url} nome={nome} zoom={zoom} aoFalhar={() => setUrlComFalha(url)} aoPreparar={setPaginas} {...busca} />}</ZoomArea>}
    </div>
  </div>
}

export function VisualizadorArquivo(props: Props) {
  const [tentativa, setTentativa] = useState(0)
  return <ArquivoComBusca key={`${props.arquivoId ?? props.url}:${tentativa}`} {...props} aoTentarNovamente={async () => {
    await props.aoTentarNovamente()
    setTentativa((n) => n + 1)
  }} />
}
