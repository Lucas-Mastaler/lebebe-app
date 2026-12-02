import { redirect } from 'next/navigation'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import PageClient from './PageClient'

export default async function PromocoesViewPage() {
  const auth = await requireAuthenticatedUser({ requireAllowedUser: true, requireActive: true })
  if (!auth.ok) redirect(auth.response.status === 401 ? '/login' : '/acesso-negado')
  return <PageClient />
}
