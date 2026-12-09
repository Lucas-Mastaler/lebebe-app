import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { redirect } from 'next/navigation'
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access'
import PageClient from './PageClient'

export default async function ProcurarDatasAuditoriaPage() {
  const access = await checkModuleAndWindowAccess('procurar_datas_auditoria')
  if (!access.ok) redirect(access.redirectTo)
  if (await exigirCapacidade(access.moduleAccess, 'procurar_datas_auditoria.visualizar', gatesConsulta(true))) redirect('/inicio')

  return <PageClient />
}
