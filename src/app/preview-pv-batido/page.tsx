import { notFound, redirect } from 'next/navigation'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import { laboratorioHabilitado } from '@/lib/auth/laboratorio-ambiente'
import PreviewPvBatido from './PageClient'

export const dynamic = 'force-dynamic'

export default async function PreviewPvBatidoPage() {
  if (!laboratorioHabilitado()) notFound()
  const auth = await requireAuthenticatedUser({ requireAllowedUser: true, requireActive: true })
  if (!auth.ok) redirect(auth.response.status === 401 ? '/login' : '/acesso-negado')
  return <PreviewPvBatido />
}
