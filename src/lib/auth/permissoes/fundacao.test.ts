import { describe, expect, it, vi } from 'vitest'
import { CATALOGO_PERMISSOES, CONTROLES_ESPECIFICOS, CHAVES_PERMISSOES, validarCatalogo, type DefinicaoPermissao } from '../permissoes-app'
import { resolverPermissao, resolverMigracao, criarRegistroComparacao, type ContextoPermissoes, type GatesOperacionais, type PedidoPermissao } from './resolvedor'
import { criarAutorizador, criarContextoPorRequisicao, criarDTO } from './contexto'
import { criarSessaoPermissoes } from './sessao-cliente'
import { gerarPropostaCompatibilidade } from './compatibilidade'

const CH = CHAVES_PERMISSOES
const gates = (): GatesOperacionais => ({ unidade: { aplica: false }, autoria: { aplica: false }, estado: { aplica: false }, prazo: { aplica: false }, horario: { aplica: false }, whitelist: { aplica: false }, adicional: { aplica: false } })
function contexto(): ContextoPermissoes {
  return { autenticado: true, usuario: { ativo: true, superadmin: false }, perfil: { ativo: true, chave: 'gestao' }, leitura: 'ok',
    registradas: CATALOGO_PERMISSOES.map(p => p.chave), perfilConcessoes: { [CH['dashboard.visualizar']]: true }, excecoes: {},
    modulos: { dashboard: { ativo: true, permitido: true, somenteSuperadmin: false, modo: 'legado' } } }
}
const pedido = (): PedidoPermissao => ({ chave: CH['dashboard.visualizar'], modulo: 'dashboard', rota: '/dashboard', gates: gates() })
const legado = { permitido: true, motivo: 'legado', status: 200 as const }

describe('1. Integridade e rastreabilidade do catálogo', () => {
  it('preserva 92 chaves, 112 entradas e 19 controles, total 131 sem duplicar Clientes', () => {
    expect(validarCatalogo()).toEqual([])
    expect(CATALOGO_PERMISSOES).toHaveLength(92)
    const ids = [...CATALOGO_PERMISSOES.flatMap(p => p.entradas.map(e => e.id)), ...CONTROLES_ESPECIFICOS.map(e => e.id)]
    expect(ids).toHaveLength(131); expect(new Set(ids).size).toBe(131)
    expect(ids.sort()).toEqual(Array.from({ length: 131 }, (_, i) => `CAP-${String(i+1).padStart(3,'0')}`))
    expect(CH).not.toHaveProperty('atendimento_presencial_clientes.visualizar')
    expect(CATALOGO_PERMISSOES.every(p => p.estadoMigracao === 'legado')).toBe(true)
  })
  it('detecta chaves duplicadas', () => expect(validarCatalogo([...CATALOGO_PERMISSOES,CATALOGO_PERMISSOES[0]]).some(e => e.startsWith('chave_duplicada:'))).toBe(true))
  it('detecta dependência inexistente', () => {
    const p = CATALOGO_PERMISSOES[0]
    const alterada = { ...p, entradas: [{ ...p.entradas[0], dependencias: ['invalida.acao'] }] } as unknown as DefinicaoPermissao
    expect(validarCatalogo([alterada])).toContain('dependencia_inexistente:invalida.acao')
  })
  it('detecta ciclos reais', () => {
    const p = CATALOGO_PERMISSOES[0]
    expect(validarCatalogo([{ ...p, entradas: [{ ...p.entradas[0], dependencias: [p.chave] }] }])).toContain(`ciclo:${p.chave}`)
  })
  it('mantém pendências operacionais sem inventar direitos de laboratório', () => {
    expect(CATALOGO_PERMISSOES.find(p => p.chave === CH['pedidos_personalizados.status_alterar'])?.pendencias).toContain('D-013')
    expect(CONTROLES_ESPECIFICOS.filter(e => e.pendencia === 'D-007')).toHaveLength(4)
  })
})

