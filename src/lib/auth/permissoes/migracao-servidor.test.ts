import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { criarMigracaoServidor, exigirCapacidade, gatesConsulta, integracaoDevHabilitada, projetarCapacidades } from './migracao-servidor'
import { carregarContextoServidor } from './servidor'
import type { RequireAuthenticatedUserSuccess } from '../api-auth'

vi.mock('./servidor',()=>({carregarContextoServidor:vi.fn()}))
const auth={ok:true,user:{id:'auth-sintetico'},email:'permissoes-1234@example.invalid',allowedUser:{id:'usuario-sintetico',ativo:true,role:'user'}} as RequireAuthenticatedUserSuccess
let mode:string
const snapshot=()=>({autenticado:true,leitura:'ok' as const,usuario:{ativo:true,superadmin:false},perfil:{ativo:true,chave:'teste_permissoes_1234'},registradas:['dashboard.visualizar'],perfilConcessoes:{'dashboard.visualizar':true},excecoes:{},modulos:{dashboard:{ativo:true,permitido:true,somenteSuperadmin:false,modo:mode as 'legado'|'comparacao'|'aplicacao'}},versao:'a'.repeat(32)})
beforeEach(()=>{
  vi.clearAllMocks(); mode='aplicacao'
  for(const [k,v] of Object.entries({NODE_ENV:'development',LEBEBE_ENV:'development',LEBEBE_EXPECTED_SUPABASE_REF:'lwsahhiivxewvwlctppx',LEBEBE_PERMISSOES_INTEGRACAO:'true',LEBEBE_PERMISSOES_ESCOPO:'sintetico',VERCEL:''}))vi.stubEnv(k,v)
  vi.mocked(carregarContextoServidor).mockImplementation(async()=>snapshot())
})
afterEach(()=>vi.unstubAllEnvs())
describe('F4: adapter único, isolado e compatível',()=>{
  it.each(['production','test'])('não ativa integração em %s nem consulta fundação',async env=>{
    vi.stubEnv('NODE_ENV',env)
    expect(integracaoDevHabilitada()).toBe(false)
    expect(await exigirCapacidade(auth,'dashboard.visualizar')).toBeNull()
    expect(carregarContextoServidor).not.toHaveBeenCalled()
  })
  it('legado e comparação mantêm autorização legada mesmo sem grant novo',async()=>{
    vi.mocked(carregarContextoServidor).mockResolvedValue({...snapshot(),perfilConcessoes:{}})
    for(const modo of ['legado','comparacao']){mode=modo;vi.mocked(carregarContextoServidor).mockResolvedValue({...snapshot(),perfilConcessoes:{}});expect(await exigirCapacidade(auth,'dashboard.visualizar')).toBeNull()}
  })
  it('aplicação nega capacidade ausente e override negativo',async()=>{
    for(const novo of [{...snapshot(),perfilConcessoes:{}},{...snapshot(),excecoes:{'dashboard.visualizar':false}}]){
      vi.mocked(carregarContextoServidor).mockResolvedValue(novo)
      expect((await exigirCapacidade(auth,'dashboard.visualizar'))?.status).toBe(403)
    }
  })
  it('aplicação conserva grant e gates de objeto/horário',async()=>{
    expect(await exigirCapacidade(auth,'dashboard.visualizar')).toBeNull()
    expect((await exigirCapacidade(auth,'dashboard.visualizar',{...gatesConsulta(),horario:{aplica:true,permitido:false}}))?.status).toBe(403)
  })
  it('outra identidade não recebe modo sintético',async()=>{
    mode='legado';vi.mocked(carregarContextoServidor).mockResolvedValue({...snapshot(),perfilConcessoes:{}})
    const outra={...auth,user:{...auth.user,id:'outro'}}
    expect(await exigirCapacidade(outra,'dashboard.visualizar')).toBeNull()
    expect(carregarContextoServidor).toHaveBeenCalledExactlyOnceWith(outra)
  })
  it('falha de leitura é erro técnico e não fallback de allow',async()=>{
    vi.mocked(carregarContextoServidor).mockRejectedValue(Error('não_expor'))
    const res=await exigirCapacidade(auth,'dashboard.visualizar');expect(res?.status).toBe(503)
    expect(await res?.text()).not.toContain('não_expor')
  })
  it('contexto usa uma leitura para várias decisões na requisição',async()=>{
    const adapter=criarMigracaoServidor(auth)
    await adapter.obterContexto()
    await Promise.all([adapter.consultar('dashboard.visualizar',gatesConsulta()),adapter.consultar('dashboard.visualizar',gatesConsulta())])
    expect(carregarContextoServidor).toHaveBeenCalledExactlyOnceWith(auth)
  })
  it('capacidade compartilhada exige a entrada real do catálogo',async()=>{
    const adapter=criarMigracaoServidor(auth)
    expect((await adapter.exigir('pedidos_personalizados.anexos_gerenciar'))?.status).toBe(503)
    expect(carregarContextoServidor).not.toHaveBeenCalled()
    expect(await adapter.exigir('pedidos_personalizados.anexos_gerenciar',gatesConsulta(),{
      modulo:'pedidos_personalizados_novo',rota:'/pedidos-personalizados/novo',
    })).toBeNull()
    expect(carregarContextoServidor).toHaveBeenCalledExactlyOnceWith(auth)
  })
  it('entrada explícita inválida é recusada antes da leitura',async()=>{
    const res=await exigirCapacidade(auth,'dashboard.visualizar',gatesConsulta(),{modulo:'dashboard',rota:'/outra'})
    expect(res?.status).toBe(503)
    expect(carregarContextoServidor).not.toHaveBeenCalled()
  })
  it('entradas duplicadas com o mesmo módulo e rota usam o mesmo núcleo',async()=>{
    expect(await exigirCapacidade(auth,'procurar_datas_performance.visualizar')).toBeNull()
    expect(carregarContextoServidor).toHaveBeenCalledExactlyOnceWith(auth)
  })
  it('menu omite página negada; consulta pendente não revoga capacidade legada',async()=>{
    vi.mocked(carregarContextoServidor).mockResolvedValue({...snapshot(),perfilConcessoes:{}})
    expect(await projetarCapacidades(auth,['inicio','dashboard','chamados_finalizados'])).toEqual({chavesPermitidas:['inicio','chamados_finalizados'],capacidades:{'dashboard.visualizar':false},capacidadesPorEntrada:{'dashboard:/dashboard':{'dashboard.visualizar':false}}})
  })
  it.each([
    ['pos_venda','pos_venda.visualizar'],
    ['pos_venda_atendimento_automatico','pos_venda_atendimento_automatico.visualizar'],
    ['superadmin_usuarios','superadmin_usuarios.visualizar'],
  ] as const)('consulta negada remove somente módulo %s',async(modulo,chave)=>{
    vi.mocked(carregarContextoServidor).mockResolvedValue({...snapshot(),registradas:[chave],perfilConcessoes:{},modulos:{[modulo]:{ativo:true,permitido:true,somenteSuperadmin:false,modo:'aplicacao'}}})
    const dto=await projetarCapacidades(auth,['inicio',modulo])
    expect(dto.chavesPermitidas).toEqual(['inicio']);expect(dto.capacidades?.[chave]).toBe(false)
  })
  it('negar importação não oculta a entrada Pós-venda autorizada',async()=>{
    vi.mocked(carregarContextoServidor).mockResolvedValue({...snapshot(),registradas:['pos_venda.visualizar','pos_venda.nfe_importar'],perfilConcessoes:{'pos_venda.visualizar':true},modulos:{pos_venda:{ativo:true,permitido:true,somenteSuperadmin:false,modo:'aplicacao'}}})
    const dto=await projetarCapacidades(auth,['pos_venda'])
    expect(dto.chavesPermitidas).toEqual(['pos_venda'])
    expect(dto.capacidadesPorEntrada?.['pos_venda:/pos-venda/importar-nfe']['pos_venda.nfe_importar']).toBe(false)
    expect(dto.capacidadesPorEntrada?.['pos_venda:/pos-venda/importar-nfe-matic']['pos_venda.nfe_importar']).toBe(false)
  })
})
