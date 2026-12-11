type VinculoCrianca = { id: string; criancaPermanenteId?: string }

export function alterouVinculosCriancas(anterior: readonly VinculoCrianca[], proximo: readonly VinculoCrianca[]) {
  if (anterior.length !== proximo.length) return true
  const chave = (item: VinculoCrianca) => JSON.stringify([item.id, item.criancaPermanenteId ?? null])
  const anteriores = new Map<string, number>()
  for (const item of anterior) anteriores.set(chave(item), (anteriores.get(chave(item)) ?? 0) + 1)
  for (const item of proximo) {
    const vinculo = chave(item), quantidade = anteriores.get(vinculo) ?? 0
    if (!quantidade) return true
    anteriores.set(vinculo, quantidade - 1)
  }
  return false
}
