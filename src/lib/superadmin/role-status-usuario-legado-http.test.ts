import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import { requireSuperadminUsersAccess } from '@/lib/auth/superadmin-users-access'
import { exigirCapacidadeUsuarios } from '@/lib/superadmin/permissoes-usuarios'
import { createServiceClient } from '@/lib/supabase/service'
import { PATCH as role } from '@/app/api/superadmin/usuarios/[id]/role/route'
import { PATCH as status } from '@/app/api/superadmin/usuarios/[id]/status/route'

vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({ headers: vi.fn() }))
vi.mock('@/lib/auth/api-auth', () => ({ requireAuthenticatedUser: vi.fn() }))
vi.mock('@/lib/auth/superadmin-users-access', () => ({ requireSuperadminUsersAccess: vi.fn() }))
vi.mock('@/lib/superadmin/permissoes-usuarios', () => ({ exigirCapacidadeUsuarios: vi.fn() }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
const ator='00000000-0000-4000-8000-000000000001',alvo='00000000-0000-4000-8000-000000000003'
const auth = (limitado=false) => ({ ok:true,allowedUser:{id:ator,role:limitado?'user':'superadmin'},email:'ator@example.invalid',user:{id:'auth-id-nao-e-ator'},acessoLimitadoUsuarios:limitado })
const params={params:Promise.resolve({id:alvo})}
const req=(body:unknown) => new Request('http://localhost/api/usuario',{method:'PATCH',body:JSON.stringify(body),headers:{'Content-Type':'application/json'}})
const rpc=vi.fn(),from=vi.fn()
const fila:unknown[]=[]
const contextosHeaders:Record<string,string>[]=[{}, {'x-real-ip':'192.0.2.12'}]
const casos=[{tipo:'role',handler:role,body:{role:'superadmin'},rpc:'alterar_role_usuario_legado',valor:{p_role:'superadmin'},sucesso:'Role alterada com sucesso'},
  {tipo:'status',handler:status,body:{ativo:false},rpc:'alterar_status_usuario_legado',valor:{p_ativo:false},sucesso:'Usuário bloqueado com sucesso'}] as const
beforeEach(() => {
  vi.resetAllMocks();fila.length=0
  vi.spyOn(console,'error').mockImplementation(() => {})
  vi.mocked(requireAuthenticatedUser).mockResolvedValue(auth() as never)
  vi.mocked(requireSuperadminUsersAccess).mockResolvedValue(auth() as never)
  vi.mocked(exigirCapacidadeUsuarios).mockResolvedValue(null)
  vi.mocked(headers).mockResolvedValue(new Headers({'x-forwarded-for':'192.0.2.10, 192.0.2.11','x-real-ip':'192.0.2.12','user-agent':'fixture-UA'}) as never)
  from.mockImplementation((tabela:string) => {
    expect(tabela).toBe('usuarios_permitidos')
    const q={select:vi.fn(),eq:vi.fn(),single:vi.fn(),then:(resolve:(r:unknown)=>unknown,reject:(e:unknown)=>unknown)=>Promise.resolve(fila.shift()??{data:{id:alvo,email:'alvo@example.invalid',role:'user',ativo:true},error:null}).then(resolve,reject)}
    q.select.mockReturnValue(q);q.eq.mockReturnValue(q);q.single.mockReturnValue(q)
    return q
  })
  rpc.mockResolvedValue({data:{ok:true},error:null})
  vi.mocked(createServiceClient).mockReturnValue({from,rpc} as never)
})
afterEach(() => {vi.restoreAllMocks()})

describe('CON-001 role/status: handlers e helper reais, transportes declaradamente mockados', () => {
  for(const c of casos){
    it(`${c.tipo}: preserva sucesso, usa apenas RPC e ignora ator/contexto/metadata forjados no body`,async()=>{
      const response=await c.handler(req({...c.body,p_ator:'forjado',email:'forjado@example.invalid',ip:'forjado',metadata:{forjado:true}}),params)
      expect(response.status).toBe(200);expect(await response.json()).toEqual({ok:true,message:c.sucesso})
      expect(rpc).toHaveBeenCalledExactlyOnceWith(c.rpc,{p_ator:ator,p_email_ator:'ator@example.invalid',p_usuario:alvo,p_ip:'192.0.2.10',p_user_agent:'fixture-UA',...c.valor})
      expect(from).toHaveBeenCalledExactlyOnceWith('usuarios_permitidos')
    })
    it.each([401,403,500])(`${c.tipo}: guard %i bloqueia antes de headers/banco/RPC`,async codigo=>{
      const negado={ok:false as const,response:NextResponse.json({ok:false},{status:codigo})}
      vi.mocked(requireAuthenticatedUser).mockResolvedValue(negado as never);vi.mocked(requireSuperadminUsersAccess).mockResolvedValue(negado)
      expect((await c.handler(req(c.body),params)).status).toBe(codigo)
      expect(createServiceClient).not.toHaveBeenCalled();expect(headers).not.toHaveBeenCalled();expect(exigirCapacidadeUsuarios).not.toHaveBeenCalled()
    })
    it.each([null,[],{},c.tipo==='role'?{role:'admin'}:{ativo:'false'}])(`${c.tipo}: payload inválido %j mantém 400`,async body=>{
      expect((await c.handler(req(body),params)).status).toBe(400)
      expect(createServiceClient).not.toHaveBeenCalled();expect(rpc).not.toHaveBeenCalled()
    })
    it(`${c.tipo}: ID vazio/JSON inválido mantêm erro antes de preflight`,async()=>{
      expect((await c.handler(req(c.body),{params:Promise.resolve({id:' '})})).status).toBe(400)
      expect((await c.handler(new Request('http://localhost',{method:'PATCH',body:'{'}),params)).status).toBe(400)
      expect(createServiceClient).not.toHaveBeenCalled()
    })
    it(`${c.tipo}: alvo ausente ou erro de leitura preserva 404 sem transação`,async()=>{
      fila.push({data:null,error:{code:'PGRST116'}})
      const response=await c.handler(req(c.body),params)
      expect(response.status).toBe(404);expect(await response.json()).toEqual({ok:false,message:'Usuário não encontrado'})
      expect(rpc).not.toHaveBeenCalled()
    })
    it.each([
      ['usuario_administracao_acesso_negado','42501',403,'Acesso negado'],
      ['usuario_administracao_nao_encontrado','P0002',404,'Usuário não encontrado'],
      ['usuario_administracao_ultimo_superadmin','P0001',409,'Não é possível remover o último superadmin ativo'],
      ['Não é permitido desativar os superadmins iniciais','P0001',500,'Erro ao processar requisição'],
      ['Não é permitido desativar ou alterar o último superadmin ativo','P0001',500,'Erro ao processar requisição'],
      ['auditoria indisponivel com dado que não deve ser logado','P0098',500,'Erro ao processar requisição'],
      ['usuario_administracao_auditoria_invalida','22023',500,'Erro ao processar requisição'],
    ] as const)(`${c.tipo}: erro RPC %s conserva mapeamento %i`,async(message,code,codigo,mensagem)=>{
      rpc.mockResolvedValue({data:null,error:{code,message}})
      const response=await c.handler(req(c.body),params)
      expect(response.status).toBe(codigo);expect(await response.json()).toEqual({ok:false,message:mensagem})
      expect(console.error).toHaveBeenCalledWith('[SUPERADMIN ROLE/STATUS TRANSACAO] Operação não confirmada:',{tipo:c.tipo,codigo:code})
      expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(message)
    })
    it.each([null,{},[],{ok:false}])(`${c.tipo}: retorno RPC inválido %j não declara sucesso`,async data=>{
      rpc.mockResolvedValue({data,error:null})
      expect((await c.handler(req(c.body),params)).status).toBe(500)
    })
    it(`${c.tipo}: falha de headers ou exceção de transporte resulta em 500 sem DML separado`,async()=>{
      vi.mocked(headers).mockRejectedValue(Error('headers fixture'))
      expect((await c.handler(req(c.body),params)).status).toBe(500);expect(rpc).not.toHaveBeenCalled()
      vi.mocked(headers).mockResolvedValue(new Headers() as never);rpc.mockRejectedValue(Error('transporte fixture'))
      expect((await c.handler(req(c.body),params)).status).toBe(500)
    })
    it(`${c.tipo}: preflight conserva contagem restritiva inclusive para alvo inativo`,async()=>{
      fila.push({data:{id:alvo,role:'superadmin',ativo:false},error:null},{data:[{id:ator}],error:null})
      const response=await c.handler(req(c.tipo==='role'?{role:'user'}:{ativo:false}),params)
      expect(response.status).toBe(409);expect(rpc).not.toHaveBeenCalled()
    })
    it(`${c.tipo}: falha técnica da contagem conserva 500 antes da transação`,async()=>{
      fila.push({data:{id:alvo,role:'superadmin',ativo:true},error:null},{data:null,error:{code:'XX000'}})
      expect((await c.handler(req(c.tipo==='role'?{role:'user'}:{ativo:false}),params)).status).toBe(500)
      expect(rpc).not.toHaveBeenCalled()
    })
    it.each(contextosHeaders)(`${c.tipo}: fallback de contexto SSR %j`,async h=>{
      vi.mocked(headers).mockResolvedValue(new Headers(h) as never)
      expect((await c.handler(req(c.body),params)).status).toBe(200)
      expect(rpc.mock.calls[0][1]).toMatchObject({p_ip:'x-real-ip' in h?'192.0.2.12':'unknown',p_user_agent:'unknown'})
    })
  }
  it('role mantém guard superadmin e não passa pelo gate funcional de status',async()=>{
    await role(req({role:'superadmin'}),params)
    expect(requireAuthenticatedUser).toHaveBeenCalledWith({requireAllowedUser:true,requireActive:true,requiredRole:'superadmin'})
    expect(exigirCapacidadeUsuarios).not.toHaveBeenCalled()
  })
  it.each([403,503])('status: gate funcional %i permanece antes de leitura/headers/RPC',async codigo=>{
    vi.mocked(exigirCapacidadeUsuarios).mockResolvedValue(NextResponse.json({ok:false,message:'fixture negada'},{status:codigo}))
    expect((await status(req({ativo:false}),params)).status).toBe(codigo)
    expect(createServiceClient).not.toHaveBeenCalled();expect(headers).not.toHaveBeenCalled()
  })
  it.each(['proprio','superadmin'])('status: delegado não altera %s',async caso=>{
    vi.mocked(requireSuperadminUsersAccess).mockResolvedValue(auth(true) as never)
    fila.push({data:{id:caso==='proprio'?ator:alvo,role:caso==='superadmin'?'superadmin':'user'},error:null})
    expect((await status(req({ativo:false}),params)).status).toBe(403);expect(rpc).not.toHaveBeenCalled()
  })
  it('status: delegado conserva alteração de usuário comum e desbloqueio conserva mensagem',async()=>{
    vi.mocked(requireSuperadminUsersAccess).mockResolvedValue(auth(true) as never)
    const response=await status(req({ativo:true}),params)
    expect(response.status).toBe(200);expect(await response.json()).toEqual({ok:true,message:'Usuário desbloqueado com sucesso'})
    expect(exigirCapacidadeUsuarios).toHaveBeenCalledWith(expect.objectContaining({acessoLimitadoUsuarios:true}),'usuarios.status_alterar')
  })
})
