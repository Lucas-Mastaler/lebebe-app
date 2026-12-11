import {beforeEach,afterEach,it,expect,vi} from 'vitest'
import {criarLeitorSessaoConfiavelPorRequisicao,type CapacidadeJanelaRecebimento} from './sessao-confiavel'
const m=vi.hoisted(()=>({create:vi.fn(),getSession:vi.fn(),getClaims:vi.fn(),getUser:vi.fn()}))
vi.mock('server-only',()=>({}))
vi.mock('@/lib/supabase/server',()=>({createClient:m.create}))
const token='fixed-own-fixture',now=2_000_000_000,id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const fetchMock=vi.fn<typeof fetch>(),run=()=>criarLeitorSessaoConfiavelPorRequisicao().comJanelaRecebimentoAutenticada(cap=>cap.executar())
beforeEach(()=>{
 vi.resetAllMocks();vi.spyOn(Date,'now').mockReturnValue(now*1000)
 for(const[k,v]of Object.entries({NODE_ENV:'development',VERCEL:'',VERCEL_ENV:'',LEBEBE_ENV:'development',LEBEBE_EXPECTED_SUPABASE_REF:'lwsahhiivxewvwlctppx',LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB:'true',NEXT_PUBLIC_SUPABASE_URL:'https://lwsahhiivxewvwlctppx.supabase.co',NEXT_PUBLIC_SUPABASE_ANON_KEY:'sb_publishable_fixture'}))vi.stubEnv(k,v)
 m.create.mockResolvedValue({auth:m});m.getSession.mockResolvedValue({data:{session:{access_token:token}},error:null});m.getClaims.mockResolvedValue({data:{claims:{sub:id(1),session_id:id(2),role:'authenticated',exp:now+60}},error:null});m.getUser.mockResolvedValue({data:{user:{id:id(1),email:'fixture@example.invalid'}},error:null})
 fetchMock.mockResolvedValue(new Response(JSON.stringify({permitido:true}),{status:200}));vi.spyOn(globalThis,'fetch').mockImplementation(fetchMock)
})
afterEach(()=>{vi.unstubAllEnvs();vi.restoreAllMocks()})
it.each([true,false])('janela SDK real/fetchfake projeta somente bool %j e RPCzeroargs',async permitido=>{
 fetchMock.mockResolvedValue(new Response(JSON.stringify({permitido}),{status:200}));expect(await run()).toEqual({ok:true,valor:{ok:true,permitido}})
 const[url,init]=fetchMock.mock.calls[0];expect(String(url)).toBe('https://lwsahhiivxewvwlctppx.supabase.co/rest/v1/rpc/consultar_janela_recebimento');expect(init).toMatchObject({method:'POST',body:'{}',redirect:'error'});expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer '+token);expect(m.getClaims).toHaveBeenCalledExactlyOnceWith(token);expect(m.getUser).toHaveBeenCalledExactlyOnceWith(token);expect(fetchMock).toHaveBeenCalledTimes(1)
})
it.each([null,[],{},true,{permitido:1},{permitido:'true'},{permitido:true,ator:'SECRET'},{permitido:false,recebimento_id:id(5)}])('DTOinvalido/extra nunca autoriza %j',async data=>{fetchMock.mockResolvedValue(new Response(JSON.stringify(data),{status:200}));expect(await run()).toEqual({ok:false,status:503,motivo:'janela_indisponivel'})})
it.each([['PT403',403,403],['PT403',503,503],['PT503',503,503],['PT503',403,503],['PT410',410,503],['UNKNOWN',400,503]] as const)('code%s/http%d→%d semraw',async(code,http,status)=>{fetchMock.mockResolvedValue(new Response(JSON.stringify({code,message:'SECRET_SQL',details:'PRIVATE'}),{status:http}));const r=await run();expect(r).toMatchObject({ok:false,status});expect(JSON.stringify(r)).not.toMatch(/SECRET_SQL|PRIVATE/);expect(fetchMock).toHaveBeenCalledTimes(1)})
it('capacidade tem1promise/request e lifetime encerrado semclient/tokenescape',async()=>{
 const reader=criarLeitorSessaoConfiavelPorRequisicao();let captured:CapacidadeJanelaRecebimento|undefined
 await reader.comJanelaRecebimentoAutenticada(async cap=>{captured=cap;expect(Object.keys(cap).sort()).toEqual(['executar','identidade']);expect(Object.isFrozen(cap)).toBe(true);const a=cap.executar();expect(cap.executar()).toBe(a);const r=await a;expect(Object.isFrozen(r)).toBe(true);expect(JSON.stringify(r)).not.toContain(token);return r})
 expect(await captured!.executar()).toMatchObject({ok:false,status:503});expect(fetchMock).toHaveBeenCalledTimes(1);expect(m.create).toHaveBeenCalledTimes(1)
})
it('sem await no callback ainda conclui a RPC; falha callback não reenvia',async()=>{expect(await criarLeitorSessaoConfiavelPorRequisicao().comJanelaRecebimentoAutenticada(async cap=>{void cap.executar();throw Error('SECRET')})).toEqual({ok:false,status:503,motivo:'janela_indisponivel'});expect(fetchMock).toHaveBeenCalledTimes(1)})
it.each(['antes','depois'])('expirada%s RPC não aceita resultado',async etapa=>{
 if(etapa==='antes'){expect(await criarLeitorSessaoConfiavelPorRequisicao().comJanelaRecebimentoAutenticada(async cap=>{vi.mocked(Date.now).mockReturnValue((now+61)*1000);return cap.executar()})).toMatchObject({ok:false,status:401});expect(fetchMock).not.toHaveBeenCalled()}
 else{fetchMock.mockImplementation(async()=>{vi.mocked(Date.now).mockReturnValue((now+61)*1000);return new Response('{"permitido":true}',{status:200})});expect(await run()).toMatchObject({ok:false,status:401});expect(fetchMock).toHaveBeenCalledTimes(1)}
})
it.each([['NODE_ENV','production'],['VERCEL','1'],['VERCEL_ENV','preview'],['LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB','false'],['NEXT_PUBLIC_SUPABASE_URL','https://phsoawbdvhurroryfnok.supabase.co'],['LEBEBE_EXPECTED_SUPABASE_REF','foreign']])('gate%s não criaAuth/RPC',async(k,v)=>{vi.stubEnv(k,v);expect(await run()).toMatchObject({ok:false,status:503});expect(m.create).not.toHaveBeenCalled();expect(fetchMock).not.toHaveBeenCalled()})
it('Auth401 impedeRPC; claimsassinadas comgetUserrevogado também401',async()=>{m.getUser.mockResolvedValue({data:{user:null},error:null});expect(await run()).toMatchObject({ok:false,status:401});expect(fetchMock).not.toHaveBeenCalled()})
it('erro de rede falha fechado sem retry',async()=>{fetchMock.mockRejectedValue(Error('SECRET_NETWORK'));expect(await run()).toEqual({ok:false,status:503,motivo:'janela_indisponivel'});expect(fetchMock).toHaveBeenCalledTimes(1)})
it('janela+retomada no mesmo request compartilham JWT verificado egetUserfresco',async()=>{
 const reader=criarLeitorSessaoConfiavelPorRequisicao();fetchMock.mockImplementation(async url=>new Response(JSON.stringify(String(url).endsWith('consultar_janela_recebimento')?{permitido:false}:{recebimento_id:id(5),permitido:true}),{status:200}))
 await reader.comJanelaRecebimentoAutenticada(cap=>cap.executar());await reader.comRetomadaAutenticada(id(5),cap=>cap.executar());expect(fetchMock).toHaveBeenCalledTimes(2);expect(m.create).toHaveBeenCalledTimes(1);expect(m.getClaims).toHaveBeenCalledTimes(1);expect(m.getUser).toHaveBeenCalledTimes(1);for(const[,init]of fetchMock.mock.calls)expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer '+token)
})
