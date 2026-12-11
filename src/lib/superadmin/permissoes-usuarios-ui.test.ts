import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import SuperAdminPageClient from '@/app/superadmin/PageClient'

const mocks = vi.hoisted(() => ({ permissoes: vi.fn() }))
vi.mock('@/lib/hooks/usePermissoes', () => ({ usePermissoes: mocks.permissoes }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams('tab=usuarios') }))
vi.mock('@/lib/supabase/client', () => ({ createClient: () => { throw Error('SSR fixture não pode acessar banco') } }))
const renderizar = (acessoTotal = false) => renderToStaticMarkup(createElement(SuperAdminPageClient, { initialTab: 'usuarios', acessoTotal, editorCapacidadesDev: false }))
const botaoAdicionar = (html: string) => {
  const texto = html.indexOf('Adicionar Usuário')
  const inicio = html.lastIndexOf('<button', texto)
  return html.slice(inicio, html.indexOf('>', inicio))
}
beforeEach(() => mocks.permissoes.mockReturnValue({ loading: false, error: false, capacidades: {} }))
describe('UI real de Usuários com projeção contextual', () => {
  it('modo legado sem false explícito mantém ação de adicionar disponível', () => {
    const html = renderizar()
    expect(botaoAdicionar(html)).not.toMatch(/\sdisabled=""/)
    expect(mocks.permissoes).toHaveBeenCalledWith({ modulo: 'superadmin_usuarios', rota: '/superadmin' })
  })
  it('negação só de criar desabilita a ação sem remover a consulta', () => {
    mocks.permissoes.mockReturnValue({ loading: false, error: false, capacidades: { 'usuarios.criar': false } })
    const html = renderizar()
    expect(html).toContain('Usuários Permitidos')
    expect(botaoAdicionar(html)).toMatch(/\sdisabled=""/)
  })
  it('consulta negada não renderiza o catálogo e conserva tabs administrativas somente para superadmin', () => {
    mocks.permissoes.mockReturnValue({ loading: false, error: false, capacidades: { 'superadmin_usuarios.visualizar': false } })
    const comum = renderizar()
    expect(comum).toContain('Acesso aos usuários não confirmado.')
    expect(comum).not.toContain('Usuários Permitidos')
    expect(comum).not.toContain('Adicionar Usuário')
    expect(comum).not.toContain('>Perfis</button>')
    const admin = renderizar(true)
    expect(admin).toContain('>Perfis</button>')
    expect(admin).toContain('>Auditoria</button>')
  })
})
