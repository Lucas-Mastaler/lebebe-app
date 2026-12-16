import { CLIMA, type Clima } from './clima'
import { carregarImagem } from './carregar'
import { ALTURA, CAIXAS, CHAO_EXTRA, ESTRELAS, LARGURA, type Caixa, type Camada } from './geometria'
import type { Periodo } from './periodo'
import { criarPintor, type Cor, type Valor, type Vista } from './pintor'
import { FORMA, MODO } from './shaders'

const { abs, atan2, cos, floor, max, min, PI, round, sin } = Math

/** Altura / largura de cada quadro da folha `aves.webp` (6 x 5 quadros). */
const PROPORCAO_AVE = 0.8375
/** Quadro com as asas abertas, usado para planar. */
const PLANANDO = 14 / 24

const resto = (a: number, b: number) => ((a % b) + b) % b
const suave = (x: number) => {
  const k = min(1, max(0, x))
  return k * k * (3 - 2 * k)
}
/** Número "sorteado" entre 0 e 1, sempre o mesmo para o mesmo índice. */
const acaso = (i: number) => resto(sin(i * 127.1 + 11.7) * 43758.5453, 1)
/** Sobe e desce uma vez a cada `cada` segundos, durante `dura`; no resto do tempo é 0. */
const pulso = (t: number, cada: number, inicio: number, dura: number) => {
  const k = resto(t - inicio, cada) / dura
  return k < 1 ? sin(k * PI) : 0
}

export interface Cena {
  /** Mostra um período; se já havia outro na tela, um se transforma no outro aos poucos. */
  mostrar(periodo: Periodo): Promise<void>
  destruir(): void
}

/**
 * Cena animada do login em um único canvas WebGL.
 *
 * O canvas cobre `palco` (a janela) e só desenha o pedaço visível de `arte`, o
 * elemento que tem o tamanho e a posição da ilustração inteira.
 *
 * Devolve `null` quando o navegador não tem WebGL; nesse caso (e sempre que
 * `aoMudar(false)` for chamado) quem usa deve manter a imagem parada.
 */
