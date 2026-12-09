import { redirect } from 'next/navigation'
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access'
import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import ChamadosFinalizadosPageClient from './PageClient'

export default async function ChamadosFinalizadosPage() {
  const access = await checkModuleAndWindowAccess('chamados_finalizados')
  if (!access.ok) redirect(access.redirectTo)
  if (await exigirCapacidade(access.moduleAccess,'chamados_finalizados.visualizar',gatesConsulta(true))) redirect('/acesso-negado')

  return <ChamadosFinalizadosPageClient />
}
