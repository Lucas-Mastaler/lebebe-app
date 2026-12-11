import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { requireModuleAccess, requireHubVendasViewAccess, requireHubVendasManageAccess } from '../module-access'
import { exigirCapacidade, criarMigracaoServidor } from './migracao-servidor'
const proibido=vi.hoisted(()=>vi.fn(()=>{throw Error('efeito_proibido_em_negacao')}))
vi.mock('../module-access',()=>({requireModuleAccess:vi.fn(),requireHubVendasViewAccess:vi.fn(),requireHubVendasManageAccess:vi.fn()}))
vi.mock('./migracao-servidor',()=>({exigirCapacidade:vi.fn(),criarMigracaoServidor:vi.fn(),gatesConsulta:vi.fn()}))
vi.mock('@/lib/supabase/service',()=>({createServiceClient:proibido}))
import { GET as h0 } from '@/app/api/hub-vendas/alertas/route'
import { POST as h1 } from '@/app/api/hub-vendas/alertas/teste/route'
import { POST as h2 } from '@/app/api/hub-vendas/filas/[id]/acao/route'
import { GET as h3 } from '@/app/api/hub-vendas/filas/[id]/route'
import { GET as h4 } from '@/app/api/hub-vendas/filas/route'
import { PATCH as h5 } from '@/app/api/hub-vendas/limite/route'
import { GET as h6 } from '@/app/api/hub-vendas/limite/route'
import { POST as h7 } from '@/app/api/hub-vendas/pausar/route'
import { POST as h8 } from '@/app/api/hub-vendas/reativar/route'
import { GET as h9 } from '@/app/api/hub-vendas/resumo/route'
import { GET as h10 } from '@/app/api/hub-vendas/status/route'
import { POST as h11 } from '@/app/api/digisac/finalizacoes-automaticas/[id]/fechar/route'
import { POST as h12 } from '@/app/api/digisac/finalizacoes-automaticas/[id]/verificar-status/route'
import { POST as h13 } from '@/app/api/digisac/finalizacoes-automaticas/conexoes/route'
import { GET as h14 } from '@/app/api/digisac/finalizacoes-automaticas/conexoes/route'
import { GET as h15 } from '@/app/api/digisac/finalizacoes-automaticas/diagnostico/route'
import { GET as h16 } from '@/app/api/digisac/finalizacoes-automaticas/execucoes/route'
import { POST as h17 } from '@/app/api/digisac/finalizacoes-automaticas/executar/route'
import { POST as h18 } from '@/app/api/digisac/finalizacoes-automaticas/fechar-selecionados/route'
import { POST as h19 } from '@/app/api/digisac/finalizacoes-automaticas/registrar-pendentes/route'
import { GET as h20 } from '@/app/api/digisac/finalizacoes-automaticas/resumo/route'
import { GET as h21 } from '@/app/api/digisac/finalizacoes-automaticas/route'
const cenarios = [
  {name:'@/app/api/hub-vendas/alertas/route:GET',chave:'hub_vendas_recuperacao.visualizar',handler:h0},
  {name:'@/app/api/hub-vendas/alertas/teste/route:POST',chave:'hub_vendas_gestao.alerta_testar',handler:h1},
  {name:'@/app/api/hub-vendas/filas/[id]/acao/route:POST',chave:'hub_vendas_gestao.fila_operar',handler:h2},
  {name:'@/app/api/hub-vendas/filas/[id]/route:GET',chave:'hub_vendas_recuperacao.visualizar',handler:h3},
  {name:'@/app/api/hub-vendas/filas/route:GET',chave:'hub_vendas_recuperacao.visualizar',handler:h4},
  {name:'@/app/api/hub-vendas/limite/route:PATCH',chave:'hub_vendas_gestao.limite_editar',handler:h5},
  {name:'@/app/api/hub-vendas/limite/route:GET',chave:'hub_vendas_recuperacao.visualizar',handler:h6},
  {name:'@/app/api/hub-vendas/pausar/route:POST',chave:'hub_vendas_gestao.estado_alterar',handler:h7},
  {name:'@/app/api/hub-vendas/reativar/route:POST',chave:'hub_vendas_gestao.estado_alterar',handler:h8},
  {name:'@/app/api/hub-vendas/resumo/route:GET',chave:'hub_vendas_recuperacao.visualizar',handler:h9},
  {name:'@/app/api/hub-vendas/status/route:GET',chave:'hub_vendas_recuperacao.visualizar',handler:h10},
  {name:'@/app/api/digisac/finalizacoes-automaticas/[id]/fechar/route:POST',chave:'digisac_finalizacoes_automaticas.fechar',handler:h11},
  {name:'@/app/api/digisac/finalizacoes-automaticas/[id]/verificar-status/route:POST',chave:'digisac_finalizacoes_automaticas.verificar',handler:h12},
  {name:'@/app/api/digisac/finalizacoes-automaticas/conexoes/route:POST',chave:'digisac_finalizacoes_automaticas.configurar',handler:h13},
  {name:'@/app/api/digisac/finalizacoes-automaticas/conexoes/route:GET',chave:'digisac_finalizacoes_automaticas.visualizar',handler:h14},
  {name:'@/app/api/digisac/finalizacoes-automaticas/diagnostico/route:GET',chave:'digisac_finalizacoes_automaticas.visualizar',handler:h15},
  {name:'@/app/api/digisac/finalizacoes-automaticas/execucoes/route:GET',chave:'digisac_finalizacoes_automaticas.visualizar',handler:h16},
  {name:'@/app/api/digisac/finalizacoes-automaticas/executar/route:POST',chave:'digisac_finalizacoes_automaticas.executar',handler:h17},
  {name:'@/app/api/digisac/finalizacoes-automaticas/fechar-selecionados/route:POST',chave:'digisac_finalizacoes_automaticas.fechar_lote',handler:h18},
  {name:'@/app/api/digisac/finalizacoes-automaticas/registrar-pendentes/route:POST',chave:'digisac_finalizacoes_automaticas.sincronizar',handler:h19},
  {name:'@/app/api/digisac/finalizacoes-automaticas/resumo/route:GET',chave:'digisac_finalizacoes_automaticas.visualizar',handler:h20},
  {name:'@/app/api/digisac/finalizacoes-automaticas/route:GET',chave:'digisac_finalizacoes_automaticas.visualizar',handler:h21},
]
beforeEach(()=>{
  vi.clearAllMocks()
  for(const guard of [requireModuleAccess,requireHubVendasViewAccess,requireHubVendasManageAccess])vi.mocked(guard).mockResolvedValue({ok:true,allowedUser:{id:'sintetico',ativo:true},email:'fixture@example.invalid'} as never)
  const resposta=()=>NextResponse.json({ok:false,message:'Acesso negado'},{status:403})
  vi.mocked(exigirCapacidade).mockImplementation(async()=>resposta())
  vi.mocked(criarMigracaoServidor).mockReturnValue({exigir:async()=>resposta(),consultar:proibido} as never)
})
describe('F4C: negação antes de banco ou efeito externo',()=>{
  it.each(cenarios)('$name',async c=>{
    const ctx={params:Promise.resolve({id:'00000000-0000-4000-8000-000000000001'})}
    const handler=c.handler as (r:NextRequest,c:typeof ctx)=>Promise<Response>
    const response=await handler(new NextRequest('http://localhost/api/sintetico'),ctx)
    expect(response.status).toBe(403)
    if(!c.name.endsWith('conexoes/route:GET'))expect(exigirCapacidade).toHaveBeenCalledWith(expect.objectContaining({ok:true}),c.chave)
    expect(proibido).not.toHaveBeenCalled()
  })
})
