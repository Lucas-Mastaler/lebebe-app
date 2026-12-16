import { ErroEditor, type TransporteEditor } from './editor-store'

async function consultar(url: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, cache: 'no-store' })
  const dados = await response.json()
  if (!response.ok || !dados.ok) throw new ErroEditor(response.status, 'Operação não confirmada')
  return dados
}
export const transporteAdministrativo: TransporteEditor = {
  listar: async () => (await consultar('/api/superadmin/perfis')).perfis,
  carregar: async id => (await consultar(`/api/superadmin/perfis/${encodeURIComponent(id)}/capacidades`)).snapshot,
  salvar: async (id, versaoEsperada, concessoes) => consultar(`/api/superadmin/perfis/${encodeURIComponent(id)}/capacidades`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ versaoEsperada, concessoes }),
  }),
}
