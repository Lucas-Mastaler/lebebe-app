import { afterEach, describe, expect, it, vi } from 'vitest'
import { excluirObservacaoConfirmada } from './excluir-observacao'
afterEach(()=>vi.unstubAllGlobals())
describe('CON-007: só remove observação após HTTP confirmado',()=>{
  it.each([200,204])('confirma remoção em HTTP %s',async status=>{
    vi.stubGlobal('fetch',vi.fn(async()=>new Response(null,{status})))
    const remover=vi.fn();await excluirObservacaoConfirmada('sintetico',remover)
    expect(remover).toHaveBeenCalledExactlyOnceWith('sintetico')
  })
  it.each([403,409,500])('HTTP %s mantém item e permite mostrar erro',async status=>{
    vi.stubGlobal('fetch',vi.fn(async()=>new Response(null,{status})))
    const remover=vi.fn();await expect(excluirObservacaoConfirmada('sintetico',remover)).rejects.toThrow()
    expect(remover).not.toHaveBeenCalled()
  })
  it('rede rejeitada mantém item',async()=>{
    vi.stubGlobal('fetch',vi.fn(async()=>{throw Error('falha de rede')}))
    const remover=vi.fn();await expect(excluirObservacaoConfirmada('sintetico',remover)).rejects.toThrow('falha de rede')
    expect(remover).not.toHaveBeenCalled()
  })
})