export function criarCena(palco: HTMLElement, arte: HTMLElement, aoMudar: (viva: boolean) => void): Cena | null {
  const tela = document.createElement('canvas')
  const gl = tela.getContext('webgl', {
    alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power',
  })
  if (!gl) return null
  const pintor = criarPintor(gl)
  const anterior = document.createElement('canvas')
  palco.append(tela, anterior)

  const cancelar = new AbortController()
  const telaPequena = window.matchMedia('(max-width: 760px), (max-aspect-ratio: 1/1)')

  type Texturas = Record<Camada | 'fundo', WebGLTexture>
  let fixas: Record<'mapa' | 'pesos' | 'aves', WebGLTexture> | null = null
  let texturas: Texturas | null = null
  let clima: Clima = CLIMA.dia
  let pedido = 0
  let quadroPedido = 0
  let nitidez = 1
  let vista: Vista = [0, 0, LARGURA, ALTURA]
  /** Quanto da arte fica escondido à esquerda e acima da janela, em pixels da arte. */
  let esquerda = 0
  let teto = 0
  /** O relógio começa quando a cena aparece: o primeiro quadro é igual à imagem parada. */
  let inicio = 0

  function camada(nome: Camada, valores: Record<string, Valor> = {}) {
    if (!texturas || !fixas) return
    pintor.retangulo('camada', [texturas[nome], fixas.mapa], {
      caixa: CAIXAS[nome], modo: MODO.parada, amp: 0, fase: 0, opacidade: 1, espelho: 0, enraiza: 0,
      quadro: [0, 0, 1, 1], tinta: [0, 0, 0, 0], no: [0, 0], balanco: [0, 0], ...valores,
    })
  }

  /** Um quadro da folha `aves.webp`, centrado em x, y. */
  function bicho(
    x: number, y: number, tamanho: number, coluna: number, linha: number,
    angulo: number, virado: boolean, tinta: readonly number[],
  ) {
    if (!fixas) return
    const altura = tamanho * PROPORCAO_AVE
    pintor.retangulo('camada', [fixas.aves, fixas.mapa], {
      caixa: [x - tamanho / 2, y - altura / 2, x + tamanho / 2, y + altura / 2],
      giro: [x, y, cos(angulo), sin(angulo)],
      quadro: [coluna / 6, linha / 5, virado ? -1 / 6 : 1 / 6, 1 / 5],
      modo: MODO.bicho, amp: 0, fase: 0, opacidade: 1, espelho: 0, enraiza: 0, tinta, no: [0, 0], balanco: [0, 0],
    })
  }

  // ---------- gralhas-azuis: batem as asas em série e depois planam

  interface Passe {
    inicio: number
    cada: number
    velocidade: number
    tamanho: number
    batidasPorSegundo: number
    batidas: number
    planeio: number
    sobe: number
    altura: (k: number) => number
    tinta: readonly number[]
    atraso?: number
    desfase?: number
    abaixo?: number
    virado?: boolean
  }

  function passar(t: number, v: Passe) {
    const u = resto(t - v.inicio, v.cada) - (v.atraso ?? 0)
    const caminho = LARGURA + 360
    const dura = caminho / v.velocidade
    if (u < 0 || u > dura) return
    const rota = (k: number) => {
      const x = -180 + k * caminho
      return [v.virado ? LARGURA - x : x, v.altura(k)] as const
    }
    const [x, y] = rota(u / dura)
    const [x2, y2] = rota(u / dura + 0.004)

    const batendo = v.batidas / v.batidasPorSegundo
    const ciclo = resto(u + (v.desfase ?? 0), batendo + v.planeio)
    const plana = ciclo >= batendo
    const asa = plana ? PLANANDO : resto(ciclo * v.batidasPorSegundo + PLANANDO, 1)
    const sobe = plana ? 1 - suave((ciclo - batendo) / v.planeio) : suave(ciclo / batendo)

    const pose = floor(asa * 24) % 24
    const angulo = atan2(y2 - y, abs(x2 - x)) * 0.8 + (plana ? 0.05 : -0.07)
    bicho(
      x, y - (sobe - 0.5) * v.sobe + (v.abaixo ?? 0), v.tamanho, pose % 6, floor(pose / 6),
      v.virado ? -angulo : angulo, v.virado ?? false, v.tinta,
    )
  }

  function bandoDistante(t: number, desce: number) {
    const bando = [[0, 0, 0], [-46, 17, 0.5], [-58, -19, 1.1], [-104, 36, 1.9], [-118, -30, 2.6]] as const
    bando.forEach(([dx, dy, desfase], i) => passar(t, {
      inicio: -24, cada: 58, atraso: -dx / 46, velocidade: 46, tamanho: 50 - i * 2.4,
      batidasPorSegundo: 3.1 + i * 0.13, batidas: 6 + (i % 3), planeio: 1.5, desfase, sobe: 7, tinta: clima.bando,
      altura: (k) => 214 - 34 * sin(k * PI * 1.2) + 12 * sin(k * 9) + dy + desce,
    }))
  }

  function avesProximas(t: number, desce: number) {
    const par = (k: number) => 236 - 150 * sin(k * PI * 0.92) + 22 * sin(k * 7 + 1)
    passar(t, {
      inicio: 1.2, cada: 41, velocidade: 142, tamanho: 172, batidasPorSegundo: 2.7, batidas: 5,
      planeio: 1.35, sobe: 20, abaixo: desce, altura: par, tinta: clima.ave,
    })
    passar(t, {
      inicio: 1.2, cada: 41, atraso: 1.15, velocidade: 142, tamanho: 132, batidasPorSegundo: 3.05, batidas: 6,
      planeio: 1.2, desfase: 0.7, sobe: 17, abaixo: desce, altura: (k) => par(k) + 54, tinta: clima.ave,
    })
    passar(t, {
      inicio: 22, cada: 41, velocidade: 128, virado: true, tamanho: 156, batidasPorSegundo: 2.6, batidas: 4,
      planeio: 1.7, sobe: 20, abaixo: desce, altura: (k) => 318 - 190 * suave(k * 1.25) + 16 * sin(k * 8), tinta: clima.ave,
    })
  }

  function borboleta(t: number, cx: number, cy: number, rx: number, ry: number, fase: number, tamanho: number) {
    const em = (q: number) => [
      cx + rx * sin(q * 0.62 + fase) + rx * 0.35 * sin(q * 1.37 + fase * 2),
      cy + ry * sin(q * 0.91 + fase * 1.7) + ry * 0.3 * sin(q * 2.1) + 5 * sin(q * 8.5 + fase),
    ]
    const [x, y] = em(t)
    const virada = em(t + 0.05)[0] < x
    const asa = abs(resto(t * 5.6 + fase, 2) - 1)
    bicho(x, y, tamanho, min(5, floor(asa * 6)), 4, virada ? 0.28 : -0.28, virada, clima.borboleta)
  }

  // ---------- partes da cena

  function ceuDaNoite(t: number) {
    ESTRELAS.forEach(([x, y, k], i) => {
      const brilho = (0.5 + 0.5 * sin(t * (1.1 + acaso(i) * 1.9) + i * 2.1)) ** 2
      pintor.ponto(x, y, (9 + 13 * brilho) * k, FORMA.estrela, [255, 250, 225], 0.25 + 0.75 * brilho)
      if (i % 3 === 0) pintor.ponto(x, y, 46 * k, FORMA.brilho, [190, 215, 255], 0.42 * brilho)
    })
    // estrela cadente, a cada 15 s
    const u = resto(t - 3.5, 15)
    const vez = floor((t - 3.5) / 15)
    if (u < 1.25) {
      const x = 700 + acaso(vez + 3) * 420
      const y = teto + 24 + acaso(vez + 9) * 50
      for (let i = 0; i < 46; i++) {
        const j = u - i * 0.0085
        if (j < 0 || j > 1) continue
        const some = sin(min(1, (u / 1.25) * 1.05) * PI) * (i ? 0.8 : 1)
        pintor.ponto(x + j * 470, y + j * 150, (i ? 9 : 24) * (1 - i / 50), FORMA.brilho, [225, 238, 255], (1 - i / 46) * some)
      }
    }
    pintor.soltarPontos()
  }

  function nuvens(t: number) {
    const todas = [
      ['nuvem3', 11, 1, 0, 0, 1, 1], ['nuvem2', 13, 0.72, -760, 44, 0.85, 3], ['nuvem2', 17, 1, 0, 0, 1, 2],
      ['nuvem1', 15, 0.62, 1130, -4, 0.9, 5], ['nuvem1', 22, 1, 0, 0, 1, 4],
    ] as const
    for (const [nome, velocidade, escala, dx, dy, opacidade, fase] of todas) {
      const [x0, y0, x1, y1] = CAIXAS[nome]
      const largura = (x1 - x0) * escala
      const altura = (y1 - y0) * escala
      const x = resto(x0 + dx + velocidade * t + largura + 40, LARGURA + largura + 90) - largura - 40
      const y = y0 + dy + 5 * sin(t * 0.22 + fase)
      camada(nome, { modo: MODO.nuvem, caixa: [x, y, x + largura, y + altura], fase, opacidade })
    }
  }

  /** Devolve como o carrinho está agora, para o balão amarrado nele acompanhar. */
  function capivaras(t: number) {
    const embalo = (2 * PI) / 3.7
    const no = [10 * sin(t * embalo), -1.2 * abs(cos(t * embalo))] as const
    const giroCarrinho = 0.01 * cos(t * embalo + 0.5)
    const alegria = pulso(t, 11, 4.5, 2.6)
    const pulo = pulso(t, 8.5, 1.8, 2.2) * abs(sin(t * PI * 1.5))
    const respira = 3 * sin(t * 1.7)

    if (texturas && fixas) {
      pintor.retangulo('mascotes', [texturas.mascotes, fixas.mapa, fixas.pesos], {
        caixa: CAIXAS.mascotes, folga: 16, no, giroCarrinho, respira,
        giroCabeca: 0.026 * sin(t * embalo - 0.9) + 0.034 * alegria,
        cabeca: [no[0] * 0.16 + 1.5 * alegria, 1.5 * alegria],
        orelha: pulso(t, 5.3, 2.4, 0.55) * sin(t * 30) * 0.15 + 0.02 * sin(t * 1.9),
      })
    }

    // filhote: a cabeça é uma peça rígida que gira pela base, atrás da manta
    const px = 1588
    const py = 744
    const dx = no[0] + giroCarrinho * 121
    const dy = no[1] - giroCarrinho * 23 - 5 * pulo
    const giro = giroCarrinho + 0.062 * sin(t * 1.25 + 0.4) - 0.05 * pulo + 0.05 * alegria
    const presa = ([x0, y0, x1, y1]: Caixa, x: number, y: number) => [x0 + x, y0 + y, x1 + x, y1 + y]
    const cabeca = { giro: [px + dx, py + dy, cos(giro), sin(giro)], folga: 1 }
    const pisca = resto(t, 4.6)
    const fechado = (pisca > 4.2 && pisca < 4.38) || (pisca > 2.02 && pisca < 2.16 && resto(t, 9.2) > 4.6)
    camada('bebe', { caixa: presa(CAIXAS.bebe, dx, dy), ...cabeca })
    if (!fechado) camada('olho', { caixa: presa(CAIXAS.olho, dx, dy), ...cabeca })
    camada('frente', {
      caixa: presa(CAIXAS.frente, no[0], no[1]), folga: 1,
      giro: [1611 + no[0], 865 + no[1], cos(giroCarrinho), sin(giroCarrinho)],
    })

    // as pontas do lenço saem do pescoço, que acompanha o corpo
    const altura = (893 - 688) / 300
    camada('lenco', { modo: MODO.lenco, folga: 14, no: [no[0] * 0.8 * altura, -respira * altura] })

    return [no[0] + giroCarrinho * 220, no[1] + giroCarrinho * 29] as const
  }

  function balaoEstrela(t: number, no: readonly [number, number], vento: number) {
    const rajada = 0.5 + 0.5 * sin(1500 * 0.0042 - t * 1.05 + 1.4 * sin(t * 0.21))
    const balanco = [
      (26 * sin(t * 0.82) + 10 * sin(t * 1.63 + 0.6) + 20 * (rajada - 0.4)) * vento,
      0.13 * sin(t * 0.82 - 0.8) + 0.05 * sin(t * 1.9),
    ]
    // mesma conta do shader, para o brilho seguir a estrela
    const q = 0.806
    const x = 1500 + no[0] + balanco[0] * q ** 1.55 * 1.4 + sin(q * 6.2 - t * 2.3) * 15 * q * (0.95 - q)
    const y = 195 + no[1] - 5 * q * sin(t * 1.3)
    const forca = (clima.noite ? 0.52 : 0.2) * (0.85 + 0.15 * sin(t * 2.1))
    pintor.ponto(x, y, clima.noite ? 330 : 210, FORMA.brilho, [255, 214, 90], forca)
    pintor.soltarPontos()
    camada('balao', { modo: MODO.balao, folga: 64, no, balanco })

    const brilhos = [[12, -94, 30], [-31, -62, 22], [-74, -22, 24], [70, 30, 32], [-58, 44, 18], [52, -64, 20]] as const
    brilhos.forEach(([dx, dy, tamanho], i) => {
      const u = resto(t * 0.42 + i * 0.37, 1)
      const b = sin(u * PI)
      const longe = 1 + 0.1 * u
      pintor.ponto(x + dx * longe, y + dy * longe, tamanho * (0.35 + 0.75 * b), FORMA.estrela, [255, 249, 196], b * 0.95, u * 0.5)
    })
    pintor.soltarPontos()
  }

  function petalas(t: number, quantas: number) {
    for (let i = 0; i < quantas; i++) {
      const volta = t / (13 + acaso(i) * 9) + acaso(i + 40)
      const u = resto(volta, 1)
      const faixa = acaso(i * 7 + floor(volta))
      const x = -60 + u * (LARGURA + 160) + 46 * sin(t * 0.9 + i)
      const y = 300 + faixa * 330 + u * (150 + 110 * acaso(i + 9)) + 26 * sin(t * (1.1 + acaso(i + 3)) + i * 2)
      const giro = t * (1 + acaso(i + 5) * 1.6) * (i % 2 ? 1 : -1) + i
      pintor.ponto(x, y, 11 + 9 * acaso(i + 21), FORMA.petala, clima.petalas[i % 3], suave(u * 9) * suave((1 - u) * 9) * 0.95, giro)
    }
  }

  function vagalumes(t: number) {
    const cor: Cor = [255, 206, 52]
    for (let i = 0; i < 34; i++) {
      const x0 = i < 26 ? 860 + acaso(i + 60) * 1000 : acaso(i + 60) * 820
      const y0 = 600 + acaso(i + 90) * 350
      const x = x0 + 58 * sin(t * (0.31 + 0.2 * acaso(i)) + i) + 24 * sin(t * 0.83 + i * 3)
      const y = y0 + 40 * sin(t * (0.37 + 0.2 * acaso(i + 7)) + i * 2) + 14 * sin(t * 1.1 + i)
      const brilho = max(0, sin(t * (0.9 + acaso(i + 2) * 0.9) + i * 1.9)) ** 1.4
      pintor.ponto(x, y, 40 + 34 * acaso(i + 31), FORMA.vagalume, cor, brilho)
    }
  }

  /** Plantas maiores no chão extra da versão alta, na frente das outras. */
  function plantasDaFrente() {
    const base = ALTURA + CHAO_EXTRA + 12
    const todas = [
      ['mato_esq', esquerda - 12, 1, 1, 20, 0.9], ['mato_dir', esquerda + 96, 1.5, 1, 17, 4.2],
      ['mato_dir', 1352, 1.35, -1, 15, 1.7], ['mato_esq2', 1560, 1.35, -1, 17, 5.1],
    ] as const
    for (const [nome, x, escala, lado, amp, fase] of todas) {
      const [x0, y0, x1, y1] = CAIXAS[nome]
      camada(nome, {
        modo: MODO.planta, amp, fase, folga: 24, quadro: [0, 0, lado, 1],
        caixa: [x, base - (y1 - y0) * escala, x + (x1 - x0) * escala, base],
      })
    }
  }

  function desenhar(t: number) {
    if (!texturas || !fixas) return
    const vento = 0.82 + 0.22 * sin(t * 0.37) + 0.14 * sin(t * 0.83 + 1)
    const pequena = telaPequena.matches
    // em janela baixa (ou com o cartão no topo, no celular) o voo desce para continuar visível
    const desce = pequena ? 70 : max(0, teto - 8)
    const { sol, solCor, raios, sombra, brisa, noite } = clima

    pintor.comecar(t, vento, vista)
    pintor.retangulo('fundo', [texturas.fundo, fixas.mapa], {
      caixa: [0, 0, LARGURA, pequena ? ALTURA + CHAO_EXTRA : ALTURA], alta: pequena ? 1 : 0, sol, solCor, raios, sombra, brisa, noite,
    })
    if (noite) ceuDaNoite(t)
    else bandoDistante(t, desce)
    nuvens(t)
    camada('arvore', { modo: MODO.arvore, folga: 24, espelho: 1 })
    if (!noite) avesProximas(t, desce)

    balaoEstrela(t, capivaras(t), vento)

    const planta = { modo: MODO.planta, enraiza: pequena ? 1 : 0 }
    if (!pequena) {
      camada('mato_esq', { ...planta, caixa: [esquerda - 5, 625, esquerda + 167, 910], folga: 34, amp: 30, fase: 0.3, espelho: -1 })
    }
    camada('mato_esq2', { ...planta, caixa: [esquerda - 5, 888, esquerda + 183, 992], folga: 22, amp: 15, fase: 1.2, espelho: -1 })
    camada('mato_dir', { ...planta, folga: 22, amp: 13, fase: 2.2 })
    camada('mato_dir2', { ...planta, folga: 28, amp: 24, fase: 3.1, espelho: 1 })
    if (pequena) plantasDaFrente()

    if (noite) vagalumes(t)
    else {
      borboleta(t, 1236, 590, 62, 36, 0.4, 74)
      if (!pequena) borboleta(t + 20, esquerda + 190, 705, 64, 56, 2.2, 82)
      petalas(t, pequena ? 10 : 18)
    }
    pintor.soltarPontos()
  }

  // ---------- ciclo de vida

  const agora = () => (performance.now() - inicio) / 1000

  function medir() {
    const janela = palco.getBoundingClientRect()
    const r = arte.getBoundingClientRect()
    if (!r.width || !janela.width) return
    const escala = LARGURA / r.width
    vista = [(janela.left - r.left) * escala, (janela.top - r.top) * escala, janela.width * escala, janela.height * escala]
    esquerda = max(0, vista[0])
    teto = max(0, vista[1])
    const largura = round(min(janela.width * min(window.devicePixelRatio || 1, 2), vista[2] * 1.15) * nitidez)
    const altura = round((largura * janela.height) / janela.width)
    if (tela.width !== largura) tela.width = largura
    if (tela.height !== altura) tela.height = altura
  }

  let ultimo = 0
  let quadros = 0
  let soma = 0
  let lentas = 0
  function laco(momento: number) {
    quadroPedido = requestAnimationFrame(laco)
    const passou = momento - ultimo
    ultimo = momento
    // só reduz a nitidez se a lentidão durar; aba em segundo plano ou pausa zera a conta
    if (passou > 90 || document.hidden) soma = quadros = lentas = 0
    else {
      soma += passou
      if (++quadros === 60) {
        lentas = soma / quadros > 30 ? lentas + 1 : 0
        if (lentas === 3 && nitidez > 0.6) {
          nitidez *= 0.8
          lentas = 0
          medir()
        }
        soma = quadros = 0
      }
    }
    desenhar((momento - inicio) / 1000)
  }

  const observador = new ResizeObserver(() => {
    medir()
    desenhar(agora())
  })
  observador.observe(palco)
  observador.observe(arte)
  window.addEventListener('resize', medir)

  function encerrar() {
    cancelar.abort()
    cancelAnimationFrame(quadroPedido)
    observador.disconnect()
    window.removeEventListener('resize', medir)
    tela.remove()
    anterior.remove()
  }

  tela.addEventListener('webglcontextlost', () => {
    if (cancelar.signal.aborted) return
    encerrar()
    aoMudar(false)
  })

  return {
    async mostrar(periodo) {
      const meu = ++pedido
      const nomes = ['fundo', ...Object.keys(CAIXAS)] as (keyof Texturas)[]
      const [mapa, pesos, aves, ...imagens] = await Promise.all([
        ...['mapa', 'pesos', 'aves'].map((nome) => carregarImagem(`${nome}.webp`, cancelar.signal)),
        ...nomes.map((nome) => carregarImagem(`${periodo}/${nome}.webp`, cancelar.signal)),
      ])
      if (cancelar.signal.aborted || meu !== pedido) return

      fixas ??= { mapa: pintor.textura(mapa), pesos: pintor.textura(pesos), aves: pintor.textura(aves) }
      const novas = Object.fromEntries(nomes.map((nome, i) => [nome, pintor.textura(imagens[i])])) as Texturas
      const antigas = texturas
      medir()
      if (!antigas) inicio = performance.now()
      else {
        // guarda a cena atual por cima e deixa sumir, revelando a nova
        desenhar(agora())
        anterior.width = tela.width
        anterior.height = tela.height
        anterior.getContext('2d')?.drawImage(tela, 0, 0)
        anterior.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1400, easing: 'ease' })
      }
      texturas = novas
      clima = CLIMA[periodo]
      desenhar(agora())
      if (antigas) Object.values(antigas).forEach(pintor.apagar)
      else {
        aoMudar(true)
        quadroPedido = requestAnimationFrame(laco)
      }
    },

    destruir() {
      if (cancelar.signal.aborted) return
      encerrar()
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
