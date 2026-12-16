import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { redirect } from 'next/navigation'
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access'
import PageClient from './PageClient'
import { carregarPerfilAtendimento } from '@/lib/atendimento-presencial/rascunhos'
import { createServiceClient } from '@/lib/supabase/service'
export const dynamic = 'force-dynamic'
export default async function FlowPage() {
  const access = await checkModuleAndWindowAccess('atendimento_presencial_fluxo_lojas')
  if (!access.ok) redirect(access.redirectTo)
  if (await exigirCapacidade(access.moduleAccess, 'atendimento_presencial_fluxo_lojas.visualizar', gatesConsulta(true), { modulo: 'atendimento_presencial_fluxo_lojas', rota: '/atendimento-presencial/fluxo-lojas' })) redirect('/acesso-negado')
  const perfil = await carregarPerfilAtendimento(createServiceClient(), access.moduleAccess.allowedUser)
  if (!perfil || !['superadmin', 'gestao', 'supervisora_loja'].includes(perfil)) redirect('/acesso-negado')
  return <PageClient />
}
