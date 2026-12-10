import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { headers } from 'next/headers'
import { createServiceClient } from '@/lib/supabase/service'
import { createClient } from '@/lib/supabase/server'
import { POST } from './route'
import { METADATA_MAX_BYTES } from '@/lib/auth/auditoria-contrato'

vi.mock('next/headers', () => ({ headers: vi.fn() }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
const insert = vi.fn(), from = vi.fn(), getUser = vi.fn()
const req = (body: unknown = { acao: 'LOGOUT', email: 'forjado@example.invalid', metadata: { etapa: 'fixture' } }) => new Request('http://localhost/api/auditoria/registrar', { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } })
beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubEnv('AUDITORIA_INTERNAL_SECRET', 'fixture-sem-valor-real')
  vi.mocked(headers).mockResolvedValue(new Headers({ 'x-forwarded-for': '192.0.2.10,192.0.2.11', 'x-real-ip': '192.0.2.12', 'user-agent': 'fixture-UA', origin: 'https://nao-confiavel.invalid' }) as never)
  getUser.mockResolvedValue({ data: { user: { email: 'Sessao@example.invalid' } } })
  vi.mocked(createClient).mockResolvedValue({ auth: { getUser } } as never)
  from.mockReturnValue({ insert }); insert.mockResolvedValue({ error: null })
  vi.mocked(createServiceClient).mockReturnValue({ from } as never)
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs() })

describe('receiver de auditoria mantém autorização, validação e respostas', () => {
  it('browser usa email da sessão, ignorando email do body, e preserva IP/UA', async () => {
    const response = await POST(req())
    expect(response.status).toBe(200); expect(await response.json()).toEqual({ success: true })
    expect(insert).toHaveBeenCalledExactlyOnceWith({ acao: 'LOGOUT', email: 'sessao@example.invalid', ip: '192.0.2.10', user_agent: 'fixture-UA', metadata: { etapa: 'fixture' } })
  })
  it('canal interno existente conserva autenticação e email do body sem normalização nova', async () => {
    vi.mocked(headers).mockResolvedValue(new Headers({ 'x-internal-token': 'fixture-sem-valor-real' }) as never)
    expect((await POST(req({ acao: 'LOGOUT', email: 'Ator@example.invalid' }))).status).toBe(200)
    expect(getUser).not.toHaveBeenCalled()
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ email: 'Ator@example.invalid', metadata: null, ip: 'unknown', user_agent: 'unknown' }))
  })
  it('canal interno continua aceitando ausência de email como null', async () => {
    vi.mocked(headers).mockResolvedValue(new Headers({ 'x-internal-token': 'fixture-sem-valor-real' }) as never)
    expect((await POST(req({ acao: 'LOGOUT' }))).status).toBe(200)
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ email: null }))
  })
  it('sem sessão e sem credencial interna válida continua 401 sem insert', async () => {
    getUser.mockResolvedValue({ data: { user: null } })
    const response = await POST(req())
    expect(response.status).toBe(401); expect(await response.json()).toEqual({ error: 'Não autenticado' })
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it('token inválido não substitui a identidade da sessão', async () => {
    vi.mocked(headers).mockResolvedValue(new Headers({ 'x-internal-token': 'incorreto' }) as never)
    expect((await POST(req())).status).toBe(200)
    expect(getUser).toHaveBeenCalledTimes(1)
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ email: 'sessao@example.invalid' }))
  })
  it.each([
    [null, 'Payload inválido'], [[], 'Payload inválido'], [{}, 'Ação é obrigatória'],
    [{ acao: 'nao_permitida' }, 'Ação não permitida'],
    [{ acao: 'LOGOUT', metadata: [] }, 'Metadata inválido'],
    [{ acao: 'LOGOUT', metadata: 'texto' }, 'Metadata inválido'],
    [{ acao: 'LOGOUT', metadata: { texto: 'x'.repeat(METADATA_MAX_BYTES) } }, 'Metadata excede tamanho permitido'],
  ])('payload %j mantém validação e mensagem legadas', async (body, message) => {
    const response = await POST(req(body))
    expect(response.status).toBe(400); expect(await response.json()).toEqual({ error: message })
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it('JSON inválido mantém 400', async () => {
    const response = await POST(new Request('http://localhost', { method: 'POST', body: '{' }))
    expect(response.status).toBe(400); expect(await response.json()).toEqual({ error: 'Payload inválido' })
  })
  it.each(['invalido', 'x'.repeat(250) + '@example.invalid'])('email interno inválido mantém 400', async email => {
    vi.mocked(headers).mockResolvedValue(new Headers({ 'x-internal-token': 'fixture-sem-valor-real' }) as never)
    const response = await POST(req({ acao: 'LOGOUT', email }))
    expect(response.status).toBe(400); expect(await response.json()).toEqual({ error: 'Email inválido' })
    expect(insert).not.toHaveBeenCalled()
  })
  it('erro do banco mantém 500 e log sanitizado', async () => {
    insert.mockResolvedValue({ error: { code: '23514', message: 'fixture-sem-valor-real sessao@example.invalid' } })
    const response = await POST(req())
    expect(response.status).toBe(500); expect(await response.json()).toEqual({ error: 'Erro ao registrar auditoria' })
    expect(console.error).toHaveBeenCalledExactlyOnceWith(expect.any(String), { etapa: 'persistencia', codigo: '23514' })
  })
  it('exceção mantém 500 sem registrar detalhe sensível', async () => {
    getUser.mockRejectedValue(Error('fixture-sem-valor-real'))
    const response = await POST(req())
    expect(response.status).toBe(500); expect(await response.json()).toEqual({ error: 'Erro ao processar requisição' })
    expect(console.error).toHaveBeenCalledExactlyOnceWith(expect.any(String), { etapa: 'processamento', codigo: 'ERRO_NAO_CONFIRMADO' })
  })
})
