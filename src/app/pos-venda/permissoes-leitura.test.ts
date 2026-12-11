import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextResponse } from 'next/server'
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access'
import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import PosVendaPage from './page'
import AtendimentoAutomaticoPage from './atendimento-automatico/page'
import ImportarNfePage from './importar-nfe/page'
import ImportarNfeMaticPage from './importar-nfe-matic/page'

vi.mock('@/lib/auth/module-access', () => ({ checkModuleAndWindowAccess: vi.fn() }))
vi.mock('@/lib/auth/permissoes/migracao-servidor', async original => ({ ...await original<typeof import('@/lib/auth/permissoes/migracao-servidor')>(), exigirCapacidade: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: (path: string) => { throw new Error(`redirect:${path}`) } }))
vi.mock('./atendimento-automatico/PageClient', () => ({ default: () => null }))
vi.mock('./importar-nfe/PageClient', () => ({ default: () => null }))
vi.mock('./importar-nfe-matic/PageClient', () => ({ default: () => null }))
const auth = { ok: true, user: { id: 'fixture' }, email: 'fixture@example.invalid', allowedUser: { id: 'fixture', ativo: true, role: 'user' } }
const paginas = [
  { pagina: PosVendaPage, modulo: 'pos_venda', rota: '/pos-venda', chave: 'pos_venda.visualizar' },
  { pagina: AtendimentoAutomaticoPage, modulo: 'pos_venda_atendimento_automatico', rota: '/pos-venda/atendimento-automatico', chave: 'pos_venda_atendimento_automatico.visualizar' },
  { pagina: ImportarNfePage, modulo: 'pos_venda', rota: '/pos-venda/importar-nfe', chave: 'pos_venda.nfe_importar' },
  { pagina: ImportarNfeMaticPage, modulo: 'pos_venda', rota: '/pos-venda/importar-nfe-matic', chave: 'pos_venda.nfe_importar' },
] as const

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(checkModuleAndWindowAccess).mockResolvedValue({ ok: true, moduleAccess: auth, windowAccess: { ok: true } } as never)
  vi.mocked(exigirCapacidade).mockResolvedValue(null)
})

describe.each(paginas)('leitura da pagina $modulo', ({ pagina, modulo, rota, chave }) => {
  it.each(['/acesso-negado', '/fora-do-horario'] as const)('conserva guard legado %s antes da capacidade', async redirectTo => {
    vi.mocked(checkModuleAndWindowAccess).mockResolvedValue({ ok: false, reason: redirectTo === '/fora-do-horario' ? 'window' : 'module', redirectTo })
    await expect(pagina()).rejects.toThrow(`redirect:${redirectTo}`)
    expect(checkModuleAndWindowAccess).toHaveBeenCalledWith(modulo)
    expect(exigirCapacidade).not.toHaveBeenCalled()
  })
  it.each([403, 503])('nega decisao %i do adapter sem criar pagina alternativa', async status => {
    vi.mocked(exigirCapacidade).mockResolvedValue(NextResponse.json({ ok: false, message:'Acesso negado' }, { status }))
    await expect(pagina()).rejects.toThrow('redirect:/acesso-negado')
    expect(exigirCapacidade).toHaveBeenCalledWith(auth, chave, gatesConsulta(true), { modulo, rota })
  })
})

it('landing autorizada preserva redirecionamento legado para importar-nfe', async () => {
  await expect(PosVendaPage()).rejects.toThrow('redirect:/pos-venda/importar-nfe')
  expect(exigirCapacidade).toHaveBeenCalledWith(auth, 'pos_venda.visualizar', gatesConsulta(true), { modulo: 'pos_venda', rota: '/pos-venda' })
})
it('pagina automatica autorizada conserva o cliente existente', async () => {
  expect((await AtendimentoAutomaticoPage()).type).toBeTypeOf('function')
  expect(exigirCapacidade).toHaveBeenCalledWith(auth, 'pos_venda_atendimento_automatico.visualizar', gatesConsulta(true), { modulo: 'pos_venda_atendimento_automatico', rota: '/pos-venda/atendimento-automatico' })
})
it.each([ImportarNfePage,ImportarNfeMaticPage])('importação autorizada conserva cliente e rota existentes',async pagina=>{
  expect((await pagina()).type).toBeTypeOf('function')
})
