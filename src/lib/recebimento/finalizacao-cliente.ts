// Consulta apenas o fato persistido da própria entidade. Ausência/erro não
// prova rollback e jamais dispara outro POST ou integração automaticamente.
export async function consultarFatoFinalizacao(recebimentoId: string, transporte: typeof fetch = fetch): Promise<boolean> {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(recebimentoId)) return false
  try {
    const response = await transporte(`/api/recebimento/${recebimentoId}/finalizar`, { method: 'GET', cache: 'no-store' })
    if (!response.ok) return false
    const data: unknown = await response.json()
    return !!data && typeof data === 'object' && !Array.isArray(data)
      && Object.keys(data).sort().join(',') === 'confirmado,recebimento_id'
      && 'recebimento_id' in data && data.recebimento_id === recebimentoId.toLowerCase()
      && 'confirmado' in data && data.confirmado === true
  } catch { return false }
}
