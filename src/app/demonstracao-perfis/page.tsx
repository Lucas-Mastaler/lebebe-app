import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { demonstracaoHabilitada } from '@/lib/auth/permissoes/editor-ambiente'
import DemonstracaoPerfis from './PageClient'

// Laboratório exclusivamente local com fixtures. Não é uma entrada administrativa.
export const dynamic = 'force-dynamic'
export default async function PaginaDemonstracao() {
  if (!demonstracaoHabilitada((await headers()).get('host'))) notFound()
  return <DemonstracaoPerfis />
}
