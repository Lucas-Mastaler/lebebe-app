import { beforeEach,afterEach,it,expect,vi } from 'vitest'
const m=vi.hoisted(()=>({matic:vi.fn(),legacy:vi.fn(),service:vi.fn(),criar:vi.fn(),exigir:vi.fn(),executar:vi.fn(),atividade:vi.fn()}))
vi.mock('@/lib/auth/matic-auth',()=>({validateMaticUser:m.matic}))
vi.mock('@/lib/supabase/server',()=>({createClient:m.legacy}))
vi.mock('@/lib/supabase/service',()=>({createServiceClient:m.service}))
vi.mock('./auxiliar-continuado',()=>({criarAuxiliarContinuado:m.criar}))
vi.mock('./timer-activity',()=>({registrarAtividadeConferencia:m.atividade,verificarInatividade:vi.fn()}))
vi.mock('server-only',()=>({}))
import {PATCH as item}from '@/app/api/recebimento/[id]/item/[itemId]/route'
import {PATCH as os}from '@/app/api/recebimento/[id]/os/[osNumero]/route'
import {POST as recalcular}from '@/app/api/recebimento/[id]/recalcular/route'
import {POST as inatividade}from '@/app/api/recebimento/[id]/check-inactivity/route'
import {conferirVolumes}from './conferencia-volumes'
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const params=()=>({params:Promise.resolve({id:id(5),itemId:id(6),osNumero:'HOM-OS'})})
const request=(body:unknown={})=>new Request('http://localhost:3104',{method:'PATCH',body:JSON.stringify(body)})as never
beforeEach(()=>{vi.resetAllMocks();for(const[k,v]of Object.entries({NODE_ENV:'development',VERCEL:'',VERCEL_ENV:'',LEBEBE_ENV:'development',LEBEBE_EXPECTED_SUPABASE_REF:'lwsahhiivxewvwlctppx',NEXT_PUBLIC_SUPABASE_URL:'https://lwsahhiivxewvwlctppx.supabase.co',LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB:'true'}))vi.stubEnv(k,v);m.matic.mockResolvedValue({authorized:true,email:'fixture@example.invalid'});m.criar.mockReturnValue({exigir:m.exigir,executar:m.executar});m.exigir.mockResolvedValue(null);m.executar.mockResolvedValue({data:{id:id(6),pausa_criada:null,volumes:[]},error:null})})
afterEach(()=>vi.unstubAllEnvs())
const calls=[['item',()=>item(request({corredor_final:'HOM',actor:'FORGED'}),params())],['os',()=>os(request({volumes_recebidos:2}),params())],['bulk',()=>conferirVolumes(id(5),id(6))],['recalculo',()=>recalcular(request(),params())],['inatividade',()=>inatividade(request(),params())]]as const
it.each(calls)('%s envia apenas wrapper ligado à entidade e sem escrita/atividade legada',async(tipo,call)=>{
 if(tipo==='recalculo')m.executar.mockResolvedValue({data:{itens_atualizados:1,erros:0},error:null});if(tipo==='inatividade')m.executar.mockResolvedValue({data:false,error:null})
 expect((await call()).status).toBe(200);expect(m.criar).toHaveBeenCalledExactlyOnceWith(tipo,id(5));expect(m.executar).toHaveBeenCalledTimes(1);expect(m.executar.mock.calls[0][0]).toMatchObject({tipo,recebimentoId:id(5)});expect(m.legacy).not.toHaveBeenCalled();expect(m.service).not.toHaveBeenCalled();expect(m.atividade).not.toHaveBeenCalled()
 if(tipo==='item')expect(m.executar.mock.calls[0][0].campos).toEqual({corredor_final:'HOM'})
})
it.each(calls)('%s nega antes RPC quando a capacidade é recusada',async(_tipo,call)=>{m.exigir.mockResolvedValue(Response.json({},{status:403}));expect((await call()).status).toBe(403);expect(m.executar).not.toHaveBeenCalled();expect(m.legacy).not.toHaveBeenCalled();expect(m.service).not.toHaveBeenCalled()})
it.each(calls)('%s resposta perdida exige reconciliação, sem fallback/retry',async(_tipo,call)=>{m.executar.mockResolvedValue({data:null,error:{code:'PT503'}});expect((await call()).status).toBe(503);expect(m.executar).toHaveBeenCalledTimes(1);expect(m.legacy).not.toHaveBeenCalled();expect(m.service).not.toHaveBeenCalled();expect(m.atividade).not.toHaveBeenCalled()})
it.each(calls)('%s Auth recusado não chega ao helper',async(_tipo,call)=>{m.matic.mockResolvedValue({authorized:false});expect((await call()).status).toBe(403);expect(m.criar).not.toHaveBeenCalled();expect(m.executar).not.toHaveBeenCalled()})
it('OS só divergência preserva o deny de conferência e impõe somente_divergencia derivado do guard',async()=>{m.exigir.mockResolvedValueOnce(null).mockResolvedValueOnce(Response.json({},{status:403}));expect((await os(request({volumes_recebidos:3,divergencia_obs:'HOM',somente_divergencia:false}),params())).status).toBe(200);expect(m.executar.mock.calls[0][0].alteracao.somente_divergencia).toBe(true)})
