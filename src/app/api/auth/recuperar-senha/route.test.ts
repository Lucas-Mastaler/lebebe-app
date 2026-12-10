import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
  vi.stubEnv('LEBEBE_APP_URL','https://reset-canonical-fixture.invalid')
  vi.stubEnv('NEXT_PUBLIC_APP_URL','https://public-fixture.invalid')
  vi.stubEnv('NODE_ENV','production');vi.stubEnv('VERCEL_ENV',undefined);vi.stubEnv('VERCEL',undefined)
  vi.spyOn(console,'error').mockImplementation(()=>{})
  const query={select:vi.fn(),eq,maybeSingle};query.select.mockReturnValue(query);eq.mockReturnValue(query);from.mockReturnValue(query)
  vi.mocked(createServiceClient).mockReturnValue({from,auth:{admin:{generateLink}}} as never)
  maybeSingle.mockResolvedValue({data:{email:'fixture@example.invalid',ativo:true},error:null})
  generateLink.mockResolvedValue({data:{properties:{action_link:'https://auth.invalid/sintetico'}},error:null})
  vi.mocked(checkRateLimit).mockResolvedValue({success:true,limit:60,remaining:59,reset:0})
  vi.mocked(enviarEmail).mockResolvedValue({} as never)
})
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllEnvs()})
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

