'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react'
import type { Worker } from 'tesseract.js'
import { Alert, Button, Input } from '@/components/design-system'
import { buscarNoArquivo, type ResultadoArquivo, type TrechoArquivo } from '@/lib/promocoes-mes/busca-arquivo'

export type PaginaBuscavel = { numero: number; imagem: HTMLCanvasElement | HTMLImageElement; trechos: TrechoArquivo[] }

export function DestaquesBusca({ resultados, pagina, atual }: { resultados: ResultadoArquivo[]; pagina: number; atual: number }) {
  const selecionado = useRef<SVGRectElement>(null)
  useEffect(() => {
    selecionado.current?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' })
  }, [resultados, atual])
  return <svg className="pointer-events-none absolute inset-0 z-10 h-full w-full" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
    {resultados.flatMap((resultado, i) => resultado.pagina !== pagina ? [] : resultado.trechos.map((trecho, j) => (
      <rect key={`${i}-${j}`} ref={i === atual && j === 0 ? selecionado : undefined} x={trecho.x} y={trecho.y} width={trecho.largura} height={trecho.altura}
        fill={i === atual ? '#fb923c' : '#fde047'} fillOpacity="0.45" stroke={i === atual ? '#c2410c' : 'none'} strokeWidth="0.002" />
    )))}
  </svg>
}

