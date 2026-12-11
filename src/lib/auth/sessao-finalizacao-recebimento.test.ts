import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { criarLeitorSessaoConfiavelPorRequisicao, type ComandoFinalizacaoRecebimento, type CapacidadeFinalizacaoRecebimento } from './sessao-confiavel'
import { criarSnapshotFinalizacao } from '@/lib/recebimento/preparar-finalizacao-local'
const m = vi.hoisted(() => ({ create: vi.fn(), getSession: vi.fn(), getClaims: vi.fn(), getUser: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: m.create }))
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const fetchMock = vi.fn<typeof fetch>()
const finalizar = (): ComandoFinalizacaoRecebimento => ({ tipo: 'finalizar', recebimentoId: id(5), argumentos: {
  p_recebimento: id(5), p_snapshot: criarSnapshotFinalizacao(), p_data_fim: '2033-05-18T03:33:20.000Z', p_duracao_segundos: 3600,
  p_correcao_manual: false, p_manual_inicio: null, p_manual_fim: null, p_problema: null, p_integracoes: null,
} })
const consultar = (): ComandoFinalizacaoRecebimento => ({ tipo: 'consultar', recebimentoId: id(5) })
const run = (comando = finalizar()) => criarLeitorSessaoConfiavelPorRequisicao().comFinalizacaoAutenticada(comando, cap => cap.executar())
beforeEach(() => {
  vi.resetAllMocks(); vi.spyOn(Date, 'now').mockReturnValue(2_000_000_000_000)
  for (const [key, value] of Object.entries({ NODE_ENV: 'development', VERCEL: '', VERCEL_ENV: '', LEBEBE_ENV: 'development', LEBEBE_EXPECTED_SUPABASE_REF: 'lwsahhiivxewvwlctppx', NEXT_PUBLIC_SUPABASE_URL: 'https://lwsahhiivxewvwlctppx.supabase.co', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_fixture', LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB: 'true' })) vi.stubEnv(key, value)
  m.create.mockResolvedValue({ auth: m }); m.getSession.mockResolvedValue({ data: { session: { access_token: 'same-jwt-fixture' } }, error: null })
  m.getClaims.mockResolvedValue({ data: { claims: { sub: id(1), session_id: id(2), exp: 2_000_000_060, role: 'authenticated' } }, error: null })
  m.getUser.mockResolvedValue({ data: { user: { id: id(1), email: 'fixture@example.invalid' } }, error: null })
  fetchMock.mockResolvedValue(Response.json({ status: 'fechado', efeito_novo: true })); vi.spyOn(globalThis, 'fetch').mockImplementation(fetchMock)
})
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks() })
it.each([true,false])('mutator SAMEJWT projeta efeito novo=%j sem aceitar envelope legado', async efeito_novo => {
  fetchMock.mockResolvedValue(Response.json({ status: 'fechado', efeito_novo })); expect(await run()).toMatchObject({ ok: true, valor: { ok: true, confirmado: true, efeitoNovo: efeito_novo, recebimentoId: id(5) } })
  expect(String(fetchMock.mock.calls[0][0])).toBe('https://lwsahhiivxewvwlctppx.supabase.co/rest/v1/rpc/finalizar_recebimento_com_continuidade')
  const init = fetchMock.mock.calls[0][1]; expect(init?.body).toBe(JSON.stringify((finalizar() as Extract<ComandoFinalizacaoRecebimento,{tipo:'finalizar'}>).argumentos)); expect(init?.redirect).toBe('error')
  expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer same-jwt-fixture'); expect(m.getClaims).toHaveBeenCalledExactlyOnceWith('same-jwt-fixture'); expect(m.getUser).toHaveBeenCalledExactlyOnceWith('same-jwt-fixture')
})
it.each([true,false])('getter factual=%j usa somente entidade, sem snapshot/comando novo', async confirmado => {
  fetchMock.mockResolvedValue(Response.json({ recebimento_id: id(5), confirmado })); expect(await run(consultar())).toMatchObject({ ok: true, valor: { ok: true, confirmado, efeitoNovo: false } })
  expect(String(fetchMock.mock.calls[0][0])).toContain('/consultar_finalizacao_recebimento'); expect(fetchMock.mock.calls[0][1]?.body).toBe(JSON.stringify({ p_recebimento: id(5) }))
})
it.each([null,{},[],{status:'fechado'},{status:'fechado',efeito_novo:'true'},{status:'fechado',efeito_novo:true,extra:'SECRET'}])('shape mutator %j nunca confirma',async data=>{
  fetchMock.mockResolvedValue(Response.json(data));expect(await run()).toMatchObject({ok:false,status:503})
})
it.each([null,{},[],{recebimento_id:id(9),confirmado:true},{recebimento_id:id(5),confirmado:'true'},{recebimento_id:id(5),confirmado:true,extra:'SECRET'}])('shape getter %j nunca concede',async data=>{
  fetchMock.mockResolvedValue(Response.json(data));expect(await run(consultar())).toMatchObject({ok:false,status:503})
})
it('capacidade tem1promise, não escapa token e encerra ao fim do callback',async()=>{
  let capturada:CapacidadeFinalizacaoRecebimento|undefined
  const result=await criarLeitorSessaoConfiavelPorRequisicao().comFinalizacaoAutenticada(finalizar(),async cap=>{capturada=cap;expect(Object.isFrozen(cap)).toBe(true);const first=cap.executar();expect(cap.executar()).toBe(first);return first})
  expect(result.ok).toBe(true);expect(JSON.stringify(result)).not.toContain('same-jwt-fixture');expect(await capturada!.executar()).toMatchObject({ok:false,status:503});expect(fetchMock).toHaveBeenCalledTimes(1)
})
it('snapshot é copiado antes de Auth; mutation do caller não altera fingerprint',async()=>{
  const command=finalizar() as Extract<ComandoFinalizacaoRecebimento,{tipo:'finalizar'}>,original=JSON.stringify(command.argumentos)
  m.getSession.mockImplementation(async()=>{command.argumentos.p_snapshot.links.push({nfe_id:id(99),nfe:null});return{data:{session:{access_token:'same-jwt-fixture'}}}})
  await run(command);expect(fetchMock.mock.calls[0][1]?.body).toBe(original)
})
it.each([{}, {...consultar(),extra:'forged'}, {...consultar(),recebimentoId:'bad'}, {...finalizar(),argumentos:{}}, {...finalizar(),argumentos:{...(finalizar() as Extract<ComandoFinalizacaoRecebimento,{tipo:'finalizar'}>).argumentos,p_recebimento:id(9)}}])('comando inválido %j não cria Auth',async command=>{
  expect(await run(command as ComandoFinalizacaoRecebimento)).toMatchObject({ok:false,status:503});expect(m.create).not.toHaveBeenCalled();expect(fetchMock).not.toHaveBeenCalled()
})
it.each([['PT403',403,403],['PT404',404,404],['PT409',409,409],['40001',500,409],['PT409',500,503],['PT503',503,503]])('erro%s/%d só projeta código/status seguros',async(code,http,status)=>{
  fetchMock.mockResolvedValue(Response.json({code,message:'SECRET_SQL',details:'PRIVATE'},{status:http as number}));const result=await run();expect(result).toMatchObject({ok:false,status});expect(JSON.stringify(result)).not.toMatch(/SECRET_SQL|PRIVATE/);expect(fetchMock).toHaveBeenCalledTimes(1)
})
it.each([['NODE_ENV','production'],['VERCEL','1'],['VERCEL_ENV','preview'],['LEBEBE_CONTINUIDADE_RECEBIMENTO_LAB','false'],['NEXT_PUBLIC_SUPABASE_URL','https://foreign.supabase.co']])('OFF/%s não usa fallback legado',async(key,value)=>{
  vi.stubEnv(key,value);expect(await run()).toMatchObject({ok:false,status:503});expect(m.create).not.toHaveBeenCalled();expect(fetchMock).not.toHaveBeenCalled()
})
it('sessão revogada impede getter e mutator',async()=>{
  m.getUser.mockResolvedValue({data:{user:null},error:null});expect(await run()).toMatchObject({ok:false,status:401});expect(await run(consultar())).toMatchObject({ok:false,status:401});expect(fetchMock).not.toHaveBeenCalled()
})
it('resposta perdida não repete POST nem dispara reconciliação automática',async()=>{
  fetchMock.mockRejectedValue(Error('SECRET'));expect(await run()).toMatchObject({ok:false,status:503});expect(fetchMock).toHaveBeenCalledTimes(1)
})
