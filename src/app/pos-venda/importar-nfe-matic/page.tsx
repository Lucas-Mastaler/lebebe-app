import { redirect } from 'next/navigation'
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access'
import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import ImportarNfeMaticPageClient from './PageClient'

export default async function ImportarNfeMaticPage() {
  const access = await checkModuleAndWindowAccess('pos_venda')
  if (!access.ok) redirect(access.redirectTo)
  if (await exigirCapacidade(access.moduleAccess,'pos_venda.nfe_importar',gatesConsulta(true),{modulo:'pos_venda',rota:'/pos-venda/importar-nfe-matic'})) redirect('/acesso-negado')

  return <ImportarNfeMaticPageClient />
}
