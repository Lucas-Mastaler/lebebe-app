// O catálogo vazio legítimo é diferente de uma leitura não confirmada.
export async function carregarListaAdministrativa<T>(endpoint: string, campo: string): Promise<T[]> {
  const resposta = await fetch(endpoint, { cache: 'no-store' })
  if (!resposta.ok) throw new Error(`leitura_administrativa_http_${resposta.status}`)
  const dados = await resposta.json()
  if (dados?.ok !== true || !Array.isArray(dados[campo])) throw new Error('leitura_administrativa_invalida')
  return dados[campo]
}
