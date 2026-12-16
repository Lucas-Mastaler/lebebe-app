import { redirect } from 'next/navigation'
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access'
import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import DashboardPageClient from './PageClient'

export default async function DashboardPage() {
  const access = await checkModuleAndWindowAccess('dashboard')
  if (!access.ok) redirect(access.redirectTo)
  if (await exigirCapacidade(access.moduleAccess,'dashboard.visualizar',gatesConsulta(true))) redirect('/acesso-negado')

  return <DashboardPageClient />
}