describe('2. Tabela de verdade do resolvedor puro', () => {
  it('permite concessão explícita com todos os gates satisfeitos', () => expect(resolverPermissao(contexto(),pedido()).permitido).toBe(true))
  it.each([
    ['sem sessão', (c: ContextoPermissoes) => { c.autenticado = false }, 'sem_sessao'],
    ['usuário ausente', (c: ContextoPermissoes) => { c.usuario = null }, 'usuario_inativo_ou_ausente'],
    ['usuário inativo', (c: ContextoPermissoes) => { c.usuario!.ativo = false }, 'usuario_inativo_ou_ausente'],
    ['falha de leitura', (c: ContextoPermissoes) => { c.leitura = 'erro' }, 'falha_leitura'],
    ['perfil ausente', (c: ContextoPermissoes) => { c.perfil = null }, 'capacidade_nao_concedida'],
    ['perfil inativo', (c: ContextoPermissoes) => { c.perfil!.ativo = false }, 'capacidade_nao_concedida'],
    ['sem concessão', (c: ContextoPermissoes) => { c.perfilConcessoes = {} }, 'capacidade_nao_concedida'],
    ['não cadastrada', (c: ContextoPermissoes) => { c.registradas = [] }, 'capacidade_nao_cadastrada'],
    ['deny individual', (c: ContextoPermissoes) => { c.excecoes = { [CH['dashboard.visualizar']]: false } }, 'negacao_individual'],
  ])('nega %s', (_, alterar, motivo) => { const c = contexto(); alterar(c); expect(resolverPermissao(c,pedido()).motivo).toBe(motivo) })
  it.each([null, { ativo: false, chave: 'gestao' }])('override positivo funciona sem perfil ativo (%j)', perfil => {
    const c = contexto(); c.perfil = perfil; c.excecoes = { [CH['dashboard.visualizar']]: true }
    expect(resolverPermissao(c,pedido()).permitido).toBe(true)
  })
  it('override positivo não contorna falha de leitura', () => {
    const c = contexto(); c.leitura='erro'; c.excecoes={ [CH['dashboard.visualizar']]:true }
    expect(resolverPermissao(c,pedido()).status).toBe(503)
  })
  it('distingue capacidade inexistente de contexto inválido', () => {
    expect(resolverPermissao(contexto(),{ ...pedido(), chave: 'nao.existe' }).motivo).toBe('capacidade_inexistente')
    expect(resolverPermissao(contexto(),{ ...pedido(), rota: '/outra' }).motivo).toBe('contexto_invalido')
  })
  it.each(['unidade','autoria','estado','prazo','horario','whitelist','adicional'] as const)('respeita gate %s até para superadmin', nome => {
    const c = contexto(); c.usuario!.superadmin=true
    const p = pedido(); p.gates[nome]={ aplica:true, permitido:false }
    expect(resolverPermissao(c,p).motivo).toBe(`gate_${nome}`)
  })
  it('superadmin não ignora whitelist Matic nem a transforma em perfil', () => {
    const c = contexto(); c.usuario!.superadmin=true; c.modulos={ recebimento:{ ativo:true, permitido:false, somenteSuperadmin:false, modo:'legado' } }
    const p: PedidoPermissao={ chave:CH['recebimento.visualizar'],modulo:'recebimento',rota:'/recebimento',gates:gates() }
    expect(resolverPermissao(c,p).motivo).toBe('whitelist_nao_validada')
    p.gates.whitelist={ aplica:true,permitido:false }; expect(resolverPermissao(c,p).permitido).toBe(false)
    p.gates.whitelist={ aplica:true,permitido:true }; expect(resolverPermissao(c,p).permitido).toBe(true)
  })
  it.each(['consultora','supervisora_loja','gestao','pos_venda'])('mantém sigilo de custos para %s', chave => {
    const c=contexto();c.perfil={ativo:true,chave}; c.perfilConcessoes={ [CH['financeiro.custos_visualizar']]:true,[CH['pedidos_personalizados_gestao.visualizar']]:true }
    c.modulos={pedidos_personalizados_gestao:{ativo:true,permitido:true,somenteSuperadmin:false,modo:'legado'}}
    const p:PedidoPermissao={chave:CH['financeiro.custos_visualizar'],modulo:'pedidos_personalizados_gestao',rota:'/pedidos-personalizados',gates:gates()}
    expect(resolverPermissao(c,p).permitido).toBe(['gestao','pos_venda'].includes(chave))
  })
  it('Clientes tem entrada alternativa independente da Ficha', () => {
    const c=contexto();c.perfilConcessoes={ [CH['atendimento_presencial.clientes_visualizar']]:true,[CH['atendimento_presencial.clientes_editar']]:true }
    c.modulos={atendimento_presencial_clientes:{ativo:true,permitido:true,somenteSuperadmin:false,modo:'legado'}}
    const p:PedidoPermissao={chave:CH['atendimento_presencial.clientes_editar'],modulo:'atendimento_presencial_clientes',rota:'/atendimento-presencial/clientes',gates:gates()}
    expect(resolverPermissao(c,p).permitido).toBe(true)
    c.perfilConcessoes={ [CH['atendimento_presencial.clientes_editar']]:true }
    expect(resolverPermissao(c,p).permitido).toBe(false)
  })
  it('não usa uma entrada alternativa para liberar outro contexto', () => {
    const c=contexto(); c.perfilConcessoes={ [CH['pedidos_personalizados.anexos_gerenciar']]:true,[CH['pedidos_personalizados_novo.visualizar']]:true }
    c.modulos={pedidos_personalizados_novo:{ativo:true,permitido:true,somenteSuperadmin:false,modo:'legado'},pedidos_personalizados_gestao:{ativo:true,permitido:true,somenteSuperadmin:false,modo:'legado'}}
    const p:PedidoPermissao={chave:CH['pedidos_personalizados.anexos_gerenciar'],modulo:'pedidos_personalizados_gestao',rota:'/pedidos-personalizados',gates:gates()}
    expect(resolverPermissao(c,p).permitido).toBe(false)
  })
  it.each(['legado','comparacao','aplicacao'] as const)('modo %s preserva a fronteira de aplicação', modo => {
    const c=contexto(); c.modulos.dashboard!.modo=modo;c.perfilConcessoes={}
    const r=resolverMigracao(c,pedido(),legado)
    expect(r.efetiva.permitido).toBe(modo!=='aplicacao')
    expect(r.proposta).toEqual(modo==='legado'?null:expect.objectContaining({permitido:false}))
    if(modo==='comparacao')expect(Object.keys(criarRegistroComparacao(pedido(),r,'1'))).not.toContain('usuario')
  })
  it('modo legado preserva inclusive erro ou negação do guard atual', () => {
    const erro={permitido:false,motivo:'erro_legado',status:503 as const}
    expect(resolverMigracao(contexto(),pedido(),erro).efetiva).toBe(erro)
  })
  it('superadmin preserva acesso total sem retirar gates operacionais',()=>{
    const c=contexto();c.usuario!.superadmin=true;c.modulos={};c.perfil=null;c.perfilConcessoes={}
    expect(resolverPermissao(c,pedido()).permitido).toBe(true)
  })
  it('gestão Hub inclui consulta sem segundo checkbox, mas continua exigindo o módulo de gestão',()=>{
    const c=contexto();c.perfilConcessoes={ [CH['hub_vendas_gestao.estado_alterar']]:true }
    c.modulos={hub_vendas_recuperacao:{ativo:true,permitido:false,somenteSuperadmin:false,modo:'legado'},hub_vendas_gestao:{ativo:true,permitido:true,somenteSuperadmin:false,modo:'legado'}}
    const p:PedidoPermissao={chave:CH['hub_vendas_gestao.estado_alterar'],modulo:'hub_vendas_recuperacao',rota:'/hub-vendas',gates:gates()}
    expect(resolverPermissao(c,p).permitido).toBe(true)
    c.modulos.hub_vendas_gestao!.permitido=false
    expect(resolverPermissao(c,p).permitido).toBe(false)
  })
  it('Promoções vigente sem perfil fica pendente na proposta e preserva o acesso legado',()=>{
    const c=contexto();c.perfil=null;c.perfilConcessoes={};c.modulos={promocoes_mes_view:{ativo:true,permitido:false,somenteSuperadmin:false,modo:'comparacao'}}
    const p:PedidoPermissao={chave:CH['promocoes_mes.vigentes_visualizar'],modulo:'promocoes_mes_view',rota:'/promocoes-mes/view',gates:gates()}
    const r=resolverMigracao(c,p,legado);expect(r.efetiva).toBe(legado);expect(r.proposta?.permitido).toBe(false)
  })
})

