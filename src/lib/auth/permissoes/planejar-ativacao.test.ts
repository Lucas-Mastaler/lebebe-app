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
  it('não transforma P em grant nem deny e aceita contrato D-026 resolvido',()=>{
    const proposta=prepararPropostaCarga([
      {chave:'dashboard.visualizar',estado:'C',fontes:['guard'],restricoes:[]},
      {chave:'agendamentos.visualizar',estado:'P',fontes:[],restricoes:[]},
      {chave:'pedidos_personalizados.status_alterar',estado:'C',fontes:['matriz'],restricoes:[]},
    ])
    expect(proposta.concessoes).toEqual({'dashboard.visualizar':true,'pedidos_personalizados.status_alterar':true});expect(proposta.pendentes).toEqual(['agendamentos.visualizar']);expect(proposta.somenteProposta).toBe(true)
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

describe('pré-condição técnica do plano Gmail agrupado', () => {
  const entradas = [
    { chave: 'recebimento.nfe_importar', consulta: 'recebimento.visualizar', modulo: 'recebimento', rota: '/recebimento' },
    { chave: 'pos_venda.nfe_importar', consulta: 'pos_venda.visualizar', modulo: 'pos_venda', rota: '/pos-venda/importar-nfe' },
  ] as const
  const planoGmail = (): PlanoAtivacaoIsolada => ({ ...plano(), lotes: entradas.map(e => ({ modulo: e.modulo, modo: 'aplicacao', chaves: [e.chave], camadasHomologadas: true })) })
  const contextoGmail = (): ContextoPermissoes & { versao: string } => ({ ...contexto(),
    registradas: entradas.flatMap(e => [e.chave, e.consulta]),
    perfilConcessoes: Object.fromEntries(entradas.flatMap(e => [[e.chave, true], [e.consulta, true]])),
    modulos: Object.fromEntries(entradas.map(e => [e.modulo, { ativo: true, permitido: true, somenteSuperadmin: false, modo: 'legado' }])),
  })
  const ensaiarGmail = (entrada: typeof entradas[number], config: PlanoAtivacaoIsolada | null = planoGmail(), extra: Partial<Parameters<typeof ensaiarAtivacaoControlada>[0]> = {}) => ensaiar({
    pedido: { chave: entrada.chave, modulo: entrada.modulo, rota: entrada.rota, gates: { ...gates, whitelist: { aplica: true, permitido: true } } },
    contexto: contextoGmail(), plano: config, ...extra,
  })

  it.each(entradas)('$chave exige o outro módulo preparado no mesmo plano', entrada => {
    const config = planoGmail()
    config.lotes = config.lotes.filter(l => l.modulo === entrada.modulo)
    expect(() => ensaiarGmail(entrada, config)).toThrow('grupo_gmail_nao_preparado')
  })
  it.each(entradas)('$chave rejeita contraparte em comparação, lote inválido, sem homologação ou P', entrada => {
    const contraparte = entradas.find(e => e.modulo !== entrada.modulo)!
    for (const alterar of [
      (p: PlanoAtivacaoIsolada) => { p.lotes = p.lotes.map(l => l.modulo === contraparte.modulo ? { ...l, modo: 'comparacao' } : l) },
      (p: PlanoAtivacaoIsolada) => { p.lotes = p.lotes.map(l => l.modulo === contraparte.modulo ? { ...l, chaves: [contraparte.consulta] } : l) },
      (p: PlanoAtivacaoIsolada) => { p.lotes = p.lotes.map(l => l.modulo === contraparte.modulo ? { ...l, chaves: [contraparte.chave, contraparte.chave] } : l) },
      (p: PlanoAtivacaoIsolada) => { p.lotes = p.lotes.map(l => l.modulo === contraparte.modulo ? { ...l, chaves: [contraparte.chave, 'dashboard.visualizar'] } : l) },
      (p: PlanoAtivacaoIsolada) => { p.lotes = p.lotes.map(l => l.modulo === contraparte.modulo ? { ...l, camadasHomologadas: false } : l) },
      (p: PlanoAtivacaoIsolada) => { p.pendentesPorCanario = { canario: [contraparte.chave] } },
    ]) {
      const config = planoGmail(); alterar(config)
      expect(() => ensaiarGmail(entrada, config)).toThrow('grupo_gmail_nao_preparado')
    }
  })
  it.each(entradas)('$chave exige a própria homologação e revisão do plano', entrada => {
    expect(() => ensaiarGmail(entrada, { ...planoGmail(), revisaoHumana: '' })).toThrow('plano_invalido')
    expect(() => ensaiarGmail(entrada, { ...planoGmail(), versaoEsperada: 'outra' })).toThrow('versao_divergente')
    const config = planoGmail()
    config.lotes = config.lotes.map(l => l.modulo === entrada.modulo ? { ...l, camadasHomologadas: false } : l)
    expect(() => ensaiarGmail(entrada, config)).toThrow('camadas_nao_homologadas')
  })
  it.each(entradas)('$chave com os dois lotes preparados não exige grant na contraparte', entrada => {
    const contraparte = entradas.find(e => e.modulo !== entrada.modulo)!
    const base = contextoGmail()
    const ctx = { ...base, perfilConcessoes: { ...base.perfilConcessoes, [contraparte.chave]: false } }
    expect(ensaiarGmail(entrada, planoGmail(), { contexto: ctx }).resultado).toMatchObject({ modo: 'aplicacao', efetiva: { permitido: true } })
    const semConcessao = { ...ctx, perfilConcessoes: { ...ctx.perfilConcessoes, [entrada.chave]: false } }
    expect(ensaiarGmail(entrada, planoGmail(), { contexto: semConcessao }).resultado).toMatchObject({ modo: 'aplicacao', efetiva: { permitido: false } })
    expect(ensaiarGmail(entrada, null, { contexto: ctx }).resultado).toMatchObject({ modo: 'legado', efetiva: { permitido: true } })
  })
  it.each(entradas)('$chave em comparação ou P preserva o legado sem exigir agrupamento', entrada => {
    const config = planoGmail()
    config.lotes = config.lotes.filter(l => l.modulo === entrada.modulo).map(l => ({ ...l, modo: 'comparacao', camadasHomologadas: false }))
    expect(ensaiarGmail(entrada, config).resultado).toMatchObject({ modo: 'comparacao', efetiva: { permitido: true } })
    config.lotes = config.lotes.map(l => ({ ...l, modo: 'aplicacao' }))
    config.pendentesPorCanario = { canario: [entrada.chave] }
    expect(ensaiarGmail(entrada, config).resultado).toMatchObject({ modo: 'legado', efetiva: { permitido: true } })
  })
  it.each(entradas)('$chave sem aplicação efetiva conserva TTL, canário e chave fora do lote', entrada => {
    const config = planoGmail(); config.lotes = config.lotes.filter(l => l.modulo === entrada.modulo)
    for (const p of [null, { ...config, expiraEm: agora - 1 }, { ...config, canarios: ['outro'] },
      { ...config, lotes: config.lotes.map(l => ({ ...l, chaves: [entrada.consulta] })) }]) {
      expect(ensaiarGmail(entrada, p).resultado).toMatchObject({ modo: 'legado', efetiva: { permitido: true } })
    }
  })
})
