import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import PageClient from './PageClient'

const mocks = vi.hoisted(() => ({ permissoes: vi.fn() }))
vi.mock('@/lib/hooks/usePermissoes', () => ({ usePermissoes: mocks.permissoes }))
beforeEach(() => vi.clearAllMocks())

describe('projecao de leitura da tela automatica', () => {
  it('loading nao mostra dados ou comandos', () => {
    mocks.permissoes.mockReturnValue({ loading: true, error: false, capacidades: {} })
    expect(renderToStaticMarkup(createElement(PageClient))).toBe('')
  })
  it.each([{ error: false, capacidades: { 'pos_venda_atendimento_automatico.visualizar': false } }, { error: true, capacidades: {} }])('leitura nao confirmada oculta a tela e preserva erro explicito', estado => {
    mocks.permissoes.mockReturnValue({ loading: false, ...estado })
    const html = renderToStaticMarkup(createElement(PageClient))
    expect(html).toContain('Acesso ao atendimento automático não confirmado.')
    expect(html).not.toContain('Atualizar')
    expect(html).not.toContain('Bloquear cliente')
    expect(mocks.permissoes).toHaveBeenCalledWith({ modulo: 'pos_venda_atendimento_automatico', rota: '/pos-venda/atendimento-automatico' })
  })
  it('capacidade ausente continua legada e mantem a tela existente', () => {
    mocks.permissoes.mockReturnValue({ loading: false, error: false, capacidades: {} })
    expect(renderToStaticMarkup(createElement(PageClient))).toContain('Atendimento Automático Pós-Venda')
  })
})
