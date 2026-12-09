import { describe, expect, it } from 'vitest'
import { prepararPropostaCarga, ensaiarAtivacaoControlada, type PlanoAtivacaoIsolada } from './planejar-ativacao'
import type { ContextoPermissoes, PedidoPermissao } from './resolvedor'
const sha='a'.repeat(40),agora=10_000
const contexto=():ContextoPermissoes & {versao:string}=>({autenticado:true,leitura:'ok',usuario:{ativo:true,superadmin:false},perfil:{chave:'teste',ativo:true},registradas:['dashboard.visualizar'],perfilConcessoes:{'dashboard.visualizar':true},excecoes:{},modulos:{dashboard:{ativo:true,permitido:true,somenteSuperadmin:false,modo:'legado'}},versao:'b'.repeat(32)})
const gates={unidade:{aplica:false},autoria:{aplica:false},estado:{aplica:false},prazo:{aplica:false},horario:{aplica:false},whitelist:{aplica:false},adicional:{aplica:false}} as const
const pedido:PedidoPermissao={chave:'dashboard.visualizar',modulo:'dashboard',rota:'/dashboard',gates}
const plano=():PlanoAtivacaoIsolada=>({ambiente:'isolado',id:'ensaio-1',codigoSha:sha,versaoEsperada:'b'.repeat(32),revisaoHumana:'revisao-sintetica',expiraEm:agora+60000,canarios:['canario'],pendentesPorCanario:{canario:[]},lotes:[{modulo:'dashboard',modo:'aplicacao',chaves:['dashboard.visualizar'],camadasHomologadas:true}]})
const ensaiar=(novo:Partial<Parameters<typeof ensaiarAtivacaoControlada>[0]>={})=>ensaiarAtivacaoControlada({contexto:contexto(),pedido,legado:{permitido:true,motivo:'legado',status:200},usuarioId:'canario',codigoSha:sha,agora,...novo})
describe('preparação de carga revisável e ativação somente em ensaio isolado',()=>{
  it('não transforma P em grant nem deny, inclusive pendência do catálogo',()=>{
    const proposta=prepararPropostaCarga([
      {chave:'dashboard.visualizar',estado:'C',fontes:['guard'],restricoes:[]},
      {chave:'agendamentos.visualizar',estado:'P',fontes:[],restricoes:[]},
      {chave:'pedidos_personalizados.status_alterar',estado:'C',fontes:['matriz'],restricoes:[]},
    ])
    expect(proposta.concessoes).toEqual({'dashboard.visualizar':true});expect(proposta.pendentes).toEqual(['agendamentos.visualizar','pedidos_personalizados.status_alterar']);expect(proposta.somenteProposta).toBe(true)
  })
  it('restrição exige evidência e é mantida na proposta',()=>{
    expect(()=>prepararPropostaCarga([{chave:'dashboard.visualizar',estado:'R',fontes:['guard'],restricoes:[]}])).toThrow('restricao_nao_confirmada')
    expect(prepararPropostaCarga([{chave:'dashboard.visualizar',estado:'R',fontes:['guard'],restricoes:['janela existente']}]).restricoes['dashboard.visualizar']).toEqual(['janela existente'])
  })
  it('legado é o padrão sem plano, fora do canário ou após expiração',()=>{
    for(const config of [undefined,{...plano(),expiraEm:agora-1},{...plano(),canarios:['outro']}])expect(ensaiar({plano:config}).resultado.modo).toBe('legado')
  })
  it('comparação registra divergência sem alterar acesso',()=>{
    const ctx={...contexto(),perfilConcessoes:{}};const config=plano();config.lotes=[{...config.lotes[0],modo:'comparacao'}]
    const r=ensaiar({contexto:ctx,plano:config});expect(r.resultado).toMatchObject({modo:'comparacao',efetiva:{permitido:true},proposta:{permitido:false},divergencia:true})
    expect(JSON.stringify(r.registro)).not.toMatch(/canario|usuario|email|token/)
  })
  it('aplicação exige camadas homologadas e versão/SHA correspondentes',()=>{
    expect(()=>ensaiar({plano:{...plano(),codigoSha:'c'.repeat(40)}})).toThrow('plano_invalido')
    expect(()=>ensaiar({plano:{...plano(),versaoEsperada:'d'.repeat(32)}})).toThrow('versao_divergente')
    expect(()=>ensaiar({plano:{...plano(),lotes:[{...plano().lotes[0],camadasHomologadas:false}]}})).toThrow('camadas_nao_homologadas')
  })
  it('revogação é reavaliada sem cache e rollback volta ao legado',()=>{
    expect(ensaiar({plano:plano()}).resultado.efetiva.permitido).toBe(true)
    expect(ensaiar({plano:plano(),contexto:{...contexto(),excecoes:{'dashboard.visualizar':false}}}).resultado.efetiva.permitido).toBe(false)
    expect(ensaiar({plano:null}).resultado.modo).toBe('legado')
  })
  it('registro de aplicação mantém a decisão legada original, distinta da efetiva',()=>{
    const r=ensaiar({plano:plano(),contexto:{...contexto(),perfilConcessoes:{}}})
    expect(r.resultado.efetiva.permitido).toBe(false)
    expect(r.registro).toMatchObject({legado:true,proposta:false,divergencia:true})
  })
  it('ativar dashboard não ativa outro módulo ou uma capacidade fora do lote',()=>{
    expect(ensaiar({plano:plano(),pedido:{...pedido,chave:'agendamentos.visualizar',modulo:'agendamentos',rota:'/agendamentos'}}).resultado.modo).toBe('legado')
    expect(ensaiar({plano:{...plano(),lotes:[]}}).resultado.modo).toBe('legado')
  })
  it('permanece no resolvedor central e respeita gate existente',()=>{
    expect(ensaiar({plano:plano(),pedido:{...pedido,gates:{...gates,unidade:{aplica:true,permitido:false}}}}).resultado.efetiva).toMatchObject({permitido:false,motivo:'gate_unidade'})
  })
  it('célula pendente por perfil preserva legado mesmo num módulo aplicado',()=>{
    expect(ensaiar({plano:{...plano(),pendentesPorCanario:{canario:['dashboard.visualizar']}}}).resultado.modo).toBe('legado')
    expect(()=>ensaiar({plano:{...plano(),pendentesPorCanario:{}}})).toThrow('pendencias_nao_revisadas')
  })
})
