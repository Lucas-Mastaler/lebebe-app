/**
 * Pasta das imagens da cena. Elas ficam guardadas no navegador por um ano (ver
 * `headers` em next.config.ts): ao trocar qualquer arte, suba também a versão.
 */
export const PASTA = '/cena-login/v2'

const TENTATIVAS = 8
const ESPERA_MAXIMA_MS = 15_000

const esperar = (ms: number, sinal: AbortSignal) => new Promise<void>((seguir) => {
  const pronto = () => {
    window.clearTimeout(relogio)
    window.removeEventListener('online', pronto)
    sinal.removeEventListener('abort', pronto)
    seguir()
  }
  const relogio = window.setTimeout(pronto, ms)
  window.addEventListener('online', pronto)
  sinal.addEventListener('abort', pronto)
})

/**
 * Carrega uma imagem da cena e, se a rede falhar, tenta de novo com intervalos
 * cada vez maiores (ou assim que a conexão voltar). No 4G fraco é comum uma ou
 * outra imagem se perder; sem isso só recarregando a página.
 */
export async function carregarImagem(nome: string, sinal: AbortSignal): Promise<HTMLImageElement> {
  for (let tentativa = 1; ; tentativa++) {
    const imagem = new Image()
    // o endereço muda a cada tentativa para não receber de volta a falha guardada
    imagem.src = `${PASTA}/${nome}${tentativa > 1 ? `?tentativa=${tentativa}` : ''}`
    try {
      await imagem.decode()
      return imagem
    } catch (erro) {
      if (sinal.aborted || tentativa === TENTATIVAS) throw erro
      await esperar(Math.min(ESPERA_MAXIMA_MS, 400 * 2 ** tentativa), sinal)
    }
  }
}
