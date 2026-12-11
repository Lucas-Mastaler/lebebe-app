import { beforeEach, expect, it, vi } from 'vitest'
import { NextResponse } from 'next/server'
import { validarAcessoComercial } from './acesso'
const mocks = vi.hoisted(() => ({ auth: vi.fn(), criar: vi.fn(), exigir: vi.fn() }))
vi.mock('@/lib/auth/sgi-auth', () => ({ validateComercialUser: mocks.auth }))
vi.mock('@/lib/auth/permissoes/migracao-servidor', () => ({ criarMigracaoServidor: mocks.criar }))
beforeEach(() => { vi.clearAllMocks(); mocks.criar.mockReturnValue({ exigir: mocks.exigir }); mocks.exigir.mockResolvedValue(null) })
it('preserva negação legada antes do núcleo', async () => {
  mocks.auth.mockResolvedValue({ authorized: false })
  const resultado = await validarAcessoComercial('inteligencia_comercial.visualizar')
  expect(resultado.ok).toBe(false)
  expect(mocks.criar).not.toHaveBeenCalled()
})
it('reutiliza exatamente a identidade já confirmada pelo Auth', async () => {
  const autenticacao = { ok: true, user: { id: 'auth' }, allowedUser: { id: 'permitido' } }
  mocks.auth.mockResolvedValue({ authorized: true, autenticacao })
  expect((await validarAcessoComercial('inteligencia_comercial.visualizar')).ok).toBe(true)
  expect(mocks.auth).toHaveBeenCalledTimes(1)
  expect(mocks.criar).toHaveBeenCalledWith(autenticacao)
  expect(mocks.exigir).toHaveBeenCalledWith('inteligencia_comercial.visualizar')
})
it('mantém indisponibilidade técnica sem convertê-la em permissão ou 403', async () => {
  mocks.auth.mockResolvedValue({ authorized: true, autenticacao: {} })
  mocks.exigir.mockResolvedValue(NextResponse.json({ ok: false }, { status: 503 }))
  const resultado = await validarAcessoComercial('inteligencia_comercial.ia_visualizar')
  expect(resultado.ok ? null : resultado.response.status).toBe(503)
})
