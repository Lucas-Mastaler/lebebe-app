import { expect, it, vi } from 'vitest'
import { consultarFatoFinalizacao } from './finalizacao-cliente'
const id = '00000000-0000-4000-8000-000000000005'
it('resposta perdida é reconciliada com um GET da entidade, nunca POST', async () => {
  const transporte = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ recebimento_id: id, confirmado: true }))
  expect(await consultarFatoFinalizacao(id, transporte)).toBe(true)
  expect(transporte).toHaveBeenCalledExactlyOnceWith(`/api/recebimento/${id}/finalizar`, { method: 'GET', cache: 'no-store' })
})
it.each([null, [], {}, { recebimento_id: id, confirmado: false }, { recebimento_id: 'foreign', confirmado: true }, { recebimento_id: id, confirmado: 'true' }, { recebimento_id: id, confirmado: true, payload: 'SECRET' }])('ausência/shape %j não prova persistência nem rollback', async data => {
  const transporte = vi.fn<typeof fetch>().mockResolvedValue(Response.json(data)); expect(await consultarFatoFinalizacao(id, transporte)).toBe(false); expect(transporte).toHaveBeenCalledTimes(1)
})
it.each([401,403,409,503])('HTTP%d não autoriza reenvio', async status => {
  const transporte = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ recebimento_id: id, confirmado: true }, { status })); expect(await consultarFatoFinalizacao(id, transporte)).toBe(false); expect(transporte).toHaveBeenCalledTimes(1)
})
it('erro de rede não é repetido', async () => {
  const transporte = vi.fn<typeof fetch>().mockRejectedValue(Error('SECRET')); expect(await consultarFatoFinalizacao(id, transporte)).toBe(false); expect(transporte).toHaveBeenCalledTimes(1)
})
it('entidade inválida não produz requisição', async () => {
  const transporte = vi.fn<typeof fetch>(); expect(await consultarFatoFinalizacao('bad', transporte)).toBe(false); expect(transporte).not.toHaveBeenCalled()
})
