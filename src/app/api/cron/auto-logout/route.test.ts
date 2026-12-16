import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {NextRequest,NextResponse} from 'next/server'
import {GET} from './route'
const m=vi.hoisted(()=>({pilot:vi.fn(),create:vi.fn(),from:vi.fn(),list:vi.fn(),update:vi.fn(),upsert:vi.fn(),insert:vi.fn(),users:[] as {id:string;email:string;role:string}[]}))
vi.mock('@/lib/auth/cron-19h-dev',()=>({processarCron19hDev:m.pilot}))
vi.mock('@supabase/supabase-js',()=>({createClient:m.create}))
const req=(secret='legacy-fixture')=>new NextRequest('http://localhost/api/cron/auto-logout',{headers:{authorization:`Bearer ${secret}`}})
beforeEach(()=>{
 vi.resetAllMocks();vi.stubEnv('CRON_SECRET','legacy-fixture');vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','fixture-service')
 vi.spyOn(console,'log').mockImplementation(()=>{});vi.spyOn(console,'error').mockImplementation(()=>{})
 m.pilot.mockResolvedValue(null);m.users=[]
 m.from.mockImplementation((table:string)=>{
  if(table==='usuarios_permitidos'){const chain={select:()=>chain,eq:()=>chain,neq:async()=>({data:m.users,error:null})};return chain}
  if(table==='sessoes_logout_automatico')return{upsert:m.upsert}
  if(table==='auditoria_acessos')return{insert:m.insert}
  throw new Error('unexpected table')
 })
 m.list.mockResolvedValue({data:{users:[{id:'auth-fixture',email:'legacy@example.invalid'}]},error:null})
 m.update.mockResolvedValue({error:null});m.upsert.mockResolvedValue({error:null});m.insert.mockResolvedValue({error:null})
 m.create.mockReturnValue({from:m.from,auth:{admin:{listUsers:m.list,updateUserById:m.update}}})
})
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllEnvs()})
it('piloto tratado nunca cai no admin legado',async()=>{
 m.pilot.mockResolvedValue(NextResponse.json({mode:'dev_observacao',revocationConfirmed:false}))
 expect(await(await GET(req())).json()).toEqual({mode:'dev_observacao',revocationConfirmed:false});expect(m.create).not.toHaveBeenCalled()
})
it('piloto recusado tampouco cai no legado',async()=>{
 m.pilot.mockResolvedValue(NextResponse.json({error:'scope'},{status:503}))
 expect((await GET(req())).status).toBe(503);expect(m.create).not.toHaveBeenCalled()
})
it('secret legado ausente não aceita Bearer undefined',async()=>{
 vi.stubEnv('CRON_SECRET','');expect((await GET(req('undefined'))).status).toBe(401);expect(m.create).not.toHaveBeenCalled()
})
it('legado sem usuários não afirma revogação',async()=>{
 expect(await(await GET(req())).json()).toMatchObject({disconnected:0,revocationConfirmed:false});expect(m.list).not.toHaveBeenCalled()
})
it('preserva sequência legada OFF/PROD e informa limite factual',async()=>{
 m.users=[{id:'operational-fixture',email:'legacy@example.invalid',role:'user'}]
 const body=await(await GET(req())).json()
 expect(body).toMatchObject({success:true,disconnected:1,banUnbanProcessed:1,revocationConfirmed:false})
 expect(m.update.mock.calls).toEqual([['auth-fixture',{ban_duration:'1s'}],['auth-fixture',{ban_duration:'none'}]])
 expect(m.upsert).toHaveBeenCalledTimes(1);expect(m.insert).toHaveBeenCalledTimes(1)
 expect(m.update.mock.invocationCallOrder[1]).toBeLessThan(m.upsert.mock.invocationCallOrder[0])
})
