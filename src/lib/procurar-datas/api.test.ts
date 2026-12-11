import { beforeEach, expect, it, vi } from 'vitest'
import { NextResponse } from 'next/server'
import { validarAcessoProcurarDatas } from './api'
const mocks = vi.hoisted(() => ({ auth: vi.fn(), capacidade: vi.fn() }))
vi.mock('@/lib/auth/sgi-auth', () => ({ validateComercialUser: mocks.auth }))
vi.mock('@/lib/auth/permissoes/migracao-servidor', () => ({ exigirCapacidade: mocks.capacidade }))
vi.mock('./apps-script', () => ({ isTimeoutError: () => false }))
beforeEach(() => { vi.clearAllMocks(); mocks.auth.mockResolvedValue({ authorized: true, autenticacao: { ok: true } }); mocks.capacidade.mockResolvedValue(null) })
it('mantém laboratório sem contrato funcional no legado D-007', async () => {
  expect((await validarAcessoProcurarDatas()).response).toBeNull()
  expect(mocks.capacidade).not.toHaveBeenCalled()
})
it('exige a capacidade operacional explícita e reutiliza o Auth', async () => {
  const response = NextResponse.json({}, { status: 403 })
  mocks.capacidade.mockResolvedValue(response)
  expect((await validarAcessoProcurarDatas('procurar_datas.pesquisar')).response).toBe(response)
  expect(mocks.capacidade).toHaveBeenCalledWith({ ok: true }, 'procurar_datas.pesquisar')
  expect(mocks.auth).toHaveBeenCalledTimes(1)
})
it('não executa resolvedor quando o guard legado nega', async () => {
  mocks.auth.mockResolvedValue({ authorized: false })
  expect((await validarAcessoProcurarDatas('procurar_datas.pre_agendar')).response?.status).toBe(401)
  expect(mocks.capacidade).not.toHaveBeenCalled()
})
