import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {NextRequest} from 'next/server'
import {processarCron19hDev} from './cron-19h-dev'
const m=vi.hoisted(()=>({read:vi.fn(),create:vi.fn(),pilot:vi.fn(),from:vi.fn(),own:vi.fn(),profile:vi.fn(),auth:vi.fn(),insert:vi.fn(),ack:vi.fn()}))
vi.mock('server-only',()=>({}))
vi.mock('node:fs',()=>({readFileSync:m.read}))
vi.mock('@supabase/supabase-js',()=>({createClient:m.create}))
vi.mock('./sessao-confiavel',()=>({pilotoDeltaRecebimentoHabilitado:m.pilot}))
const ref='lwsahhiivxewvwlctppx'
const uid=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const now=1800000000000
const secret='fixture-dev-secret-exclusivo-32-caracteres'
const manifest=()=>({version:1,purpose:'d030-matic-dev',project:ref,nonce:uid(1),authId:uid(2),operationalId:uid(3),profile:uid(4),email:`matic-homologacao-${uid(1)}@example.invalid`,expires:now+3600000})
const request=(host='localhost',bearer=secret)=>new NextRequest(`http://${host}:3100/api/cron/auto-logout`,{headers:{authorization:`Bearer ${bearer}`}})
let scope=manifest()
beforeEach(()=>{
 vi.resetAllMocks();vi.spyOn(Date,'now').mockReturnValue(now)
 vi.stubEnv('NODE_ENV','development');vi.stubEnv('VERCEL','');vi.stubEnv('VERCEL_ENV','')
 vi.stubEnv('LEBEBE_CRON_19H_DEV','true');vi.stubEnv('LEBEBE_CRON_19H_DEV_SECRET',secret)
 vi.stubEnv('LEBEBE_ENV','development');vi.stubEnv('LEBEBE_EXTERNAL_MODE','blocked')
 vi.stubEnv('LEBEBE_EXPECTED_SUPABASE_REF',ref);vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL',`https://${ref}.supabase.co`)
 vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','fixture-service-only');vi.stubEnv('CRON_SECRET','fixture-legacy-different')
 vi.stubEnv('LEBEBE_MATIC_HOMOLOGACAO_ESCOPO','.env.matic-homologacao-d030.json')
 scope=manifest();m.pilot.mockReturnValue(true)
 m.read.mockImplementation((p:string)=>p.endsWith('.env.lebebe-dev-worktree')?ref:JSON.stringify(scope))
 m.own.mockImplementation(async()=>({data:{id:scope.operationalId,email:scope.email,role:'user',ativo:true},error:null}))
 m.profile.mockImplementation(async()=>({data:{perfil_id:scope.profile},error:null}))
 m.auth.mockImplementation(async()=>({data:{user:{id:scope.authId,email:scope.email}},error:null}))
 m.ack.mockResolvedValue({data:{id:uid(5)},error:null})
 m.insert.mockReturnValue({select:vi.fn(()=>({single:m.ack}))})
 m.from.mockImplementation((table:string)=>{
  if(table==='auditoria_acessos')return{insert:m.insert}
  const chain={select:vi.fn(()=>chain),eq:vi.fn(()=>chain),maybeSingle:table==='usuarios_permitidos'?m.own:m.profile}
  return chain
 })
 m.create.mockReturnValue({from:m.from,auth:{admin:{getUserById:m.auth}}})
})
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllEnvs()})
describe('cron 19h DEV isolado',()=>{
 it.each([['NODE_ENV','production'],['VERCEL','1'],['VERCEL_ENV','preview'],['LEBEBE_CRON_19H_DEV','false']])('preserva legado %s=%s',async(k,v)=>{
  vi.stubEnv(k,v);expect(await processarCron19hDev(request())).toBeNull();expect(m.create).not.toHaveBeenCalled()
 })
 it.each([['LEBEBE_ENV','production'],['LEBEBE_EXTERNAL_MODE','live'],['LEBEBE_EXPECTED_SUPABASE_REF','other'],['NEXT_PUBLIC_SUPABASE_URL','https://prod.invalid'],['LEBEBE_CRON_19H_DEV_SECRET','short'],['LEBEBE_CRON_19H_DEV_SECRET','fixture-legacy-different'],['LEBEBE_MATIC_HOMOLOGACAO_ESCOPO','../other.json'],['SUPABASE_SERVICE_ROLE_KEY','']])('nega configuração %s antes de rede',async(k,v)=>{
  vi.stubEnv(k,v);expect((await processarCron19hDev(request()))?.status).toBe(503);expect(m.create).not.toHaveBeenCalled()
 })
 it('nega piloto desligado e host externo',async()=>{
  m.pilot.mockReturnValue(false);expect((await processarCron19hDev(request()))?.status).toBe(503)
  m.pilot.mockReturnValue(true);expect((await processarCron19hDev(request('example.invalid')))?.status).toBe(503);expect(m.create).not.toHaveBeenCalled()
 })
 it('não aceita secret legado nem secret errado',async()=>{
  for(const bearer of ['fixture-legacy-different','wrong'])expect((await processarCron19hDev(request('localhost',bearer)))?.status).toBe(401)
  expect(m.read).not.toHaveBeenCalled();expect(m.create).not.toHaveBeenCalled()
 })
 it.each(['expired','ttl','email','project','authId','marker','missing'])('nega manifesto %s',async(kind)=>{
  if(kind==='expired')scope.expires=now
  if(kind==='ttl')scope.expires=now+25*3600000
  if(kind==='email')scope.email='employee@example.invalid'
  if(kind==='project')scope.project='prod'
  if(kind==='authId')scope.authId='bad'
  if(kind==='marker')m.read.mockReturnValue('wrong')
  if(kind==='missing')m.read.mockImplementation(()=>{throw new Error('missing')})
  expect((await processarCron19hDev(request()))?.status).toBe(503);expect(m.create).not.toHaveBeenCalled()
 })
 it('audita só identidade exclusiva, sem mutação Auth/logout ou lista global',async()=>{
  const response=await processarCron19hDev(request());expect(response?.status).toBe(200)
  expect(await response?.json()).toMatchObject({mode:'dev_observacao',disconnected:0,revocationConfirmed:false,authMutationAttempted:false,auditRecorded:true,auditId:uid(5)})
  expect(m.from.mock.calls.map(x=>x[0])).toEqual(['usuarios_permitidos','app_usuarios_perfis','auditoria_acessos'])
  expect(m.auth).toHaveBeenCalledExactlyOnceWith(scope.authId)
  expect(m.insert).toHaveBeenCalledExactlyOnceWith({acao:'AUTO_LOGOUT_19H_DEV_OBSERVADO',email:scope.email,ip:null,user_agent:'D030_CRON_DEV',metadata:{projeto:ref,ensaio:scope.nonce,usuario_operacional_id:scope.operationalId,auth_user_id:scope.authId,perfil_id:scope.profile,evento:'19h',horario_utc:expect.any(String),revocationConfirmed:false,authMutationAttempted:false,enforcement:'http_entidade_rpc_rls'}})
  expect(JSON.stringify(m.insert.mock.calls)).not.toContain(secret)
 })
 it.each(['inactive','superadmin','profile','auth','error'])('recusa identidade incompatível %s sem auditoria',async(kind)=>{
  if(kind==='inactive')m.own.mockResolvedValue({data:{id:scope.operationalId,email:scope.email,role:'user',ativo:false},error:null})
  if(kind==='superadmin')m.own.mockResolvedValue({data:{id:scope.operationalId,email:scope.email,role:'superadmin',ativo:true},error:null})
  if(kind==='profile')m.profile.mockResolvedValue({data:{perfil_id:uid(9)},error:null})
  if(kind==='auth')m.auth.mockResolvedValue({data:{user:{id:uid(9),email:scope.email}},error:null})
  if(kind==='error')m.auth.mockResolvedValue({data:null,error:{message:'unavailable'}})
  expect((await processarCron19hDev(request()))?.status).toBe(kind==='error'?503:403);expect(m.insert).not.toHaveBeenCalled()
 })
 it('revalida TTL após consultas e não audita identidade expirada',async()=>{
  m.auth.mockImplementation(async()=>{vi.mocked(Date.now).mockReturnValue(scope.expires);return{data:{user:{id:scope.authId,email:scope.email}},error:null}})
  expect((await processarCron19hDev(request()))?.status).toBe(503);expect(m.insert).not.toHaveBeenCalled()
 })
 it.each([{data:null,error:{message:'lost'}},{data:{id:'bad'},error:null}])('não declara ACK sem persistência confirmada e não repete',async(result)=>{
  m.ack.mockResolvedValue(result);expect((await processarCron19hDev(request()))?.status).toBe(503);expect(m.insert).toHaveBeenCalledTimes(1)
 })
})
