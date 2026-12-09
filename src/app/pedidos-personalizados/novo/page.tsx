import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { redirect } from 'next/navigation'
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access'
import NovoPedidoPersonalizadoPageClient from './PageClient'

export const dynamic = 'force-dynamic'

export default async function NovoPedidoPersonalizadoPage() {
  const access = await checkModuleAndWindowAccess('pedidos_personalizados_novo')
  if (!access.ok) redirect(access.redirectTo)
  if (await exigirCapacidade(access.moduleAccess, 'pedidos_personalizados_novo.visualizar', gatesConsulta(true), { modulo: 'pedidos_personalizados_novo', rota: '/pedidos-personalizados/novo' })) redirect('/acesso-negado')

  return <NovoPedidoPersonalizadoPageClient />
}
