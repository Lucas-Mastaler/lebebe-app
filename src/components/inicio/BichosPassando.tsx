'use client'

import { useEffect, useRef } from 'react'
import { carregarImagem } from '@/components/login-cena/carregar'

/*
 * Gralhas-azuis e borboletas que atravessam a tela de vez em quando, usando a
 * mesma folha de desenhos do login (aves.webp: 6 x 5 quadros; as quatro
 * primeiras linhas são o bater de asas da ave e a última é a borboleta).
 */

const PROPORCAO = 0.8375
/** Quadro com as asas abertas, usado para planar. */
const PLANANDO = 14

interface Passe {
  /** Segundos até a primeira passagem e intervalo entre elas. */
  inicio: number
  cada: number
  dura: number
  /** Largura do bicho em px (numa tela larga). */
  tamanho: number
  volta?: boolean
  /** Altura, em fração do banner, ao longo da travessia (k de 0 a 1). */
  altura: (k: number) => number
}

const onda = Math.sin
const { PI } = Math

const AVES: Passe[] = [
  { inicio: 1.5, cada: 26, dura: 9, tamanho: 76, altura: (k) => 0.34 - 0.2 * onda(k * PI) + 0.03 * onda(k * 17) },
  { inicio: 2.4, cada: 26, dura: 9, tamanho: 56, altura: (k) => 0.52 - 0.22 * onda(k * PI) + 0.03 * onda(k * 15) },
  { inicio: 14, cada: 26, dura: 8, tamanho: 66, volta: true, altura: (k) => 0.14 + 0.2 * onda(k * PI) + 0.03 * onda(k * 13) },
  // bando distante, pequeno
  ...[0, 1, 2].map((i): Passe => ({
    inicio: 7 + i * 0.7, cada: 39, dura: 17, tamanho: 30 - i * 3, altura: (k) => 0.1 + i * 0.05 + 0.04 * onda(k * 8 + i),
  })),
]

/** Atravessa a tela inteira, passando também por cima dos cartões. */
const VISITANTE: Passe = {
  inicio: 4, cada: 31, dura: 14, tamanho: 46,
  altura: (k) => 1.55 - 1.2 * k + 0.22 * onda(k * 11),
}

export function BichosPassando({ className }: { className?: string }) {
  const tela = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = tela.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const cancelar = new AbortController()
    let quadroPedido = 0
    let largura = 0
    let altura = 0

    const medir = () => {
      const nitidez = Math.min(window.devicePixelRatio || 1, 2)
      largura = canvas.clientWidth
      altura = canvas.clientHeight
      canvas.width = Math.round(largura * nitidez)
      canvas.height = Math.round(altura * nitidez)
      ctx.setTransform(nitidez, 0, 0, nitidez, 0, 0)
    }
    const observador = new ResizeObserver(medir)
    observador.observe(canvas)

    async function animar() {
      const folha = await carregarImagem('aves.webp', cancelar.signal)
      if (cancelar.signal.aborted) return
      const lado = folha.naturalWidth / 6
      const comeco = performance.now()

      const bicho = (x: number, y: number, tamanho: number, coluna: number, linha: number, angulo: number, virado: boolean) => {
        const alto = tamanho * PROPORCAO
        ctx!.save()
        ctx!.translate(x, y)
        if (virado) ctx!.scale(-1, 1)
        ctx!.rotate(angulo)
        ctx!.drawImage(folha, coluna * lado, linha * lado * PROPORCAO, lado, lado * PROPORCAO, -tamanho / 2, -alto / 2, tamanho, alto)
        ctx!.restore()
      }

      /** Posição na travessia, ou `null` enquanto o bicho está fora da tela. */
      const travessia = (t: number, v: Passe) => {
        const u = t < v.inicio ? -1 : (t - v.inicio) % v.cada
        if (u < 0 || u > v.dura) return null
        const banner = Math.min(altura, Math.max(180, largura * 0.22))
        const escala = Math.min(1, Math.max(0.6, largura / 900))
        const em = (k: number) => {
          const x = -90 + k * (largura + 180)
          return [v.volta ? largura - x : x, v.altura(k) * banner] as const
        }
        const [x, y] = em(u / v.dura)
        const [x2, y2] = em(u / v.dura + 0.005)
        return { u, x, y, tamanho: v.tamanho * escala, inclinacao: Math.atan2(y2 - y, Math.abs(x2 - x)) }
      }

      const desenhar = (agora: number) => {
        const t = (agora - comeco) / 1000
        ctx!.clearRect(0, 0, largura, altura)

        AVES.forEach((v, i) => {
          const p = travessia(t, v)
          if (!p) return
          // bate as asas um pouco e depois plana
          const ciclo = (p.u + i * 0.6) % 3.2
          const quadro = ciclo < 2 ? Math.floor(ciclo * 2.8 * 24 + PLANANDO) % 24 : PLANANDO
          bicho(p.x, p.y, p.tamanho, quadro % 6, Math.floor(quadro / 6), p.inclinacao * 0.7, !!v.volta)
        })

        const b = travessia(t, VISITANTE)
        if (b) {
          const asa = Math.abs(((t * 5.6) % 2) - 1)
          bicho(b.x, b.y + 6 * onda(t * 8.5), b.tamanho, Math.min(5, Math.floor(asa * 6)), 4, 0.25, false)
        }

        // uma borboleta que fica rodeando as flores das lojas
        const banner = Math.min(altura, Math.max(180, largura * 0.22))
        const em = (q: number) => [
          largura * 0.93 + 28 * onda(q * 0.62) + 12 * onda(q * 1.37),
          banner * 0.72 + 22 * onda(q * 0.91 + 1) + 5 * onda(q * 8.5),
        ]
        const [x, y] = em(t)
        const virada = em(t + 0.05)[0] < x
        const asa = Math.abs(((t * 5.2 + 1) % 2) - 1)
        bicho(x, y, 34, Math.min(5, Math.floor(asa * 6)), 4, 0.25, virada)

        quadroPedido = requestAnimationFrame(desenhar)
      }
      quadroPedido = requestAnimationFrame(desenhar)
    }

    animar().catch((erro) => {
      if (!cancelar.signal.aborted) console.warn('[Início] Sem os bichos animados:', erro)
    })

    return () => {
      cancelar.abort()
      cancelAnimationFrame(quadroPedido)
      observador.disconnect()
    }
  }, [])

  return <canvas ref={tela} aria-hidden="true" className={className} />
}
