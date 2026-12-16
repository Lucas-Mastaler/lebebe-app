import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { redirect } from 'next/navigation'
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access'
import InteligenciaComercialPageClient from './PageClient'

export default async function InteligenciaComercialPage() {
  const access = await checkModuleAndWindowAccess('inteligencia_comercial')
  if (!access.ok) redirect(access.redirectTo)
  if (await exigirCapacidade(access.moduleAccess, 'inteligencia_comercial.visualizar', gatesConsulta(true))) redirect('/inicio')

  return <InteligenciaComercialPageClient />
}
