import { redirect } from 'next/navigation'
import {
  acessoHubVendasPermiteGerenciamento,
  checkHubVendasViewAndWindowAccess,
} from '@/lib/auth/module-access'
import PageClient from './PageClient'
import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'

export default async function HubVendasGestaoPage() {
  const access = await checkHubVendasViewAndWindowAccess()
  if (!access.ok) redirect(access.redirectTo)
  if (await exigirCapacidade(access.moduleAccess,'hub_vendas_recuperacao.visualizar',gatesConsulta(true))) redirect('/acesso-negado')

  return <PageClient podeGerenciar={acessoHubVendasPermiteGerenciamento(access.moduleAccess)} />
}
