import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from './route'
import { requireModuleAccess } from '@/lib/auth/module-access'
import { criarMigracaoServidor } from '@/lib/auth/permissoes/migracao-servidor'
import { createServiceClient } from '@/lib/supabase/service'
import { listarServicosDigisac } from '@/lib/digisac/estatisticas'
import { buscarConexoesHabilitadas } from '@/lib/digisac/finalizacoesAutomaticas'
vi.mock('@/lib/auth/module-access',()=>({requireModuleAccess:vi.fn()}))
vi.mock('@/lib/auth/permissoes/migracao-servidor',()=>({exigirCapacidade:vi.fn(),criarMigracaoServidor:vi.fn(),gatesConsulta:vi.fn(()=>({}))}))
vi.mock('@/lib/supabase/service',()=>({createServiceClient:vi.fn()}))
vi.mock('@/lib/digisac/estatisticas',()=>({listarServicosDigisac:vi.fn()}))
vi.mock('@/lib/digisac/finalizacoesAutomaticas',()=>({buscarConexoesHabilitadas:vi.fn()}))
const select=vi.fn(),eq=vi.fn()
beforeEach(()=>{
  vi.clearAllMocks()
  vi.mocked(requireModuleAccess).mockResolvedValue({ok:true} as never)
  vi.mocked(criarMigracaoServidor).mockReturnValue({exigir:async()=>null,consultar:async()=>({permitido:false,status:403,modo:'aplicacao'})} as never)
  vi.mocked(listarServicosDigisac).mockResolvedValue([{id:'provider',name:'Serviço sintético',type:'whatsapp'}] as never)
  vi.mocked(createServiceClient).mockReturnValue({from:()=>({select})} as never)
  select.mockReturnValue({eq});eq.mockResolvedValue({data:[{service_id:'arquivado',service_name:'Nome histórico'}],error:null})
})
describe('F4C: configuração exclusiva omitida, nomes de filtro preservados',()=>{
  it('nega configuração sem consultar números/departamentos nem enviar esses campos',async()=>{
    const r=await GET();expect(r.status).toBe(200);const data=await r.json()
    expect(select).toHaveBeenCalledExactlyOnceWith('service_id, service_name')
    expect(buscarConexoesHabilitadas).not.toHaveBeenCalled()
    expect(data.conexoes).toEqual([{serviceId:'provider',serviceName:'Serviço sintético',type:'whatsapp'},{serviceId:'arquivado',serviceName:'Nome histórico',type:'whatsapp'}])
    for(const campo of ['my_number','default_department_id','configuracao','habilitada'])expect(JSON.stringify(data)).not.toContain(campo)
  })
  it('consulta negada não busca nem serviços nem banco',async()=>{
    vi.mocked(criarMigracaoServidor).mockReturnValue({exigir:async()=>new Response(null,{status:403})} as never)
    expect((await GET()).status).toBe(403);expect(listarServicosDigisac).not.toHaveBeenCalled();expect(createServiceClient).not.toHaveBeenCalled()
  })
})
