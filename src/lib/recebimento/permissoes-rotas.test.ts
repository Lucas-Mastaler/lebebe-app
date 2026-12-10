vi.mock('server-only', () => ({}))
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { validateMaticUser } from '@/lib/auth/matic-auth'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { requireModuleAccess } from '@/lib/auth/module-access'
import { enviarRecebimentoParaPlanilha } from '@/lib/google/sheets-service'
import { dispararAutomacaoBaixaEncomendas } from '@/lib/integracoes/automacao-vps'
import { sincronizarAgendaRecebimento } from '@/lib/recebimento/sincronizar-agenda'
import { importarXmlRecebimento } from '@/lib/recebimento/importar-xml'
import { google } from 'googleapis'
import { JWT } from 'google-auth-library'

const { negar }=vi.hoisted(()=>({negar:vi.fn()}))
vi.mock('@/lib/auth/matic-auth',()=>({validateMaticUser:vi.fn()}))
vi.mock('@/lib/supabase/server',()=>({createClient:vi.fn()}))
vi.mock('@/lib/supabase/service',()=>({createServiceClient:vi.fn()}))
vi.mock('@/lib/auth/module-access',()=>({requireModuleAccess:vi.fn()}))
vi.mock('./permissoes-servidor',()=>({exigirPermissaoRecebimento:negar,criarVerificadorPermissoesRecebimento:()=>negar}))
// Contrato de negação: os provedores não devem sequer ser executados.
// Evita carregar os SDKs Google durante este teste do guard; os contratos
// positivos/erros da finalização são exercitados em finalizar/route.test.ts.
vi.mock('@/lib/google/sheets-service',()=>({enviarRecebimentoParaPlanilha:vi.fn(()=>{throw Error('efeito_sheets_antes_do_guard')})}))
vi.mock('@/lib/integracoes/automacao-vps',()=>({dispararAutomacaoBaixaEncomendas:vi.fn(()=>{throw Error('efeito_vps_antes_do_guard')})}))
vi.mock('@/lib/recebimento/sincronizar-agenda',()=>({sincronizarAgendaRecebimento:vi.fn(()=>{throw Error('efeito_agenda_antes_do_guard')})}))
vi.mock('@/lib/recebimento/importar-xml',()=>({importarXmlRecebimento:vi.fn(()=>{throw Error('efeito_xml_antes_do_guard')})}))
vi.mock('googleapis',()=>({google:{gmail:vi.fn(()=>{throw Error('efeito_gmail_antes_do_guard')})}}))
vi.mock('google-auth-library',()=>({JWT:vi.fn(function(){throw Error('auth_google_antes_do_guard')})}))
vi.mock('@/lib/google/drive-xml',()=>({sha256Xml:vi.fn(()=>{throw Error('drive_xml_antes_do_guard')})}))

