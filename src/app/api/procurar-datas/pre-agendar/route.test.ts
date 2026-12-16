import { beforeEach, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { POST } from './route'

const mocks = vi.hoisted(() => ({ acesso: vi.fn(), provedor: vi.fn(), auditoria: vi.fn() }))
vi.mock('@/lib/procurar-datas/api', () => ({
  validarAcessoProcurarDatas: mocks.acesso,
  respostaErroProcurarDatas: () => NextResponse.json({ ok: false }, { status: 503 }),
}))
vi.mock('@/lib/procurar-datas/apps-script', () => ({ chamarAppsScriptProcurarDatas: mocks.provedor }))
vi.mock('@/lib/procurar-datas/v2/auditoria-pre-agendamento', () => ({ registrarAuditoriaPreAgendamento: mocks.auditoria }))

const pedido = () => new NextRequest('http://local/api/procurar-datas/pre-agendar', {
  method: 'POST', body: JSON.stringify({
    cand: { dateISO: '2026-12-11', tipo: 'normal' },
    meta: { autoria: { id: 'forjado', email: 'forjado@example.invalid' } },
  }),
})
beforeEach(() => {
  vi.clearAllMocks()
  mocks.acesso.mockResolvedValue({ auth: { userId: 'homologacao', email: 'homologacao@example.invalid' }, response: null })
  mocks.provedor.mockResolvedValue({ ok: true, titulo: 'TESTE', eventLink: 'https://example.invalid/evento' })
  mocks.auditoria.mockResolvedValue({ sucesso: true })
})

it.each([401, 403, 503])('nega %s antes de ler payload ou executar provedor/auditoria', async status => {
  mocks.acesso.mockResolvedValue({ auth: {}, response: NextResponse.json({ ok: false }, { status }) })
  const req = pedido(), ler = vi.spyOn(req, 'json')
  expect((await POST(req)).status).toBe(status)
  expect(mocks.acesso).toHaveBeenCalledWith('procurar_datas.pre_agendar')
  expect(ler).not.toHaveBeenCalled()
  expect(mocks.provedor).not.toHaveBeenCalled()
  expect(mocks.auditoria).not.toHaveBeenCalled()
})

it('preserva autoria da sessão e o protocolo existente sob capacidade permitida, com provedor simulado', async () => {
  expect((await POST(pedido())).status).toBe(200)
  const autoria = { id: 'homologacao', email: 'homologacao@example.invalid', nome: 'homologacao', origemAutoria: 'sessao_app' }
  expect(mocks.provedor).toHaveBeenCalledTimes(1)
  expect(mocks.provedor).toHaveBeenCalledWith('ApiPreAgendarDireto', [
    { dateISO: '2026-12-11', tipo: 'normal' }, { autoria },
  ], { rota: 'pre-agendar', timeoutMs: 60_000 })
  expect(mocks.auditoria).toHaveBeenCalledWith(expect.objectContaining({
    userId: autoria.id, userEmail: autoria.email,
    payloadPreAgendamento: expect.objectContaining({ meta: { autoria } }),
  }))
})
