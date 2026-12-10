import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { headers } from 'next/headers'
import { createServiceClient } from '@/lib/supabase/service'
import { createClient } from '@/lib/supabase/server'
import { requireAuthenticatedUser } from './api-auth'
import { requireSuperadminUsersAccess } from './superadmin-users-access'
import { exigirCapacidadeUsuarios } from '@/lib/superadmin/permissoes-usuarios'
import { enviarEmail } from '@/lib/email/resend'
import { checkRateLimit } from '@/lib/ratelimit'
import { NextRequest } from 'next/server'
import { POST as recuperar } from '@/app/api/auth/recuperar-senha/route'
import { POST as logout } from '@/app/api/auth/logout/route'
import { PATCH as role } from '@/app/api/superadmin/usuarios/[id]/role/route'
import { PATCH as status } from '@/app/api/superadmin/usuarios/[id]/status/route'
import { POST as reenviar } from '@/app/api/superadmin/reenviar-convite/route'
import { POST as criar } from '@/app/api/superadmin/adicionar-usuario/route'

vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({ headers: vi.fn() }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('./api-auth', () => ({ requireAuthenticatedUser: vi.fn() }))
vi.mock('./superadmin-users-access', () => ({ requireSuperadminUsersAccess: vi.fn(), SUPERADMIN_USUARIOS_MODULE_KEY: 'superadmin_usuarios' }))
vi.mock('@/lib/superadmin/permissoes-usuarios', () => ({ exigirCapacidadeUsuarios: vi.fn() }))
vi.mock('@/lib/email/resend', () => ({ enviarEmail: vi.fn(), gerarHtmlConvite: () => '<p>fixture</p>', gerarHtmlResetSenha: () => '<p>fixture reset</p>' }))
vi.mock('@/lib/ratelimit', () => ({ checkRateLimit: vi.fn() }))
vi.mock('@/lib/crypto/tokens', () => ({ gerarTokenConvite: () => 'fixture-sem-valor-real' }))
const ator = 'ator-sintetico', alvo = { id: 'alvo-sintetico', email: 'alvo@example.invalid', role: 'user', ativo: true }
const auth = () => ({ ok: true, allowedUser: { id: ator, role: 'superadmin' }, user: { email: 'ator@example.invalid' }, email: 'ator@example.invalid', acessoLimitadoUsuarios: false })
const params = { params: Promise.resolve({ id: alvo.id }) }
const req = (body: unknown) => new Request('http://localhost/api/fixture', { method: 'POST', body: JSON.stringify(body), headers: { origin: 'https://nao-confiavel.invalid', 'Content-Type': 'application/json' } })
const reqRecuperacao = (body: unknown) => new NextRequest(req(body))
const resultados: unknown[] = [], eventos: string[] = [], auditorias: Record<string, unknown>[] = []
const getUser = vi.fn(), signOut = vi.fn(), fetchLocal = vi.fn(), rpc = vi.fn(), generateLink = vi.fn()
let erroAuditoria: { code: string; message: string } | null
const from = vi.fn((tabela: string) => {
  if (tabela === 'auditoria_acessos') return { insert: vi.fn(async (linha: Record<string, unknown>) => { eventos.push('audit:' + linha.acao); auditorias.push(linha); return { error: erroAuditoria } }) }
  const q: Record<string, unknown> = {}
  for (const metodo of ['select', 'eq', 'in', 'order', 'single', 'maybeSingle']) q[metodo] = () => q
  for (const metodo of ['insert', 'update', 'upsert', 'delete']) q[metodo] = () => { eventos.push(metodo + ':' + tabela); return q }
  q.then = (resolve: (valor: unknown) => unknown, reject: (erro: unknown) => unknown) => Promise.resolve(resultados.shift() ?? { data: [], error: null }).then(resolve, reject)
  return q
})
beforeEach(() => {
  vi.clearAllMocks(); resultados.length = 0; eventos.length = 0; auditorias.length = 0; erroAuditoria = null
  vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.stubGlobal('fetch', fetchLocal); fetchLocal.mockRejectedValue(Error('HTTP interno proibido'))
  vi.stubEnv('AUDITORIA_INTERNAL_SECRET', 'fixture-sem-valor-real'); vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://redirect-sintetico.invalid')
  vi.stubEnv('LEBEBE_APP_URL', 'https://reset-canonical-fixture.invalid')
  vi.mocked(headers).mockResolvedValue(new Headers({ origin: 'https://nao-confiavel.invalid', 'x-forwarded-for': '192.0.2.10', 'user-agent': 'fixture-UA' }) as never)
  rpc.mockImplementation(async (nome: string) => { eventos.push('rpc:' + nome); return { data: erroAuditoria ? null : { ok: true }, error: erroAuditoria } })
  generateLink.mockImplementation(async () => { eventos.push('generateLink'); return { data: { properties: { action_link: 'https://auth.invalid/fixture' } }, error: null } })
  vi.mocked(createServiceClient).mockReturnValue({ from, rpc, auth: { admin: { generateLink } } } as never)
  getUser.mockResolvedValue({ data: { user: { email: 'sessao@example.invalid' } } })
  signOut.mockImplementation(async () => { eventos.push('signOut'); return { error: null } })
  vi.mocked(createClient).mockResolvedValue({ auth: { getUser, signOut } } as never)
  vi.mocked(requireAuthenticatedUser).mockResolvedValue(auth() as never)
  vi.mocked(requireSuperadminUsersAccess).mockResolvedValue(auth() as never)
  vi.mocked(exigirCapacidadeUsuarios).mockResolvedValue(null)
  vi.mocked(enviarEmail).mockImplementation(async () => { eventos.push('email'); return {} as never })
  vi.mocked(checkRateLimit).mockResolvedValue({ success: true, limit: 60, remaining: 59, reset: 0 })
})
afterEach(() => { expect(fetchLocal).not.toHaveBeenCalled(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('callers reais + writer real, persistência/Auth/provedor só em memória', () => {
  it('logout audita antes de signOut e conserva resposta sem transporte secreto', async () => {
    const response = await logout()
    expect(response.status).toBe(200); expect(await response.json()).toEqual({ success: true })
    expect(eventos).toEqual(['audit:LOGOUT', 'signOut'])
    expect(auditorias).toEqual([{ acao: 'LOGOUT', email: 'sessao@example.invalid', metadata: null, ip: '192.0.2.10', user_agent: 'fixture-UA' }])
  })
  it('logout sem sessão conserva sucesso/signOut sem inventar auditoria', async () => {
    getUser.mockResolvedValue({ data: { user: null } })
    expect((await logout()).status).toBe(200)
    expect(eventos).toEqual(['signOut']); expect(auditorias).toEqual([])
  })
  it('CON009 mantém elegibilidade/email/auditorias e resposta pública uniforme sem transporte interno', async () => {
    resultados.push({ data: { email: alvo.email, ativo: true }, error: null })
    const response = await recuperar(reqRecuperacao({ email: 'ALVO@example.invalid' }))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, message: 'Se o email estiver cadastrado, você receberá um link para redefinir sua senha.' })
    expect(checkRateLimit).toHaveBeenCalledTimes(1)
    expect(generateLink).toHaveBeenCalledWith({ type: 'recovery', email: alvo.email, options: { redirectTo: 'https://reset-canonical-fixture.invalid/resetar-senha' } })
    expect(createClient).not.toHaveBeenCalled()
    expect(eventos).toEqual(['generateLink', 'email', 'audit:RESET_EMAIL_SENT', 'audit:RESET_SOLICITADO'])
    expect(auditorias.map(x => ({ acao: x.acao, email: x.email, metadata: x.metadata }))).toEqual([
      { acao: 'RESET_EMAIL_SENT', email: alvo.email, metadata: { action: 'password_reset' } },
      { acao: 'RESET_SOLICITADO', email: alvo.email, metadata: {} },
    ])
  })
  it('CON009 inelegível conserva resposta uniforme sem link/email/auditoria', async () => {
    resultados.push({ data: null, error: null })
    const response = await recuperar(reqRecuperacao({ email: alvo.email }))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, message: 'Se o email estiver cadastrado, você receberá um link para redefinir sua senha.' })
    expect(eventos).toEqual([]); expect(auditorias).toEqual([])
    expect(generateLink).not.toHaveBeenCalled(); expect(enviarEmail).not.toHaveBeenCalled(); expect(createClient).not.toHaveBeenCalled()
  })
  it('origem servidor inválida mantém resposta pública e writer real audita somente etapa config', async () => {
    vi.stubEnv('LEBEBE_APP_URL', 'https://config-invalida.invalid/prefixo?privado=sensitive-fixture')
    resultados.push({ data: { email: alvo.email, ativo: true }, error: null })
    const response = await recuperar(reqRecuperacao({ email: alvo.email }))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, message: 'Se o email estiver cadastrado, você receberá um link para redefinir sua senha.' })
    expect(eventos).toEqual(['audit:RESET_EMAIL_FAILED'])
    expect(auditorias).toEqual([{ acao: 'RESET_EMAIL_FAILED', email: alvo.email, metadata: { etapa: 'config' }, ip: '192.0.2.10', user_agent: 'fixture-UA' }])
    expect(generateLink).not.toHaveBeenCalled(); expect(enviarEmail).not.toHaveBeenCalled()
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('sensitive-fixture')
    expect(console.error).toHaveBeenCalledWith('[RESET] Origem de recuperação não configurada', { etapa: 'config' })
  })
  it('falha no link de recuperação conserva resposta200 uniforme, sem email, com auditoria de etapa', async () => {
    resultados.push({ data: { email: alvo.email, ativo: true }, error: null })
    generateLink.mockImplementation(async () => { eventos.push('generateLink'); return { data: {}, error: { message: 'falha-link-sintetica' } } })
    const response = await recuperar(reqRecuperacao({ email: alvo.email }))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, message: 'Se o email estiver cadastrado, você receberá um link para redefinir sua senha.' })
    expect(eventos).toEqual(['generateLink', 'audit:RESET_EMAIL_FAILED'])
    expect(auditorias[0]).toMatchObject({ metadata: { etapa: 'generateLink' } })
    expect(enviarEmail).not.toHaveBeenCalled()
    expect(console.error).toHaveBeenCalledWith('[RESET] Link de recuperação não confirmado', { etapa: 'generateLink' })
  })
  it('falha de email na recuperação retorna200 uniforme e preserva ordem/falha observável sem detalhes privados', async () => {
    resultados.push({ data: { email: alvo.email, ativo: true }, error: null })
    vi.mocked(enviarEmail).mockImplementation(async () => { eventos.push('email'); throw Error('falha-envio-sintetica') })
    const response = await recuperar(reqRecuperacao({ email: alvo.email }))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, message: 'Se o email estiver cadastrado, você receberá um link para redefinir sua senha.' })
    expect(eventos).toEqual(['generateLink', 'email', 'audit:RESET_EMAIL_FAILED'])
    expect(auditorias[0]).toMatchObject({ metadata: { etapa: 'email' } })
    expect(enviarEmail).toHaveBeenCalledTimes(1)
    expect(console.error).toHaveBeenCalledWith('[RESET] Envio de recuperação não confirmado', { etapa: 'email' })
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('falha-envio-sintetica')
  })
  it('falha best-effort na auditoria de recuperação não muda resposta públicaCON009', async () => {
    resultados.push({ data: { email: alvo.email, ativo: true }, error: null })
    erroAuditoria = { code: '23514', message: 'privado' }
    const response = await recuperar(reqRecuperacao({ email: alvo.email }))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, message: 'Se o email estiver cadastrado, você receberá um link para redefinir sua senha.' })
    expect(console.error).toHaveBeenCalledWith('[AUDITORIA SERVIDOR] Registro não confirmado', { etapa: 'persistencia', codigo: '23514' })
  })
  it('role mantém guard superadmin e envia identidade/contexto à operação atômica', async () => {
    resultados.push({ data: alvo, error: null })
    const response = await role(req({ role: 'superadmin' }), params)
    expect(response.status).toBe(200); expect(await response.json()).toEqual({ ok: true, message: 'Role alterada com sucesso' })
    expect(requireAuthenticatedUser).toHaveBeenCalledWith({ requireAllowedUser: true, requireActive: true, requiredRole: 'superadmin' })
    expect(eventos).toEqual(['rpc:alterar_role_usuario_legado'])
    expect(rpc).toHaveBeenCalledWith('alterar_role_usuario_legado', { p_ator: ator, p_email_ator: 'ator@example.invalid', p_usuario: alvo.id, p_role: 'superadmin', p_ip: '192.0.2.10', p_user_agent: 'fixture-UA' })
    expect(auditorias).toEqual([])
  })
  it('status preserva delegado e usa operação atômica sem ampliar alvo', async () => {
    vi.mocked(requireSuperadminUsersAccess).mockResolvedValue({ ...auth(), acessoLimitadoUsuarios: true, allowedUser: { id: ator, role: 'user' } } as never)
    resultados.push({ data: alvo, error: null })
    expect((await status(req({ ativo: false }), params)).status).toBe(200)
    expect(eventos).toEqual(['rpc:alterar_status_usuario_legado'])
    expect(rpc).toHaveBeenCalledWith('alterar_status_usuario_legado', { p_ator: ator, p_email_ator: 'ator@example.invalid', p_usuario: alvo.id, p_ativo: false, p_ip: '192.0.2.10', p_user_agent: 'fixture-UA' })
    expect(auditorias).toEqual([])
  })
  it('proteção do último superadmin continua antes da escrita/auditoria', async () => {
    resultados.push({ data: { ...alvo, role: 'superadmin' }, error: null }, { data: [{ id: alvo.id }], error: null })
    expect((await role(req({ role: 'user' }), params)).status).toBe(409)
    expect(eventos).toEqual([])
  })
  it('falha transacional de auditoria retorna 500 sem DML separado; rollback é ensaiado no SQL', async () => {
    erroAuditoria = { code: '23514', message: 'fixture-sem-valor-real' }
    resultados.push({ data: alvo, error: null })
    expect((await role(req({ role: 'superadmin' }), params)).status).toBe(500)
    expect(eventos).toEqual(['rpc:alterar_role_usuario_legado'])
    expect(console.error).toHaveBeenCalledWith('[SUPERADMIN ROLE/STATUS TRANSACAO] Operação não confirmada:', { tipo: 'role', codigo: '23514' })
  })
  it('reenvio conserva email alvo/ações/ordem e resposta existente', async () => {
    resultados.push({ data: { ...alvo, invite_status: 'sent', last_invite_sent_at: null }, error: null }, { error: null })
    const response = await reenviar(req({ email: alvo.email }))
    expect(response.status).toBe(200); expect(await response.json()).toMatchObject({ ok: true, status: 'resent' })
    expect(eventos).toEqual(['update:usuarios_permitidos', 'email', 'audit:INVITE_EMAIL_SENT', 'audit:USUARIO_PERMITIDO_CRIADO'])
    expect(auditorias.map(x => ({ acao: x.acao, email: x.email, metadata: x.metadata }))).toEqual([
      { acao: 'INVITE_EMAIL_SENT', email: alvo.email, metadata: { action: 'resend' } },
      { acao: 'USUARIO_PERMITIDO_CRIADO', email: alvo.email, metadata: { action: 'resend_invite' } },
    ])
  })
  it('erro de email no reenvio conserva failed/500 e somente auditoria de falha', async () => {
    vi.mocked(enviarEmail).mockImplementation(async () => { eventos.push('email'); throw Error('falha-sintetica') })
    resultados.push({ data: { ...alvo, invite_status: 'sent', last_invite_sent_at: null }, error: null }, { error: null }, { error: null })
    const response = await reenviar(req({ email: alvo.email }))
    expect(response.status).toBe(500)
    expect(eventos).toEqual(['update:usuarios_permitidos', 'email', 'update:usuarios_permitidos', 'audit:INVITE_EMAIL_FAILED'])
    expect(auditorias[0]).toMatchObject({ email: alvo.email, metadata: { action: 'resend', error: 'falha-sintetica' } })
  })
  it('cadastro novo conserva vínculos/audit existentes, email e auditorias finais na mesma ordem', async () => {
    resultados.push({ data: null, error: null }, { data: { id: 'novo' }, error: null }, { data: { id: 'novo' }, error: null }, { error: null }, { error: null })
    const response = await criar(req({ email: alvo.email, role: 'user', perfilId: null, unidadeIds: [] }))
    expect(response.status).toBe(200); expect(await response.json()).toMatchObject({ ok: true, status: 'sent' })
    expect(eventos).toEqual(['insert:usuarios_permitidos', 'delete:app_usuarios_unidades', 'insert:app_auditoria_permissoes', 'email', 'audit:INVITE_EMAIL_SENT', 'audit:USUARIO_PERMITIDO_CRIADO'])
    expect(auditorias.map(x => ({ acao: x.acao, email: x.email, metadata: x.metadata }))).toEqual([
      { acao: 'INVITE_EMAIL_SENT', email: 'ator@example.invalid', metadata: { target_email: alvo.email, role: 'user' } },
      { acao: 'USUARIO_PERMITIDO_CRIADO', email: 'ator@example.invalid', metadata: { novo_usuario: alvo.email, role: 'user' } },
    ])
  })
  it('reativação mantém auditoria de cadastro antes dos vínculos/email e email enviado depois', async () => {
    resultados.push({ data: { ...alvo, ativo: false, invite_status: 'failed', last_invite_sent_at: null }, error: null }, { error: null }, { error: null }, { error: null })
    const response = await criar(req({ email: alvo.email, role: 'user', perfilId: null, unidadeIds: [] }))
    expect(response.status).toBe(200); expect(await response.json()).toMatchObject({ ok: true, status: 'reactivated_and_sent' })
    expect(eventos).toEqual(['update:usuarios_permitidos', 'audit:USUARIO_PERMITIDO_CRIADO', 'delete:app_usuarios_unidades', 'insert:app_auditoria_permissoes', 'email', 'audit:INVITE_EMAIL_SENT'])
    expect(auditorias[0]).toMatchObject({ email: 'ator@example.invalid', metadata: { novo_usuario: alvo.email, role: 'user', action: 'reactivated_and_sent' } })
  })
  it('falha de email no cadastro conserva resposta/failure status/auditoria, sem sucesso inventado', async () => {
    vi.mocked(enviarEmail).mockImplementation(async () => { eventos.push('email'); throw Error('falha-sintetica') })
    resultados.push({ data: null, error: null }, { data: { id: 'novo' }, error: null }, { data: { id: 'novo' }, error: null }, { error: null }, { error: null }, { error: null })
    const response = await criar(req({ email: alvo.email, role: 'user', perfilId: null, unidadeIds: [] }))
    expect(response.status).toBe(500)
    expect(eventos).toEqual(['insert:usuarios_permitidos', 'delete:app_usuarios_unidades', 'insert:app_auditoria_permissoes', 'email', 'update:usuarios_permitidos', 'audit:INVITE_EMAIL_FAILED'])
    expect(auditorias[0]).toMatchObject({ email: 'ator@example.invalid', metadata: { target_email: alvo.email, error: 'falha-sintetica' } })
  })
  it.each([401, 403])('guards legados %i continuam impedindo auditoria, mutações e email', async codigo => {
    const response = (await import('next/server')).NextResponse.json({ ok: false }, { status: codigo })
    vi.mocked(requireAuthenticatedUser).mockResolvedValue({ ok: false, response })
    vi.mocked(requireSuperadminUsersAccess).mockResolvedValue({ ok: false, response })
    expect((await role(req({ role: 'user' }), params)).status).toBe(codigo)
    expect((await status(req({ ativo: false }), params)).status).toBe(codigo)
    expect((await reenviar(req({ email: alvo.email }))).status).toBe(codigo)
    expect((await criar(req({ email: alvo.email, role: 'user' }))).status).toBe(codigo)
    expect(eventos).toEqual([]); expect(enviarEmail).not.toHaveBeenCalled()
  })
})
