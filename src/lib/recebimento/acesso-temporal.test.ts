import {beforeEach,afterEach,it,expect,vi} from 'vitest'
import {autorizarAcessoTemporalRecebimento,fronteiraTemporalRecebimentoHabilitada,type EscopoTemporalRecebimento} from './acesso-temporal'
import type {RequireAuthenticatedUserSuccess} from '@/lib/auth/api-auth'
import {MATIC_ALLOWED_EMAILS} from '@/lib/auth/matic-emails'
const m=vi.hoisted(()=>({module:vi.fn(),obter:vi.fn(),janela:vi.fn(),retomada:vi.fn(),create:vi.fn(),api:vi.fn(),matic:vi.fn(),legacyClient:vi.fn(),legacyRpc:vi.fn(),timer:vi.fn(),mutate:vi.fn(),read:vi.fn(),execute:vi.fn()}))
vi.mock('@/lib/auth/api-auth',()=>({requireAuthenticatedUser:m.api}))
vi.mock('@/lib/auth/matic-auth',()=>({validateMaticUser:m.matic}))
vi.mock('@/lib/supabase/server',()=>({createClient:m.legacyClient}))
vi.mock('./timer-activity',()=>({registrarAtividadeConferencia:m.timer}))
vi.mock('@/lib/auth/module-access',()=>({checkModuleAccess:m.module}))
vi.mock('@/lib/auth/sessao-confiavel',()=>({criarLeitorSessaoConfiavelPorRequisicao:m.create,pilotoDeltaRecebimentoHabilitado:()=>true}))
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`,email=MATIC_ALLOWED_EMAILS[0]
const auth=()=>({ok:true,user:{id:id(1)},email,allowedUser:{id:id(10),email,role:'user',ativo:true}} as RequireAuthenticatedUserSuccess)
const reader=()=>({obter:m.obter,comJanelaRecebimentoAutenticada:m.janela,comRetomadaAutenticada:m.retomada,comDeltaAutenticado:m.mutate,comConsultaDeltaAutenticada:m.read})
const scope=(tipo:'delta6'|'receipt6'|'detailentity',entity=id(5))=>({tipo,recebimentoId:entity} as const)
const run=(s:EscopoTemporalRecebimento={tipo:'ordinary'},a=auth())=>autorizarAcessoTemporalRecebimento(a,s)
beforeEach(()=>{
 vi.resetAllMocks();for(const[k,v]of Object.entries({NODE_ENV:'development',VERCEL:'',VERCEL_ENV:'',LEBEBE_ENV:'development',LEBEBE_EXPECTED_SUPABASE_REF:'lwsahhiivxewvwlctppx',NEXT_PUBLIC_SUPABASE_URL:'https://lwsahhiivxewvwlctppx.supabase.co',LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB:'true'}))vi.stubEnv(k,v)
 vi.stubEnv('LEBEBE_PERMISSOES_INTEGRACAO','false');m.api.mockResolvedValue(auth());m.matic.mockResolvedValue({authorized:true,userId:id(1),email});m.legacyClient.mockResolvedValue({rpc:m.legacyRpc});m.legacyRpc.mockResolvedValue({data:{volumes:[],item_total_recebido:0,item_total_previsto:1,item_status:'pendente'},error:null});m.timer.mockResolvedValue({pausaCriada:null});
 const executar=async(_c:unknown,callback:(c:unknown)=>Promise<unknown>)=>{const valor=await callback({identidade:{ok:true,authUserId:id(1),sessionId:id(2),email},executar:m.execute});const r=m.execute.mock.results.at(-1);if(r){const sent=await r.value;if(!sent.ok)return sent}return{ok:true,valor}};m.mutate.mockImplementation(executar);m.read.mockImplementation(executar);m.execute.mockResolvedValue({ok:true,recibo:null});
 m.module.mockResolvedValue({ok:true});m.create.mockReturnValue(reader());m.obter.mockResolvedValue({ok:true,authUserId:id(1),sessionId:id(2),email});m.janela.mockResolvedValue({ok:true,valor:{ok:true,permitido:true}});m.retomada.mockResolvedValue({ok:true,valor:{ok:true,permitido:true}})
})
afterEach(()=>vi.unstubAllEnvs())
it.each([['NODE_ENV','production'],['VERCEL','1'],['VERCEL_ENV','preview'],['LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB','false'],['NEXT_PUBLIC_SUPABASE_URL','https://phsoawbdvhurroryfnok.supabase.co']])('OFF%s conserva legado semnovasleituras',async(k,v)=>{vi.stubEnv(k,v);expect(fronteiraTemporalRecebimentoHabilitada()).toBe(false);expect(await run()).toEqual({ok:true,modo:'legado',horarioValidado:false});expect(m.module).not.toHaveBeenCalled();expect(m.create).not.toHaveBeenCalled()})
it('SA preserva legado semfabricarperfil/consultarjanela/contexto',async()=>{expect(await run({tipo:'ordinary'},{...auth(),allowedUser:{role:'superadmin'}} as never)).toEqual({ok:true,modo:'legado',horarioValidado:false});expect(m.module).not.toHaveBeenCalled();expect(m.create).not.toHaveBeenCalled()})
it.each(['timer_sql','pausa_sql'] as const)('%s exige identidade/módulo, deixando decisão temporal só ao wrapper SQL',async tipo=>{
 m.janela.mockResolvedValue({ok:true,valor:{ok:true,permitido:false}})
 expect(await run({tipo,recebimentoId:id(5)})).toEqual({ok:true,modo:'controle_sql',horarioValidado:false})
 expect(m.obter).toHaveBeenCalledTimes(1);expect(m.module).toHaveBeenCalledTimes(1);expect(m.janela).not.toHaveBeenCalled();expect(m.retomada).not.toHaveBeenCalled()
})
it('finalreceipt só delega consulta factual própria, sem exigir contexto já encerrado',async()=>{
 expect(await run({tipo:'finalreceipt',recebimentoId:id(5)})).toEqual({ok:true,modo:'recibo_final',horarioValidado:false});expect(m.obter).toHaveBeenCalledTimes(1);expect(m.module).toHaveBeenCalledTimes(1);expect(m.janela).not.toHaveBeenCalled();expect(m.retomada).not.toHaveBeenCalled()
})
it.each([true,false])('finalizeentity valida pré-leituras pela janela=%j ou retomada exata, SQL revalida efeito',async dentro=>{
 m.janela.mockResolvedValue({ok:true,valor:{ok:true,permitido:dentro}})
 expect(await run({tipo:'finalizeentity',recebimentoId:id(5)})).toEqual({ok:true,modo:'finalizacao_sql',horarioValidado:false})
 if(dentro)expect(m.retomada).not.toHaveBeenCalled();else expect(m.retomada).toHaveBeenCalledExactlyOnceWith(id(5),expect.any(Function))
})
it('finalizeentity sem início próprio fora da janela nega antes de leituras comerciais',async()=>{
 m.janela.mockResolvedValue({ok:true,valor:{ok:true,permitido:false}});m.retomada.mockResolvedValue({ok:true,valor:{ok:true,permitido:false}})
 const r=await run({tipo:'finalizeentity',recebimentoId:id(5)});expect(r.ok).toBe(false);if(!r.ok)expect(r.response.status).toBe(403)
})
it.each(['item_sql','os_sql','bulk_sql','recalculo_sql','inatividade_sql'] as const)('%s nunca fabrica janela ordinária ou herda globalmente algum contexto',async tipo=>{
 expect(await run({tipo,recebimentoId:id(5)})).toEqual({ok:true,modo:'auxiliar_sql',horarioValidado:false});expect(m.obter).toHaveBeenCalledTimes(1);expect(m.module).toHaveBeenCalledTimes(1);expect(m.janela).not.toHaveBeenCalled();expect(m.retomada).not.toHaveBeenCalled()
})
it.each(['ordinary','detailentity'] as const)('%s dentrojanela não consulta qualquercontexto',async tipo=>{const r=await run(tipo==='ordinary'?{tipo}:scope(tipo));expect(r).toEqual({ok:true,modo:'janela',horarioValidado:true});expect(m.janela).toHaveBeenCalledTimes(1);expect(m.retomada).not.toHaveBeenCalled()})
it('ordinary fora dajanela nega mesmohavendocontextopossível paraoutrorecebimento',async()=>{m.janela.mockResolvedValue({ok:true,valor:{ok:true,permitido:false}});const r=await run();expect(r.ok).toBe(false);if(!r.ok)expect(r.response.status).toBe(403);expect(m.retomada).not.toHaveBeenCalled()})
it.each(['detailentity'] as const)('%s fora corte buscaSÓentidadeexata eautorizaapósTRUE',async tipo=>{m.janela.mockResolvedValue({ok:true,valor:{ok:true,permitido:false}});expect(await run(scope(tipo))).toEqual({ok:true,modo:'continuidade',horarioValidado:true});expect(m.retomada).toHaveBeenCalledExactlyOnceWith(id(5),expect.any(Function))})
it('receipt6 não testa janela nem aceitaatividade comoautoridade; gettercontinuaownnoSQL',async()=>{expect(await run(scope('receipt6'))).toEqual({ok:true,modo:'recibo',horarioValidado:false});expect(m.obter).toHaveBeenCalledTimes(1);expect(m.janela).not.toHaveBeenCalled();expect(m.retomada).not.toHaveBeenCalled()})
it.each([false,undefined])('retomada nãoTRUE%j nãoautoriza',async permitido=>{m.janela.mockResolvedValue({ok:true,valor:{ok:true,permitido:false}});m.retomada.mockResolvedValue({ok:true,valor:{ok:true,permitido}});const r=await run(scope('detailentity'));expect(r.ok).toBe(false)})
it.each([401,403,503])('falhaRPC%d propaga semfallback decontexto',async status=>{m.janela.mockResolvedValue({ok:false,status});const r=await run(scope('detailentity'));expect(r.ok).toBe(false);if(!r.ok)expect(r.response.status).toBe(status);expect(m.retomada).not.toHaveBeenCalled()})
it.each(['forbidden','error','unauthenticated'])('módulofalha%s bloqueiaantesSessão/RPC',async reason=>{m.module.mockResolvedValue({ok:false,reason});const r=await run(scope('delta6'));expect(r.ok).toBe(false);if(!r.ok)expect(r.response.status).toBe(reason==='error'?503:reason==='unauthenticated'?401:403);expect(m.create).not.toHaveBeenCalled()})
it.each([{authUserId:id(99),email},{authUserId:id(1),email:'foreign@example.invalid'}])('sujeito da sessão divergente negaantesRPC %j',async mismatch=>{m.obter.mockResolvedValue({ok:true,...mismatch});const r=await run(scope('delta6'));expect(r.ok).toBe(false);expect(m.janela).not.toHaveBeenCalled()})
it('whitelist eatorativo sãoANDanteslookupmódulo',async()=>{for(const a of [{...auth(),email:'foreign@example.invalid'},{...auth(),allowedUser:{ativo:false}}]){expect((await run(scope('delta6'),a as never)).ok).toBe(false)}expect(m.module).not.toHaveBeenCalled()})
it.each([{tipo:'unknown'},{tipo:'ordinary',recebimentoId:id(5)}, {tipo:'delta6',recebimentoId:'bad'}, {tipo:'delta6',recebimentoId:id(5),contexto:'FORGED'}])('escopoextra/invalido nãocriaprova %j',async s=>{const r=await run(s as never);expect(r.ok).toBe(false);if(!r.ok)expect(r.response.status).toBe(400);expect(m.module).not.toHaveBeenCalled()})
it('leitor do comando é compartilhado sem2ªfábrica',async()=>{await autorizarAcessoTemporalRecebimento(auth(),scope('delta6'),reader() as never);expect(m.create).not.toHaveBeenCalled();expect(m.obter).toHaveBeenCalledTimes(1)})
it('escopo é copiado antes deawait; caller não trocaentidade',async()=>{const s=scope('detailentity') as {tipo:'detailentity';recebimentoId:string};m.module.mockImplementation(async()=>{s.recebimentoId=id(99);return{ok:true}});m.janela.mockResolvedValue({ok:true,valor:{ok:true,permitido:false}});await run(s);expect(m.retomada).toHaveBeenCalledWith(id(5),expect.any(Function))})
it('throws opacos não expõemerro nem autorizam',async()=>{m.janela.mockRejectedValue(Error('SECRET'));const r=await run();expect(r.ok).toBe(false);if(!r.ok){expect(r.response.status).toBe(503);expect(JSON.stringify(await r.response.json())).not.toContain('SECRET')}})

it('integraçãohelperREAL: unmarked antigo foraCorte negaantesRPC4/SSR/timer mesmoctxpossível',async()=>{
 const {conferirVolumes}=await import('./conferencia-volumes');m.janela.mockResolvedValue({ok:true,valor:{ok:true,permitido:false}})
 const r=await conferirVolumes(id(5),id(6),{volumeNumero:1,delta:1});expect(r.status).toBe(403);expect(m.api).toHaveBeenCalledTimes(1);expect(m.obter).toHaveBeenCalledTimes(1);expect(m.retomada).not.toHaveBeenCalled();expect(m.legacyClient).not.toHaveBeenCalled();expect(m.legacyRpc).not.toHaveBeenCalled();expect(m.timer).not.toHaveBeenCalled()
})
it('integraçãohelperREAL: unmarked dentrojanela preservaRPC4/payload/timer',async()=>{
 const {conferirVolumes}=await import('./conferencia-volumes');const r=await conferirVolumes(id(5),id(6),{volumeNumero:1,delta:1});expect(r.status).toBe(200);expect(m.legacyRpc).toHaveBeenCalledExactlyOnceWith('conferir_recebimento_item',{p_recebimento_id:id(5),p_item_id:id(6),p_volume_numero:1,p_delta:1});expect(m.timer).toHaveBeenCalledTimes(1);expect(m.retomada).not.toHaveBeenCalled()
})
it('integraçãohelperREAL: OFF nãofazAuth/módulo/leitornovo, legado4preservado',async()=>{
 vi.stubEnv('LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB','false');const {conferirVolumes}=await import('./conferencia-volumes');expect((await conferirVolumes(id(5),id(6),{volumeNumero:1,delta:1})).status).toBe(200);expect(m.api).not.toHaveBeenCalled();expect(m.module).not.toHaveBeenCalled();expect(m.create).not.toHaveBeenCalled();expect(m.legacyRpc).toHaveBeenCalledTimes(1);expect(m.timer).toHaveBeenCalledTimes(1)
})
it('integraçãohelperREAL: SA conservaRPC4 semnovoRPCjanela oucontexto',async()=>{
 m.api.mockResolvedValue({...auth(),allowedUser:{...auth().allowedUser!,role:'superadmin'}});const {conferirVolumes}=await import('./conferencia-volumes');expect((await conferirVolumes(id(5),id(6),{volumeNumero:1,delta:1})).status).toBe(200);expect(m.module).not.toHaveBeenCalled();expect(m.create).not.toHaveBeenCalled();expect(m.janela).not.toHaveBeenCalled();expect(m.legacyRpc).toHaveBeenCalledTimes(1)
})
it.each(['true',1])('BOOLmalformado%s falha503 sempermitirnemtentarretomada',async permitido=>{m.janela.mockResolvedValue({ok:true,valor:{ok:true,permitido}});const r=await run(scope('detailentity'));expect(r.ok).toBe(false);if(!r.ok)expect(r.response.status).toBe(503);expect(m.retomada).not.toHaveBeenCalled()})

it('delta6 não inventa janelaTRUE nemnega baseadoemreaderFALSE: SQLdecide noefeito',async()=>{m.janela.mockResolvedValue({ok:true,valor:{ok:true,permitido:false}});m.retomada.mockResolvedValue({ok:true,valor:{ok:true,permitido:false}});expect(await run(scope('delta6'))).toEqual({ok:true,modo:'delta_sql',horarioValidado:false});expect(m.janela).not.toHaveBeenCalled();expect(m.retomada).not.toHaveBeenCalled()})
it.each([['contexto_encerrado',410,'contexto_encerrado'],['comando_recusado',403,'recusado'],['comando_recusado',503,'recusado']] as const)('integraçãofronteiraREAL→SQL%s/%d preservacontrato%s semlegacy/timer',async(motivo,status,wire)=>{
 const {conferirDeltaPiloto}=await import('./conferencia-volumes');m.execute.mockResolvedValue({ok:false,motivo,status});m.janela.mockResolvedValue({ok:true,valor:{ok:true,permitido:false}});m.retomada.mockResolvedValue({ok:true,valor:{ok:true,permitido:false}})
 const r=await conferirDeltaPiloto({recebimentoId:id(5),itemId:id(6),volumeNumero:1,delta:1,contextoOperacaoId:id(7),comandoId:id(8)});expect(r.status).toBe(status);expect((await r.json()).status).toBe(wire);expect(m.execute).toHaveBeenCalledTimes(1);expect(m.janela).not.toHaveBeenCalled();expect(m.retomada).not.toHaveBeenCalled();expect(m.legacyRpc).not.toHaveBeenCalled();expect(m.legacyClient).not.toHaveBeenCalled();expect(m.timer).not.toHaveBeenCalled()
})
it('delta6incerto conservaindeterminação semfallback ouatividade; não é recusa definitiva',async()=>{
 const {conferirDeltaPiloto}=await import('./conferencia-volumes');m.execute.mockResolvedValue({ok:false,motivo:'reconciliar',comandoId:id(8),contextoOperacaoId:id(7)});const r=await conferirDeltaPiloto({recebimentoId:id(5),itemId:id(6),volumeNumero:1,delta:1,contextoOperacaoId:id(7),comandoId:id(8)});expect(r.status).toBe(503);expect((await r.json()).status).toBe('nao_confirmado');expect(m.execute).toHaveBeenCalledTimes(1);expect(m.timer).not.toHaveBeenCalled();expect(m.legacyRpc).not.toHaveBeenCalled()
})

it.each(['cancel_sql','cancelreceipt'] as const)('%s não fabrica janela nem lê contexto encerrado',async tipo=>{
 expect(await run({tipo,recebimentoId:id(5)})).toEqual({ok:true,modo:tipo==='cancel_sql'?'cancelamento_sql':'recibo_cancelamento',horarioValidado:false});expect(m.obter).toHaveBeenCalledTimes(1);expect(m.module).toHaveBeenCalledTimes(1);expect(m.janela).not.toHaveBeenCalled();expect(m.retomada).not.toHaveBeenCalled()
})
