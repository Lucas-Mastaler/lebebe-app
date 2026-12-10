import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import { criarLeitorSessaoConfiavelPorRequisicao } from './sessao-confiavel'
const auth=vi.hoisted(()=>({getSession:vi.fn(),getClaims:vi.fn(),getUser:vi.fn(),create:vi.fn()}))
vi.mock('server-only',()=>({}))
vi.mock('@/lib/supabase/server',()=>({createClient:auth.create}))
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const c=()=>({comandoId:id(3),contextoOperacaoId:id(4),recebimentoId:id(5),itemId:id(6),volumeNumero:1,delta:1 as const})
const dados=()=>({volumes:[{id:id(7),volume_numero:1,qtd_prevista:2,qtd_recebida:1}],item_total_recebido:1,item_total_previsto:2,item_status:'parcial'})
const receipt=(novo=true)=>({status:'confirmado',efeito_novo:novo,contexto_id:id(4),comando_id:id(3),recebimento_id:id(5),item_id:id(6),volume_numero:1,delta:1,fingerprint:'a'.repeat(32),resultado:dados()})
const token='own-fixture-token';const fetchMock=vi.fn<typeof fetch>()
beforeEach(()=>{
 vi.resetAllMocks();vi.stubEnv('NODE_ENV','development');vi.stubEnv('VERCEL','');vi.stubEnv('VERCEL_ENV','');vi.stubEnv('LEBEBE_ENV','development');vi.stubEnv('LEBEBE_EXPECTED_SUPABASE_REF','lwsahhiivxewvwlctppx');vi.stubEnv('LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB','true');vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','https://lwsahhiivxewvwlctppx.supabase.co');vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY','sb_publishable_fixture');
 auth.create.mockResolvedValue({auth});auth.getSession.mockResolvedValue({data:{session:{access_token:token}},error:null});auth.getClaims.mockResolvedValue({data:{claims:{sub:id(1),session_id:id(2),exp:Math.floor(Date.now()/1000)+3600,role:'authenticated'}},error:null});auth.getUser.mockResolvedValue({data:{user:{id:id(1),email:'fixture@example.invalid'}},error:null});
 fetchMock.mockResolvedValue(new Response(JSON.stringify({recibo:receipt(),pausa_criada:null}),{status:200,headers:{'Content-Type':'application/json'}}));vi.spyOn(globalThis,'fetch').mockImplementation(fetchMock)
})
afterEach(()=>{vi.unstubAllEnvs();vi.restoreAllMocks()})
const executar=(consulta=false)=>{const r=criarLeitorSessaoConfiavelPorRequisicao();return consulta?r.comConsultaDeltaAutenticada(c(),cap=>cap.executar()):r.comDeltaAutenticado(c(),cap=>cap.executar())}
it('SDK real transporta MESMOJWT e somente6args pelo RPC público fixo',async()=>{
 const r=await executar();expect(r).toMatchObject({ok:true,valor:{ok:true,recibo:receipt()}});expect(fetchMock).toHaveBeenCalledTimes(1);const [url,init]=fetchMock.mock.calls[0];expect(String(url)).toContain('/rpc/conferir_delta_recebimento_com_continuidade');expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer '+token);expect(JSON.parse(init!.body as string)).toEqual({p_contexto:id(4),p_comando:id(3),p_recebimento:id(5),p_item:id(6),p_volume:1,p_delta:1});expect(auth.getClaims).toHaveBeenCalledExactlyOnceWith(token);expect(auth.getUser).toHaveBeenCalledExactlyOnceWith(token);expect(JSON.stringify(r)).not.toContain(token)
})
it('getter literal retorna recibo factual com efeito_novo=false',async()=>{fetchMock.mockResolvedValue(new Response(JSON.stringify(receipt(false)),{status:200}));expect(await executar(true)).toMatchObject({ok:true,valor:{recibo:receipt(false)}});expect(String(fetchMock.mock.calls[0][0])).toContain('/rpc/consultar_comando_delta_recebimento')})
it('getter ausente Ã© sucesso de leitura, nunca confirmaÃ§Ã£o ou novo comando',async()=>{fetchMock.mockResolvedValue(new Response(JSON.stringify({status:'nao_confirmado'}),{status:200}));expect(await executar(true)).toEqual({ok:true,valor:{ok:true,recibo:null,pausaCriada:null}});expect(fetchMock).toHaveBeenCalledTimes(1)})
it('ausência na mutação exige reconciliação sem replay',async()=>{fetchMock.mockResolvedValue(new Response(JSON.stringify({status:'nao_confirmado'}),{status:200}));expect(await executar()).toMatchObject({ok:false,motivo:'reconciliar',comandoId:id(3),contextoOperacaoId:id(4)});expect(fetchMock).toHaveBeenCalledTimes(1)})
it('getter não aceita efeito_novo=true',async()=>{fetchMock.mockResolvedValue(Response.json(receipt(true)));expect(await executar(true)).toMatchObject({ok:false,motivo:'reconciliar'});expect(fetchMock).toHaveBeenCalledTimes(1)})
for(const campo of ['contexto_id','comando_id','recebimento_id','item_id','volume_numero','delta','fingerprint','resultado'])it(`recibo invÃ¡lido ${campo} nÃ£o confirma efeito`,async()=>{fetchMock.mockResolvedValue(new Response(JSON.stringify({recibo:{...receipt(),[campo]:'PRIVATE_UNKNOWN'},pausa_criada:null}),{status:200}));const r=await executar();expect(r).toMatchObject({ok:false,motivo:'reconciliar'});expect(JSON.stringify(r)).not.toContain('PRIVATE_UNKNOWN')})
it.each(['PT400','PT403','PT404','PT409','PT422','PT503'])('SQL%s é recusa transacional opaca, sem erro bruto',async code=>{fetchMock.mockResolvedValue(new Response(JSON.stringify({code,message:'PRIVATE_UNKNOWN',details:'secret'}),{status:400}));const r=await executar();expect(r).toMatchObject({ok:false,status:Number(code.slice(2)),motivo:'comando_recusado'});expect(JSON.stringify(r)).not.toMatch(/PRIVATE_UNKNOWN|secret/)})
it('erro de transporte é incerto, sem novo envio nem dados sensíveis',async()=>{fetchMock.mockRejectedValue(Error('SECRET_TOKEN'));expect(await executar()).toMatchObject({ok:false,motivo:'reconciliar'});expect(fetchMock).toHaveBeenCalledTimes(1)})
it('cap materializa uma Promise e copia comando antes de await',async()=>{const reader=criarLeitorSessaoConfiavelPorRequisicao(),comando=c();await reader.comDeltaAutenticado(comando,async cap=>{comando.volumeNumero=99;const a=cap.executar(),b=cap.executar();expect(a).toBe(b);return a});expect(fetchMock).toHaveBeenCalledTimes(1);expect(JSON.parse(fetchMock.mock.calls[0][1]!.body as string).p_volume).toBe(1)})
it('callback que falha após enviar não finge rollback',async()=>{expect(await criarLeitorSessaoConfiavelPorRequisicao().comDeltaAutenticado(c(),async cap=>{await cap.executar();throw Error('SECRET_TOKEN')})).toMatchObject({ok:false,motivo:'reconciliar'});expect(fetchMock).toHaveBeenCalledTimes(1)})
it('captura mesma sessão se SDK trocar referência durante validação',async()=>{const session={access_token:token};auth.getSession.mockResolvedValue({data:{session},error:null});auth.getClaims.mockImplementation(()=>{session.access_token='other-token';return{data:{claims:{sub:id(1),session_id:id(2),exp:Math.floor(Date.now()/1000)+3600,role:'authenticated'}},error:null}});await executar();expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('Authorization')).toBe('Bearer '+token)})
it.each([['NODE_ENV','production'],['VERCEL','1'],['VERCEL_ENV','preview'],['LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB','false'],['NEXT_PUBLIC_SUPABASE_URL','https://phsoawbdvhurroryfnok.supabase.co']])('flag/env%s fora do opt-in não faz Auth/RPC',async(k,v)=>{vi.stubEnv(k,v);expect(await executar()).toEqual({ok:false,motivo:'laboratorio_indisponivel'});expect(auth.create).not.toHaveBeenCalled();expect(fetchMock).not.toHaveBeenCalled()})

