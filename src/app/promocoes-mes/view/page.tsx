import { redirect } from 'next/navigation'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import { exigirCapacidade } from '@/lib/auth/permissoes/migracao-servidor'
import PageClient from './PageClient'

export default async function PromocoesViewPage() {
  const auth = await requireAuthenticatedUser({ requireAllowedUser: true, requireActive: true })
  if (!auth.ok) redirect(auth.response.status === 401 ? '/login' : '/acesso-negado')
  if (await exigirCapacidade(auth,'promocoes_mes.vigentes_visualizar')) redirect('/acesso-negado')
  return <PageClient />
}