describe('3. Contexto e atualização sem novo login', () => {
  it('compartilha a consulta apenas na mesma requisição e relê após invalidar', async () => {
    const carregar=vi.fn(async()=>contexto());const a=criarContextoPorRequisicao(carregar)
    await Promise.all([a.obter(),a.obter()]);expect(carregar).toHaveBeenCalledTimes(1)
    a.invalidar();await a.obter();expect(carregar).toHaveBeenCalledTimes(2)
    await criarContextoPorRequisicao(carregar).obter();expect(carregar).toHaveBeenCalledTimes(3)
  })
  it('adapter converte exceção em falha técnica', async()=>{
    const a=criarAutorizador(async()=>{throw Error('conteudo_sensivel')})
    expect(await a.exigir(pedido())).toEqual({permitido:false,motivo:'falha_leitura',status:503})
  })
  it('DTO não promove comparação a permissão efetiva',()=>{
    const dto=criarDTO('1',[{chave:CH['dashboard.visualizar'],aplicada:false,permitido:true}],100)
    expect(dto.capacidades).toEqual([]);expect(dto.somenteComparacao).toEqual([CH['dashboard.visualizar']])
  })
  it('store evita chamadas repetidas, revalida no foco e limpa em erro/logout',async()=>{
    const carregar=vi.fn(async()=>criarDTO('1',[],100));const s=criarSessaoPermissoes(carregar)
    await Promise.all([s.atualizar(),s.atualizar()]);expect(carregar).toHaveBeenCalledTimes(1)
    await s.atualizar();expect(carregar).toHaveBeenCalledTimes(1)
    await s.aoFoco();expect(carregar).toHaveBeenCalledTimes(2)
    carregar.mockRejectedValueOnce(Error('falha'));await s.invalidar();expect(s.obterEstado()).toEqual({estado:'erro',dados:null})
    s.sair();const buscasAntes=carregar.mock.calls.length
    await s.aoFoco();await s.invalidar();await s.aoAlterarVersao('evento_administrativo_atrasado')
    expect(s.obterEstado().estado).toBe('desconectado');expect(carregar).toHaveBeenCalledTimes(buscasAntes)
  })
  it('descarta resposta antiga após logout',async()=>{
    let concluir!:(v:ReturnType<typeof criarDTO>)=>void
    const s=criarSessaoPermissoes(()=>new Promise(r=>{concluir=r}))
    const p=s.atualizar();await Promise.resolve();s.sair();concluir(criarDTO('1',[]));await p
    expect(s.obterEstado()).toEqual({estado:'desconectado',dados:null})
  })
  it('invalida por versão e expira sem cache indefinido',async()=>{
    let agora=0;const carregar=vi.fn(async()=>criarDTO('1',[]));const s=criarSessaoPermissoes(carregar,100,()=>agora)
    await s.atualizar();await s.aoAlterarVersao('1');expect(carregar).toHaveBeenCalledTimes(1)
    agora=101;await s.atualizar();await s.aoAlterarVersao('2');expect(carregar).toHaveBeenCalledTimes(3)
  })
})

describe('4. Proposta de compatibilidade, sem aplicar concessões',()=>{
  it('só propõe direito confirmado nas três fontes',()=>{
    const r=gerarPropostaCompatibilidade({perfil:'gestao',ativo:true,modulos:['dashboard'],excecoes:[],evidencias:[{chave:CH['dashboard.visualizar'],interface:true,backend:true,regraConfirmada:true}]})
    expect(r.somentePrevia).toBe(true);expect(r.propostas.filter(p=>p.propor).map(p=>p.chave)).toEqual([CH['dashboard.visualizar']])
  })
  it('backend permissivo, deny e Promoções sem perfil permanecem para decisão',()=>{
    const r=gerarPropostaCompatibilidade({perfil:null,ativo:true,modulos:['dashboard'],excecoes:[{modulo:'dashboard',permitido:false}],evidencias:[{chave:CH['dashboard.visualizar'],interface:false,backend:true,regraConfirmada:true}]})
    expect(r.propostas.some(p=>p.propor)).toBe(false)
    expect(r.propostas.find(p=>p.chave===CH['promocoes_mes.vigentes_visualizar'])?.pendencias).toContain('leitores_ativos_inclusive_sem_perfil')
  })
})