export function BuscaArquivo({ paginas, aoResultados }: { paginas: PaginaBuscavel[]; aoResultados: (resultados: ResultadoArquivo[], atual: number) => void }) {
  const id = useId()
  const [aberta, setAberta] = useState(false)
  const [consulta, setConsulta] = useState('')
  const [atual, setAtual] = useState(0)
  const [indice, setIndice] = useState<TrechoArquivo[]>([])
  const [progresso, setProgresso] = useState('')
  const [erro, setErro] = useState(false)
  const [tentativa, setTentativa] = useState(0)
  const cache = useRef(new Map<PaginaBuscavel, TrechoArquivo[]>())
  const resultados = useMemo(() => aberta ? buscarNoArquivo(indice, consulta) : [], [aberta, indice, consulta])
  const selecionado = Math.min(atual, Math.max(0, resultados.length - 1))

  useEffect(() => { aoResultados(resultados, selecionado) }, [resultados, selecionado, aoResultados])

  useEffect(() => {
    if (!aberta || !paginas.length) return
    let cancelado = false
    let worker: Worker | undefined
    const abort = new AbortController()
    setErro(false)
    setProgresso('')
    setIndice(paginas.flatMap((p) => p.trechos))
    void (async () => {
      try {
        const trechos: TrechoArquivo[] = []
        for (const pagina of paginas) {
          if (cancelado) return
          if (pagina.trechos.length) { trechos.push(...pagina.trechos); continue }
          const anterior = cache.current.get(pagina)
          if (anterior) { trechos.push(...anterior); continue }
          setProgresso(`Lendo texto da página ${pagina.numero}…`)
          if (!worker) {
            const { createWorker } = await import('tesseract.js')
            if (cancelado) return
            // Carrega o modelo antes de iniciar o worker: uma falha de rede pode
            // ser cancelada/tratada sem deixar a inicialização do OCR pendurada.
            const resposta = await fetch('https://cdn.jsdelivr.net/npm/@tesseract.js-data/por@1.0.0/4.0.0_best_int/por.traineddata.gz', { signal: abort.signal })
            if (!resposta.ok) throw new Error(`Modelo OCR indisponível: HTTP ${resposta.status}`)
            // O cache HTTP conserva o modelo para o carregamento pelo worker.
            await resposta.arrayBuffer()
            if (cancelado) return
            worker = await new Promise<Worker>((resolve, reject) => {
              void createWorker('por', 1, {
                workerPath: new URL('tesseract.js/dist/worker.min.js', import.meta.url).toString(),
                langPath: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/por@1.0.0/4.0.0_best_int',
                errorHandler: reject,
              }).then(resolve, reject)
            })
            if (cancelado) return
          }
          const { data } = await worker.recognize(pagina.imagem, {}, { blocks: true })
          if (cancelado) return
          const largura = pagina.imagem instanceof HTMLImageElement ? pagina.imagem.naturalWidth : pagina.imagem.width
          const altura = pagina.imagem instanceof HTMLImageElement ? pagina.imagem.naturalHeight : pagina.imagem.height
          const palavras = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)))
          const reconhecidos = palavras.map((p) => ({ texto: p.text, pagina: pagina.numero,
            x: p.bbox.x0 / largura, y: p.bbox.y0 / altura,
            largura: (p.bbox.x1 - p.bbox.x0) / largura, altura: (p.bbox.y1 - p.bbox.y0) / altura }))
          cache.current.set(pagina, reconhecidos)
          trechos.push(...reconhecidos)
        }
        if (!cancelado) { setIndice(trechos); setProgresso('') }
      } catch {
        if (!cancelado) { setErro(true); setProgresso('') }
      } finally {
        if (worker) { await worker.terminate(); worker = undefined }
      }
    })()
    return () => {
      cancelado = true
      abort.abort()
      if (worker) { void worker.terminate(); worker = undefined }
    }
  }, [aberta, paginas, tentativa])

  return <div className="shrink-0 border-b bg-white px-2 py-2">
    <div className="flex items-center gap-2">
      <Button type="button" variant="secondary" className={aberta ? 'w-9 px-0 sm:w-auto sm:px-3' : undefined} aria-label={aberta ? 'Fechar busca' : 'Pesquisar no arquivo'} aria-expanded={aberta} aria-controls={aberta ? id : undefined} onClick={() => { setAberta(!aberta); setConsulta(''); setAtual(0) }}>
        {aberta ? <X aria-hidden="true" /> : <Search aria-hidden="true" />}<span className={aberta ? 'hidden sm:inline' : undefined}>{aberta ? 'Fechar busca' : 'Pesquisar no arquivo'}</span>
      </Button>
      {aberta && <div id={id} className="flex min-w-0 flex-1 items-center gap-1">
        <label htmlFor={`${id}-termo`} className="sr-only">Pesquisar texto no arquivo</label>
        <Input id={`${id}-termo`} className="min-w-0 flex-1" autoFocus value={consulta} placeholder="Digite o item…" onChange={(e) => { setConsulta(e.target.value); setAtual(0) }} onKeyDown={(e) => {
          if (e.key === 'Enter' && resultados.length) { e.preventDefault(); setAtual((selecionado + (e.shiftKey ? resultados.length - 1 : 1)) % resultados.length) }
        }} />
        <span role="status" className="shrink-0 text-xs tabular-nums">{resultados.length ? `${selecionado + 1} de ${resultados.length}` : ''}</span>
        <Button type="button" variant="ghost" size="icon" aria-label="Resultado anterior" disabled={!resultados.length} onClick={() => setAtual((selecionado + resultados.length - 1) % resultados.length)}><ChevronUp /></Button>
        <Button type="button" variant="ghost" size="icon" aria-label="Próximo resultado" disabled={!resultados.length} onClick={() => setAtual((selecionado + 1) % resultados.length)}><ChevronDown /></Button>
      </div>}
    </div>
    {aberta && consulta.trim() && !resultados.length && !progresso && !erro && paginas.length > 0 && <p role="status" className="mt-1 text-xs">Nenhum resultado</p>}
    {aberta && <p role="status" className="mt-1 text-xs text-muted-foreground">{!paginas.length ? 'Preparando pesquisa…' : progresso || 'Busca neste arquivo. Em imagens, o reconhecimento pode ter imprecisões.'}</p>}
    {aberta && erro && <Alert tone="danger">Não foi possível reconhecer todo o texto. Confira sua conexão e tente novamente. <Button type="button" variant="secondary" onClick={() => setTentativa((n) => n + 1)}>Tentar busca novamente</Button></Alert>}
  </div>
}
