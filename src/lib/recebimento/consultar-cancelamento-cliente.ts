// Somente consulta factual: nunca repete POST, nem autoriza outra operação.
export async function consultarCancelamentoCliente(recebimentoId: string): Promise<boolean> {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(recebimentoId)) return false
  try {
    const res = await fetch(`/api/recebimento/${recebimentoId}/cancelar`, { method: 'GET', cache: 'no-store' })
    if (!res.ok) return false
    const data = await res.json()
    return Boolean(data && typeof data === 'object' && !Array.isArray(data)
      && Object.keys(data).sort().join(',') === 'confirmado,recebimento_id'
      && data.recebimento_id === recebimentoId.toLowerCase() && data.confirmado === true)
  } catch { return false }
}
