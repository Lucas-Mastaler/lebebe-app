import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST } from './route'
import { createServiceClient } from '@/lib/supabase/service'
import { enviarEmail } from '@/lib/email/resend'
import { checkRateLimit } from '@/lib/ratelimit'
import { registrarAuditoria } from '@/lib/auth/auditoria-servidor'
vi.mock('@/lib/supabase/service',()=>({createServiceClient:vi.fn()}))
vi.mock('@/lib/supabase/server',()=>({createClient:vi.fn(()=>{throw Error('cliente_anon_proibido')})}))
vi.mock('@/lib/email/resend',()=>({enviarEmail:vi.fn(),gerarHtmlResetSenha:vi.fn(()=>'<html>sintético</html>')}))
vi.mock('@/lib/ratelimit',()=>({checkRateLimit:vi.fn()}))
vi.mock('@/lib/auth/auditoria-servidor',()=>({registrarAuditoria:vi.fn()}))
const maybeSingle=vi.fn(),generateLink=vi.fn(),eq=vi.fn(),from=vi.fn()
const request=(email:unknown='FIXTURE@example.invalid')=>new NextRequest('http://localhost/api/auth/recuperar-senha',{method:'POST',headers:{origin:'https://nao-confiavel.invalid','Content-Type':'application/json'},body:JSON.stringify({email})})
beforeEach(()=>{
  vi.clearAllMocks()
  const query={select:vi.fn(),eq,maybeSingle};query.select.mockReturnValue(query);eq.mockReturnValue(query);from.mockReturnValue(query)
  vi.mocked(createServiceClient).mockReturnValue({from,auth:{admin:{generateLink}}} as never)
  maybeSingle.mockResolvedValue({data:{email:'fixture@example.invalid',ativo:true},error:null})
  generateLink.mockResolvedValue({data:{properties:{action_link:'https://auth.invalid/sintetico'}},error:null})
  vi.mocked(checkRateLimit).mockResolvedValue({success:true,limit:60,remaining:59,reset:0})
  vi.mocked(enviarEmail).mockResolvedValue({} as never)
})
describe('CON-009: recuperação anônima sem abrir SELECT público',()=>{
  it('consulta elegibilidade no serviço e envia recuperação apenas para ativo',async()=>{
    const res=await POST(request());expect(res.status).toBe(200)
    expect(from).toHaveBeenCalledWith('usuarios_permitidos');expect(eq).toHaveBeenCalledWith('email','fixture@example.invalid')
    expect(generateLink).toHaveBeenCalledWith(expect.objectContaining({type:'recovery',email:'fixture@example.invalid'}))
    expect(enviarEmail).toHaveBeenCalledTimes(1)
    expect(registrarAuditoria).toHaveBeenCalledWith('RESET_SOLICITADO','fixture@example.invalid',{})
    expect(JSON.stringify(vi.mocked(registrarAuditoria).mock.calls)).not.toContain('nao-confiavel')
  })
  it.each([null,{ativo:false}])('ausente ou inativo não gera link nem email: %j',async data=>{
    const padrao=await (await POST(request())).json();vi.clearAllMocks()
    maybeSingle.mockResolvedValue({data,error:null})
    expect(await (await POST(request())).json()).toEqual(padrao)
    expect(generateLink).not.toHaveBeenCalled();expect(enviarEmail).not.toHaveBeenCalled()
  })
  it.each(['sql','link','envio'])('falha %s mantém resposta pública uniforme, sem segredo',async etapa=>{
    const padrao=await (await POST(request())).json()
    if(etapa==='sql')maybeSingle.mockResolvedValue({data:null,error:{code:'XX000',message:'nao_expor'}})
    if(etapa==='link')generateLink.mockResolvedValue({data:{},error:{message:'nao_expor'}})
    if(etapa==='envio')vi.mocked(enviarEmail).mockRejectedValue(Error('nao_expor'))
    const res=await POST(request());expect(res.status).toBe(200);expect(await res.json()).toEqual(padrao)
  })
  it('rate limit bloqueia antes da consulta e do envio',async()=>{
    vi.mocked(checkRateLimit).mockResolvedValue({success:false,limit:60,remaining:0,reset:0})
    expect((await POST(request())).status).toBe(429);expect(from).not.toHaveBeenCalled();expect(generateLink).not.toHaveBeenCalled()
  })
  it.each([null,12,'','sem-email'])('valida entrada %j sem banco',async valor=>{
    expect((await POST(request(valor))).status).toBe(400);expect(from).not.toHaveBeenCalled()
  })
})
