import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { criarVerificadorPermissoesRecebimento } from './permissoes-servidor'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { MATIC_ALLOWED_EMAILS } from '@/lib/auth/matic-emails'

vi.mock('@/lib/auth/api-auth',()=>({requireAuthenticatedUser:vi.fn()}))
vi.mock('@/lib/supabase/service',()=>({createServiceClient:vi.fn()}))
const rpc=vi.fn()
const ator={ok:true,user:{id:'auth-sintetico'},email:MATIC_ALLOWED_EMAILS[0],allowedUser:{id:'operacional-sintetico',email:MATIC_ALLOWED_EMAILS[0],role:'user',ativo:true}} as const
function snapshot(permitido:boolean){return {
  versao:'a'.repeat(32),usuario:{ativo:true,superadmin:false},perfil:{ativo:true,chave:'gestao'},
  registradas:['recebimento.visualizar','recebimento.finalizar'],
  perfilConcessoes:{'recebimento.visualizar':true,'recebimento.finalizar':permitido},excecoes:{},
  modulos:{recebimento:{ativo:true,permitido:true,somenteSuperadmin:false,modo:'aplicacao'}},
}}
beforeEach(()=>{
  vi.resetAllMocks()
  vi.stubEnv('NODE_ENV','development');vi.stubEnv('VERCEL','')
  vi.stubEnv('LEBEBE_ENV','development');vi.stubEnv('LEBEBE_EXPECTED_SUPABASE_REF','lwsahhiivxewvwlctppx');vi.stubEnv('LEBEBE_PERMISSOES_INTEGRACAO','true')
  // Reproduz o contrato real de api-auth: sessão simples não inclui allowedUser.
  vi.mocked(requireAuthenticatedUser).mockImplementation(async options=>
    (options?.requireAllowedUser&&options.requireActive?ator:{...ator,allowedUser:null}) as never)
  vi.mocked(createServiceClient).mockReturnValue({rpc} as never)
  rpc.mockResolvedValue({data:snapshot(false),error:null})
})
afterEach(()=>vi.unstubAllEnvs())
describe('Recebimento com resolvedor e carregador reais',()=>{
  it('cadastro operacional chega ao RPC e aplica negação funcional',async()=>{
    const resposta=await criarVerificadorPermissoesRecebimento()('recebimento.finalizar','/recebimento/[id]')
    expect(resposta?.status).toBe(403)
    expect(rpc).toHaveBeenCalledWith('consultar_contexto_permissoes',{p_usuario:'operacional-sintetico'})
  })
  it('concessão confirmada permite e compartilha um snapshot por requisição',async()=>{
    rpc.mockResolvedValue({data:snapshot(true),error:null})
    const verificar=criarVerificadorPermissoesRecebimento()
    expect(await verificar('recebimento.visualizar','/recebimento')).toBeNull()
    expect(await verificar('recebimento.finalizar','/recebimento/[id]')).toBeNull()
    expect(requireAuthenticatedUser).toHaveBeenCalledTimes(1);expect(rpc).toHaveBeenCalledTimes(1)
  })
  it('falha do snapshot nega com503, sem fallback legado',async()=>{
    rpc.mockResolvedValue({data:null,error:{code:'XX001'}})
    expect((await criarVerificadorPermissoesRecebimento()('recebimento.finalizar','/recebimento/[id]'))?.status).toBe(503)
  })
  it('produção mantém legado sem Auth/RPC adicional',async()=>{
    vi.stubEnv('VERCEL','1')
    expect(await criarVerificadorPermissoesRecebimento()('recebimento.finalizar','/recebimento/[id]')).toBeNull()
    expect(requireAuthenticatedUser).not.toHaveBeenCalled();expect(rpc).not.toHaveBeenCalled()
  })
  it('cadastro ou capacidade não substitui whitelist da identidade confiável',async()=>{
    vi.mocked(requireAuthenticatedUser).mockResolvedValue({...ator,email:'fora-whitelist@example.invalid'} as never)
    rpc.mockResolvedValue({data:snapshot(true),error:null})
    expect((await criarVerificadorPermissoesRecebimento()('recebimento.finalizar','/recebimento/[id]'))?.status).toBe(403)
  })
})
