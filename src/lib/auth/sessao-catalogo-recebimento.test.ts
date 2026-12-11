import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import { criarLeitorSessaoConfiavelPorRequisicao, type CapacidadeCatalogoRecebimento } from './sessao-confiavel'
const auth=vi.hoisted(()=>({getSession:vi.fn(),getClaims:vi.fn(),getUser:vi.fn(),create:vi.fn(),rpc:vi.fn(),from:vi.fn()}))
vi.mock('server-only',()=>({}))
vi.mock('@/lib/supabase/server',()=>({createClient:auth.create}))
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const now=2_000_000_000,token='captured-own-fixture-token',recebimento=id(5),fetchMock=vi.fn<typeof fetch>()
const sku={codigo_produto:'HOM',ref_meia:'42',ref_inteira:null,descricao:'CADEIRA',corredor_sugerido:'A',nivel_sugerido:'2',prateleira_sugerida:null,volumes_por_item:2}
const claims=()=>({sub:id(1),session_id:id(2),exp:now+60,role:'authenticated'})
const run=(reader=criarLeitorSessaoConfiavelPorRequisicao(),entity=recebimento)=>reader.comCatalogoAutenticado(entity,c=>c.executar())
beforeEach(()=>{
 vi.resetAllMocks();vi.spyOn(Date,'now').mockReturnValue(now*1000)
 vi.stubEnv('NODE_ENV','development');vi.stubEnv('VERCEL','');vi.stubEnv('VERCEL_ENV','');vi.stubEnv('LEBEBE_ENV','development');vi.stubEnv('LEBEBE_EXPECTED_SUPABASE_REF','lwsahhiivxewvwlctppx');vi.stubEnv('LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB','true');vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','https://lwsahhiivxewvwlctppx.supabase.co');vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY','sb_publishable_fixture')
 auth.create.mockResolvedValue({auth,rpc:auth.rpc,from:auth.from});auth.getSession.mockResolvedValue({data:{session:{access_token:token,refresh_token:'private-refresh'}},error:null});auth.getClaims.mockResolvedValue({data:{claims:claims()},error:null});auth.getUser.mockResolvedValue({data:{user:{id:id(1),email:'FRESH@example.invalid'}},error:null})
 fetchMock.mockImplementation(async()=>Response.json([sku]));vi.spyOn(globalThis,'fetch').mockImplementation(fetchMock)
 for(const name of ['error','log','warn'] as const)vi.spyOn(console,name).mockImplementation(()=>{})
})
afterEach(()=>{expect(auth.rpc).not.toHaveBeenCalled();expect(auth.from).not.toHaveBeenCalled();for(const name of ['error','log','warn'] as const)expect(console[name]).not.toHaveBeenCalled();vi.unstubAllEnvs();vi.restoreAllMocks()})

it('catálogo SAMEJWT retorna somente8campos da projeção fechada',async()=>{
 const r=await run();expect(r).toEqual({ok:true,valor:{ok:true,recebimentoId:recebimento,dados:[sku]}})
 const[url,init]=fetchMock.mock.calls[0];expect(String(url)).toBe('https://lwsahhiivxewvwlctppx.supabase.co/rest/v1/rpc/consultar_catalogo_detalhe_recebimento');expect(init?.body).toBe(JSON.stringify({p_recebimento:recebimento}));expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer '+token);expect(init?.redirect).toBe('error');expect(fetchMock).toHaveBeenCalledTimes(1)
})
it.each([null,{},[{}],[{...sku,token:'SECRET'}],[{...sku,volumes_por_item:'2'}],[{...sku,descricao:null}],[{...sku,corredor_sugerido:1}]])('DTO%j não retorna catálogo parcial ou fallback',async dto=>{fetchMock.mockResolvedValue(Response.json(dto));expect(await run()).toMatchObject({ok:false,status:503});expect(fetchMock).toHaveBeenCalledTimes(1)})
it('catálogo vazio legítimo continua vazio',async()=>{fetchMock.mockResolvedValue(Response.json([]));expect(await run()).toMatchObject({ok:true,valor:{dados:[]}})})
it('capacidade usa uma promise e perde validade ao sair do callback',async()=>{
 let captured:CapacidadeCatalogoRecebimento|undefined;const reader=criarLeitorSessaoConfiavelPorRequisicao();await reader.comCatalogoAutenticado(recebimento,async c=>{captured=c;const a=c.executar();expect(c.executar()).toBe(a);return a});expect(await captured!.executar()).toMatchObject({ok:false,status:503});expect(fetchMock).toHaveBeenCalledTimes(1)
})
it.each([['NODE_ENV','production'],['VERCEL','1'],['LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB','false']])('OFF/%s não usa catálogo bruto como fallback',async(k,v)=>{vi.stubEnv(k,v);expect(await run()).toMatchObject({ok:false,status:503});expect(auth.create).not.toHaveBeenCalled();expect(fetchMock).not.toHaveBeenCalled()})
it('resposta perdida não repete leitura nem usa builder',async()=>{fetchMock.mockRejectedValue(Error('SECRET'));expect(await run()).toMatchObject({ok:false,status:503});expect(fetchMock).toHaveBeenCalledTimes(1)})
it('sessão revogada não chega à projeção',async()=>{auth.getUser.mockResolvedValue({data:{user:null},error:null});expect(await run()).toMatchObject({ok:false,status:401});expect(fetchMock).not.toHaveBeenCalled()})
