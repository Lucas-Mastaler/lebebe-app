'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { carregarImagem, PASTA } from './carregar'
import { ESBOCO } from './embutidas'
import { criarCena, type Cena } from './motor'
import { COR_TOPO, type Periodo } from './periodo'
import estilos from './cena.module.css'

/** Mesma condição de cena.module.css: celular e janelas em pé usam a versão alta da arte. */
const ALTA = '(max-width: 760px), (max-aspect-ratio: 1/1)'
const LARGA = '(min-width: 760.02px) and (min-aspect-ratio: 1001/1000)'

const url = (endereco: string) => `url("${endereco}")`

/**
 * Ilustração de Curitiba com as lojas e as capivaras, no horário do dia.
 *
 * Aparece em três passos, cada um por cima do anterior: um esboço borrado que
 * já vem na página, a foto inteira da cena e, por fim, o canvas animado. Quem
 * usa "reduzir movimento" ou não tem WebGL fica na foto.
 */
export function CenaCuritiba({ periodo }: { periodo: Periodo }) {
  const arte = useRef<HTMLDivElement>(null)
  const palco = useRef<HTMLDivElement>(null)
  const cena = useRef<Cena | null>(null)
  const [viva, setViva] = useState(false)
  /** Endereço da foto que só chegou depois de tentar de novo. */
  const [recuperada, setRecuperada] = useState<{ periodo: Periodo; endereco: string } | null>(null)

  useEffect(() => {
    if (!palco.current || !arte.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    try {
      cena.current = criarCena(palco.current, arte.current, setViva)
    } catch (erro) {
      console.warn('[Login] Animação indisponível, usando a cena parada:', erro)
    }
    return () => {
      cena.current?.destruir()
      cena.current = null
    }
  }, [])

  useEffect(() => {
    const cancelar = new AbortController()
    async function montar() {
      // a foto primeiro, sozinha: no 4G fraco as camadas da animação disputariam a rede com ela
      const forma = window.matchMedia(ALTA).matches ? 'alta' : 'larga'
      const foto = await carregarImagem(`${periodo}/foto-${forma}.webp`, cancelar.signal)
      if (cancelar.signal.aborted) return
      if (foto.src.includes('?')) setRecuperada({ periodo, endereco: foto.src })
      await cena.current?.mostrar(periodo)
    }
    montar().catch((erro) => {
      if (!cancelar.signal.aborted) console.warn('[Login] Não foi possível carregar a cena:', erro)
    })
    return () => cancelar.abort()
  }, [periodo])

  const deNovo = recuperada?.periodo === periodo ? recuperada.endereco : null
  const fotoAlta = deNovo ?? `${PASTA}/${periodo}/foto-alta.webp`
  const fotoLarga = deNovo ?? `${PASTA}/${periodo}/foto-larga.webp`
  const imagens = {
    '--alta': `${url(fotoAlta)}, ${url(ESBOCO[periodo].alta)}`,
    '--larga': `${url(fotoLarga)}, ${url(ESBOCO[periodo].larga)}`,
    '--planta-1': url(`${PASTA}/${periodo}/mato_esq.webp`),
    '--planta-2': url(`${PASTA}/${periodo}/mato_esq2.webp`),
  } as CSSProperties

  return (
    <div className={estilos.moldura} style={{ backgroundColor: COR_TOPO[periodo] }} aria-hidden="true">
      {/* No iPhone o Safari pinta em volta da página com esta cor; aqui ela continua o céu. */}
      <style>{`html,body{background:${COR_TOPO[periodo]}}html{overscroll-behavior:none}`}</style>
      {!viva && (
        <>
          <link rel="preload" as="image" href={`${PASTA}/${periodo}/foto-alta.webp`} media={ALTA} fetchPriority="high" />
          <link rel="preload" as="image" href={`${PASTA}/${periodo}/foto-larga.webp`} media={LARGA} fetchPriority="high" />
        </>
      )}
      <div ref={arte} className={estilos.arte}>
        {!viva && (
          <div style={imagens}>
            <div className={estilos.foto} />
            <div className={estilos.plantas} />
          </div>
        )}
      </div>
      <div ref={palco} className={estilos.viva} hidden={!viva} />
    </div>
  )
}
