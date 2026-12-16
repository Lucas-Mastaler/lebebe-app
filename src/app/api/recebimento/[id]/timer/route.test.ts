import {beforeEach,afterEach,describe,it,expect,vi} from 'vitest'
import {PATCH} from './route'
import {validateMaticUser} from '@/lib/auth/matic-auth'
import {createClient} from '@/lib/supabase/server'
import {exigirPermissaoRecebimento} from '@/lib/recebimento/permissoes-servidor'
const rpc=vi.fn(),from=vi.fn()
vi.mock('@/lib/auth/matic-auth',()=>({validateMaticUser:vi.fn()}))
vi.mock('@/lib/supabase/server',()=>({createClient:vi.fn()}))
vi.mock('@/lib/recebimento/permissoes-servidor',()=>({exigirPermissaoRecebimento:vi.fn()}))
const id='00000000-0000-4000-8000-000000000001',state={timer_rodando:true,timer_segundos_totais:10,timer_ultima_acao:'2026-12-10T18:00:00.000Z'}
const call=(body:unknown)=>PATCH(new Request('https://example.invalid',{method:'PATCH',body:JSON.stringify(body)}) as never,{params:Promise.resolve({id})})
beforeEach(()=>{vi.resetAllMocks();vi.mocked(validateMaticUser).mockResolvedValue({authorized:true,email:'fixture@example.invalid'});vi.mocked(exigirPermissaoRecebimento).mockResolvedValue(null);vi.mocked(createClient).mockResolvedValue({rpc,from} as never);rpc.mockResolvedValue({data:state,error:null});vi.spyOn(console,'log').mockImplementation(()=>{});vi.spyOn(console,'error').mockImplementation(()=>{})})
afterEach(()=>vi.restoreAllMocks())
describe('controle manual atômico: só RPC INVOKER, Auth/cap antes',()=>{
 it.each([true,false,null,'true',1])('mantém semântica de booleanestrito %j sem enviarclock/bodyextra',async value=>{const r=await call({timer_rodando:value,agora:'FORGED',actor:'FORGED'});expect(r.status).toBe(200);expect(await r.json()).toEqual(state);expect(rpc).toHaveBeenCalledExactlyOnceWith('controlar_timer_recebimento',{p_recebimento:id,p_rodando:value===true});expect(from).not.toHaveBeenCalled();expect(exigirPermissaoRecebimento).toHaveBeenCalledWith('recebimento.timer_operar','/recebimento/[id]')})
 it('campo ausente delega NULL para preservar prioridade pai fechado/ausente',async()=>{rpc.mockResolvedValue({data:null,error:{code:'PT400',message:'campo_ausente'}});const r=await call({});expect(r.status).toBe(400);expect(await r.json()).toEqual({error:'Nenhum campo para atualizar'});expect(rpc).toHaveBeenCalledWith('controlar_timer_recebimento',{p_recebimento:id,p_rodando:null})})
 it.each([['PT404','recebimento_ausente',404,'Recebimento não encontrado'],['PT400','recebimento_fechado',400,'Recebimento já está fechado'],['PT403','acesso_negado',403,'Acesso negado']] as const)('RPC%s/%s mantémHTTP%d',async(code,message,status,error)=>{rpc.mockResolvedValue({data:null,error:{code,message}});const r=await call({timer_rodando:true});expect(r.status).toBe(status);expect(await r.json()).toEqual({error});expect(from).not.toHaveBeenCalled()})
 it.each([null,[],{},true])('resultadozero/inválido %j não confirma sucesso',async data=>{rpc.mockResolvedValue({data,error:null});const r=await call({timer_rodando:false});expect(r.status).toBe(503)})
 it.each(['PT503','42501','23514','P0001'])('falha%s não expõe SQL nem confirma',async code=>{rpc.mockResolvedValue({data:null,error:{code,message:'SECRET_SQL',details:'PRIVATE'}});const r=await call({timer_rodando:false});expect(r.status).toBe(503);expect(JSON.stringify(await r.json())).not.toMatch(/SECRET|PRIVATE/);expect(rpc).toHaveBeenCalledTimes(1)})
 it('NOOP preserva retorno legado de cinco campos',async()=>{const data={...state,timer_rodando:false,pausadoAgora:false,ultimaAtividadeAnterior:null};rpc.mockResolvedValue({data,error:null});expect(await(await call({timer_rodando:false})).json()).toEqual(data)})
 it.each([403,503])('Matic nega%d antescap/cliente/RPC',async status=>{vi.mocked(validateMaticUser).mockResolvedValue({authorized:false,status:status as 403|503,message:'indisponivel'});expect((await call({timer_rodando:true})).status).toBe(status);expect(exigirPermissaoRecebimento).not.toHaveBeenCalled();expect(createClient).not.toHaveBeenCalled();expect(rpc).not.toHaveBeenCalled()})
 it.each([403,503])('cap nega%d antesRPC',async status=>{vi.mocked(exigirPermissaoRecebimento).mockResolvedValue(Response.json({message:'negado'},{status}) as never);expect((await call({timer_rodando:true})).status).toBe(status);expect(createClient).not.toHaveBeenCalled();expect(rpc).not.toHaveBeenCalled()})
})

it.each(['ABCDEFAB-ABCD-4ABC-8DEF-ABCDEFABCDEA','{abcdefab-abcd-4abc-8def-abcdefabcdea}','abcdefababcd4abc8defabcdefabcdea','abcd-efab-abcd-4abc-8def-abcd-efab-cdea'])('UUID válidoPG %s conserva o mesmo alvo canonical',async pathId=>{
 const r=await PATCH(new Request('https://example.invalid',{method:'PATCH',body:JSON.stringify({timer_rodando:true})}) as never,{params:Promise.resolve({id:pathId})});expect(r.status).toBe(200);expect(rpc).toHaveBeenCalledWith('controlar_timer_recebimento',{p_recebimento:'abcdefab-abcd-4abc-8def-abcdefabcdea',p_rodando:true})
})
it('UUIDparent inválido viraNULL e mantém404 antes campoausente',async()=>{rpc.mockResolvedValue({data:null,error:{code:'PT404',message:'recebimento_ausente'}});const r=await PATCH(new Request('https://example.invalid',{method:'PATCH',body:'{}'}) as never,{params:Promise.resolve({id:'bad'})});expect(r.status).toBe(404);expect(rpc).toHaveBeenCalledWith('controlar_timer_recebimento',{p_recebimento:null,p_rodando:null})})
