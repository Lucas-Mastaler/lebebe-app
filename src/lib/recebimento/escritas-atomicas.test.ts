vi.mock('server-only',()=>({}))
import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest'
import { escritasAtomicasDevAtivas } from './escritas-atomicas'
import { conferirVolumes } from './conferencia-volumes'
import { POST as recalcular } from '@/app/api/recebimento/[id]/recalcular/route'
import { POST as polling } from '@/app/api/recebimento/[id]/check-inactivity/route'
import { PATCH as os } from '@/app/api/recebimento/[id]/os/[osNumero]/route'
import { PATCH as item } from '@/app/api/recebimento/[id]/item/[itemId]/route'
import { validateMaticUser } from '@/lib/auth/matic-auth'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { registrarAtividadeConferencia,verificarInatividade } from './timer-activity'
vi.mock('@/lib/auth/matic-auth',()=>({validateMaticUser:vi.fn()}))
vi.mock('@/lib/supabase/server',()=>({createClient:vi.fn()}))
vi.mock('@/lib/supabase/service',()=>({createServiceClient:vi.fn()}))
vi.mock('./timer-activity',()=>({registrarAtividadeConferencia:vi.fn(),verificarInatividade:vi.fn()}))
vi.mock('./permissoes-servidor',()=>({exigirPermissaoRecebimento:vi.fn(async()=>null),criarVerificadorPermissoesRecebimento:()=>vi.fn(async()=>null)}))
const rpc=vi.fn(),from=vi.fn()
const params={params:Promise.resolve({id:'rec',osNumero:'1234',itemId:'item'})}
const request=(body:unknown={})=>new Request('https://fixture.invalid',{method:'POST',body:JSON.stringify(body)}) as never
const executarOS=()=>os(request({volumes_recebidos:1,volumes_previstos:3}),params)
const executarRecalc=()=>recalcular(request(),params)
const executarPolling=()=>polling(request(),params)
const executarBulk=()=>conferirVolumes('rec','item')
const executarItem=()=>item(request({volumes_por_item:3,corredor_final:'C'}),params)
beforeEach(()=>{
 vi.clearAllMocks();vi.stubEnv('NODE_ENV','development');vi.stubEnv('VERCEL','');vi.stubEnv('LEBEBE_ENV','development')
 vi.stubEnv('LEBEBE_EXTERNAL_MODE','blocked');vi.stubEnv('LEBEBE_RECEBIMENTO_ESCRITAS_ATOMICAS_DEV','true')
 vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','https://lwsahhiivxewvwlctppx.supabase.co')
 vi.mocked(validateMaticUser).mockResolvedValue({authorized:true,userId:'auth',email:'fixture@example.invalid'})
 vi.mocked(createClient).mockResolvedValue({rpc,from} as never)
 rpc.mockResolvedValue({data:null,error:null})
})
afterEach(()=>vi.unstubAllEnvs())
describe('Writers DEV HTTP→RPC, backend e Auth simulados',()=>{
 it('bulk retorna pausa da mesma RPC e não registra atividade posterior',async()=>{
  const resultado={volumes:[],item_total_recebido:3,item_total_previsto:3,item_status:'concluido',pausa_criada:{id:'pausa'}}
  rpc.mockResolvedValue({data:resultado,error:null});expect(await(await executarBulk()).json()).toEqual(resultado)
  expect(rpc).toHaveBeenCalledWith('conferir_recebimento_item_com_atividade',expect.objectContaining({p_recebimento_id:'rec',p_item_id:'item'}))
  expect(registrarAtividadeConferencia).not.toHaveBeenCalled();expect(from).not.toHaveBeenCalled()
 })
 it('OS mantém CAS e pausa da transação sem timer HTTP posterior',async()=>{
  const resultado={id:'os',os_numero:'1234',volumes_recebidos:1,pausa_criada:{id:'pausa'}}
  rpc.mockResolvedValue({data:resultado,error:null});expect(await(await executarOS()).json()).toEqual(resultado)
  expect(rpc).toHaveBeenCalledWith('salvar_recebimento_os_com_atividade',expect.objectContaining({p_recebimento_id:'rec',p_os_numero:'1234'}))
  expect(registrarAtividadeConferencia).not.toHaveBeenCalled()
 })
 it('recálculo usa uma RPC, sem leituras/escritas parciais HTTP',async()=>{
  const resultado={message:'Recálculo concluído',itens_atualizados:3,erros:0}
  rpc.mockResolvedValue({data:resultado,error:null});expect(await(await executarRecalc()).json()).toEqual(resultado)
  expect(rpc).toHaveBeenCalledWith('recalcular_recebimento_atomico',{p_recebimento:'rec'});expect(from).not.toHaveBeenCalled()
 })
 it('polling não cria atividade e usa reconciliação sob lock',async()=>{
  rpc.mockResolvedValue({data:true,error:null});expect(await(await executarPolling()).json()).toMatchObject({auto_paused:true})
  expect(rpc).toHaveBeenCalledWith('verificar_inatividade_recebimento_atomica',{p_recebimento:'rec'})
  expect(verificarInatividade).not.toHaveBeenCalled();expect(registrarAtividadeConferencia).not.toHaveBeenCalled()
 })
 it('item/reset passa campos normalizados e usa somente RPC INVOKER autenticada',async()=>{
  const resultado={id:'item',volumes_por_item:3,pausa_criada:null};rpc.mockResolvedValue({data:resultado,error:null})
  expect(await(await executarItem()).json()).toEqual(resultado)
  expect(rpc).toHaveBeenCalledWith('editar_recebimento_item_atomico',{p_recebimento:'rec',p_item:'item',p_campos:{volumes_por_item:3,corredor_final:'C'}})
  expect(from).not.toHaveBeenCalled();expect(createServiceClient).not.toHaveBeenCalled();expect(registrarAtividadeConferencia).not.toHaveBeenCalled()
 })
 for(const op of [executarBulk,executarOS,executarRecalc,executarPolling,executarItem]){
  it(`${op.name} não repete após transporte perdido`,async()=>{
   rpc.mockRejectedValueOnce(Error('secret'));const r=await op();expect(r.status).toBe(503);expect(rpc).toHaveBeenCalledTimes(1)
   expect(JSON.stringify(await r.json())).not.toContain('secret');expect(from).not.toHaveBeenCalled();expect(registrarAtividadeConferencia).not.toHaveBeenCalled()
  })
  it(`${op.name} nega Auth antes de qualquer RPC`,async()=>{
   vi.mocked(validateMaticUser).mockResolvedValue({authorized:false});expect((await op()).status).toBe(403);expect(rpc).not.toHaveBeenCalled()
  })
  it(`${op.name} resultado vazio não confirma sucesso`,async()=>{expect((await op()).status).toBe(503);expect(rpc).toHaveBeenCalledTimes(1)})
 }
 it('flag não funciona em produção ou fora DEV local bloqueado',()=>{
  expect(escritasAtomicasDevAtivas()).toBe(true);vi.stubEnv('NODE_ENV','production');expect(escritasAtomicasDevAtivas()).toBe(false)
  vi.stubEnv('NODE_ENV','development');vi.stubEnv('VERCEL','1');expect(escritasAtomicasDevAtivas()).toBe(false)
  vi.stubEnv('VERCEL','');vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','https://outro.invalid');expect(escritasAtomicasDevAtivas()).toBe(false)
 })
 it.each([{data:null,error:null},{data:null,error:{code:'42501'}},{data:null,error:{code:'PGRST116'}}])('item sem vínculo comprovado não toca volumes: %j',async resultado=>{
  vi.stubEnv('LEBEBE_RECEBIMENTO_ESCRITAS_ATOMICAS_DEV','false')
  const eq=vi.fn();const b={select:vi.fn(),eq,single:vi.fn()};b.select.mockReturnValue(b);eq.mockReturnValue(b)
  b.single.mockResolvedValueOnce({data:{status:'aberto'},error:null}).mockResolvedValueOnce(resultado)
  from.mockReturnValue(b)
  const r=await item(request({volumes_por_item:3}),params);expect([404,503]).toContain(r.status)
  expect(eq).toHaveBeenCalledWith('recebimento_id','rec');expect(createServiceClient).not.toHaveBeenCalled()
 })
})
