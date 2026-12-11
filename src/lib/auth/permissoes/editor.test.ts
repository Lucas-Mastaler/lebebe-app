import { describe, expect, it, vi } from 'vitest'
import { CATALOGO_PERMISSOES, obterPermissao } from '../permissoes-app'
import { consultaDaPagina, concedida, dependenciasInvalidas, diferenca, estadoColetivo, filtrarEntradas, paginasDoCatalogo, proporAlteracao } from './editor-modelo'
import { criarEditorStore, ErroEditor, type SnapshotPerfil, type TransporteEditor } from './editor-store'
import { criarTransporteDemonstracao } from './editor-fixtures'
import { demonstracaoHabilitada, editorDevHabilitado } from './editor-ambiente'

const item = (chave: Parameters<typeof obterPermissao>[0], modulo?: string) => {
  const p = obterPermissao(chave)!
  return { chave: p.chave, entrada: p.entradas.find(e => e.modulo === modulo) ?? p.entradas[0] }
}
const snapshot = (id: string): SnapshotPerfil => ({ perfilId: id, versao: 0, concessoes: {}, somenteLeitura: false, auditoria: [] })
function pendente<T>() { let resolver!: (v: T) => void; const promessa = new Promise<T>(r => { resolver = r }); return { promessa, resolver } }
function transporte(): TransporteEditor { return { listar: vi.fn(async () => []), carregar: vi.fn(async id => snapshot(id)), salvar: vi.fn(async () => ({ versao: 1 })) } }

describe('Editor: catálogo, filtros e dependências', () => {
  it('projeta exatamente as 92 chaves, sem lista manual', () => {
    const chaves = new Set(paginasDoCatalogo().flatMap(p => p.entradas.map(e => e.chave)))
    expect([...chaves].sort()).toEqual(CATALOGO_PERMISSOES.map(p => p.chave).sort())
  })
  it('acesso geral usa a consulta canônica da página, sem confundir consulta de cliente ou anexo', () => {
    for (const modulo of ['atendimento_presencial_ficha', 'pedidos_personalizados_novo']) expect(consultaDaPagina(paginasDoCatalogo().find(p => p.modulo === modulo)!)?.chave).toBe(`${modulo}.visualizar`)
  })
  it.each(['atendimento_presencial_ficha', 'atendimento_presencial_clientes'])('Clientes usa uma entrada alternativa %s', modulo => {
    const proposta = proporAlteracao({}, [item('atendimento_presencial.clientes_criar', modulo)], true)
    expect(dependenciasInvalidas(proposta.proxima)).toEqual([])
    expect(proposta.adicionadas).toHaveLength(2)
    expect(proposta.proxima[modulo === 'atendimento_presencial_ficha' ? 'atendimento_presencial.clientes_visualizar' : 'atendimento_presencial_ficha.visualizar']).toBeUndefined()
  })
  it('mantém ação compartilhada se outra entrada ainda é válida', () => {
    const c = { 'atendimento_presencial_ficha.visualizar': true, 'atendimento_presencial.clientes_visualizar': true, 'atendimento_presencial.clientes_criar': true } as const
    const p = proporAlteracao(c, [item('atendimento_presencial_ficha.visualizar')], false)
    expect(p.proxima['atendimento_presencial.clientes_criar']).toBe(true)
  })
  it('revoga dependentes sem alternativa e mostra a consequência', () => {
    const c = proporAlteracao({}, [item('atendimento_presencial.concluir')], true).proxima
    const p = proporAlteracao(c, [item('atendimento_presencial_ficha.visualizar')], false)
    expect(p.removidas).toContain('atendimento_presencial.concluir')
    expect(dependenciasInvalidas(p.proxima)).toEqual([])
  })
  it('gestão Hub inclui consulta sem concessão equivalente duplicada', () => {
    const p = proporAlteracao({}, [item('hub_vendas_gestao.fila_operar')], true)
    expect(concedida(p.proxima, 'hub_vendas_recuperacao.visualizar')).toBe(true)
    expect(p.proxima['hub_vendas_recuperacao.visualizar']).toBeUndefined()
    expect(dependenciasInvalidas(p.proxima)).toEqual([])
  })
  it('estado coletivo distingue vazio, parcial e completo', () => {
    const keys = ['dashboard.visualizar', 'agendamentos.visualizar'] as const
    expect(estadoColetivo({}, [...keys])).toBe(false)
    expect(estadoColetivo({ 'dashboard.visualizar': true }, [...keys])).toBe('indeterminate')
    expect(estadoColetivo({ 'dashboard.visualizar': true, 'agendamentos.visualizar': true }, [...keys])).toBe(true)
  })
  it('busca local cobre nome, módulo, descrição e ignora acentos', () => {
    const paginas = paginasDoCatalogo()
    for (const busca of ['cadastrar cliente', 'atendimento_presencial_clientes', 'Consultar e selecionar cliente']) expect(paginas.flatMap(p => filtrarEntradas(p, {}, {}, busca, 'todas')).length).toBeGreaterThan(0)
  })
  it('filtros distinguem habilitadas, bloqueadas e alteradas sem mutar o rascunho', () => {
    const pagina = paginasDoCatalogo().find(p => p.modulo === 'dashboard')!
    const c = { 'dashboard.visualizar': true } as const
    expect(filtrarEntradas(pagina, c, {}, '', 'habilitadas')).toHaveLength(1)
    expect(filtrarEntradas(pagina, c, {}, '', 'bloqueadas')).toHaveLength(0)
    expect(filtrarEntradas(pagina, c, {}, '', 'alteradas')).toHaveLength(1)
    expect(c).toEqual({ 'dashboard.visualizar': true })
  })
  it('seleção coletiva afeta somente os itens visíveis e revela dependências adicionais', () => {
    const pagina = paginasDoCatalogo().find(p => p.modulo === 'atendimento_presencial_clientes')!
    const visiveis = filtrarEntradas(pagina, {}, {}, 'Cadastrar cliente', 'todas')
    const p = proporAlteracao({}, visiveis, true)
    expect(p.adicionadas).toContain('atendimento_presencial.clientes_visualizar')
    expect(p.proxima['atendimento_presencial.clientes_editar']).toBeUndefined()
  })
  it('todo item habilitado isoladamente gera um conjunto consistente', () => {
    for (const p of CATALOGO_PERMISSOES) for (const entrada of p.entradas) expect(dependenciasInvalidas(proporAlteracao({}, [{ chave: p.chave, entrada }], true).proxima)).toEqual([])
  })
})

