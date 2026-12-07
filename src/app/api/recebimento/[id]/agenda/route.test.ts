import { beforeEach, expect, it, vi } from 'vitest'
import { POST } from './route'
import { validateMaticUser } from '@/lib/auth/matic-auth'
import { createClient } from '@/lib/supabase/server'
import { ErroRecebimentoAgenda, sincronizarAgendaRecebimento } from '@/lib/recebimento/sincronizar-agenda'

vi.mock('@/lib/auth/matic-auth', () => ({ validateMaticUser: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/recebimento/sincronizar-agenda', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/recebimento/sincronizar-agenda')>(), sincronizarAgendaRecebimento: vi.fn(),
}))
const id = '4160dfbe-b78a-4abb-b9b4-44eab19294b6'
const request = (body: unknown) => new Request('https://example.com/api/recebimento/rec/agenda', {
  method: 'POST', body: JSON.stringify(body),
}) as never
const params = { params: Promise.resolve({ id }) }
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(validateMaticUser).mockResolvedValue({ authorized: true })
  vi.mocked(createClient).mockResolvedValue({} as never)
  vi.mocked(sincronizarAgendaRecebimento).mockResolvedValue({ status: 'empty', simulacao: false, resultados: [] })
})
it('nega usuário não autorizado antes de qualquer consulta', async () => {
  vi.mocked(validateMaticUser).mockResolvedValue({ authorized: false })
  expect((await POST(request({}), params)).status).toBe(403)
  expect(createClient).not.toHaveBeenCalled()
  expect(sincronizarAgendaRecebimento).not.toHaveBeenCalled()
})
it.each([null, [], { simulacao: 'false' }, 'invalido'])('rejeita corpo inválido %j', async body => {
  expect((await POST(request(body), params)).status).toBe(400)
  expect(sincronizarAgendaRecebimento).not.toHaveBeenCalled()
})
it('valida id e reprocessa com opções explícitas, sem aceitar OS do navegador', async () => {
  expect((await POST(request({}), { params: Promise.resolve({ id: 'ruim' }) })).status).toBe(400)
  const res = await POST(request({ simulacao: true, os: ['9999'] }), params)
  expect(res.status).toBe(200)
  expect(sincronizarAgendaRecebimento).toHaveBeenCalledWith({}, id, { simulacao: true })
})
it('preserva status de inexistência/fechamento e sanitiza erro inesperado', async () => {
  vi.mocked(sincronizarAgendaRecebimento).mockRejectedValueOnce(new ErroRecebimentoAgenda('Recebimento precisa estar fechado', 409))
  expect((await POST(request({}), params)).status).toBe(409)
  vi.mocked(sincronizarAgendaRecebimento).mockRejectedValueOnce(new Error('token-secreto'))
  const res = await POST(request({}), params)
  expect(res.status).toBe(500)
  expect(await res.text()).not.toContain('token-secreto')
})
