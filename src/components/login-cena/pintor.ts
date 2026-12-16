import {
  FRAGMENTO_CAMADA, FRAGMENTO_FUNDO, FRAGMENTO_MASCOTES, FRAGMENTO_PONTO,
  VERTICE_CAMADA, VERTICE_PONTO,
} from './shaders'

export type Valor = number | readonly number[]
export type Cor = readonly [number, number, number]
/** Pedaço da arte que aparece na janela: x, y, largura e altura. */
export type Vista = readonly [number, number, number, number]

interface Programa {
  programa: WebGLProgram
  uniformes: Map<string, { local: WebGLUniformLocation; tipo: number }>
}

const NUMEROS_POR_PONTO = 10
const SEM_GIRO = [0, 0, 1, 0] as const

/** Parte de baixo nível do WebGL: programas, texturas e as duas formas de desenhar (camada e ponto). */
export function criarPintor(gl: WebGLRenderingContext) {
  function compilar(vertice: string, fragmento: string): Programa {
    const programa = gl.createProgram()
    for (const [tipo, fonte] of [[gl.VERTEX_SHADER, vertice], [gl.FRAGMENT_SHADER, fragmento]] as const) {
      const shader = gl.createShader(tipo)
      if (!shader) throw new Error('WebGL indisponível')
      gl.shaderSource(shader, fonte)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(shader) ?? 'Falha ao compilar shader')
      }
      gl.attachShader(programa, shader)
    }
    gl.linkProgram(programa)
    if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(programa) ?? 'Falha ao ligar programa')
    }
    const uniformes: Programa['uniformes'] = new Map()
    const total: number = gl.getProgramParameter(programa, gl.ACTIVE_UNIFORMS)
    for (let i = 0; i < total; i++) {
      const info = gl.getActiveUniform(programa, i)
      const local = info && gl.getUniformLocation(programa, info.name)
      if (info && local) uniformes.set(info.name, { local, tipo: info.type })
    }
    return { programa, uniformes }
  }

  const programas = {
    fundo: compilar(VERTICE_CAMADA, FRAGMENTO_FUNDO),
    camada: compilar(VERTICE_CAMADA, FRAGMENTO_CAMADA),
    mascotes: compilar(VERTICE_CAMADA, FRAGMENTO_MASCOTES),
    ponto: compilar(VERTICE_PONTO, FRAGMENTO_PONTO),
  }
  type NomePrograma = keyof typeof programas

  const retangulo = gl.createBuffer()
  const bufferPontos = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, retangulo)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

  let pontos: number[] = []

  function definir(nome: NomePrograma, valores: Record<string, Valor>) {
    const { programa, uniformes } = programas[nome]
    gl.useProgram(programa)
    for (const [chave, valor] of Object.entries(valores)) {
      const uniforme = uniformes.get(chave)
      if (!uniforme) continue
      const { local, tipo } = uniforme
      if (typeof valor === 'number') {
        if (tipo === gl.FLOAT) gl.uniform1f(local, valor)
        else gl.uniform1i(local, valor)
      } else if (tipo === gl.FLOAT_VEC2) gl.uniform2fv(local, valor)
      else if (tipo === gl.FLOAT_VEC3) gl.uniform3fv(local, valor)
      else gl.uniform4fv(local, valor)
    }
  }

  return {
    textura(imagem: HTMLImageElement): WebGLTexture {
      const textura = gl.createTexture()
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, textura)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imagem)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      return textura
    },

    apagar(textura: WebGLTexture) {
      gl.deleteTexture(textura)
    },

    comecar(t: number, vento: number, vista: Vista) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      for (const nome of ['fundo', 'camada', 'mascotes'] as const) definir(nome, { t, vento, vista })
      definir('ponto', { vista, escala: gl.drawingBufferWidth / vista[2] })
    },

    /** Desenha um retângulo da arte. `texturas` segue a ordem img, mapa, pesos. */
    retangulo(
      nome: Exclude<NomePrograma, 'ponto'>,
      texturas: readonly WebGLTexture[],
      valores: Record<string, Valor>,
    ) {
      definir(nome, { folga: 0, giro: SEM_GIRO, img: 0, mapa: 1, pesos: 2, ...valores })
      texturas.forEach((textura, i) => {
        gl.activeTexture(gl.TEXTURE0 + i)
        gl.bindTexture(gl.TEXTURE_2D, textura)
      })
      gl.bindBuffer(gl.ARRAY_BUFFER, retangulo)
      const a = gl.getAttribLocation(programas[nome].programa, 'a')
      gl.enableVertexAttribArray(a)
      gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },

    /** Guarda um ponto; `soltarPontos` desenha todos de uma vez. */
    ponto(x: number, y: number, tamanho: number, forma: number, cor: Cor, opacidade: number, giro = 0) {
      if (opacidade <= 0.004) return
      pontos.push(x, y, tamanho, 0, cor[0] / 255, cor[1] / 255, cor[2] / 255, opacidade, forma, giro)
    },

    soltarPontos() {
      if (!pontos.length) return
      definir('ponto', {})
      gl.bindBuffer(gl.ARRAY_BUFFER, bufferPontos)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pontos), gl.DYNAMIC_DRAW)
      const atributos = ([['a', 4, 0], ['b', 4, 16], ['e', 2, 32]] as const).map(([nome, tamanho, inicio]) => {
        const local = gl.getAttribLocation(programas.ponto.programa, nome)
        gl.enableVertexAttribArray(local)
        gl.vertexAttribPointer(local, tamanho, gl.FLOAT, false, NUMEROS_POR_PONTO * 4, inicio)
        return local
      })
      gl.drawArrays(gl.POINTS, 0, pontos.length / NUMEROS_POR_PONTO)
      atributos.forEach((local) => gl.disableVertexAttribArray(local))
      pontos = []
    },
  }
}

export type Pintor = ReturnType<typeof criarPintor>