it.each([2147483648,Number.MAX_SAFE_INTEGER])('volume%s excede int4 e é rejeitado antes Auth/transporte',async volumeNumero=>{const r=await criarLeitorSessaoConfiavelPorRequisicao().comDeltaAutenticado({...c(),volumeNumero},cap=>cap.executar());expect(r).toEqual({ok:false,motivo:'comando_invalido'});expect(auth.create).not.toHaveBeenCalled();expect(fetchMock).not.toHaveBeenCalled()})
it('INTMAX alcança o transporte tipado sem alegar que exista no banco',async()=>{fetchMock.mockResolvedValue(new Response(JSON.stringify({code:'PT404',message:'volume inexistente fixture'}),{status:404}));expect(await criarLeitorSessaoConfiavelPorRequisicao().comDeltaAutenticado({...c(),volumeNumero:2147483647},cap=>cap.executar())).toMatchObject({ok:false,status:404});expect(JSON.parse(fetchMock.mock.calls[0][1]!.body as string).p_volume).toBe(2147483647)})

it('PT410 só na mutação é recusa terminal própria sem erro bruto ou replay',async()=>{
 fetchMock.mockResolvedValue(new Response(JSON.stringify({code:'PT410',message:'PRIVATE_SQL',details:'SECRET_DETAILS'}),{status:410}))
 const r=await executar();expect(r).toEqual({ok:false,status:410,motivo:'contexto_encerrado'});expect(fetchMock).toHaveBeenCalledTimes(1);expect(JSON.stringify(r)).not.toMatch(/PRIVATE_SQL|SECRET_DETAILS/)
})
it('PT410 inesperado no getter exige reconciliação e não declara contexto encerrado',async()=>{
 fetchMock.mockResolvedValue(new Response(JSON.stringify({code:'PT410',message:'PRIVATE_SQL'}),{status:410}))
 expect(await executar(true)).toEqual({ok:false,motivo:'reconciliar',comandoId:id(3),contextoOperacaoId:id(4)});expect(fetchMock).toHaveBeenCalledTimes(1)
})