describe('A3: origem canônica de recuperação, transporte Auth/email só mockado',()=>{
  const mensagem={ok:true,message:'Se o email estiver cadastrado, você receberá um link para redefinir sua senha.'}
  it.each(['https://reset-canonical-fixture.invalid','https://reset-canonical-fixture.invalid/'])('origem servidor %s gera redirect exato e ignora Origin/Host',async origem=>{
    vi.stubEnv('LEBEBE_APP_URL',origem)
    const req=new NextRequest('https://host-nao-confiavel.invalid/api/auth/recuperar-senha',{
      method:'POST',headers:{origin:'https://origin-nao-confiavel.invalid',host:'host-nao-confiavel.invalid','x-forwarded-host':'forwarded-nao-confiavel.invalid','Content-Type':'application/json'},body:JSON.stringify({email:'FIXTURE@example.invalid'}),
    })
    const res=await POST(req)
    expect(res.status).toBe(200);expect(await res.json()).toEqual(mensagem)
    expect(generateLink).toHaveBeenCalledExactlyOnceWith({type:'recovery',email:'fixture@example.invalid',options:{redirectTo:'https://reset-canonical-fixture.invalid/resetar-senha'}})
    expect(JSON.stringify(vi.mocked(registrarAuditoria).mock.calls)).not.toContain('nao-confiavel')
  })
  it.each([
    undefined,'','not-a-url','http://reset-canonical-fixture.invalid','http://localhost:3000',
    'https://user:password@reset-canonical-fixture.invalid','https://@reset-canonical-fixture.invalid',
    'https://reset-canonical-fixture.invalid?token=sensitive-fixture','https://reset-canonical-fixture.invalid?',
    'https://reset-canonical-fixture.invalid#sensitive-fixture','https://reset-canonical-fixture.invalid#',
    'https://reset-canonical-fixture.invalid/prefixo','https://reset-canonical-fixture.invalid/prefixo/..',
    'https://reset-canonical-fixture.invalid\\prefixo','https://reset-canonical-fixture.invalid//',
    ' https://reset-canonical-fixture.invalid','https://reset-canonical-fixture.invalid\n',
    '//reset-canonical-fixture.invalid','javascript:alert(1)',
  ])('configuração servidor inválida/ausente %j não gera link/email nem expõe dados',async origem=>{
    vi.stubEnv('LEBEBE_APP_URL',origem)
    const res=await POST(request())
    expect(res.status).toBe(200);expect(await res.json()).toEqual(mensagem)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(from).toHaveBeenCalledTimes(1);expect(checkRateLimit).toHaveBeenCalledTimes(1)
    expect(generateLink).not.toHaveBeenCalled();expect(enviarEmail).not.toHaveBeenCalled()
    expect(registrarAuditoria).toHaveBeenCalledExactlyOnceWith('RESET_EMAIL_FAILED','fixture@example.invalid',{etapa:'config'})
    expect(console.error).toHaveBeenCalledExactlyOnceWith('[RESET] Origem de recuperação não configurada',{etapa:'config'})
    const logs=JSON.stringify(vi.mocked(console.error).mock.calls)
    for(const privado of ['fixture@example.invalid','sensitive-fixture','password','http://','https://'])expect(logs).not.toContain(privado)
  })
  it.each([null,{ativo:false}])('configuração inválida com inelegível %j preserva ausência de auditoria/envio',async data=>{
    vi.stubEnv('LEBEBE_APP_URL',undefined);maybeSingle.mockResolvedValue({data,error:null})
    const res=await POST(request());expect(res.status).toBe(200);expect(await res.json()).toEqual(mensagem)
    expect(registrarAuditoria).not.toHaveBeenCalled();expect(console.error).not.toHaveBeenCalled()
    expect(generateLink).not.toHaveBeenCalled();expect(enviarEmail).not.toHaveBeenCalled()
  })
  it('valor servidor inválido não cai no NEXT_PUBLIC válido, inclusive DEV local',async()=>{
    vi.stubEnv('NODE_ENV','development');vi.stubEnv('LEBEBE_APP_URL','invalid');vi.stubEnv('NEXT_PUBLIC_APP_URL','http://localhost:3107')
    expect((await POST(request())).status).toBe(200)
    expect(generateLink).not.toHaveBeenCalled();expect(registrarAuditoria).toHaveBeenCalledWith('RESET_EMAIL_FAILED','fixture@example.invalid',{etapa:'config'})
  })
  it.each(['http://localhost:3107','http://127.0.0.1:3107','http://[::1]:3107'])('fallback DEV local usa loopback explicitamente configurado %s',async origem=>{
    vi.stubEnv('NODE_ENV','development');vi.stubEnv('LEBEBE_APP_URL',undefined);vi.stubEnv('NEXT_PUBLIC_APP_URL',origem)
    expect((await POST(request())).status).toBe(200)
    expect(generateLink).toHaveBeenCalledWith(expect.objectContaining({options:{redirectTo:origem+'/resetar-senha'}}))
    expect(enviarEmail).toHaveBeenCalledTimes(1)
  })
  it('DEV local permite LEBEBE_APP_URL loopback explícito e mantém prioridade sobre NEXT_PUBLIC',async()=>{
    vi.stubEnv('NODE_ENV','development');vi.stubEnv('LEBEBE_APP_URL','http://localhost:3108/');vi.stubEnv('NEXT_PUBLIC_APP_URL','http://localhost:3107')
    await POST(request())
    expect(generateLink).toHaveBeenCalledWith(expect.objectContaining({options:{redirectTo:'http://localhost:3108/resetar-senha'}}))
  })
  it.each([
    {node:'production',vercelEnv:undefined,vercel:undefined,url:'https://public-fixture.invalid'},
    {node:'production',vercelEnv:'preview',vercel:'1',url:'https://public-fixture.invalid'},
    {node:'development',vercelEnv:'preview',vercel:'1',url:'http://localhost:3107'},
    {node:'development',vercelEnv:undefined,vercel:'1',url:'http://localhost:3107'},
    {node:'development',vercelEnv:undefined,vercel:undefined,url:undefined},
    {node:'development',vercelEnv:undefined,vercel:undefined,url:'http://nao-loopback.invalid'},
  ])('fallback não autorizado ou implícito não envia: %j',async c=>{
    vi.stubEnv('NODE_ENV',c.node);vi.stubEnv('VERCEL_ENV',c.vercelEnv);vi.stubEnv('VERCEL',c.vercel)
    vi.stubEnv('LEBEBE_APP_URL',undefined);vi.stubEnv('NEXT_PUBLIC_APP_URL',c.url)
    expect((await POST(request())).status).toBe(200);expect(generateLink).not.toHaveBeenCalled();expect(enviarEmail).not.toHaveBeenCalled()
  })
  it('Preview também exige HTTPS na configuração servidor',async()=>{
    vi.stubEnv('NODE_ENV','production');vi.stubEnv('VERCEL_ENV','preview');vi.stubEnv('VERCEL','1');vi.stubEnv('LEBEBE_APP_URL','http://localhost:3107')
    await POST(request());expect(generateLink).not.toHaveBeenCalled()
  })
  it('rate limit permanece antes da elegibilidade e da configuração',async()=>{
    vi.stubEnv('LEBEBE_APP_URL',undefined)
    vi.mocked(checkRateLimit).mockResolvedValue({success:false,limit:60,remaining:0,reset:0})
    expect((await POST(request())).status).toBe(429)
    expect(from).not.toHaveBeenCalled();expect(generateLink).not.toHaveBeenCalled();expect(registrarAuditoria).not.toHaveBeenCalled()
  })
})
