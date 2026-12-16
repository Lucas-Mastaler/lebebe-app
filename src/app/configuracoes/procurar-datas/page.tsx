import { redirect } from 'next/navigation'
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access'
import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import PageClient from './PageClient'

export default async function ConfiguracoesProcurarDatasPage() {
  const access = await checkModuleAndWindowAccess('configuracoes_procurar_datas')
  if (!access.ok) redirect(access.redirectTo)
  if (await exigirCapacidade(access.moduleAccess, 'configuracoes_procurar_datas.visualizar', gatesConsulta(true))) redirect('/acesso-negado')

  return <PageClient />
}
