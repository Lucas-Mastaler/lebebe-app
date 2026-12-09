// Mantém a cadência operacional visível; nenhuma integração é executada aqui.
export function iniciarPollingVisivel(atualizar: () => Promise<void>, intervalo: number,
  documento: Pick<Document,'visibilityState'|'addEventListener'|'removeEventListener'> = document,
  janela: Pick<Window,'addEventListener'|'removeEventListener'> = window) {
  let encerrado = false, emAndamento = false
  async function executar() {
    if (encerrado || documento.visibilityState !== 'visible' || emAndamento) return
    emAndamento = true
    try { await atualizar() }
    catch { console.error('[HUB POLLING] Atualização de status não confirmada') }
    finally { emAndamento = false }
  }
  const retomar = () => { void executar() }
  documento.addEventListener('visibilitychange',retomar)
  janela.addEventListener('focus',retomar)
  const timer = setInterval(retomar,intervalo)
  retomar()
  return () => {
    encerrado = true; clearInterval(timer)
    documento.removeEventListener('visibilitychange',retomar)
    janela.removeEventListener('focus',retomar)
  }
}
