import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PUT, DELETE } from './route'
const mocks=vi.hoisted(()=>({auth:vi.fn(),capacidade:vi.fn(),banco:vi.fn(),operar:vi.fn()}))
vi.mock('@/lib/auth/superadmin-users-access',()=>({requireSuperadminUsersAccess:mocks.auth}))
vi.mock('@/lib/superadmin/permissoes-usuarios',()=>({exigirCapacidadeUsuarios:mocks.capacidade}))
vi.mock('@/lib/supabase/service',()=>({createServiceClient:mocks.banco}))
vi.mock('@/lib/superadmin/vinculo-perfil-legado',()=>({operarVinculoPerfilLegado:mocks.operar}))
beforeEach(()=>{vi.resetAllMocks();mocks.auth.mockResolvedValue({ok:true,allowedUser:{id:'ator-confirmado'}})})
describe('gate de atribuição/removação de perfil antes de dados',()=>{
  it.each([{method:'PUT',handler:PUT,status:403},{method:'DELETE',handler:DELETE,status:403},{method:'PUT',handler:PUT,status:503},{method:'DELETE',handler:DELETE,status:503}])('$method preserva negação$status sem banco/RPC',async({method,handler,status})=>{
    const response=new Response(null,{status});mocks.capacidade.mockResolvedValue(response)
    expect(await handler(new Request('http://localhost/api/superadmin/usuarios/alvo/perfil',{method,body:'payload inválido'}),{params:Promise.resolve({id:'alvo'})})).toBe(response)
    expect(mocks.capacidade).toHaveBeenCalledWith(expect.objectContaining({allowedUser:{id:'ator-confirmado'}}),'usuarios.perfil_atribuir')
    expect(mocks.banco).not.toHaveBeenCalled();expect(mocks.operar).not.toHaveBeenCalled()
  })
  it('guard legado negado não chega ao gate funcional',async()=>{
    const response=new Response(null,{status:401});mocks.auth.mockResolvedValue({ok:false,response})
    expect(await PUT(new Request('http://localhost/api/superadmin/usuarios/alvo/perfil',{method:'PUT'}),{params:Promise.resolve({id:'alvo'})})).toBe(response)
    expect(mocks.capacidade).not.toHaveBeenCalled();expect(mocks.banco).not.toHaveBeenCalled()
  })
})
