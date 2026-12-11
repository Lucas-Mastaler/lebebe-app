import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest'
import { POST, GET } from '@/app/api/recebimento/[id]/item/[itemId]/volume/[volumeNumero]/route'
import { conferirDeltaPiloto } from './conferencia-volumes'
const m=vi.hoisted(()=>({enabled:vi.fn(),auth:vi.fn(),gate:vi.fn(),client:vi.fn(),timer:vi.fn(),rpc:vi.fn(),execute:vi.fn(),mutate:vi.fn(),read:vi.fn()}))
vi.mock('server-only',()=>({}))
vi.mock('@/lib/auth/matic-auth',()=>({validateMaticUser:m.auth}))
vi.mock('@/lib/recebimento/permissoes-servidor',()=>({exigirPermissaoRecebimento:m.gate}))
vi.mock('@/lib/supabase/server',()=>({createClient:m.client}))
vi.mock('./timer-activity',()=>({registrarAtividadeConferencia:m.timer}))
vi.mock('@/lib/auth/sessao-confiavel',()=>({pilotoDeltaRecebimentoHabilitado:m.enabled,criarLeitorSessaoConfiavelPorRequisicao:()=>({comDeltaAutenticado:m.mutate,comConsultaDeltaAutenticada:m.read})}))
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const command={comandoId:id(3),contextoOperacaoId:id(4),recebimentoId:id(5),itemId:id(6),volumeNumero:1,delta:1 as const}
const params=()=>({params:Promise.resolve({id:id(5),itemId:id(6),volumeNumero:'1'})})
const data={volumes:[{id:id(7),volume_numero:1,qtd_prevista:2,qtd_recebida:1}],item_total_recebido:1,item_total_previsto:2,item_status:'parcial'}
const receipt=(novo=true)=>({status:'confirmado',efeito_novo:novo,contexto_id:id(4),comando_id:id(3),recebimento_id:id(5),item_id:id(6),volume_numero:1,delta:1,fingerprint:'a'.repeat(32),resultado:data})
const body=()=>({delta:1,commandId:id(3),operationContextId:id(4)})
const post=(value:unknown)=>POST(new Request('http://localhost/api/fixture',{method:'POST',body:JSON.stringify(value)}) as never,params())
const get=(extra='')=>GET(new Request(`http://localhost/api/fixture?commandId=${id(3)}&operationContextId=${id(4)}&delta=1${extra}`) as never,params())
beforeEach(()=>{
 vi.resetAllMocks();m.enabled.mockReturnValue(true);m.auth.mockResolvedValue({authorized:true,userId:id(1),email:'fixture@example.invalid'});m.gate.mockResolvedValue(null);m.client.mockResolvedValue({rpc:m.rpc});m.rpc.mockResolvedValue({data,error:null});m.timer.mockResolvedValue({pausaCriada:null});m.execute.mockResolvedValue({ok:true,recibo:receipt(),pausaCriada:null});
 const run=async(_c:unknown,callback:(c:unknown)=>Promise<unknown>)=>{const valor=await callback({identidade:{ok:true,authUserId:id(1),sessionId:id(2),email:'fixture@example.invalid'},executar:m.execute});const r=m.execute.mock.results.at(-1);if(r){const sent=await r.value;if(!sent.ok)return sent}return{ok:true,valor}}
 m.mutate.mockImplementation(run);m.read.mockImplementation(run);vi.spyOn(console,'error').mockImplementation(()=>{})
})
afterEach(()=>vi.restoreAllMocks())
const semEfeitos=()=>{expect(m.execute).not.toHaveBeenCalled();expect(m.rpc).not.toHaveBeenCalled();expect(m.client).not.toHaveBeenCalled();expect(m.timer).not.toHaveBeenCalled()}
describe('HTTP piloto delta: envelope fechado, legado separado, mocks sem Auth/rede/DB',()=>{
 it('novo commit retorna recibo+resultado sem client SSR ou atividade póscommit',async()=>{const r=await post(body());expect(r.status).toBe(200);expect(await r.json()).toEqual({...receipt(),pausa_criada:null});expect(m.mutate).toHaveBeenCalledWith(command,expect.any(Function));expect(m.rpc).not.toHaveBeenCalled();expect(m.timer).not.toHaveBeenCalled();expect(m.client).not.toHaveBeenCalled();expect(m.gate).toHaveBeenCalledWith('recebimento.conferir','/recebimento/[id]',{tipo:'delta6',recebimentoId:id(5)},expect.objectContaining({comDeltaAutenticado:m.mutate,comConsultaDeltaAutenticada:m.read}))})
 it('replay confirmado não cria atividade, novo client SSR ou timer',async()=>{m.execute.mockResolvedValue({ok:true,recibo:receipt(false),pausaCriada:null});expect((await post(body())).status).toBe(200);expect(m.client).not.toHaveBeenCalled();expect(m.timer).not.toHaveBeenCalled()})
 it('GET positivo é factual e não renova atividade',async()=>{m.execute.mockResolvedValue({ok:true,recibo:receipt(false),pausaCriada:null});expect((await get()).status).toBe(200);expect(m.read).toHaveBeenCalledWith(command,expect.any(Function));expect(m.mutate).not.toHaveBeenCalled();expect(m.client).not.toHaveBeenCalled();expect(m.timer).not.toHaveBeenCalled()})
 it('GET ausente retorna indeterminado sem fallback legado nem timer',async()=>{m.execute.mockResolvedValue({ok:true,recibo:null,pausaCriada:null});const r=await get();expect(await r.json()).toEqual({status:'nao_confirmado'});expect(m.rpc).not.toHaveBeenCalled();expect(m.timer).not.toHaveBeenCalled()})
 it.each(['POST','GET'])('ENVoff%s recusa sem executar legado, Auth ou RPC',async method=>{m.enabled.mockReturnValue(false);expect((await(method==='POST'?post(body()):get())).status).toBe(503);semEfeitos();expect(m.auth).not.toHaveBeenCalled()})
 it('body antigo delta conserva RPC legado e resposta antiga, mesmo opt-in local',async()=>{const r=await post({delta:1});expect(r.status).toBe(200);expect(m.rpc).toHaveBeenCalledWith('conferir_recebimento_item',{p_recebimento_id:id(5),p_item_id:id(6),p_volume_numero:1,p_delta:1});expect(m.mutate).not.toHaveBeenCalled();expect(m.timer).toHaveBeenCalledTimes(1)})
 it.each(['ator','origem','sessionId','janela','hora','prova'])('campo forjado%s não vira prova e é recusado antes de qualquer efeito',async campo=>{expect((await post({...body(),[campo]:'forjado'})).status).toBe(400);semEfeitos()})
 it.each([{delta:1,commandId:id(3)},{delta:1,operationContextId:id(4)},{...body(),commandId:'bad'},{...body(),operationContextId:null},{...body(),delta:2}])('envelope incompleto/inválido não alcança comando: %j',async value=>{expect((await post(value)).status).toBe(400);semEfeitos()})
 it.each(['&commandId='+id(9),'&extra=1'])('GET duplicado/extra%s não lê RPC',async extra=>{expect((await get(extra)).status).toBe(400);semEfeitos()})
 it.each([403,503])('Auth nega%d antes de cap/RPC/client',async status=>{m.auth.mockResolvedValue({authorized:false,status,message:'indisponivel'});expect((await post(body())).status).toBe(status);semEfeitos();expect(m.gate).not.toHaveBeenCalled()})
 it.each([403,503])('cap nega%d antes de comando/SSR',async status=>{m.gate.mockResolvedValue(Response.json({error:'negado'},{status}));expect((await post(body())).status).toBe(status);semEfeitos();expect(m.mutate).not.toHaveBeenCalled()})
 it('mismatch do sujeito entre Matic e SAMEJWT não executa comando',async()=>{m.auth.mockResolvedValue({authorized:true,userId:id(99),email:'fixture@example.invalid'});expect((await post(body())).status).toBe(403);semEfeitos()})
 it.each([400,403,404,409,422,503])('recusa SQL%d preserva status sem erro bruto nem timer',async status=>{m.execute.mockResolvedValue({ok:false,status,motivo:'comando_recusado'});const r=await post(body());expect(r.status).toBe(status);expect(await r.json()).toEqual({error:'Não foi possível confirmar a conferência',status:'recusado'});expect(m.timer).not.toHaveBeenCalled();expect(m.client).not.toHaveBeenCalled()})
 it('resultado incerto solicita reconciliação sem reaplicar ou timer',async()=>{m.execute.mockResolvedValue({ok:false,motivo:'reconciliar',comandoId:id(3),contextoOperacaoId:id(4)});const r=await post(body());expect(r.status).toBe(503);expect(await r.json()).toMatchObject({status:'nao_confirmado'});expect(m.execute).toHaveBeenCalledTimes(1);expect(m.timer).not.toHaveBeenCalled()})
 it('pausa persistida acompanha o novo recibo HTTP sem client ou timer SSR',async()=>{
  const pausa={id:id(8),recebimento_id:id(5),ultima_atividade:'2026-12-09T18:00:00.000Z',inicio_pausa:'2026-12-09T18:05:00.000Z',fim_pausa:'2026-12-09T18:20:00.000Z',duracao_pausa_segundos:900,status:'pendente',decisao:null,periodo_trabalhado_inicio:null,periodo_trabalhado_fim:null,created_at:'2026-12-09T18:20:00.000Z',updated_at:'2026-12-09T18:20:00.000Z'}
  m.execute.mockResolvedValue({ok:true,recibo:receipt(),pausaCriada:pausa});m.timer.mockRejectedValue(Error('SECRET_TIMER'))
  const r=await post(body());expect(r.status).toBe(200);const json=await r.json();expect(json).toEqual({...receipt(),pausa_criada:pausa});expect(Object.keys(json.pausa_criada)).toHaveLength(12)
  expect(JSON.stringify(json)).not.toContain('SECRET_TIMER');expect(m.execute).toHaveBeenCalledTimes(1);expect(m.client).not.toHaveBeenCalled();expect(m.timer).not.toHaveBeenCalled();expect(m.rpc).not.toHaveBeenCalled()
 })
 it('consulta explícita não chama mutator',async()=>{m.execute.mockResolvedValue({ok:true,recibo:null,pausaCriada:null});await conferirDeltaPiloto(command,true);expect(m.read).toHaveBeenCalledTimes(1);expect(m.mutate).not.toHaveBeenCalled()})
})

