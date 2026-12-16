import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { redirect } from 'next/navigation'
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access'
import PageClient from './PageClient'

export default async function AtendimentoAutomaticoPage() {
  const access = await checkModuleAndWindowAccess('pos_venda_atendimento_automatico')
  if (!access.ok) redirect(access.redirectTo)
  if (await exigirCapacidade(access.moduleAccess, 'pos_venda_atendimento_automatico.visualizar', gatesConsulta(true), { modulo: 'pos_venda_atendimento_automatico', rota: '/pos-venda/atendimento-automatico' })) redirect('/acesso-negado')

  return <PageClient />
}
