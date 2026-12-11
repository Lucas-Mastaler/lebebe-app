import { beforeEach, describe, expect, it, vi } from 'vitest'
import { normalizarSnapshot, criarAutorizadorServidor, salvarPermissoesFuncionais } from './servidor'
import { requireAuthenticatedUser } from '../api-auth'
import { createServiceClient } from '@/lib/supabase/service'
import type { GatesOperacionais } from './resolvedor'
vi.mock('../api-auth',()=>({requireAuthenticatedUser:vi.fn()}))
vi.mock('@/lib/supabase/service',()=>({createServiceClient:vi.fn()}))
const rpc=vi.fn()
const gates:GatesOperacionais={unidade:{aplica:false},autoria:{aplica:false},estado:{aplica:false},prazo:{aplica:false},horario:{aplica:false},whitelist:{aplica:false},adicional:{aplica:false}}
const snapshot=()=>({usuario:{ativo:true,superadmin:false},perfil:{chave:'gestao',ativo:true},registradas:['dashboard.visualizar'],perfilConcessoes:{'dashboard.visualizar':true},excecoes:{},modulos:{dashboard:{ativo:true,permitido:true,somenteSuperadmin:false,modo:'legado'}},versao:'a'.repeat(32)})
beforeEach(()=>{
  vi.clearAllMocks()
  vi.mocked(createServiceClient).mockReturnValue({rpc} as never)
  vi.mocked(requireAuthenticatedUser).mockResolvedValue({ok:true,allowedUser:{id:'id-operacional',ativo:true,role:'superadmin'}} as never)
})
describe('6. Adapters isolados de servidor',()=>{
  it.each([null,{}, {...snapshot(),excecoes:{'dashboard.visualizar':'true'}},{...snapshot(),modulos:{dashboard:{modo:'invalido'}}}])('snapshot inválido %j falha fechado', valor=>expect(()=>normalizarSnapshot(valor)).toThrow('snapshot_invalido'))
  it('projeta somente campos de autorização',()=>{
    const c=normalizarSnapshot({...snapshot(),token:'nao_expor',email:'fixture@example.invalid'})
    expect(c).not.toHaveProperty('token');expect(c).not.toHaveProperty('email')
  })
  it('omite campos extras aninhados dos módulos no DTO',()=>{
    const c=normalizarSnapshot({...snapshot(),modulos:{dashboard:{...snapshot().modulos.dashboard,email:'nao_expor'}}})
    expect(JSON.stringify(c)).not.toContain('nao_expor')
  })
  it('consulta uma vez com ID operacional do Auth confirmado',async()=>{
    rpc.mockResolvedValue({data:snapshot(),error:null});const a=criarAutorizadorServidor()
    const p={chave:'dashboard.visualizar',modulo:'dashboard' as const,rota:'/dashboard',gates}
    expect((await a.consultar(p)).permitido).toBe(true);await a.consultar(p)
    expect(requireAuthenticatedUser).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('consultar_contexto_permissoes',{p_usuario:'id-operacional'})
  })
  it('erro do banco não cai na permissão do perfil',async()=>{
    rpc.mockResolvedValue({data:snapshot(),error:{code:'XX000'}})
    const r=await criarAutorizadorServidor().consultar({chave:'dashboard.visualizar',modulo:'dashboard',rota:'/dashboard',gates})
    expect(r).toEqual({permitido:false,motivo:'falha_leitura',status:503})
  })
  it('sem sessão não consulta o banco de capacidades',async()=>{
    vi.mocked(requireAuthenticatedUser).mockResolvedValue({ok:false,response:{status:401}} as never)
    expect((await criarAutorizadorServidor().consultar({chave:'dashboard.visualizar',modulo:'dashboard',rota:'/dashboard',gates})).status).toBe(401)
    expect(rpc).not.toHaveBeenCalled()
  })
  it.each([403,500])('falha de autenticação %s preserva negação ou falha técnica',async status=>{
    vi.mocked(requireAuthenticatedUser).mockResolvedValue({ok:false,response:{status}} as never)
    expect((await criarAutorizadorServidor().consultar({chave:'dashboard.visualizar',modulo:'dashboard',rota:'/dashboard',gates})).status).toBe(status===500?503:403)
    expect(rpc).not.toHaveBeenCalled()
  })
  it.each([['40001',409],['42501',403],['22023',422],['XX000',503]])('mapeia erro administrativo %s para %s sem expor detalhes',async(code,status)=>{
    rpc.mockResolvedValue({data:null,error:{code,message:'detalhe_nao_expor'}})
    const r=await salvarPermissoesFuncionais({tipo:'perfil',alvoId:'alvo',versaoEsperada:0,concessoes:{}})
    expect(r).toMatchObject({ok:false,status});expect(JSON.stringify(r)).not.toContain('detalhe_nao_expor')
  })
  it('grava apenas com o ator obtido na autenticação e recebe versão do banco',async()=>{
    rpc.mockResolvedValue({data:1,error:null})
    expect(await salvarPermissoesFuncionais({tipo:'perfil',alvoId:'alvo',versaoEsperada:0,concessoes:{}})).toEqual({ok:true,versao:1})
    expect(rpc).toHaveBeenCalledWith('alterar_permissoes_funcionais',expect.objectContaining({p_ator:'id-operacional',p_versao_esperada:0}))
  })
  it('nenhuma escrita é tentada sem superadmin',async()=>{
    vi.mocked(requireAuthenticatedUser).mockResolvedValue({ok:false,response:{status:403}} as never)
    expect(await salvarPermissoesFuncionais({tipo:'perfil',alvoId:'alvo',versaoEsperada:0,concessoes:{}})).toMatchObject({ok:false,status:403})
    expect(rpc).not.toHaveBeenCalled()
  })
})