it.each([2147483648,Number.MAX_SAFE_INTEGER])('POST/GET volume%s fora int4 rejeitam antes Auth ou comando',async volume=>{
 const p={params:Promise.resolve({id:id(5),itemId:id(6),volumeNumero:String(volume)})}
 expect((await POST(new Request('http://localhost/api/fixture',{method:'POST',body:JSON.stringify(body())}) as never,p)).status).toBe(400)
 expect((await GET(new Request(`http://localhost/api/fixture?commandId=${id(3)}&operationContextId=${id(4)}&delta=1`) as never,p)).status).toBe(400)
 semEfeitos();expect(m.auth).not.toHaveBeenCalled()
})
it('POST/GET INTMAX possuem forma representável, sujeito às negativas reais do domínio',async()=>{
 m.execute.mockResolvedValue({ok:false,status:404,motivo:'comando_recusado'});const p={params:Promise.resolve({id:id(5),itemId:id(6),volumeNumero:'2147483647'})}
 expect((await POST(new Request('http://localhost/api/fixture',{method:'POST',body:JSON.stringify(body())}) as never,p)).status).toBe(404)
 expect(m.mutate).toHaveBeenCalledWith({...command,volumeNumero:2147483647},expect.any(Function))
 expect((await GET(new Request(`http://localhost/api/fixture?commandId=${id(3)}&operationContextId=${id(4)}&delta=1`) as never,p)).status).toBe(404)
 expect(m.read).toHaveBeenCalledWith({...command,volumeNumero:2147483647},expect.any(Function));expect(m.rpc).not.toHaveBeenCalled();expect(m.timer).not.toHaveBeenCalled()
})