describe('Editor: seleção, concorrência e persistência', () => {
  it('A lento não sobrescreve B rápido', async () => {
    const t = transporte(), a = pendente<SnapshotPerfil>()
    vi.mocked(t.carregar).mockImplementation(id => id === 'A' ? a.promessa : Promise.resolve(snapshot(id)))
    const s = criarEditorStore(t), primeira = s.selecionar('A')
    await s.selecionar('B'); a.resolver(snapshot('A')); await primeira
    expect(s.obter().perfilId).toBe('B'); expect(s.obter().estado).toBe('pronto')
  })
  it('erro atrasado não contamina B', async () => {
    const t = transporte(), a = pendente<SnapshotPerfil>()
    vi.mocked(t.carregar).mockImplementation(id => id === 'A' ? a.promessa.then(() => { throw Error() }) : Promise.resolve(snapshot(id)))
    const s = criarEditorStore(t), primeira = s.selecionar('A')
    await s.selecionar('B'); a.resolver(snapshot('A')); await primeira
    expect(s.obter().erro).toBeNull()
  })
  it('rejeita snapshot de outro perfil', async () => {
    const t = transporte(); vi.mocked(t.carregar).mockResolvedValue(snapshot('errado'))
    const s = criarEditorStore(t); await s.selecionar('A'); expect(s.obter().estado).toBe('erro')
  })
  it('troca de perfil exige descarte explícito quando há edição', async () => {
    const s = criarEditorStore(transporte()); await s.selecionar('A'); s.editar({ 'dashboard.visualizar': true })
    expect(await s.selecionar('B')).toBe(false); expect(s.obter().perfilId).toBe('A')
    expect(await s.selecionar('B', true)).toBe(true)
  })
  it('duplo clique faz uma única escrita e bloqueia troca/edição durante save', async () => {
    const t = transporte(), save = pendente<{ versao: number }>()
    vi.mocked(t.salvar).mockReturnValue(save.promessa)
    const s = criarEditorStore(t); await s.selecionar('A'); s.editar({ 'dashboard.visualizar': true })
    const primeira = s.salvar(); expect(await s.salvar()).toBe(false); expect(await s.selecionar('B', true)).toBe(false)
    s.editar({}); save.resolver({ versao: 1 }); await primeira
    expect(t.salvar).toHaveBeenCalledTimes(1); expect(s.obter().rascunho['dashboard.visualizar']).toBe(true)
  })
  it.each([403, 500, 503])('falha %s preserva rascunho, perfil e versão', async status => {
    const t = transporte(); vi.mocked(t.salvar).mockRejectedValue(new ErroEditor(status, 'interno'))
    const s = criarEditorStore(t); await s.selecionar('A'); s.editar({ 'dashboard.visualizar': true }); await s.salvar()
    expect(s.obter()).toMatchObject({ perfilId: 'A', versao: 0, salvando: false, rascunho: { 'dashboard.visualizar': true } })
  })
  it('409 preserva edição e impede sobrescrita automática ou novo save', async () => {
    const t = transporte(); vi.mocked(t.salvar).mockRejectedValue(new ErroEditor(409, 'conflito'))
    const s = criarEditorStore(t); await s.selecionar('A'); s.editar({ 'dashboard.visualizar': true }); await s.salvar(); await s.salvar()
    expect(s.obter().conflito).toBe(true); expect(t.salvar).toHaveBeenCalledTimes(1)
    expect(await s.selecionar('A')).toBe(false)
  })
  it('não salva perfis reais somente leitura ou conjunto inconsistente', async () => {
    const t = transporte(); vi.mocked(t.carregar).mockResolvedValue({ ...snapshot('A'), somenteLeitura: true })
    const s = criarEditorStore(t); await s.selecionar('A'); s.editar({ 'dashboard.visualizar': true }); expect(await s.salvar()).toBe(false)
    await s.selecionar('B', true); s.editar({ 'atendimento_presencial.concluir': true }); expect(await s.salvar()).toBe(false)
    expect(t.salvar).not.toHaveBeenCalled()
  })
  it('sucesso usa versão retornada e limpa apenas o estado salvo', async () => {
    const s = criarEditorStore(transporte()); await s.selecionar('A'); s.editar({ 'dashboard.visualizar': true }); expect(await s.salvar()).toBe(true)
    expect(s.obter()).toMatchObject({ versao: 1, salvo: true }); expect(diferenca(s.obter().base, s.obter().rascunho).adicionadas).toEqual([])
  })
  it('demonstração isola perfis, audita e respeita versão', async () => {
    const t = criarTransporteDemonstracao(); await t.salvar('demo-gestao', 0, { 'dashboard.visualizar': true })
    expect((await t.carregar('demo-gestao')).auditoria[0].adicionadas).toEqual(['dashboard.visualizar'])
    expect((await t.carregar('demo-pos-venda')).concessoes).toEqual({})
    await expect(t.salvar('demo-gestao', 0, {})).rejects.toMatchObject({ status: 409 })
  })
})

describe('Isolamento do editor', () => {
  const env = { NODE_ENV: 'development', LEBEBE_ENV: 'development', LEBEBE_EXPECTED_SUPABASE_REF: 'lwsahhiivxewvwlctppx', LEBEBE_PERFIS_EDITOR: 'true', LEBEBE_PERFIS_DEMO: 'true' } as NodeJS.ProcessEnv
  it('demonstração exige desenvolvimento explícito e loopback', () => {
    expect(demonstracaoHabilitada('127.0.0.1:3104', env)).toBe(true)
    expect(demonstracaoHabilitada('externo:3104', env)).toBe(false)
    expect(editorDevHabilitado({ ...env, NODE_ENV: 'production' })).toBe(false)
    expect(editorDevHabilitado({ ...env, VERCEL: '1' })).toBe(false)
    expect(editorDevHabilitado({ ...env, LEBEBE_PERFIS_EDITOR: '' })).toBe(false)
  })
})
