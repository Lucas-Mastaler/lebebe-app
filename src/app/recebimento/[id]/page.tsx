import { criarLeitorSessaoConfiavelPorRequisicao, pilotoDeltaRecebimentoHabilitado } from '@/lib/auth/sessao-confiavel'
import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { redirect } from 'next/navigation'
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access'
import RecebimentoDetalhePageClient from './PageClient'

export default async function RecebimentoDetalhePage() {
  const access = await checkModuleAndWindowAccess('recebimento')
  if (!access.ok) redirect(access.redirectTo)
  if (await exigirCapacidade(access.moduleAccess,'recebimento.visualizar',gatesConsulta(true),{modulo:'recebimento',rota:'/recebimento/[id]'})) redirect('/acesso-negado')

  let sessaoPiloto: { authUserId: string; sessionId: string } | null = null
  if (pilotoDeltaRecebimentoHabilitado() && !access.moduleAccess.acessoTotal && access.moduleAccess.allowedUser.role !== 'superadmin') {
    const sessao = await criarLeitorSessaoConfiavelPorRequisicao().obter()
    if (!sessao.ok) {
      if (sessao.status === 401) redirect('/login')
      throw Error('Não foi possível confirmar a sessão do piloto')
    }
    sessaoPiloto = { authUserId: sessao.authUserId, sessionId: sessao.sessionId }
  }
  return <RecebimentoDetalhePageClient sessaoPiloto={sessaoPiloto} />
}
