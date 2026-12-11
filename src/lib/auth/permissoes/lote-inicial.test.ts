import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { requireAuthenticatedUser } from '../api-auth'
import { requireModuleAccess } from '../module-access'
import { exigirCapacidade } from './migracao-servidor'
import { POST as agendamentos } from '@/app/api/agendamentos/pesquisar/route'
import { POST as dashboard } from '@/app/api/dashboard/pesquisar/route'
import { POST as estatisticas } from '@/app/api/dashboard/estatisticas/route'
import { POST as vacuo } from '@/app/api/dashboard/vacuo-ativo/route'
import { GET as servicos } from '@/app/api/dashboard/estatisticas/servicos/route'
import { POST as chamados } from '@/app/api/chamados-finalizados/pesquisar/route'
import { GET as vinculados } from '@/app/api/chamados-finalizados/agendamentos/route'
import { GET as horarios } from '@/app/api/digisac/schedule/route'
import { GET as observacoes, POST as salvarObservacao } from '@/app/api/usuarios-info/route'
const dados=vi.hoisted(()=>vi.fn(()=>{throw Error('consulta_nao_autorizada')}))
vi.mock('../api-auth',()=>({requireAuthenticatedUser:vi.fn()}))
vi.mock('../module-access',()=>({requireModuleAccess:vi.fn()}))
vi.mock('./migracao-servidor',()=>({exigirCapacidade:vi.fn()}))
vi.mock('@/lib/digisac/agendamentos',()=>({buscarAgendamentosFormatados:dados}))
vi.mock('@/lib/digisac/dashboard',()=>({pesquisarDashboard:dados}))
vi.mock('@/lib/digisac/estatisticas',()=>({buscarEstatisticasDigisac:dados,listarServicosDigisac:dados}))
vi.mock('@/lib/digisac/vacuoAtivo',()=>({calcularVacuoAtivoDashboard:dados}))
vi.mock('@/lib/digisac/chamadosFinalizados',()=>({pesquisarChamadosFinalizados:dados}))
vi.mock('@/lib/digisac/clienteDigisac',()=>({fetchDigisac:dados}))
vi.mock('@/lib/ratelimit',()=>({checkRateLimit:dados}))
vi.mock('@/lib/supabase/service',()=>({createServiceClient:dados}))
const cenarios=[['agendamentos',agendamentos,'agendamentos.visualizar'],['dashboard',dashboard,'dashboard.visualizar'],['estatisticas',estatisticas,'dashboard.visualizar'],['vacuo',vacuo,'dashboard.visualizar'],['servicos',servicos,'dashboard.visualizar'],['chamados',chamados,'chamados_finalizados.visualizar'],['vinculados',vinculados,'chamados_finalizados.visualizar'],['horarios',horarios,'horarios_agendamentos.visualizar'],['observacoes',observacoes,'chamados_finalizados.visualizar'],['salvarObservacao',salvarObservacao,'chamados_finalizados.visualizar']] as const
beforeEach(()=>{
  vi.clearAllMocks()
  vi.mocked(requireAuthenticatedUser).mockResolvedValue({ok:true,allowedUser:{id:'sintetico',ativo:true}} as never)
  vi.mocked(requireModuleAccess).mockResolvedValue({ok:true,allowedUser:{id:'sintetico',ativo:true}} as never)
  vi.mocked(exigirCapacidade).mockResolvedValue(NextResponse.json({ok:false,message:'Acesso negado'},{status:403}))
})
describe('F4: negar antes de dados/integração',()=>{
  it.each(cenarios)('%s não consulta nem devolve dados exclusivos quando negado',async(_nome,handler,chave)=>{
    const r=await handler(new NextRequest('http://localhost/api/teste'))
    expect(r.status).toBe(403);expect(await r.json()).toEqual({ok:false,message:'Acesso negado'})
    expect(exigirCapacidade).toHaveBeenCalledWith(expect.objectContaining({ok:true}),chave)
    expect(dados).not.toHaveBeenCalled()
  })
  it.each(cenarios)('%s conserva rejeição anterior de autenticação/módulo',async(_nome,handler)=>{
    vi.mocked(requireAuthenticatedUser).mockResolvedValue({ok:false,response:NextResponse.json({},{status:401})})
    vi.mocked(requireModuleAccess).mockResolvedValue({ok:false,response:NextResponse.json({},{status:401})})
    expect((await handler(new NextRequest('http://localhost/api/teste'))).status).toBe(401)
    expect(exigirCapacidade).not.toHaveBeenCalled();expect(dados).not.toHaveBeenCalled()
  })
})
