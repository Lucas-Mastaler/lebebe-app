import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { redirect } from 'next/navigation'
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access'

export default async function PosVendaPage() {
  const access = await checkModuleAndWindowAccess('pos_venda')
  if (!access.ok) redirect(access.redirectTo)
  if (await exigirCapacidade(access.moduleAccess, 'pos_venda.visualizar', gatesConsulta(true), { modulo: 'pos_venda', rota: '/pos-venda' })) redirect('/acesso-negado')

  redirect('/pos-venda/importar-nfe')
}
