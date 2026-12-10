import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { registrarAuditoria } from './helpers'

const fetchLocal = vi.fn()
beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal('fetch', fetchLocal)
  vi.stubEnv('AUDITORIA_INTERNAL_SECRET', 'fixture-sem-valor-real')
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://externo-sintetico.invalid')
  fetchLocal.mockResolvedValue(new Response('{}', { status: 200 }))
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('helper compartilhado de auditoria: apenas browser relativo', () => {
  it('uso no servidor falha fechado mesmo com opção Origin legada, sem fetch ou credencial', async () => {
    vi.stubGlobal('window', undefined)
    expect(await Reflect.apply(registrarAuditoria, undefined, ['LOGOUT', 'fixture@example.invalid', { privado: true }, { baseUrl: 'https://nao-confiavel.invalid' }])).toBeUndefined()
    expect(fetchLocal).not.toHaveBeenCalled()
    expect(console.error).toHaveBeenCalledWith(expect.any(String), { etapa: 'contexto', codigo: 'USAR_WRITER_SERVIDOR' })
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toMatch(/example|valor-real|privado|https:/)
  })
  it('browser conserva endpoint relativo/payload e nunca inclui header interno', async () => {
    vi.stubGlobal('window', {})
    await registrarAuditoria('SENHA_DEFINIDA', 'fixture@example.invalid', { etapa: 'fixture' })
    expect(fetchLocal).toHaveBeenCalledExactlyOnceWith('/api/auditoria/registrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ acao: 'SENHA_DEFINIDA', email: 'fixture@example.invalid', metadata: { etapa: 'fixture' } }) })
    expect(JSON.stringify(fetchLocal.mock.calls)).not.toMatch(/Internal-Token|valor-real|externo-sintetico/)
    expect(console.error).not.toHaveBeenCalled()
  })
  it.each([401, 500])('HTTP %i é observado sem declarar auditoria confirmada', async status => {
    vi.stubGlobal('window', {})
    fetchLocal.mockResolvedValue(new Response('fixture-sem-valor-real', { status }))
    expect(await registrarAuditoria('LOGOUT')).toBeUndefined()
    expect(console.error).toHaveBeenCalledExactlyOnceWith(expect.any(String), { etapa: 'http', status })
  })
  it('erro de transporte não expõe detalhes ou altera Promise<void>', async () => {
    vi.stubGlobal('window', {})
    fetchLocal.mockRejectedValue(Error('fixture-sem-valor-real'))
    expect(await registrarAuditoria('LOGOUT')).toBeUndefined()
    expect(console.error).toHaveBeenCalledExactlyOnceWith(expect.any(String), { etapa: 'transporte', codigo: 'ERRO_NAO_CONFIRMADO' })
  })
})
