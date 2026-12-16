import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { criarLeitorSessaoConfiavelPorRequisicao, type ComandoAuxiliarRecebimento, type CapacidadeAuxiliarRecebimento } from './sessao-confiavel'
const m = vi.hoisted(() => ({ create: vi.fn(), getSession: vi.fn(), getClaims: vi.fn(), getUser: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: m.create }))
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const fetchMock = vi.fn<typeof fetch>()
const commands: ComandoAuxiliarRecebimento[] = [{ tipo:'item',recebimentoId:id(5),itemId:id(6),campos:{corredor_final:'HOM'} },{ tipo:'os',recebimentoId:id(5),osNumero:'HOM-OS',alteracao:{volumes_recebidos:1} },{tipo:'bulk',recebimentoId:id(5),itemId:id(6)},{tipo:'recalculo',recebimentoId:id(5)},{tipo:'inatividade',recebimentoId:id(5)}]
const run=(c=commands[0])=>criarLeitorSessaoConfiavelPorRequisicao().comAuxiliarAutenticado(c,cap=>cap.executar())
beforeEach(()=>{
 vi.resetAllMocks();vi.spyOn(Date,'now').mockReturnValue(2_000_000_000_000)
 for(const[k,v]of Object.entries({NODE_ENV:'development',VERCEL:'',VERCEL_ENV:'',LEBEBE_ENV:'development',LEBEBE_EXPECTED_SUPABASE_REF:'lwsahhiivxewvwlctppx',NEXT_PUBLIC_SUPABASE_URL:'https://lwsahhiivxewvwlctppx.supabase.co',NEXT_PUBLIC_SUPABASE_ANON_KEY:'sb_publishable_fixture',LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB:'true'}))vi.stubEnv(k,v)
 m.create.mockResolvedValue({auth:m});m.getSession.mockResolvedValue({data:{session:{access_token:'same-aux-fixture'}},error:null});m.getClaims.mockResolvedValue({data:{claims:{sub:id(1),session_id:id(2),exp:2_000_000_060,role:'authenticated'}},error:null});m.getUser.mockResolvedValue({data:{user:{id:id(1),email:'fixture@example.invalid'}},error:null})
 fetchMock.mockResolvedValue(Response.json({id:id(6),pausa_criada:null}));vi.spyOn(globalThis,'fetch').mockImplementation(fetchMock);vi.spyOn(console,'error').mockImplementation(()=>{})
})
afterEach(()=>{vi.unstubAllEnvs();vi.restoreAllMocks()})
it.each(commands)('$tipo usa RPC exata e SAMEJWT sem API de serviço',async command=>{
 if(command.tipo==='inatividade')fetchMock.mockResolvedValue(Response.json(false))
 expect(await run(command)).toMatchObject({ok:true,valor:{ok:true}})
 const names={item:'editar_recebimento_item_com_continuidade',os:'salvar_recebimento_os_com_continuidade',bulk:'conferir_todos_recebimento_com_continuidade',recalculo:'recalcular_recebimento_com_continuidade',inatividade:'verificar_inatividade_recebimento_com_continuidade'}
 expect(String(fetchMock.mock.calls[0][0])).toBe('https://lwsahhiivxewvwlctppx.supabase.co/rest/v1/rpc/'+names[command.tipo]);expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('Authorization')).toBe('Bearer same-aux-fixture');expect(fetchMock.mock.calls[0][1]?.redirect).toBe('error');expect(m.getClaims).toHaveBeenCalledExactlyOnceWith('same-aux-fixture');expect(m.getUser).toHaveBeenCalledExactlyOnceWith('same-aux-fixture')
 const body=JSON.parse(String(fetchMock.mock.calls[0][1]?.body));expect(body[command.tipo==='os'?'p_recebimento_id':'p_recebimento']).toBe(id(5));expect(body).not.toHaveProperty('actor');expect(body).not.toHaveProperty('session_id')
})
it('capacidade tem uma promise e lifetime fechado',async()=>{let old:CapacidadeAuxiliarRecebimento|undefined;await criarLeitorSessaoConfiavelPorRequisicao().comAuxiliarAutenticado(commands[0],async cap=>{old=cap;const r=cap.executar();expect(cap.executar()).toBe(r);return r});expect(await old!.executar()).toMatchObject({ok:false,status:503});expect(fetchMock).toHaveBeenCalledTimes(1)})
it('payload é copiado antes de Auth',async()=>{const command={tipo:'item' as const,recebimentoId:id(5),itemId:id(6),campos:{corredor_final:'A'}};m.getSession.mockImplementation(async()=>{command.campos.corredor_final='B';return{data:{session:{access_token:'same-aux-fixture'}}}});await run(command);expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).p_campos).toEqual({corredor_final:'A'})})
it.each([{}, {...commands[0],itemId:'bad'}, {...commands[0],extra:'FORGED'}, {...commands[1],osNumero:''}, {...commands[0],campos:{fn:()=>true}}])('comando inválido não criaAuth %j',async command=>{expect(await run(command as ComandoAuxiliarRecebimento)).toMatchObject({ok:false,status:503});expect(m.create).not.toHaveBeenCalled();expect(fetchMock).not.toHaveBeenCalled()})
it.each([['NODE_ENV','production'],['VERCEL','1'],['VERCEL_ENV','preview'],['LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB','false'],['NEXT_PUBLIC_SUPABASE_URL','https://foreign.supabase.co']])('OFF/%s não usa fallback antigo',async(k,v)=>{vi.stubEnv(k,v);expect(await run()).toMatchObject({ok:false,status:503});expect(m.create).not.toHaveBeenCalled();expect(fetchMock).not.toHaveBeenCalled()})
it.each([['PT400',400,400],['PT403',403,403],['PT404',404,404],['PT409',409,409],['PT422',422,422],['PT403',503,503],['23514',400,503]])('erro%s/%d não vaza payload',async(code,http,status)=>{fetchMock.mockResolvedValue(Response.json({code,message:'SECRET_SQL',details:'PRIVATE'},{status:http as number}));const r=await run();expect(r).toMatchObject({ok:false,status});expect(JSON.stringify(r)).not.toMatch(/SECRET_SQL|PRIVATE/);expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toMatch(/SECRET_SQL|PRIVATE|same-aux-fixture/);expect(fetchMock).toHaveBeenCalledTimes(1)})
it.each([null,[],true,'invalid'])('DTOiteminválido%j não confirma',async data=>{fetchMock.mockResolvedValue(Response.json(data));expect(await run()).toMatchObject({ok:false,status:503})})
it.each([null,{},1,'false'])('DTOinatividadeinválido%j não confirma',async data=>{fetchMock.mockResolvedValue(Response.json(data));expect(await run(commands[4])).toMatchObject({ok:false,status:503})})
it('sessão revogada impede comando',async()=>{m.getUser.mockResolvedValue({data:{user:null},error:null});expect(await run()).toMatchObject({ok:false,status:401});expect(fetchMock).not.toHaveBeenCalled()})
it('resposta perdida não reenvia nem reconcilia automaticamente',async()=>{fetchMock.mockRejectedValue(Error('SECRET'));expect(await run()).toMatchObject({ok:false,status:503});expect(fetchMock).toHaveBeenCalledTimes(1)})
