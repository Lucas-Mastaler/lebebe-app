import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { demonstracaoHabilitada } from '@/lib/auth/permissoes/editor-ambiente'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import DemonstracaoPerfis from './PageClient'

// Fixtures em memória, sem acesso administrativo aos perfis reais.
export const dynamic = 'force-dynamic'
export default async function PaginaDemonstracao() {
  if (!demonstracaoHabilitada((await headers()).get('host'))) notFound()
  if (process.env.VERCEL_ENV === 'preview') {
    const auth = await requireAuthenticatedUser({ requireActive: true })
    if (!auth.ok) redirect(auth.response.status === 401 ? '/login/homologacao' : '/acesso-negado')
  }
  return <DemonstracaoPerfis />
}
