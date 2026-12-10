import { beforeEach, describe, expect, it, vi } from 'vitest'
import { criarVerificadorPermissoesRecebimento } from './permissoes-servidor'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import { criarMigracaoServidor, integracaoDevHabilitada } from '@/lib/auth/permissoes/migracao-servidor'
import { MATIC_ALLOWED_EMAILS } from '@/lib/auth/matic-emails'

vi.mock('@/lib/auth/api-auth',()=>({requireAuthenticatedUser:vi.fn()}))
vi.mock('@/lib/auth/permissoes/migracao-servidor',()=>({criarMigracaoServidor:vi.fn(),integracaoDevHabilitada:vi.fn(),gatesConsulta:(horario=false)=>horario?{horario:{aplica:true,permitido:true}}:{}}))
const temporal=vi.hoisted(()=>({enabled:vi.fn(),autorizar:vi.fn()}))
vi.mock('./acesso-temporal',()=>({fronteiraTemporalRecebimentoHabilitada:temporal.enabled,autorizarAcessoTemporalRecebimento:temporal.autorizar}))
const exigir=vi.fn()
beforeEach(()=>{vi.resetAllMocks();temporal.enabled.mockReturnValue(false);temporal.autorizar.mockResolvedValue({ok:true,modo:'legado',horarioValidado:false});vi.mocked(integracaoDevHabilitada).mockReturnValue(true);vi.mocked(requireAuthenticatedUser).mockResolvedValue({ok:true,email:MATIC_ALLOWED_EMAILS[0]} as never);vi.mocked(criarMigracaoServidor).mockReturnValue({exigir} as never);exigir.mockResolvedValue(null)})
describe('adapter Matic por requisição',()=>{
  it('duas capacidades compartilham a mesma Auth/contexto e usam entradas explícitas',async()=>{
    const verificar=criarVerificadorPermissoesRecebimento()
    await verificar('recebimento.finalizar','/recebimento/[id]');await verificar('recebimento.tempo_revisar','/recebimento/[id]')
    expect(requireAuthenticatedUser).toHaveBeenCalledTimes(1);expect(criarMigracaoServidor).toHaveBeenCalledTimes(1)
    expect(requireAuthenticatedUser).toHaveBeenCalledWith({requireAllowedUser:true,requireActive:true})
    expect(exigir).toHaveBeenCalledWith('recebimento.tempo_revisar',{whitelist:{aplica:true,permitido:true}}, {modulo:'recebimento',rota:'/recebimento/[id]'})
  })
  it('fora da integração isolada não faz Auth nem consulta nova',async()=>{
    vi.mocked(integracaoDevHabilitada).mockReturnValue(false)
    expect(await criarVerificadorPermissoesRecebimento()('recebimento.conferir','/recebimento/[id]')).toBe(null)
    expect(requireAuthenticatedUser).not.toHaveBeenCalled();expect(criarMigracaoServidor).not.toHaveBeenCalled()
  })
})

it('piloto mesmo comintegraçãomatrizOFF exigejanela epropagarecusaantescap',async()=>{
 vi.mocked(integracaoDevHabilitada).mockReturnValue(false);temporal.enabled.mockReturnValue(true);temporal.autorizar.mockResolvedValue({ok:false,response:Response.json({error:'fora'},{status:403})})
 const r=await criarVerificadorPermissoesRecebimento()('recebimento.finalizar','/recebimento/[id]');expect(r?.status).toBe(403);expect(requireAuthenticatedUser).toHaveBeenCalledTimes(1);expect(criarMigracaoServidor).not.toHaveBeenCalled();expect(exigir).not.toHaveBeenCalled()
})
it('uma leitura temporal porrequest ehorárioTRUEsódepoisdecisãoverificada',async()=>{
 temporal.enabled.mockReturnValue(true);temporal.autorizar.mockResolvedValue({ok:true,modo:'continuidade',horarioValidado:true});const leitor={} as never,escopo={tipo:'detailentity' as const,recebimentoId:'00000000-0000-4000-8000-000000000005'}
 const verificar=criarVerificadorPermissoesRecebimento(escopo,leitor);await verificar('recebimento.conferir','/recebimento/[id]');await verificar('recebimento.visualizar','/recebimento/[id]');expect(temporal.autorizar).toHaveBeenCalledTimes(1);expect(temporal.autorizar).toHaveBeenCalledWith(expect.anything(),escopo,leitor);expect(exigir).toHaveBeenCalledTimes(2);expect(exigir).toHaveBeenCalledWith('recebimento.conferir',{horario:{aplica:true,permitido:true},whitelist:{aplica:true,permitido:true}},{modulo:'recebimento',rota:'/recebimento/[id]'})
})
it('capacidadenegada prevalecemesmojanela/continuidadeautorizadas',async()=>{temporal.enabled.mockReturnValue(true);temporal.autorizar.mockResolvedValue({ok:true,modo:'janela',horarioValidado:true});exigir.mockResolvedValue(Response.json({message:'negado'},{status:403}));expect((await criarVerificadorPermissoesRecebimento()('recebimento.conferir','/recebimento/[id]'))?.status).toBe(403)})
it('falhaAuth não chega atemporal nemcap',async()=>{temporal.enabled.mockReturnValue(true);vi.mocked(requireAuthenticatedUser).mockResolvedValue({ok:false,response:Response.json({message:'Auth'},{status:401})} as never);expect((await criarVerificadorPermissoesRecebimento()('recebimento.visualizar'))?.status).toBe(401);expect(temporal.autorizar).not.toHaveBeenCalled();expect(exigir).not.toHaveBeenCalled()})

