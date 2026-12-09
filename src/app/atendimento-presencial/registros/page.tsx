import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { redirect } from 'next/navigation'
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access'
import RegistrosPageClient from './RegistrosPageClient'

export const dynamic = 'force-dynamic'

export default async function RegistrosAtendimentosPresenciaisPage() {
  const acessoRegistros = await checkModuleAndWindowAccess('atendimento_presencial_registros')
  const acessoRascunhos = await checkModuleAndWindowAccess('atendimento_presencial_ficha')

  const podeVerRegistros = acessoRegistros.ok && !(await exigirCapacidade(acessoRegistros.moduleAccess, 'atendimento_presencial_registros.visualizar', gatesConsulta(true), { modulo: 'atendimento_presencial_registros', rota: '/atendimento-presencial/registros' }))
  const podeVerRascunhos = acessoRascunhos.ok && !(await exigirCapacidade(acessoRascunhos.moduleAccess, 'atendimento_presencial.rascunhos_operar', gatesConsulta(true), { modulo: 'atendimento_presencial_ficha', rota: '/atendimento-presencial/prancheta' }))
  if (!podeVerRegistros && !podeVerRascunhos) {
    const foraDoHorario = (!acessoRegistros.ok && acessoRegistros.redirectTo === '/fora-do-horario') || (!acessoRascunhos.ok && acessoRascunhos.redirectTo === '/fora-do-horario')
    redirect(foraDoHorario ? '/fora-do-horario' : '/acesso-negado')
  }

  return (
    <RegistrosPageClient
      podeVerRegistros={podeVerRegistros}
      podeVerRascunhos={podeVerRascunhos}
    />
  )
}
