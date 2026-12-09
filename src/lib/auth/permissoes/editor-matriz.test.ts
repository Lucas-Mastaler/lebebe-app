import { describe, expect, it } from 'vitest'
import { CATALOGO_PERMISSOES, obterPermissao, type EntradaPermissao } from '../permissoes-app'
import { COLUNAS_MATRIZ, itensDaColuna } from './editor-matriz'
import { concedida, dependenciasInvalidas, estadoColetivo, filtrarEntradas, paginasDoCatalogo, proporAlteracao } from './editor-modelo'

const paginas = paginasDoCatalogo()
describe('Matriz compacta de permissões', () => {
  it('preserva as 92 chaves e distribui cada entrada uma única vez nas colunas', () => {
    const vistas = new Set<string>()
    for (const pagina of paginas) {
      const itens = COLUNAS_MATRIZ.flatMap(c => itensDaColuna(pagina, pagina.entradas, c.id))
      expect(itens.map(i => i.chave).sort()).toEqual(pagina.entradas.map(i => i.chave).sort())
      itens.forEach(i => vistas.add(i.chave))
    }
    expect([...vistas].sort()).toEqual(CATALOGO_PERMISSOES.map(p => p.chave).sort())
  })
  it('não inventa CRUD nem transforma cancelamento em exclusão', () => {
    const agenda = paginas.find(p => p.modulo === 'agendamentos')!
    for (const coluna of ['criar', 'editar', 'excluir'] as const) expect(itensDaColuna(agenda, agenda.entradas, coluna)).toEqual([])
    const recebimento = paginas.find(p => p.rota === '/recebimento')!
    expect(itensDaColuna(recebimento, recebimento.entradas, 'outras').map(i => i.chave)).toContain('recebimento.cancelar')
    expect(itensDaColuna(recebimento, recebimento.entradas, 'excluir')).toEqual([])
  })
  it('estado parcial da coluna conserva operações separadas', () => {
    const recebimento = paginas.find(p => p.rota === '/recebimento/[id]')!
    const itens = itensDaColuna(recebimento, recebimento.entradas, 'outras')
    const p = proporAlteracao({}, itens.filter(i => i.chave === 'recebimento.finalizar'), true)
    expect(estadoColetivo(p.proxima, itens.map(i => i.chave))).toBe('indeterminate')
    expect(p.proxima['recebimento.timer_operar']).toBeUndefined()
    expect(p.proxima['recebimento.visualizar']).toBe(true)
  })
  it('seleção de coluna filtrada não marca operação oculta não obrigatória', () => {
    const pagina = paginas.find(p => p.modulo === 'inteligencia_comercial')!
    const visiveis = filtrarEntradas(pagina, {}, {}, 'Adicionar observação', 'todas')
    const p = proporAlteracao({}, itensDaColuna(pagina, visiveis, 'criar'), true)
    expect(p.proxima['inteligencia_comercial.observacoes_criar']).toBe(true)
    expect(p.proxima['inteligencia_comercial.ia_executar']).toBeUndefined()
    expect(dependenciasInvalidas(p.proxima)).toEqual([])
  })
  it('habilitar ação compartilhada aproveita entrada válida sem abrir outra página', () => {
    const p = obterPermissao('atendimento_presencial.clientes_criar')!
    const entrada = p.entradas.find(e => e.modulo === 'atendimento_presencial_ficha')!
    const proposta = proporAlteracao({ 'atendimento_presencial.clientes_visualizar': true }, [{ chave: p.chave, entrada }], true)
    expect(proposta.proxima['atendimento_presencial_ficha.visualizar']).toBeUndefined()
    expect(proposta.proxima[p.chave]).toBe(true)
    expect(dependenciasInvalidas(proposta.proxima)).toEqual([])
  })
  it('retira dependentes indisponíveis e preserva capacidade com outra alternativa', () => {
    const pagina = paginas.find(p => p.modulo === 'atendimento_presencial_ficha')!
    const consulta = pagina.entradas.find(e => e.chave === 'atendimento_presencial_ficha.visualizar')!
    const atual = { 'atendimento_presencial_ficha.visualizar': true, 'atendimento_presencial.concluir': true, 'atendimento_presencial.clientes_visualizar': true, 'atendimento_presencial.clientes_criar': true } as const
    const p = proporAlteracao(atual, [consulta], false)
    expect(p.proxima['atendimento_presencial.concluir']).toBeUndefined()
    expect(p.proxima['atendimento_presencial.clientes_criar']).toBe(true)
    expect(dependenciasInvalidas(p.proxima)).toEqual([])
  })
  it('não escolhe arbitrariamente caminhos ambíguos e aceita a escolha inline', () => {
    // Entrada sintética para exercitar o contrato de alternativas futuras, sem alterar catálogo real.
    const entrada: EntradaPermissao = { id: 'teste-alternativas', modulo: 'dashboard', rota: '/dashboard', dependencias: ['atendimento_presencial.clientes_criar'], regrasPreservadas: '' }
    const itens = [{ chave: 'atendimento_presencial.concluir' as const, entrada }]
    const pendente = proporAlteracao({}, itens, true)
    expect(pendente.pendentes[0].opcoes).toHaveLength(2)
    expect(pendente.proxima['atendimento_presencial_ficha.visualizar']).toBeUndefined()
    expect(pendente.proxima['atendimento_presencial.clientes_visualizar']).toBeUndefined()
    const opcao = pendente.pendentes[0].opcoes.find(e => e.modulo === 'atendimento_presencial_ficha')!
    const escolhido = proporAlteracao({}, itens, true, { 'atendimento_presencial.clientes_criar': opcao.id })
    expect(escolhido.pendentes).toEqual([])
    expect(escolhido.proxima['atendimento_presencial_ficha.visualizar']).toBe(true)
    expect(escolhido.proxima['atendimento_presencial.clientes_visualizar']).toBeUndefined()
  })
  it('todos os cliques do catálogo atual são inequívocos e mantêm dependências', () => {
    for (const p of CATALOGO_PERMISSOES) for (const entrada of p.entradas) {
      const proposta = proporAlteracao({}, [{ chave: p.chave, entrada }], true)
      expect(proposta.pendentes).toEqual([])
      expect(dependenciasInvalidas(proposta.proxima)).toEqual([])
      expect(concedida(proposta.proxima, p.chave)).toBe(true)
    }
  })
})
