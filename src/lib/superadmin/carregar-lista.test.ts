import { afterEach, describe, expect, it, vi } from 'vitest'
import { carregarListaAdministrativa } from './carregar-lista'
afterEach(()=>vi.unstubAllGlobals())
describe('catálogos administrativos: erro não vira lista vazia',()=>{
  it.each([403,500])('recusa HTTP %s antes de interpretar catálogo',async status=>{
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(JSON.stringify({ok:true,perfis:[]}),{status})))
    await expect(carregarListaAdministrativa('/api/teste','perfis')).rejects.toThrow('http_'+status)
  })
  it('propaga indisponibilidade de rede',async()=>{
    vi.stubGlobal('fetch',vi.fn().mockRejectedValue(Error('rede')))
    await expect(carregarListaAdministrativa('/api/teste','perfis')).rejects.toThrow('rede')
  })
  it.each([{ok:false,perfis:[]},{ok:true,perfis:null},{ok:true}])('recusa resposta sem catálogo confirmado %j',async body=>{
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue(Response.json(body)))
    await expect(carregarListaAdministrativa('/api/teste','perfis')).rejects.toThrow('invalida')
  })
  it('aceita vazio legítimo e permite recuperação manual após erro',async()=>{
    const fetchMock=vi.fn().mockResolvedValueOnce(new Response(null,{status:500})).mockResolvedValueOnce(Response.json({ok:true,perfis:[]}))
    vi.stubGlobal('fetch',fetchMock)
    await expect(carregarListaAdministrativa('/api/teste','perfis')).rejects.toThrow()
    expect(await carregarListaAdministrativa('/api/teste','perfis')).toEqual([])
    expect(fetchMock).toHaveBeenLastCalledWith('/api/teste',{cache:'no-store'})
  })
})
