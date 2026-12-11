import {beforeEach,afterEach,it,expect,vi}from'vitest'
const m=vi.hoisted(()=>({auth:vi.fn(),guard:vi.fn(),factory:vi.fn(),call:vi.fn(),execute:vi.fn()}))
vi.mock('@/lib/auth/matic-auth',()=>({validateMaticUser:m.auth}))
vi.mock('@/lib/recebimento/permissoes-servidor',()=>({criarVerificadorPermissoesRecebimento:m.factory}))
vi.mock('@/lib/auth/sessao-confiavel',()=>({criarLeitorSessaoConfiavelPorRequisicao:()=>({comContextoAutenticado:m.call})}))
import{GET}from'./route'
const id='00000000-0000-4000-8000-000000000005',ctx='00000000-0000-4000-8000-000000000008'
const run=()=>GET(new Request('http://localhost')as never,{params:Promise.resolve({id})})
beforeEach(()=>{vi.resetAllMocks();for(const[k,v]of Object.entries({NODE_ENV:'development',VERCEL:'',VERCEL_ENV:'',LEBEBE_ENV:'development',LEBEBE_EXPECTED_SUPABASE_REF:'lwsahhiivxewvwlctppx',NEXT_PUBLIC_SUPABASE_URL:'https://lwsahhiivxewvwlctppx.supabase.co',LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB:'true'}))vi.stubEnv(k,v);m.auth.mockResolvedValue({authorized:true});m.factory.mockReturnValue(m.guard);m.guard.mockResolvedValue(null);m.execute.mockResolvedValue({ok:true,recebimentoId:id,contextoId:ctx,permitido:true});m.call.mockImplementation(async(_id,cb)=>({ok:true,valor:await cb({executar:m.execute})}))})
afterEach(()=>vi.unstubAllEnvs())
it.each([true,false])('consulta própria permitida=%j não inicia operação',async permitido=>{m.execute.mockResolvedValue({ok:true,recebimentoId:id,contextoId:permitido?ctx:null,permitido});const r=await run();expect(r.status).toBe(200);expect(await r.json()).toEqual({recebimento_id:id,contexto_id:permitido?ctx:null,permitido});expect(m.factory.mock.calls[0][0]).toEqual({tipo:'contextreceipt',recebimentoId:id});expect(m.guard).toHaveBeenCalledExactlyOnceWith('recebimento.conferir','/recebimento/[id]');expect(m.call.mock.calls[0][0]).toBe(id);expect(r.headers.get('Cache-Control')).toBe('no-store')})
it.each([401,403,503])('erro%s não produz referência/contexto fictício',async status=>{m.execute.mockResolvedValue({ok:false,status});const r=await run();expect(r.status).toBe(status);expect(await r.json()).not.toHaveProperty('contexto_id');expect(m.call).toHaveBeenCalledTimes(1)})
it('cap negada não consulta contexto',async()=>{m.guard.mockResolvedValue(Response.json({},{status:403}));expect((await run()).status).toBe(403);expect(m.call).not.toHaveBeenCalled()})
it.each([['NODE_ENV','production'],['VERCEL','1'],['LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB','false']])('OFF/%s ausente',async(k,v)=>{vi.stubEnv(k,v);expect((await run()).status).toBe(404);expect(m.auth).not.toHaveBeenCalled();expect(m.call).not.toHaveBeenCalled()})