it('précheckdelta_sql nãoafirmahorárioTRUE e fica restritoàcaprota/leitor6',async()=>{
 temporal.enabled.mockReturnValue(true);temporal.autorizar.mockResolvedValue({ok:true,modo:'delta_sql',horarioValidado:false});const leitor={} as never,escopo={tipo:'delta6' as const,recebimentoId:'00000000-0000-4000-8000-000000000005'}
 expect(await criarVerificadorPermissoesRecebimento(escopo,leitor)('recebimento.conferir','/recebimento/[id]')).toBe(null);expect(exigir).toHaveBeenCalledWith('recebimento.conferir',{whitelist:{aplica:true,permitido:true}},{modulo:'recebimento',rota:'/recebimento/[id]'})
 exigir.mockClear();for(const[chave,rota]of [['recebimento.finalizar','/recebimento/[id]'],['recebimento.sku_editar','/recebimento/produtos']] as const){expect((await criarVerificadorPermissoesRecebimento(escopo,leitor)(chave,rota))?.status).toBe(503)}expect((await criarVerificadorPermissoesRecebimento(escopo)('recebimento.conferir','/recebimento/[id]'))?.status).toBe(503);expect(exigir).not.toHaveBeenCalled()
})

it.each(['timer_sql','pausa_sql'] as const)('précheck %s exige capacidade exata, rota e leitor, sem declarar janela permitida',async tipo=>{
 temporal.enabled.mockReturnValue(true);temporal.autorizar.mockResolvedValue({ok:true,modo:'controle_sql',horarioValidado:false})
 const leitor={} as never,escopo={tipo,recebimentoId:'00000000-0000-4000-8000-000000000005'},chave=tipo==='timer_sql'?'recebimento.timer_operar':'recebimento.tempo_revisar'
 expect(await criarVerificadorPermissoesRecebimento(escopo,leitor)(chave,'/recebimento/[id]')).toBe(null)
 expect(exigir).toHaveBeenCalledWith(chave,{whitelist:{aplica:true,permitido:true}},{modulo:'recebimento',rota:'/recebimento/[id]'})
 exigir.mockClear()
 expect((await criarVerificadorPermissoesRecebimento(escopo,leitor)('recebimento.finalizar','/recebimento/[id]'))?.status).toBe(503)
 expect((await criarVerificadorPermissoesRecebimento(escopo,leitor)(tipo==='timer_sql'?'recebimento.tempo_revisar':'recebimento.timer_operar','/recebimento/[id]'))?.status).toBe(503)
 expect((await criarVerificadorPermissoesRecebimento(escopo,leitor)(chave,'/recebimento'))?.status).toBe(503)
 expect((await criarVerificadorPermissoesRecebimento(escopo)(chave,'/recebimento/[id]'))?.status).toBe(503)
 expect(exigir).not.toHaveBeenCalled()
})
it.each(['recibo_final','finalizacao_sql'] as const)('%s não serve a outra capacidade, rota ou leitor ausente',async modo=>{
 temporal.enabled.mockReturnValue(true);temporal.autorizar.mockResolvedValue({ok:true,modo,horarioValidado:false})
 const leitor={} as never,escopo={tipo:modo==='recibo_final'?'finalreceipt' as const:'finalizeentity' as const,recebimentoId:'00000000-0000-4000-8000-000000000005'}
 expect(await criarVerificadorPermissoesRecebimento(escopo,leitor)('recebimento.finalizar','/recebimento/[id]')).toBe(null)
 if(modo==='finalizacao_sql')for(const chave of ['recebimento.tempo_revisar','recebimento.divergencias_gerenciar'] as const)expect(await criarVerificadorPermissoesRecebimento(escopo,leitor)(chave,'/recebimento/[id]')).toBe(null)
 exigir.mockClear()
 expect((await criarVerificadorPermissoesRecebimento(escopo,leitor)('recebimento.conferir','/recebimento/[id]'))?.status).toBe(503)
 expect((await criarVerificadorPermissoesRecebimento(escopo,leitor)('recebimento.finalizar','/recebimento'))?.status).toBe(503)
 expect((await criarVerificadorPermissoesRecebimento(escopo)('recebimento.finalizar','/recebimento/[id]'))?.status).toBe(503)
 if(modo==='recibo_final')expect((await criarVerificadorPermissoesRecebimento(escopo,leitor)('recebimento.tempo_revisar','/recebimento/[id]'))?.status).toBe(503)
 expect(exigir).not.toHaveBeenCalled()
})
it.each([
 ['item_sql','recebimento.sku_editar'],['os_sql','recebimento.conferir'],['bulk_sql','recebimento.conferir'],['recalculo_sql','recebimento.conferir'],['inatividade_sql','recebimento.visualizar'],
] as const)('auxiliar%s exige chave/rota/leitor exatos',async(tipo,chave)=>{
 temporal.enabled.mockReturnValue(true);temporal.autorizar.mockResolvedValue({ok:true,modo:'auxiliar_sql',horarioValidado:false})
 const leitor={} as never,escopo={tipo,recebimentoId:'00000000-0000-4000-8000-000000000005'}
 expect(await criarVerificadorPermissoesRecebimento(escopo,leitor)(chave,'/recebimento/[id]')).toBe(null)
 expect(exigir).toHaveBeenCalledWith(chave,{whitelist:{aplica:true,permitido:true}},{modulo:'recebimento',rota:'/recebimento/[id]'})
 exigir.mockClear();expect((await criarVerificadorPermissoesRecebimento(escopo,leitor)('recebimento.finalizar','/recebimento/[id]'))?.status).toBe(503)
 expect((await criarVerificadorPermissoesRecebimento(escopo,leitor)(chave,'/recebimento'))?.status).toBe(503)
 expect((await criarVerificadorPermissoesRecebimento(escopo)(chave,'/recebimento/[id]'))?.status).toBe(503);expect(exigir).not.toHaveBeenCalled()
})

