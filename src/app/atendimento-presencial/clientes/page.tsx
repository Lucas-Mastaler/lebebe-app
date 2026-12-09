import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { redirect } from 'next/navigation'
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access'
import PageClient from './PageClient'

export const dynamic = 'force-dynamic'

export default async function ClientesAtendimentoPresencialPage() {
  const access = await checkModuleAndWindowAccess('atendimento_presencial_clientes')
  if (!access.ok) redirect(access.redirectTo)
  if (await exigirCapacidade(access.moduleAccess, 'atendimento_presencial.clientes_visualizar', gatesConsulta(true), { modulo: 'atendimento_presencial_clientes', rota: '/atendimento-presencial/clientes' })) redirect('/acesso-negado')

  return <PageClient />
}
