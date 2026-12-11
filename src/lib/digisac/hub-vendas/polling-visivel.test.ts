import { afterEach, describe, expect, it, vi } from 'vitest'
import { iniciarPollingVisivel } from './polling-visivel'
afterEach(()=>vi.useRealTimers())
describe('DES-006: polling Hub respeita visibilidade e requisição em voo',()=>{
  function ambiente(){let visible='visible';const doc=new EventTarget(),win=new EventTarget();return {doc:Object.defineProperty(doc,'visibilityState',{get:()=>visible}) as unknown as Document,win:win as unknown as Window,ocultar:()=>{visible='hidden';doc.dispatchEvent(new Event('visibilitychange'))},mostrar:()=>{visible='visible';doc.dispatchEvent(new Event('visibilitychange'))}}}
  it('10 minutos oculto fazem zero polls adicionais; visível mantém 60s e retoma imediatamente',async()=>{
    vi.useFakeTimers();const a=ambiente(),fetcher=vi.fn(async()=>{}),parar=iniciarPollingVisivel(fetcher,60_000,a.doc,a.win)
    await vi.advanceTimersByTimeAsync(600_000);expect(fetcher).toHaveBeenCalledTimes(11)
    a.ocultar();await vi.advanceTimersByTimeAsync(600_000);expect(fetcher).toHaveBeenCalledTimes(11)
    a.mostrar();await Promise.resolve();expect(fetcher).toHaveBeenCalledTimes(12)
    parar();await vi.advanceTimersByTimeAsync(600_000);expect(fetcher).toHaveBeenCalledTimes(12)
  })
  it('foco, visibilidade e ticks não sobrepõem consulta lenta',async()=>{
    vi.useFakeTimers();let liberar!:()=>void
    const a=ambiente(),fetcher=vi.fn(()=>new Promise<void>(r=>{liberar=r})),parar=iniciarPollingVisivel(fetcher,60_000,a.doc,a.win)
    await vi.advanceTimersByTimeAsync(180_000);a.win.dispatchEvent(new Event('focus'));expect(fetcher).toHaveBeenCalledTimes(1)
    liberar();await Promise.resolve();a.ocultar();a.mostrar();expect(fetcher).toHaveBeenCalledTimes(2);parar();liberar()
  })
})
