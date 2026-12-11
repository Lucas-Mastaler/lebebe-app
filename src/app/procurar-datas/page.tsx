import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { redirect } from 'next/navigation'
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access'
import ProcurarDatasPageClient from './PageClient'

export default async function ProcurarDatasPage() {
  const access = await checkModuleAndWindowAccess('procurar_datas')
  if (!access.ok) redirect(access.redirectTo)
  if (await exigirCapacidade(access.moduleAccess, 'procurar_datas.visualizar', gatesConsulta(true))) redirect('/inicio')

  return <ProcurarDatasPageClient />
}
