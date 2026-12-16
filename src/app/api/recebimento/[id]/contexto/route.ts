import {NextRequest,NextResponse}from'next/server'
import {validateMaticUser}from'@/lib/auth/matic-auth'
import {fronteiraTemporalRecebimentoHabilitada}from'@/lib/recebimento/acesso-temporal'
import {criarVerificadorPermissoesRecebimento}from'@/lib/recebimento/permissoes-servidor'

// Consulta correlacional própria. Não cria início, comando ou autoridade.
export async function GET(_request:NextRequest,{params}:{params:Promise<{id:string}>}){
 if(!fronteiraTemporalRecebimentoHabilitada())return new NextResponse(null,{status:404})
 const auth=await validateMaticUser()
 if(!auth.authorized)return NextResponse.json({error:'Acesso não confirmado'},{status:auth.status??403})
 const{id}=await params
 const leitor=(await import('@/lib/auth/sessao-confiavel')).criarLeitorSessaoConfiavelPorRequisicao()
 const negativa=await criarVerificadorPermissoesRecebimento({tipo:'contextreceipt',recebimentoId:id},leitor)('recebimento.conferir','/recebimento/[id]')
 if(negativa)return negativa
 const chamada=await leitor.comContextoAutenticado(id,cap=>cap.executar()),r=chamada.ok?chamada.valor:chamada
 if(!r.ok)return NextResponse.json({error:'Contexto próprio não confirmado'},{status:r.status,headers:{'Cache-Control':'no-store'}})
 return NextResponse.json({recebimento_id:r.recebimentoId,contexto_id:r.contextoId,permitido:r.permitido},{headers:{'Cache-Control':'no-store'}})
}
