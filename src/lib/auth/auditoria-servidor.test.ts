import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { headers } from 'next/headers'
import { createServiceClient } from '@/lib/supabase/service'
import { registrarAuditoria } from './auditoria-servidor'
import { ACOES_PERMITIDAS, METADATA_MAX_BYTES } from './auditoria-contrato'

vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({ headers: vi.fn() }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
const insert = vi.fn(), from = vi.fn(), fetchLocal = vi.fn()
let erros: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  vi.resetAllMocks()
  erros = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal('fetch', fetchLocal)
  vi.stubEnv('AUDITORIA_INTERNAL_SECRET', 'fixture-sem-valor-real')
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://redirect-sintetico.invalid')
  vi.mocked(headers).mockResolvedValue(new Headers({ origin: 'https://nao-confiavel.invalid', 'x-forwarded-host': 'nao-confiavel.invalid', 'x-forwarded-for': '192.0.2.10, 192.0.2.11', 'x-real-ip': '192.0.2.12', 'user-agent': 'fixture-UA' }) as never)
  from.mockReturnValue({ insert }); insert.mockResolvedValue({ error: null })
  vi.mocked(createServiceClient).mockReturnValue({ from } as never)
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('writer de auditoria server-only sem transporte interno', () => {
  it('preserva linha, email/metadata e precedência IP/UA sem fetch/secret/URL', async () => {
    expect(await registrarAuditoria('ROLE_ALTERADA', 'Ator@example.invalid', { alvo: 'fixture', role_nova: 'user' })).toBeUndefined()
    expect(from).toHaveBeenCalledExactlyOnceWith('auditoria_acessos')
    expect(insert).toHaveBeenCalledExactlyOnceWith({ acao: 'ROLE_ALTERADA', email: 'Ator@example.invalid', metadata: { alvo: 'fixture', role_nova: 'user' }, ip: '192.0.2.10', user_agent: 'fixture-UA' })
    expect(fetchLocal).not.toHaveBeenCalled(); expect(erros).not.toHaveBeenCalled()
  })
  it.each(ACOES_PERMITIDAS)('preserva ação permitida %s', async acao => {
    await registrarAuditoria(acao)
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ acao, email: null, metadata: null }))
    expect(fetchLocal).not.toHaveBeenCalled()
  })
  it.each([
    [{ 'x-forwarded-for': ' ', 'x-real-ip': '192.0.2.13' }, '192.0.2.13', 'unknown'],
    [{}, 'unknown', 'unknown'],
  ] as const)('preserva fallback de headers %j', async (valores, ip, userAgent) => {
    vi.mocked(headers).mockResolvedValue(new Headers(valores) as never)
    await registrarAuditoria('LOGOUT')
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ ip, user_agent: userAgent }))
  })
  it('normaliza metadata como o JSON anterior, sem mudar regras de dados', async () => {
    await registrarAuditoria('LOGIN_SUCESSO', undefined, { removido: undefined, numero: NaN, data: new Date('2026-12-09T12:00:00Z') })
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ email: null, metadata: { numero: null, data: '2026-12-09T12:00:00.000Z' } }))
  })
  it('preserva limite legado de caracteres, inclusive texto multibyte', async () => {
    const metadata = { texto: 'á'.repeat(METADATA_MAX_BYTES - JSON.stringify({ texto: '' }).length) }
    await registrarAuditoria('LOGOUT', undefined, metadata)
    expect(insert).toHaveBeenCalledTimes(1)
    insert.mockClear()
    await registrarAuditoria('LOGOUT', undefined, { texto: metadata.texto + 'á' })
    expect(insert).not.toHaveBeenCalled(); expect(erros).toHaveBeenCalledWith(expect.any(String), { etapa: 'validacao', codigo: 'METADATA_EXCEDIDO' })
  })
  it.each([
    ['ACAO_INVALIDA', 'invalida', undefined, undefined],
    ['EMAIL_INVALIDO', 'LOGOUT', 'invalido', undefined],
    ['EMAIL_INVALIDO', 'LOGOUT', 'x'.repeat(250) + '@example.invalid', undefined],
    ['METADATA_INVALIDO', 'LOGOUT', undefined, []],
    ['METADATA_INVALIDO', 'LOGOUT', undefined, 'texto'],
    ['METADATA_INVALIDO', 'LOGOUT', undefined, new Date('2026-12-09T12:00:00Z')],
  ])('validação %s não lê headers ou escreve', async (codigo, acao, email, metadata) => {
    await registrarAuditoria(acao as never, email as never, metadata as never)
    expect(headers).not.toHaveBeenCalled(); expect(createServiceClient).not.toHaveBeenCalled(); expect(fetchLocal).not.toHaveBeenCalled()
    expect(erros).toHaveBeenCalledWith(expect.any(String), { etapa: 'validacao', codigo })
  })
  it('JSON impossível falha antes do sink com contexto sanitizado', async () => {
    const circular: Record<string, unknown> = {}; circular.circular = circular
    await registrarAuditoria('LOGOUT', undefined, circular)
    expect(insert).not.toHaveBeenCalled()
    expect(erros).toHaveBeenCalledWith(expect.any(String), { etapa: 'serializacao', codigo: 'PAYLOAD_INVALIDO' })
  })
  it('nenhum destino configurado ou redirect pode receber o token ou metadata', async () => {
    fetchLocal.mockResolvedValue(new Response(null, { status: 307, headers: { location: 'https://externo-sintetico.invalid' } }))
    await registrarAuditoria('LOGOUT', 'fixture@example.invalid', { privado: 'fixture-metadata' })
    expect(fetchLocal).not.toHaveBeenCalled()
    expect(JSON.stringify(insert.mock.calls)).not.toContain('fixture-sem-valor-real')
    expect(JSON.stringify(insert.mock.calls)).not.toContain('nao-confiavel')
  })
  it('erro do banco não declara sucesso nem expõe erro/linha/headers nos logs', async () => {
    insert.mockResolvedValue({ error: { code: '23514', message: 'fixture@example.invalid fixture-sem-valor-real', details: { privado: true } } })
    expect(await registrarAuditoria('LOGOUT', 'fixture@example.invalid', { privado: true })).toBeUndefined()
    expect(erros).toHaveBeenCalledExactlyOnceWith(expect.any(String), { etapa: 'persistencia', codigo: '23514' })
    expect(JSON.stringify(erros.mock.calls)).not.toMatch(/example|valor-real|privado|https:/)
  })
  it('código fora do formato SQLSTATE/PostgREST é substituído por código fixo', async () => {
    insert.mockResolvedValue({ error: { code: 'PRIVADO123' } })
    await registrarAuditoria('LOGOUT')
    expect(erros).toHaveBeenCalledExactlyOnceWith(expect.any(String), { etapa: 'persistencia', codigo: 'ERRO_BANCO' })
  })
  it.each(['headers', 'persistencia'])('exceção em %s é observável sem vazar mensagem', async etapa => {
    if (etapa === 'headers') vi.mocked(headers).mockRejectedValue(Error('fixture-sem-valor-real'))
    else insert.mockRejectedValue(Error('fixture-sem-valor-real'))
    await registrarAuditoria('LOGOUT')
    expect(erros).toHaveBeenCalledWith(expect.any(String), { etapa, codigo: 'ERRO_NAO_CONFIRMADO' })
    expect(JSON.stringify(erros.mock.calls)).not.toContain('fixture-sem-valor-real')
    expect(fetchLocal).not.toHaveBeenCalled()
  })
})
