import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { redirect } from 'next/navigation'
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access'
import PedidosPersonalizadosPageClient from './PageClient'

export const dynamic = 'force-dynamic'

export default async function PedidosPersonalizadosPage() {
  const access = await checkModuleAndWindowAccess('pedidos_personalizados_gestao')
  if (!access.ok) redirect(access.redirectTo)
  if (await exigirCapacidade(access.moduleAccess, 'pedidos_personalizados_gestao.visualizar', gatesConsulta(true), { modulo: 'pedidos_personalizados_gestao', rota: '/pedidos-personalizados' })) redirect('/acesso-negado')
  return <PedidosPersonalizadosPageClient />
}
