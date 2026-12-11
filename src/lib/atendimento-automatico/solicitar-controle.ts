// Chave de confirmação somente em RAM. Resposta incerta reutiliza a operação;
// sucesso/negação definitiva encerram a intenção anterior.
export function criarSolicitadorControle(fetcher: typeof fetch = fetch, uuid = () => crypto.randomUUID()) {
  const pendentes = new Map<string, { operacao: string; promessa?: Promise<void> }>()
  return function solicitar(sessao: string, acao: string): Promise<void> {
    const alvo = `${sessao}/${acao}`
    const atual = pendentes.get(alvo) ?? { operacao: uuid() }
    if (atual.promessa) return atual.promessa
    pendentes.set(alvo, atual)
    atual.promessa = (async () => {
      const res = await fetcher(`/api/pos-venda/atendimento-automatico/${alvo}`, {
        method: 'POST', headers: { 'Idempotency-Key': atual.operacao },
      })
      const body = await res.json().catch(() => null)
      if (!res.ok) {
        if (res.status < 500) pendentes.delete(alvo)
        throw Error(typeof body?.message === 'string' ? body.message : 'Não foi possível confirmar a operação.')
      }
      if (body?.ok !== true) throw Error('Não foi possível confirmar a operação.')
      pendentes.delete(alvo)
    })().finally(() => { atual.promessa = undefined })
    return atual.promessa
  }
}
