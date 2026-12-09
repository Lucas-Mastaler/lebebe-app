import { afterEach, describe, expect, it, vi } from 'vitest'
import { carregarPermissoesCliente } from './carregar-cliente'
import { criarSessaoPermissoes } from './sessao-cliente'

afterEach(()=>vi.unstubAllGlobals())
const resposta=()=>({ok:true,acessoTotal:false,chavesPermitidas:['inicio','dashboard'],perfilAtual:{chave:'gestao'},usuario:{email:'nao_expor'},capacidades:{'dashboard.visualizar':true}})
describe('AUT-006: uma consulta de permissões por sessão',()=>{
  it('Sidebar e Início concorrentes compartilham 1 GET e só recebem projeção necessária',async()=>{
    const fetcher=vi.fn(async()=>Response.json(resposta()));vi.stubGlobal('fetch',fetcher)
    const sessao=criarSessaoPermissoes(carregarPermissoesCliente)
    await Promise.all([sessao.atualizar(),sessao.atualizar()])
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher).toHaveBeenCalledWith('/api/me/permissoes',{cache:'no-store'})
    expect(JSON.stringify(sessao.obterEstado())).not.toContain('nao_expor')
    expect(sessao.obterEstado().dados?.modulos?.perfilChave).toBe('gestao')
  })
  it('foco reflete revogação e erro remove direitos visuais antigos',async()=>{
    const fetcher=vi.fn().mockResolvedValueOnce(Response.json(resposta())).mockResolvedValueOnce(Response.json({...resposta(),chavesPermitidas:['inicio'],capacidades:{'dashboard.visualizar':false}})).mockResolvedValueOnce(Response.json({},{status:503}))
    vi.stubGlobal('fetch',fetcher)
    const sessao=criarSessaoPermissoes(carregarPermissoesCliente)
    await sessao.atualizar();await sessao.aoFoco()
    expect(sessao.obterEstado().dados?.modulos?.chavesPermitidas).toEqual(['inicio'])
    await sessao.invalidar();expect(sessao.obterEstado()).toEqual({estado:'erro',dados:null})
  })
  it('troca de identidade descarta consulta antiga e logout não mantém concessão',async()=>{
    let resolver!:(r:Response)=>void
    const fetcher=vi.fn().mockImplementationOnce(()=>new Promise<Response>(r=>{resolver=r})).mockResolvedValueOnce(Response.json({...resposta(),chavesPermitidas:[]}))
    vi.stubGlobal('fetch',fetcher)
    const sessao=criarSessaoPermissoes(carregarPermissoesCliente)
    const antiga=sessao.atualizar();await Promise.resolve()
    await sessao.reiniciar();resolver(Response.json(resposta()));await antiga
    expect(sessao.obterEstado().dados?.modulos?.chavesPermitidas).toEqual([])
    sessao.sair();expect(sessao.obterEstado().dados).toBeNull()
  })
  it('payload inválido nunca vira allow',async()=>{
    vi.stubGlobal('fetch',vi.fn(async()=>Response.json({...resposta(),capacidades:{'dashboard.visualizar':'true'}})))
    await expect(carregarPermissoesCliente()).rejects.toThrow('capacidade_invalida')
  })
  it('mantém decisões distintas para a mesma capacidade em entradas diferentes',async()=>{
    vi.stubGlobal('fetch',vi.fn(async()=>Response.json({...resposta(),capacidadesPorEntrada:{
      'pedidos_personalizados_novo:/pedidos-personalizados/novo':{'pedidos_personalizados.anexos_gerenciar':true},
      'pedidos_personalizados_gestao:/pedidos-personalizados':{'pedidos_personalizados.anexos_gerenciar':false},
      'recebimento:/recebimento/[id]':{'recebimento.visualizar':false},
    }})))
    const dto=await carregarPermissoesCliente()
    expect(dto.funcionaisPorEntrada?.['pedidos_personalizados_novo:/pedidos-personalizados/novo']).toEqual({'pedidos_personalizados.anexos_gerenciar':true})
    expect(dto.funcionaisPorEntrada?.['pedidos_personalizados_gestao:/pedidos-personalizados']).toEqual({'pedidos_personalizados.anexos_gerenciar':false})
  })
})
