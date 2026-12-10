import { afterEach, describe, expect, it, vi } from 'vitest'
import { executarEntregaDuravel, integracoesDuraveisDevAtivas } from './integracoes-duraveis'

const tentativa = '00000000-0000-4000-8000-000000000001'
const claim = { status: 'iniciada', tentativa, payload: { valor: 'persistido' } }
afterEach(() => vi.unstubAllEnvs())
describe('Entrega externa durável', () => {
  it.each(['processando','confirmado','incerto','sem_payload','aguardar_anterior'])('não repete %s', async status => {
    const rpc = vi.fn().mockResolvedValue({ data: { status }, error: null }); const enviar = vi.fn()
    expect(await executarEntregaDuravel({ rpc } as never,'rec','sheets',enviar,()=>true)).toEqual({estado:'nao_executada'})
    expect(enviar).not.toHaveBeenCalled(); expect(rpc).toHaveBeenCalledTimes(1)
  })
  it('usa payload persistido e confirma somente após claim',async()=>{
    const rpc=vi.fn().mockResolvedValueOnce({data:claim,error:null}).mockResolvedValueOnce({data:true,error:null})
    const enviar=vi.fn(async p=>{expect(rpc).toHaveBeenCalledTimes(1);expect(p).toEqual(claim.payload);return {sucesso:true}})
    expect(await executarEntregaDuravel({rpc} as never,'rec','vps',enviar,r=>r.sucesso)).toMatchObject({estado:'confirmado'})
    expect(rpc.mock.calls[1]).toEqual(['concluir_entrega_recebimento',expect.objectContaining({p_tentativa:tentativa,p_confirmada:true})])
  })
  it.each(['retorno','throw','perda_confirmacao'])('conserva resultado incerto: %s',async modo=>{
    const rpc=vi.fn().mockResolvedValueOnce({data:claim,error:null}).mockResolvedValueOnce({data:modo==='perda_confirmacao'?null:true,error:null})
    const enviar=vi.fn(async()=>{if(modo==='throw')throw Error('secret');return {sucesso:modo==='perda_confirmacao'}})
    expect(await executarEntregaDuravel({rpc} as never,'rec','sheets',enviar,r=>r.sucesso)).toMatchObject({estado:'incerto'})
    expect(enviar).toHaveBeenCalledTimes(1);expect(rpc).toHaveBeenCalledTimes(2)
  })
  it('não envia quando a resposta do claim se perde',async()=>{
    const rpc=vi.fn().mockRejectedValue(Error('transporte'));const enviar=vi.fn()
    expect(await executarEntregaDuravel({rpc} as never,'rec','sheets',enviar,()=>true)).toEqual({estado:'nao_executada'})
    expect(enviar).not.toHaveBeenCalled()
  })
  it.each([null,{},[],{...claim,tentativa:'invalida'},{...claim,payload:[]}])('recusa claim inválido %#',async data=>{
    const enviar=vi.fn();await executarEntregaDuravel({rpc:vi.fn().mockResolvedValue({data,error:null})} as never,'rec','sheets',enviar,()=>true)
    expect(enviar).not.toHaveBeenCalled()
  })
  it('ativação restrita ao DEV local bloqueado',()=>{
    vi.stubEnv('LEBEBE_RECEBIMENTO_OUTBOX_DEV','true');vi.stubEnv('NODE_ENV','development');vi.stubEnv('VERCEL','')
    vi.stubEnv('LEBEBE_ENV','development');vi.stubEnv('LEBEBE_EXTERNAL_MODE','blocked')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','https://lwsahhiivxewvwlctppx.supabase.co')
    expect(integracoesDuraveisDevAtivas()).toBe(true)
    vi.stubEnv('NODE_ENV','production');expect(integracoesDuraveisDevAtivas()).toBe(false)
    vi.stubEnv('NODE_ENV','development');vi.stubEnv('VERCEL','1');expect(integracoesDuraveisDevAtivas()).toBe(false)
    vi.stubEnv('VERCEL','');vi.stubEnv('LEBEBE_EXTERNAL_MODE','enabled');expect(integracoesDuraveisDevAtivas()).toBe(false)
  })
})
