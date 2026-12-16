import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { CelulaObservacao } from '@/components/chamados/CelulaObservacao'
import ConfiguracoesPage, { LinhaConfig } from '@/app/configuracoes/procurar-datas/PageClient'
import AutomaticoPage from '@/app/pos-venda/atendimento-automatico/PageClient'

const mocks = vi.hoisted(() => ({ permissoes: vi.fn(), salvar: vi.fn() }))
vi.mock('@/lib/hooks/usePermissoes', () => ({ usePermissoes: mocks.permissoes }))
vi.mock('@/components/design-system', async importOriginal => {
  const real = await importOriginal<typeof import('@/components/design-system')>()
  // Executa o rowActions real com duas sessões sintéticas; nenhum efeito/fetch.
  return { ...real, ResponsiveTable: ({ rowActions }: { rowActions?: (row: unknown) => ReactNode }) =>
    createElement('div', null, ...[
      { id: 'ativa', status: 'ativa', bloqueio_permanente: false },
      { id: 'bloqueada', status: 'bloqueado_permanente', bloqueio_permanente: true },
    ].map(row => createElement('div', { key: row.id }, rowActions?.(row)))) }
})

const estado = (capacidades: Partial<Record<string, boolean>> = {}, loading = false, error = false) => ({ capacidades, loading, error })
const item = { chave: 'KM ADICIONAL MAX NA ROTA', valor: '2000', tipo: 'distance_m' as const, status_comparacao: 'igual' as const, valor_supabase: '2000' }
const observacao = () => renderToStaticMarkup(createElement(CelulaObservacao, { contactId: 'teste_permissoes:contato', valor: 'Nota sintética', onSalvar: mocks.salvar }))
const linha = (alteracoes: Partial<typeof item> = {}, bancovazio = false) => renderToStaticMarkup(createElement(LinhaConfig, { item: { ...item, ...alteracoes }, bancovazio, onSalvo: mocks.salvar }))

beforeEach(() => {
  vi.clearAllMocks()
  mocks.permissoes.mockReturnValue(estado())
})

describe('D-026: controles de ações usam projeção editável, sem lista de perfis', () => {
  it.each([
    estado({ 'chamados_finalizados.observacoes_editar': false }),
    estado({ 'chamados_finalizados.visualizar': false }), estado({}, true), estado({}, false, true),
  ])('observação fica somente leitura quando edição não confirmada: %j', permissao => {
    mocks.permissoes.mockReturnValue(permissao)
    const html = observacao()
    expect(html).toContain('Nota sintética')
    expect(html).not.toContain('Clique para editar')
    expect(html).not.toContain('lucide-pencil')
    expect(mocks.salvar).not.toHaveBeenCalled()
  })
  it.each([{}, { 'chamados_finalizados.observacoes_editar': true }])('observação preserva edição no legado/allow %j', capacidades => {
    mocks.permissoes.mockReturnValue(estado(capacidades))
    expect(observacao()).toContain('Clique para editar')
    expect(mocks.permissoes).toHaveBeenCalledWith({ modulo: 'chamados_finalizados', rota: '/chamados-finalizados' })
  })
  it.each([estado({ 'configuracoes_procurar_datas.editar': false }), estado({}, true), estado({}, false, true)])(
    'configuração preserva valor sem botão de edição quando não confirmada %j', permissao => {
      mocks.permissoes.mockReturnValue(permissao)
      const html = linha()
      expect(html).toContain('2 km')
      expect(html).not.toContain('title="Editar"')
    })
  it.each([{}, { 'configuracoes_procurar_datas.editar': true }])('configuração mantém edição legada/allow %j', capacidades => {
    mocks.permissoes.mockReturnValue(estado(capacidades))
    expect(linha()).toContain('title="Editar"')
    expect(mocks.permissoes).toHaveBeenCalledWith({ modulo: 'configuracoes_procurar_datas', rota: '/configuracoes/procurar-datas' })
  })
  it('capacidade não remove whitelist/banco vazio da edição de parâmetros', () => {
    expect(linha({ chave: 'NÃO EDITÁVEL' })).not.toContain('title="Editar"')
    expect(linha({}, true)).not.toContain('title="Editar"')
  })
  it.each([estado({ 'configuracoes_procurar_datas.importar': false }), estado({}, true), estado({}, false, true)])(
    'importação não aparece quando capacidade não confirmada %j', permissao => {
      mocks.permissoes.mockReturnValue(permissao)
      expect(renderToStaticMarkup(createElement(ConfiguracoesPage))).not.toContain('Importar configuração da planilha')
    })
  it.each([{}, { 'configuracoes_procurar_datas.importar': true }])('importação mantém controle legado/allow %j', capacidades => {
    mocks.permissoes.mockReturnValue(estado(capacidades))
    expect(renderToStaticMarkup(createElement(ConfiguracoesPage))).toContain('Importar configuração da planilha')
  })
  it('negação de consulta oculta página e edição mesmo com ações true', () => {
    mocks.permissoes.mockReturnValue(estado({ 'configuracoes_procurar_datas.visualizar': false,
      'configuracoes_procurar_datas.editar': true, 'configuracoes_procurar_datas.importar': true }))
    const html = renderToStaticMarkup(createElement(ConfiguracoesPage))
    expect(html).toContain('Acesso às configurações não confirmado.')
    expect(html).not.toContain('Importar configuração da planilha')
    expect(linha()).not.toContain('title="Editar"')
  })
  it('falha de leitura de permissões não mostra página de configuração', () => {
    mocks.permissoes.mockReturnValue(estado({}, false, true))
    expect(renderToStaticMarkup(createElement(ConfiguracoesPage))).toContain('Acesso às configurações não confirmado.')
  })
  it('loading de permissões não monta a página de configuração', () => {
    mocks.permissoes.mockReturnValue(estado({}, true))
    expect(renderToStaticMarkup(createElement(ConfiguracoesPage))).toBe('')
  })
  it('bloqueio_cliente nega tanto bloquear quanto desbloquear, mantendo24h e parar', () => {
    mocks.permissoes.mockReturnValue(estado({ 'pos_venda_atendimento_automatico.bloqueio_cliente': false }))
    const html = renderToStaticMarkup(createElement(AutomaticoPage))
    expect(html).not.toContain('aria-label="Bloquear cliente permanentemente"')
    expect(html).not.toContain('aria-label="Desbloquear cliente"')
    expect(html).toContain('aria-label="Bloquear 24h"')
    expect(html).toContain('aria-label="Parar atendimento"')
  })
  it.each([
    ['pos_venda_atendimento_automatico.bloqueio_temporario', 'Bloquear 24h'],
    ['pos_venda_atendimento_automatico.parar', 'Parar atendimento'],
  ])('nega só o controle %s e conserva os demais', (chave, label) => {
    mocks.permissoes.mockReturnValue(estado({ [chave]: false }))
    const html = renderToStaticMarkup(createElement(AutomaticoPage))
    expect(html).not.toContain(`aria-label="${label}"`)
    expect(html).toContain('aria-label="Bloquear cliente permanentemente"')
    expect(html).toContain('aria-label="Desbloquear cliente"')
  })
  it('capacidade ausente mantém todos os comandos legados com estados existentes', () => {
    const html = renderToStaticMarkup(createElement(AutomaticoPage))
    for (const label of ['Bloquear cliente permanentemente', 'Desbloquear cliente', 'Bloquear 24h', 'Parar atendimento']) expect(html).toContain(`aria-label="${label}"`)
  })
})
