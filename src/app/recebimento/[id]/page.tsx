import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { redirect } from 'next/navigation'
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access'
import RecebimentoDetalhePageClient from './PageClient'

export default async function RecebimentoDetalhePage() {
  const access = await checkModuleAndWindowAccess('recebimento')
  if (!access.ok) redirect(access.redirectTo)
  if (await exigirCapacidade(access.moduleAccess,'recebimento.visualizar',gatesConsulta(true),{modulo:'recebimento',rota:'/recebimento/[id]'})) redirect('/acesso-negado')

  return <RecebimentoDetalhePageClient />
}
