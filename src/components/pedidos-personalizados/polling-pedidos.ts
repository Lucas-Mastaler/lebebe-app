// Um ciclo para lista e detalhe; resposta lenta não abre outro ciclo concorrente.
export function iniciarPollingPedidos(
  atualizar: (signal: AbortSignal) => Promise<void>,
  aoFalhar: (error: unknown) => void,
  intervaloMs = 5000,
) {
  const controller = new AbortController()
  let executando = false
  const intervalId = window.setInterval(() => {
    if (executando || controller.signal.aborted) return
    executando = true
    void atualizar(controller.signal).catch(error => {
      if (!controller.signal.aborted) aoFalhar(error)
    }).finally(() => { executando = false })
  }, intervaloMs)
  return () => {
    controller.abort()
    window.clearInterval(intervalId)
  }
}

export function reconciliarProdutoSgi<T extends { id: string; produtoSgi: unknown }>(
  detalhe: T | null,
  item: Pick<T, 'id' | 'produtoSgi'>,
): T | null {
  // Atualização de status não substitui os dados comerciais que estão em edição.
  return detalhe?.id === item.id ? { ...detalhe, produtoSgi: item.produtoSgi } : detalhe
}