const casos=[
  ['lista','GET',()=>import('@/app/api/recebimento/route'),'recebimento.visualizar','/recebimento'],
  ['criar','POST',()=>import('@/app/api/recebimento/route'),'recebimento.criar','/recebimento'],
  ['detalhe','GET',()=>import('@/app/api/recebimento/[id]/route'),'recebimento.visualizar','/recebimento/[id]'],
  ['cancelar','POST',()=>import('@/app/api/recebimento/[id]/cancelar/route'),'recebimento.cancelar','/recebimento/[id]'],
  ['finalizar','POST',()=>import('@/app/api/recebimento/[id]/finalizar/route'),'recebimento.finalizar','/recebimento/[id]'],
  ['timer','PATCH',()=>import('@/app/api/recebimento/[id]/timer/route'),'recebimento.timer_operar','/recebimento/[id]'],
  ['inatividade automática','POST',()=>import('@/app/api/recebimento/[id]/check-inactivity/route'),'recebimento.visualizar','/recebimento/[id]'],
  ['recalcular','POST',()=>import('@/app/api/recebimento/[id]/recalcular/route'),'recebimento.conferir','/recebimento/[id]'],
  ['agenda','POST',()=>import('@/app/api/recebimento/[id]/agenda/route'),'recebimento.agenda_sincronizar','/recebimento/[id]'],
  ['pausa','PATCH',()=>import('@/app/api/recebimento/[id]/pausas/[pausaId]/route'),'recebimento.tempo_revisar','/recebimento/[id]'],
  ['categorias ler','GET',()=>import('@/app/api/recebimento/categorias/route'),'recebimento.visualizar','/recebimento'],
  ['categorias editar','PUT',()=>import('@/app/api/recebimento/categorias/route'),'recebimento.categorias_editar','/recebimento'],
  ['histórico métricas','GET',()=>import('@/app/api/recebimento/categorias/historico/route'),'recebimento.metricas_visualizar','/recebimento'],
  ['notas vinculadas','GET',()=>import('@/app/api/recebimento/notas-vinculadas/route'),'recebimento.notas_visualizar','/recebimento'],
  ['problemas ler','GET',()=>import('@/app/api/recebimento/problemas-pendentes/route'),'recebimento.visualizar','/recebimento'],
  ['problemas criar','POST',()=>import('@/app/api/recebimento/problemas-pendentes/route'),'recebimento.divergencias_gerenciar','/recebimento'],
  ['problemas resolver','POST',()=>import('@/app/api/recebimento/problemas-pendentes/resolver/route'),'recebimento.divergencias_gerenciar','/recebimento'],
  ['XML','POST',()=>import('@/app/api/recebimento/importar-xml/route'),'recebimento.nfe_importar','/recebimento'],
  ['DF-e','POST',()=>import('@/app/api/recebimento/consultar-chave/route'),'recebimento.nfe_importar','/recebimento'],
  ['SKU ler','GET',()=>import('@/app/api/matic/sku/route'),'recebimento.sku_visualizar','/recebimento/produtos'],
  ['SKU criar','POST',()=>import('@/app/api/matic/sku/route'),'recebimento.sku_editar','/recebimento/produtos'],
  ['SKU editar','PATCH',()=>import('@/app/api/matic/sku/[codigo]/route'),'recebimento.sku_editar','/recebimento/produtos'],
  ['volume normal','POST',()=>import('@/app/api/recebimento/[id]/item/[itemId]/volume/[volumeNumero]/route'),'recebimento.conferir','/recebimento/[id]'],
  ['todos volumes','POST',()=>import('@/app/api/recebimento/[id]/item/[itemId]/conferir-todos/route'),'recebimento.conferir','/recebimento/[id]'],
  ['divergência normal','PATCH',()=>import('@/app/api/recebimento/[id]/item/[itemId]/route'),'recebimento.divergencias_gerenciar','/recebimento/[id]'],
] as const

beforeEach(()=>{
  vi.clearAllMocks()
  vi.mocked(validateMaticUser).mockResolvedValue({authorized:true,userId:'usuario-sintetico',email:'matic@example.invalid'})
  vi.mocked(requireModuleAccess).mockResolvedValue({ok:true} as never)
  negar.mockImplementation(async()=>new Response('{"error":"negado"}',{status:403}))
})

describe('4G: gates antes de dados/efeitos e whitelist preservada',()=>{
  it.each(casos)('%s usa capacidade %s antes de banco/provedor',async(_nome,method,carregar,chave,rota)=>{
    const modulo=await carregar()
    const handler=(modulo as unknown as Record<string,(r:Request,c:unknown)=>Promise<Response>>)[method]
    const response=await handler(new Request('https://example.invalid/api/recebimento',{method,...(method==='GET'?{}:{body:JSON.stringify({delta:1,divergencia_tipo:'faltou'})})}),
      {params:Promise.resolve({id:'00000000-0000-4000-8000-000000000001',itemId:'item',volumeNumero:'1',pausaId:'pausa',codigo:'sku'})})
    expect(response.status).toBe(403)
    if (_nome === 'detalhe') {
      expect(negar).toHaveBeenCalledWith(chave,rota, { tipo: 'detailentity', recebimentoId: '00000000-0000-4000-8000-000000000001' }, undefined)
    } else {
      expect(negar).toHaveBeenCalledWith(chave,rota)
    }
    expect(createClient).not.toHaveBeenCalled();expect(createServiceClient).not.toHaveBeenCalled()
    expect(enviarRecebimentoParaPlanilha).not.toHaveBeenCalled()
    expect(dispararAutomacaoBaixaEncomendas).not.toHaveBeenCalled()
    expect(sincronizarAgendaRecebimento).not.toHaveBeenCalled()
    expect(importarXmlRecebimento).not.toHaveBeenCalled()
    expect(google.gmail).not.toHaveBeenCalled()
    expect(JWT).not.toHaveBeenCalled()
  })
  it('capacidade não substitui a whitelist',async()=>{
    vi.mocked(validateMaticUser).mockResolvedValue({authorized:false})
    const {GET}=await import('@/app/api/recebimento/route')
    expect((await GET(new Request('https://example.invalid/api/recebimento') as never)).status).toBe(403)
    expect(negar).not.toHaveBeenCalled();expect(createClient).not.toHaveBeenCalled()
  })
})
