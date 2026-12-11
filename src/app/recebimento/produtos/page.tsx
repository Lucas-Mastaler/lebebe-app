import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { redirect } from 'next/navigation'
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access'
import RecebimentoProdutosPageClient from './PageClient'

export const dynamic = 'force-dynamic'

export default async function RecebimentoProdutosPage() {
  const access = await checkModuleAndWindowAccess('recebimento')
  if (!access.ok) redirect(access.redirectTo)
  if (await exigirCapacidade(access.moduleAccess,'recebimento.sku_visualizar',gatesConsulta(true),{modulo:'recebimento',rota:'/recebimento/produtos'})) redirect('/acesso-negado')

  return <RecebimentoProdutosPageClient />
}
