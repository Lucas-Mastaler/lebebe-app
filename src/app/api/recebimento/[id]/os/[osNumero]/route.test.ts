import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PATCH } from './route'
import { validateMaticUser } from '@/lib/auth/matic-auth'
import { createClient } from '@/lib/supabase/server'
import { registrarAtividadeConferencia } from '@/lib/recebimento/timer-activity'
import { exigirPermissaoRecebimento } from '@/lib/recebimento/permissoes-servidor'

vi.mock('@/lib/auth/matic-auth',()=>({validateMaticUser:vi.fn()}))
vi.mock('@/lib/supabase/server',()=>({createClient:vi.fn()}))
vi.mock('@/lib/recebimento/timer-activity',()=>({registrarAtividadeConferencia:vi.fn()}))
vi.mock('@/lib/recebimento/permissoes-servidor',()=>({exigirPermissaoRecebimento:vi.fn(),criarVerificadorPermissoesRecebimento:()=>exigirPermissaoRecebimento}))
const rpc=vi.fn()
const salvar=(body:unknown)=>PATCH(new Request('https://example.invalid',{method:'PATCH',body:JSON.stringify(body)}) as never,
  {params:Promise.resolve({id:'rec-sintetico',osNumero:'os-vol-sintetico'})})

beforeEach(()=>{
  vi.resetAllMocks()
  vi.mocked(validateMaticUser).mockResolvedValue({authorized:true})
  vi.mocked(createClient).mockResolvedValue({rpc} as never)
  vi.mocked(exigirPermissaoRecebimento).mockResolvedValue(null)
  vi.mocked(registrarAtividadeConferencia).mockResolvedValue({pausaCriada:null})
  rpc.mockResolvedValue({data:{volumes_recebidos:3,updated_at:'2026-12-09T10:00:00Z'},error:null})
})

describe('OS: API transacional e erro contextual',()=>{
  it('preserva volume absoluto, divergência e precondições na RPC',async()=>{
    const res=await salvar({volumes_previstos:5,volumes_recebidos:3,divergencia_tipo:'faltou',divergencia_obs:'Sintético',atualizado_em_esperado:null,volumes_recebidos_esperado:0})
    expect(res.status).toBe(200)
    expect(rpc).toHaveBeenCalledWith('salvar_recebimento_os',{p_recebimento_id:'rec-sintetico',p_os_numero:'os-vol-sintetico',p_alteracao:expect.objectContaining({volumes_previstos:5,volumes_recebidos:3,divergencia_tipo:'faltou',atualizado_em_esperado:null,somente_divergencia:false})})
    expect(await res.json()).toMatchObject({volumes_recebidos:3,pausa_criada:null})
  })
  it('preserva a limpeza explícita da divergência',async()=>{
    expect((await salvar({volumes_previstos:5,volumes_recebidos:3,divergencia_tipo:null,divergencia_obs:null})).status).toBe(200)
    expect(rpc.mock.calls[0][1].p_alteracao).toMatchObject({divergencia_tipo:null,divergencia_obs:null})
  })
  it('whitelist nega antes de resolver capacidade ou chamar banco',async()=>{
    vi.mocked(validateMaticUser).mockResolvedValue({authorized:false})
    expect((await salvar({volumes_recebidos:1})).status).toBe(403)
    expect(exigirPermissaoRecebimento).not.toHaveBeenCalled();expect(rpc).not.toHaveBeenCalled()
  })
  it('capacidade negada impede RPC e atividade',async()=>{
    vi.mocked(exigirPermissaoRecebimento).mockResolvedValue(new Response('{}',{status:403}) as never)
    expect((await salvar({volumes_recebidos:1})).status).toBe(403)
    expect(rpc).not.toHaveBeenCalled();expect(registrarAtividadeConferencia).not.toHaveBeenCalled()
  })
  it('divergência permitida sem conferir envia restrição de quantidade ao banco',async()=>{
    vi.mocked(exigirPermissaoRecebimento).mockImplementation(async chave=>chave==='recebimento.conferir'?new Response('{}',{status:403}) as never:null)
    expect((await salvar({volumes_recebidos:1,divergencia_tipo:'faltou',somente_divergencia:false})).status).toBe(200)
    expect(rpc.mock.calls[0][1].p_alteracao.somente_divergencia).toBe(true)
  })
  it.each(['PT403','PT404','PT409','23514'])('traduz %s sem expor detalhe nem registrar atividade',async code=>{
    rpc.mockResolvedValue({data:null,error:{code,message:'interno-sintetico'}})
    const res=await salvar({volumes_recebidos:1})
    const estados:Record<string,number>={PT403:403,PT404:404,PT409:409,'23514':400}
    expect(res.status).toBe(estados[code])
    expect(JSON.stringify(await res.json())).not.toContain('interno-sintetico')
    expect(registrarAtividadeConferencia).not.toHaveBeenCalled()
  })
  it.each([null,{}, {volumes_recebidos:1.5},{volumes_recebidos:'1'}])('rejeita entrada inválida sem banco %j',async body=>{
    expect((await salvar(body)).status).toBe(400);expect(rpc).not.toHaveBeenCalled()
  })
  it('não devolve falha repetível se quantidade foi salva e atividade falhou',async()=>{
    vi.spyOn(console,'error').mockImplementation(()=>{})
    vi.mocked(registrarAtividadeConferencia).mockRejectedValue(new Error('timer indisponível'))
    expect((await salvar({volumes_recebidos:1})).status).toBe(200)
    expect(rpc).toHaveBeenCalledTimes(1)
    vi.restoreAllMocks()
  })
})