it.each(['cancelamento_sql','recibo_cancelamento'] as const)('%s só delega cancelar na rota exata e com leitor',async modo=>{
 temporal.enabled.mockReturnValue(true);temporal.autorizar.mockResolvedValue({ok:true,modo,horarioValidado:false});const leitor={} as never,escopo={tipo:modo==='cancelamento_sql'?'cancel_sql' as const:'cancelreceipt' as const,recebimentoId:'00000000-0000-4000-8000-000000000005'}
 expect(await criarVerificadorPermissoesRecebimento(escopo,leitor)('recebimento.cancelar','/recebimento/[id]')).toBe(null)
 expect(exigir).toHaveBeenCalledWith('recebimento.cancelar',{whitelist:{aplica:true,permitido:true}},{modulo:'recebimento',rota:'/recebimento/[id]'})
 exigir.mockClear();expect((await criarVerificadorPermissoesRecebimento(escopo,leitor)('recebimento.finalizar','/recebimento/[id]'))?.status).toBe(503);expect((await criarVerificadorPermissoesRecebimento(escopo,leitor)('recebimento.cancelar','/recebimento'))?.status).toBe(503);expect((await criarVerificadorPermissoesRecebimento(escopo)('recebimento.cancelar','/recebimento/[id]'))?.status).toBe(503);expect(exigir).not.toHaveBeenCalled()
})
