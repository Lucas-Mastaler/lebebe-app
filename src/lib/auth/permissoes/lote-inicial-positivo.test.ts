// Rotas e resolvedor reais; Auth e provedores simulados, sem chamadas externas.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
const mocks=vi.hoisted(()=>({agenda:vi.fn(),dashboard:vi.fn(),estatisticas:vi.fn(),servicos:vi.fn(),chamados:vi.fn(),vinculados:vi.fn(),rate:vi.fn(),digisac:vi.fn()}))
vi.mock('../api-auth',()=>({requireAuthenticatedUser:async()=>({ok:true,user:{id:'auth-sintetico'},email:'permissoes-1234@example.invalid',allowedUser:{id:'usuario-sintetico',ativo:true,role:'user'}})}))
vi.mock('../module-access',()=>({requireModuleAccess:async()=>({ok:true,user:{id:'auth-sintetico'},email:'permissoes-1234@example.invalid',allowedUser:{id:'usuario-sintetico',ativo:true,role:'user'}})}))
vi.mock('./servidor',()=>({carregarContextoServidor:async()=>{
  const chaves=['agendamentos','horarios_agendamentos','dashboard','chamados_finalizados']
  return {autenticado:true,leitura:'ok',usuario:{ativo:true,superadmin:false},perfil:{ativo:true,chave:'teste_permissoes_1234'},
    registradas:chaves.map(c=>c+'.visualizar'),perfilConcessoes:Object.fromEntries(chaves.map(c=>[c+'.visualizar',true])),excecoes:{},
    modulos:Object.fromEntries(chaves.map(c=>[c,{ativo:true,permitido:true,somenteSuperadmin:false,modo:'aplicacao'}])),versao:'a'.repeat(32)}
}}))
vi.mock('@/lib/digisac/agendamentos',()=>({buscarAgendamentosFormatados:mocks.agenda}))
vi.mock('@/lib/digisac/dashboard',()=>({pesquisarDashboard:mocks.dashboard}))
vi.mock('@/lib/digisac/estatisticas',()=>({buscarEstatisticasDigisac:mocks.estatisticas,listarServicosDigisac:mocks.servicos}))
vi.mock('@/lib/digisac/chamadosFinalizados',()=>({pesquisarChamadosFinalizados:mocks.chamados}))
vi.mock('@/lib/digisac/clienteDigisac',()=>({fetchDigisac:mocks.digisac}))
vi.mock('@/lib/ratelimit',()=>({checkRateLimit:mocks.rate}))
import { POST as agenda } from '@/app/api/agendamentos/pesquisar/route'
import { POST as dashboard } from '@/app/api/dashboard/pesquisar/route'
import { POST as chamados } from '@/app/api/chamados-finalizados/pesquisar/route'
import { GET as servicos } from '@/app/api/dashboard/estatisticas/servicos/route'
import { GET as horarios } from '@/app/api/digisac/schedule/route'
const request=(body:unknown)=>new NextRequest('http://localhost/api/sintetico',{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'}})
beforeEach(()=>{
  vi.clearAllMocks()
  for(const [key,value] of Object.entries({NODE_ENV:'development',LEBEBE_ENV:'development',LEBEBE_EXPECTED_SUPABASE_REF:'lwsahhiivxewvwlctppx',LEBEBE_PERMISSOES_INTEGRACAO:'true',VERCEL:''}))vi.stubEnv(key,value)
})
afterEach(()=>vi.unstubAllEnvs())
describe('4A: autorização positiva preserva contrato e filtros do provedor',()=>{
  it('agendamentos preserva datas, status, escopo e paginação',async()=>{
    const filtro={dataAgendamentoInicio:'2026-12-01',dataAgendamentoFim:'2026-12-31',departmentId:'setor-sintetico',userId:'atendente-sintetico',status:'pendente',conversaAberta:true,page:2,perPage:20}
    const resultado={agendamentos:[{id:'agenda-sintetica'}],paginacao:{page:2,total:21}}
    mocks.agenda.mockResolvedValue(resultado)
    const res=await agenda(request(filtro));expect(res.status).toBe(200);expect(await res.json()).toEqual(resultado)
    expect(mocks.agenda).toHaveBeenCalledExactlyOnceWith(expect.objectContaining(filtro))
  })
  it('dashboard preserva seleção múltipla e retorno do provedor',async()=>{
    const filtro={dataInicio:'2026-12-01',dataFim:'2026-12-31',departmentIds:['d'],userIds:['u'],serviceIds:['s']}
    const resultado={linhas:[{id:'sintetico',total:3}]};mocks.dashboard.mockResolvedValue(resultado)
    const res=await dashboard(request(filtro));expect(res.status).toBe(200);expect(await res.json()).toEqual(resultado)
    expect(mocks.dashboard).toHaveBeenCalledExactlyOnceWith(filtro)
  })
  it('período obrigatório continua validado antes do provedor',async()=>{
    expect((await dashboard(request({}))).status).toBe(400);expect(mocks.dashboard).not.toHaveBeenCalled()
  })
  it('serviços retorna apenas o contrato já exposto pela rota',async()=>{
    mocks.servicos.mockResolvedValue([{id:'s',name:'Serviço sintético'}])
    const res=await servicos();expect(res.status).toBe(200)
    expect(await res.json()).toEqual({servicos:[{id:'s',name:'Serviço sintético'}]})
  })
  it.each([['Erro de autenticação Digisac (401)',401],['Digisac Rate Limit',429],['Data inválida',400],['Digisac Request Timeout (30s)',500]])('agendamentos preserva erro %s sem retry de consulta',async(message,status)=>{
    mocks.agenda.mockRejectedValue(Error(message))
    expect((await agenda(request({}))).status).toBe(status);expect(mocks.agenda).toHaveBeenCalledTimes(1)
  })
  it('chamados preserva filtro sem alterar retorno sintético',async()=>{
    const resultado={chamados:[],total:0};mocks.chamados.mockResolvedValue(resultado)
    const res=await chamados(request({dataUltimoChamadoFechadoInicio:'2026-12-01',dataUltimoChamadoFechadoFim:'2026-12-31',page:1,perPage:20}))
    expect(res.status).toBe(200);expect(await res.json()).toEqual(resultado);expect(mocks.chamados).toHaveBeenCalledTimes(1)
  })
  it('horários mantém whitelist de conexão e omite campos exclusivos do provedor',async()=>{
    const serviceId='4af28025-c210-4336-a560-785d2fb8a778'
    mocks.rate.mockResolvedValue({success:true})
    mocks.digisac.mockResolvedValue({data:[{id:'agenda-sintetica',serviceId,scheduledAt:'2026-12-10T12:00:00.000Z',telefone:'nao_expor',mensagem:'nao_expor'}]})
    const query=new URLSearchParams({'where[serviceId]':serviceId,'where[scheduledAt][$between][0]':'2026-12-10T00:00:00.000Z','where[scheduledAt][$between][1]':'2026-12-11T00:00:00.000Z',page:'1',perPage:'20'})
    const res=await horarios(new NextRequest('http://localhost/api/digisac/schedule?'+query))
    expect(res.status).toBe(200);expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(await res.json()).toEqual({items:[{id:'agenda-sintetica',serviceId,scheduledAt:'2026-12-10T12:00:00.000Z'}],meta:{page:1,perPage:20,total:1}})
    expect(mocks.digisac).toHaveBeenCalledExactlyOnceWith('/schedule?'+query)
  })
})