it.each([503,403,400])('codePT410 comHTTP%s inesperado é incerto, nunca sinal de reset',async status=>{
 fetchMock.mockResolvedValue(new Response(JSON.stringify({code:'PT410',message:'PRIVATE_SQL'}),{status}))
 expect(await executar()).toEqual({ok:false,motivo:'reconciliar',comandoId:id(3),contextoOperacaoId:id(4)});expect(fetchMock).toHaveBeenCalledTimes(1)
})

const pausa=()=>({id:id(8),recebimento_id:id(5),ultima_atividade:'2026-12-09T18:00:00Z',inicio_pausa:'2026-12-09T18:05:00Z',fim_pausa:'2026-12-09T18:20:00Z',duracao_pausa_segundos:900,status:'pendente',decisao:null,periodo_trabalhado_inicio:null,periodo_trabalhado_fim:null,created_at:'2026-12-09T18:20:00Z',updated_at:'2026-12-09T18:20:00Z'})
it('pausa transitória validada fica FORA do recibo10 imutável',async()=>{
 fetchMock.mockResolvedValue(Response.json({recibo:receipt(),pausa_criada:pausa()}));const r=await executar();expect(r).toMatchObject({ok:true,valor:{recibo:receipt(),pausaCriada:pausa()}})
 if(r.ok&&r.valor.ok&&r.valor.recibo){expect(Object.keys(r.valor.recibo)).toHaveLength(10);expect(Object.isFrozen(r.valor.pausaCriada)).toBe(true)}
})
it.each([null,receipt(),{recibo:receipt()},{recibo:receipt(),pausa_criada:null,segredo:'PRIVATE_UNKNOWN'}])('wire antigo/incompleto/extra exige reconciliação, sem fallback',async v=>{
 fetchMock.mockResolvedValue(Response.json(v));expect(await executar()).toMatchObject({ok:false,motivo:'reconciliar'});expect(fetchMock).toHaveBeenCalledTimes(1)
})
it.each([{...pausa(),recebimento_id:id(99)},{...pausa(),extra:'PRIVATE_UNKNOWN'},{...pausa(),id:'bad'},{...pausa(),status:'invalido'},{...pausa(),duracao_pausa_segundos:0},{...pausa(),inicio_pausa:'bad'},{...pausa(),decisao:'editado'},{...pausa(),fim_pausa:pausa().inicio_pausa},{...pausa(),periodo_trabalhado_inicio:'bad'}])('pausa inválida nunca escapa como confirmação: %j',async p=>{
 fetchMock.mockResolvedValue(Response.json({recibo:receipt(),pausa_criada:p}));const r=await executar();expect(r).toMatchObject({ok:false,motivo:'reconciliar'});expect(JSON.stringify(r)).not.toContain('PRIVATE_UNKNOWN');expect(fetchMock).toHaveBeenCalledTimes(1)
})
it('replay não pode trazer metadado de pausa histórica',async()=>{fetchMock.mockResolvedValue(Response.json({recibo:receipt(false),pausa_criada:pausa()}));expect(await executar()).toMatchObject({ok:false,motivo:'reconciliar'})})
it('replay novo envelope tem pausa nula sem alterar recibo',async()=>{fetchMock.mockResolvedValue(Response.json({recibo:receipt(false),pausa_criada:null}));expect(await executar()).toMatchObject({ok:true,valor:{recibo:receipt(false),pausaCriada:null}})})
it('getter continua rejeitando envelope de mutação e campos de pausa',async()=>{fetchMock.mockResolvedValue(Response.json({recibo:receipt(false),pausa_criada:null}));expect(await executar(true)).toMatchObject({ok:false,motivo:'reconciliar'})})
it('resposta perdida com metadado não reenvia; getter confirma somente recibo',async()=>{
 fetchMock.mockRejectedValueOnce(Error('PRIVATE_UNKNOWN'));expect(await executar()).toMatchObject({ok:false,motivo:'reconciliar'});fetchMock.mockResolvedValueOnce(Response.json(receipt(false)));expect(await executar(true)).toMatchObject({ok:true,valor:{recibo:receipt(false),pausaCriada:null}});expect(fetchMock).toHaveBeenCalledTimes(2)
})
