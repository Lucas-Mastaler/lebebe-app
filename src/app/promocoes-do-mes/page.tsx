import { redirect } from 'next/navigation'
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access'
import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import PageClient from './PageClient'

export default async function PromocoesDoMesPage() {
  const access = await checkModuleAndWindowAccess('promocoes_mes')
  if (!access.ok) redirect(access.redirectTo)
  if (await exigirCapacidade(access.moduleAccess,'promocoes_mes.visualizar',gatesConsulta(true))) redirect('/acesso-negado')

  return <PageClient />
}
