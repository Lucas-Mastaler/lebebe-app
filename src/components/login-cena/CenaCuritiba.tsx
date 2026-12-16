'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ALTURA, CAIXAS, LARGURA, ORDEM_PARADA, type Camada } from './geometria'
import { criarCena, type Cena } from './motor'
import { COR_TOPO, type Periodo } from './periodo'
import estilos from './cena.module.css'

function posicao(camada: Camada): CSSProperties {
  const [x0, y0, x1] = CAIXAS[camada]
  return {
    left: `${(x0 / LARGURA) * 100}%`,
    top: `${(y0 / ALTURA) * 100}%`,
    width: `${((x1 - x0) / LARGURA) * 100}%`,
  }
}

/**
 * Ilustração de Curitiba com as lojas e as capivaras, no horário do dia.
 *
 * As imagens paradas já vêm no HTML e ficam valendo para quem usa "reduzir
 * movimento" ou não tem WebGL; nos demais casos o canvas animado as substitui.
 */
export function CenaCuritiba({ periodo }: { periodo: Periodo }) {
  const palco = useRef<HTMLDivElement>(null)
  const cena = useRef<Cena | null>(null)
  const [viva, setViva] = useState(false)

  useEffect(() => {
    if (!palco.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    try {
      cena.current = criarCena(palco.current, setViva)
    } catch (erro) {
      console.warn('[Login] Animação indisponível, usando a cena parada:', erro)
    }
    return () => {
      cena.current?.destruir()
      cena.current = null
    }
  }, [])

  useEffect(() => {
    cena.current?.mostrar(periodo).catch((erro) => {
      console.warn('[Login] Não foi possível animar a cena:', erro)
    })
  }, [periodo])

  return (
    <div className={estilos.moldura} style={{ backgroundColor: COR_TOPO[periodo] }} aria-hidden="true">
      <div className={estilos.cena}>
        {!viva && (
          <div className={estilos.parada} style={{ '--topo': COR_TOPO[periodo] } as CSSProperties}>
            {/* Camadas já otimizadas e reaproveitadas pelo canvas: next/image baixaria tudo duas vezes. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/cena-login/${periodo}/fundo.webp`} alt="" className={estilos.fundo} fetchPriority="high" />
            {ORDEM_PARADA.map((camada) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={camada} src={`/cena-login/${periodo}/${camada}.webp`} alt="" data-camada={camada} style={posicao(camada)} />
            ))}
          </div>
        )}
        <div ref={palco} className={estilos.viva} hidden={!viva} />
      </div>
    </div>
  )
}
