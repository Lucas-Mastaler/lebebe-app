import { criarLeitorSessaoConfiavelPorRequisicao, pilotoDeltaRecebimentoHabilitado } from '@/lib/auth/sessao-confiavel'
import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { isMaticEmail } from '@/lib/auth/matic-emails'
import { redirect } from 'next/navigation'
import { checkModuleAccess, checkModuleAndWindowAccess, type RequireModuleAccessSuccess } from '@/lib/auth/module-access'
import RecebimentoDetalhePageClient from './PageClient'

function negarRetomada(status: 401 | 403 | 503): never {
  if (status === 401) redirect('/login')
  if (status === 403) redirect('/acesso-negado')
  throw Error('Não foi possível confirmar a retomada do recebimento')
}

export default async function RecebimentoDetalhePage({ params }: { params: Promise<{ id: string }> }) {
  // O guard legado é sempre a primeira decisão. Somente a recusa de horário
  // pode consultar contexto; módulo negado nunca busca uma exceção temporal.
  const access = await checkModuleAndWindowAccess('recebimento')
  const piloto = pilotoDeltaRecebimentoHabilitado()
  let moduleAccess: RequireModuleAccessSuccess
  let retomando = false
  if (access.ok) moduleAccess = access.moduleAccess
  else {
    if (access.reason !== 'window' || !piloto) redirect(access.redirectTo)
    const atual = await checkModuleAccess('recebimento')
    if (!atual.ok) redirect('/acesso-negado')
    if (atual.acessoTotal || atual.allowedUser.role === 'superadmin') redirect(access.redirectTo)
    moduleAccess = atual
    retomando = true
  }

  let sessaoPiloto: { authUserId: string; sessionId: string } | null = null
  if (retomando) {
    const leitor = criarLeitorSessaoConfiavelPorRequisicao(), sessao = await leitor.obter()
    if (!sessao.ok) negarRetomada(sessao.status)
    if (moduleAccess.user.id.toLowerCase() !== sessao.authUserId || moduleAccess.email.toLowerCase() !== sessao.email || !isMaticEmail(sessao.email)) redirect('/acesso-negado')
    const { id } = await params
    const consulta = await leitor.comRetomadaAutenticada(id, cap => cap.executar())
    if (!consulta.ok) negarRetomada(consulta.status)
    if (!consulta.valor.ok) negarRetomada(consulta.valor.status)
    if (!consulta.valor.permitido) redirect('/fora-do-horario')
    // A autorização temporal é a continuidade aceita da entidade/sessão, não
    // uma janela ordinária fabricada. Só depois do TRUE confirmar capacidade.
    const gates = { ...gatesConsulta(true), whitelist: { aplica: true as const, permitido: true } }
    if (await exigirCapacidade(moduleAccess, 'recebimento.visualizar', gates, { modulo:'recebimento', rota:'/recebimento/[id]' })) redirect('/acesso-negado')
    sessaoPiloto = { authUserId: sessao.authUserId, sessionId: sessao.sessionId }
  } else {
    // Caminho ordinário e SA preservados: nenhuma nova consulta de retomada.
    if (await exigirCapacidade(moduleAccess,'recebimento.visualizar',gatesConsulta(true),{modulo:'recebimento',rota:'/recebimento/[id]'})) redirect('/acesso-negado')
    if (piloto && !moduleAccess.acessoTotal && moduleAccess.allowedUser.role !== 'superadmin') {
      const sessao = await criarLeitorSessaoConfiavelPorRequisicao().obter()
      if (!sessao.ok) {
        if (sessao.status === 401) redirect('/login')
        throw Error('Não foi possível confirmar a sessão do piloto')
      }
      sessaoPiloto = { authUserId: sessao.authUserId, sessionId: sessao.sessionId }
    }
  }
  return <RecebimentoDetalhePageClient sessaoPiloto={sessaoPiloto} />
}
