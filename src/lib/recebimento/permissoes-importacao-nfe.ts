import { NextResponse } from 'next/server'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import { isMaticEmail } from '@/lib/auth/matic-emails'
import { obterPermissao } from '@/lib/auth/permissoes-app'
import { criarMigracaoServidor, gatesConsulta, integracaoDevHabilitada } from '@/lib/auth/permissoes/migracao-servidor'

const negar = (status:403|503) => NextResponse.json({ok:false,message:status===503?'Não foi possível validar o acesso':'Acesso negado'},{status,headers:{'Cache-Control':'no-store'}})
const entradasEmail=[
  {chave:'recebimento.nfe_importar',modulo:'recebimento',rota:'/recebimento'},
  {chave:'pos_venda.nfe_importar',modulo:'pos_venda',rota:'/pos-venda/importar-nfe'},
] as const

// Somente após validateMaticUser. Nunca escolher a entrada por Origin/body.
// Gmail tem dois callers legítimos com o mesmo efeito. Um rollout parcial não
// pode usar o legado de uma entrada para aparentar enforcement da outra.
export async function exigirImportacaoNfeEmail() {
  if (!integracaoDevHabilitada()) return null
  const auth=await requireAuthenticatedUser({requireAllowedUser:true,requireActive:true})
  if (!auth.ok) return auth.response.status>=500 ? negar(503) : auth.response
  if (!isMaticEmail(auth.email)) return negar(403)
  if (entradasEmail.some(e=>!obterPermissao(e.chave)?.entradas.some(c=>c.modulo===e.modulo&&c.rota===e.rota))) return negar(503)
  const migracao=criarMigracaoServidor(auth)
  try {
    const snapshot=await migracao.obterContexto()
    if (!snapshot.autenticado || !snapshot.usuario?.ativo) return negar(403)
    if (snapshot.leitura!=='ok' || !snapshot.modulos.recebimento || !snapshot.modulos.pos_venda
      || ['recebimento.nfe_importar','recebimento.visualizar','pos_venda.nfe_importar','pos_venda.visualizar'].some(c=>!snapshot.registradas.includes(c))) return negar(503)
    const gates={...gatesConsulta(),whitelist:{aplica:true as const,permitido:true}}
    const decisoes=await Promise.all(entradasEmail.map(e=>migracao.consultar(e.chave,gates,{modulo:e.modulo,rota:e.rota})))
    if (decisoes.some(d=>!d || d.status===503)) return negar(503)
    // Configuração/leitura foi confirmada acima; modo misto é legado deliberado.
    if (decisoes.some(d=>d!.modo!=='aplicacao')) return null
    return decisoes.some(d=>d!.permitido) ? null : negar(403)
  } catch (erro) {
    const codigo=erro instanceof Error&&['falha_leitura','snapshot_invalido'].includes(erro.message)?erro.message:'contexto_nao_confirmado'
    console.error('[PERMISSOES NFE] Snapshot não confirmado',{operacao:'email_compartilhado',codigo})
    return negar(503)
  }
}

// Apps Script pertence apenas à entrada Pós-venda, mantendo a whitelist real.
export async function exigirImportacaoNfeAppsScript() {
  if (!integracaoDevHabilitada()) return null
  const auth=await requireAuthenticatedUser({requireAllowedUser:true,requireActive:true})
  if (!auth.ok) return auth.response.status>=500 ? negar(503) : auth.response
  if (!isMaticEmail(auth.email)) return negar(403)
  const migracao=criarMigracaoServidor(auth)
  try {
    const snapshot=await migracao.obterContexto()
    if (!snapshot.autenticado || !snapshot.usuario?.ativo) return negar(403)
    if (snapshot.leitura!=='ok' || !snapshot.modulos.pos_venda
      || ['pos_venda.nfe_importar','pos_venda.visualizar'].some(c=>!snapshot.registradas.includes(c))) return negar(503)
    return await migracao.exigir('pos_venda.nfe_importar',{
      ...gatesConsulta(),whitelist:{aplica:true,permitido:true},
    },{modulo:'pos_venda',rota:'/pos-venda/importar-nfe-matic'})
  } catch (erro) {
    const codigo=erro instanceof Error&&['falha_leitura','snapshot_invalido'].includes(erro.message)?erro.message:'contexto_nao_confirmado'
    console.error('[PERMISSOES NFE] Snapshot não confirmado',{operacao:'apps_script',codigo})
    return negar(503)
  }
}
