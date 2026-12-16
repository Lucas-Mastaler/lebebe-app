import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { exigirImportacaoNfeEmail, exigirImportacaoNfeAppsScript } from './permissoes-importacao-nfe'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { MATIC_ALLOWED_EMAILS } from '@/lib/auth/matic-emails'
import type { ModoMigracao } from '@/lib/auth/permissoes-app'

vi.mock('@/lib/auth/api-auth',()=>({requireAuthenticatedUser:vi.fn()}))
vi.mock('@/lib/supabase/service',()=>({createServiceClient:vi.fn()}))
const rpc=vi.fn()
const ator={ok:true,user:{id:'auth-sintetico'},email:MATIC_ALLOWED_EMAILS[0],allowedUser:{id:'operacional-sintetico',email:MATIC_ALLOWED_EMAILS[0],role:'user',ativo:true}}
function snapshot(recebimento:ModoMigracao='aplicacao',posVenda:ModoMigracao='aplicacao',capRecebimento=false,capPosVenda=false){return {
  versao:'a'.repeat(32),usuario:{ativo:true,superadmin:false},perfil:{ativo:true,chave:'gestao'},
  registradas:['recebimento.visualizar','recebimento.nfe_importar','pos_venda.visualizar','pos_venda.nfe_importar'],
  perfilConcessoes:{'recebimento.visualizar':true,'recebimento.nfe_importar':capRecebimento,'pos_venda.visualizar':true,'pos_venda.nfe_importar':capPosVenda},excecoes:{},
  modulos:{recebimento:{ativo:true,permitido:true,somenteSuperadmin:false,modo:recebimento},pos_venda:{ativo:true,permitido:true,somenteSuperadmin:false,modo:posVenda}},
}}
let dados:ReturnType<typeof snapshot>
beforeEach(()=>{
  vi.resetAllMocks();dados=snapshot()
  vi.stubEnv('NODE_ENV','development');vi.stubEnv('VERCEL','');vi.stubEnv('LEBEBE_ENV','development')
  vi.stubEnv('LEBEBE_EXPECTED_SUPABASE_REF','lwsahhiivxewvwlctppx');vi.stubEnv('LEBEBE_PERMISSOES_INTEGRACAO','true')
  vi.mocked(requireAuthenticatedUser).mockResolvedValue(ator as never)
  vi.mocked(createServiceClient).mockReturnValue({rpc} as never)
  rpc.mockImplementation(async()=>({data:dados,error:null}))
})
afterEach(()=>vi.unstubAllEnvs())
describe('NF-e compartilhada com resolvedor/carregador reais',()=>{
  it.each([[true,false],[false,true],[true,true],[false,false]])('ambas aplicação: OR (%s,%s) preserva entradas legítimas',async(a,b)=>{
    dados=snapshot('aplicacao','aplicacao',a,b)
    expect((await exigirImportacaoNfeEmail())?.status??200).toBe(a||b?200:403)
    expect(requireAuthenticatedUser).toHaveBeenCalledWith({requireAllowedUser:true,requireActive:true})
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('consultar_contexto_permissoes',{p_usuario:'operacional-sintetico'})
  })
  it.each<readonly[ModoMigracao,ModoMigracao]>([
    ['aplicacao','legado'],['legado','aplicacao'],['aplicacao','comparacao'],['comparacao','aplicacao'],['legado','legado'],
  ])('modos %s/%s mantêm legado sem simular enforcement parcial',async(a,b)=>{
    dados=snapshot(a,b,false,false)
    expect(await exigirImportacaoNfeEmail()).toBeNull()
    expect(rpc).toHaveBeenCalledTimes(1)
  })
  it('módulo ausente é configuração incompleta, nunca legado válido',async()=>{
    delete (dados.modulos as Partial<typeof dados.modulos>).pos_venda
    expect((await exigirImportacaoNfeEmail())?.status).toBe(503)
  })
  it('capacidade/dependência ausente não vira deny operacional ou fallback',async()=>{
    dados=snapshot('aplicacao','aplicacao',true,false)
    dados.registradas=dados.registradas.filter(c=>c!=='pos_venda.visualizar')
    expect((await exigirImportacaoNfeEmail())?.status).toBe(503)
  })
  it('falha de snapshot nega, mesmo com concessão na fixture',async()=>{
    dados=snapshot('aplicacao','aplicacao',true,true)
    rpc.mockResolvedValue({data:null,error:{code:'XX001'}})
    expect((await exigirImportacaoNfeEmail())?.status).toBe(503)
  })
  it('whitelist confiável é obrigatória antes de snapshot ou concessões',async()=>{
    vi.mocked(requireAuthenticatedUser).mockResolvedValue({...ator,email:'nao-matic@example.invalid'} as never)
    expect((await exigirImportacaoNfeEmail())?.status).toBe(403)
    expect((await exigirImportacaoNfeAppsScript())?.status).toBe(403)
    expect(rpc).not.toHaveBeenCalled()
  })
  it('negação Auth é preservada sem ler permissões',async()=>{
    const response=new Response(null,{status:401})
    vi.mocked(requireAuthenticatedUser).mockResolvedValue({ok:false,response} as never)
    expect(await exigirImportacaoNfeEmail()).toBe(response)
    expect(rpc).not.toHaveBeenCalled()
  })
  it('produção conserva legado sem Auth/RPC adicional',async()=>{
    vi.stubEnv('VERCEL','1')
    expect(await exigirImportacaoNfeEmail()).toBeNull();expect(await exigirImportacaoNfeAppsScript()).toBeNull()
    expect(requireAuthenticatedUser).not.toHaveBeenCalled();expect(rpc).not.toHaveBeenCalled()
  })
  it.each([exigirImportacaoNfeEmail,exigirImportacaoNfeAppsScript])('falha técnica de Auth responde503 sem snapshot',async exigir=>{
    vi.mocked(requireAuthenticatedUser).mockResolvedValue({ok:false,response:new Response(null,{status:500})} as never)
    expect((await exigir())?.status).toBe(503)
    expect(rpc).not.toHaveBeenCalled()
  })
  it('Apps Script exige somente a entrada Pós-venda e dependência',async()=>{
    dados=snapshot('aplicacao','aplicacao',true,false)
    expect((await exigirImportacaoNfeAppsScript())?.status).toBe(403)
    dados=snapshot('aplicacao','aplicacao',false,true)
    expect(await exigirImportacaoNfeAppsScript()).toBeNull()
  })
  it('Apps Script sem módulo/configuração responde503',async()=>{
    delete (dados.modulos as Partial<typeof dados.modulos>).pos_venda
    expect((await exigirImportacaoNfeAppsScript())?.status).toBe(503)
  })
})