it('POST PT410 confiável vira somente statuswire contexto_encerrado sem timer/SSR/reenvio',async()=>{
 m.execute.mockResolvedValue({ok:false,status:410,motivo:'contexto_encerrado'});const r=await post(body());expect(r.status).toBe(410);expect(await r.json()).toEqual({error:'Esta alteração não foi salva. Uma nova tentativa precisa estar dentro do horário permitido.',status:'contexto_encerrado'});expect(m.execute).toHaveBeenCalledTimes(1);expect(m.timer).not.toHaveBeenCalled();expect(m.client).not.toHaveBeenCalled()
})
it('GET não projeta statuswire contexto_encerrado mesmo se adapter falhar esse contrato',async()=>{
 m.execute.mockResolvedValue({ok:false,status:410,motivo:'contexto_encerrado'});const r=await get();expect(r.status).toBe(503);expect((await r.json()).status).toBe('nao_confirmado');expect(m.mutate).not.toHaveBeenCalled();expect(m.timer).not.toHaveBeenCalled()
})
it('403 genérico continua recusa comum sem sinal de reset',async()=>{
 m.execute.mockResolvedValue({ok:false,status:403,motivo:'comando_recusado'});const r=await post(body());expect(r.status).toBe(403);expect(await r.json()).toMatchObject({status:'recusado'});expect(m.execute).toHaveBeenCalledTimes(1)
})

it('GETreceipt éclassificado factualown e compartilha leitor semmint/timer',async()=>{m.execute.mockResolvedValue({ok:true,recibo:null,pausaCriada:null});await get();expect(m.gate).toHaveBeenCalledWith('recebimento.conferir','/recebimento/[id]',{tipo:'receipt6',recebimentoId:id(5)},expect.objectContaining({comDeltaAutenticado:m.mutate,comConsultaDeltaAutenticada:m.read}));expect(m.timer).not.toHaveBeenCalled();expect(m.mutate).not.toHaveBeenCalled()})
it('fronteiranegada no delta6 impedecomando/SSR/atividade, semfallbacklegacy',async()=>{m.gate.mockResolvedValue(Response.json({error:'fora'},{status:403}));const r=await post(body());expect(r.status).toBe(403);semEfeitos();expect(m.mutate).not.toHaveBeenCalled()})
