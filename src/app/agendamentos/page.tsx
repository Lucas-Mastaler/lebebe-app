import { redirect } from 'next/navigation'
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access'
import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { AgendamentosPage } from '@/components/AgendamentosPage'

export default async function Page() {
  const access = await checkModuleAndWindowAccess('agendamentos')
  if (!access.ok) redirect(access.redirectTo)
  if (await exigirCapacidade(access.moduleAccess,'agendamentos.visualizar',gatesConsulta(true))) redirect('/acesso-negado')

  return <AgendamentosPage />
}
