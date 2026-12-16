import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextResponse } from 'next/server'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import { createServiceClient } from '@/lib/supabase/service'
import * as permissoes from '@/app/api/superadmin/perfis/[id]/permissoes/route'
import * as janelas from '@/app/api/superadmin/perfis/[id]/janelas/route'

vi.mock('@/lib/auth/api-auth', () => ({ requireAuthenticatedUser: vi.fn() }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
const perfil = '00000000-0000-4000-8000-000000000002', modulo = '00000000-0000-4000-8000-000000000003'
const revisao = 'a'.repeat(64), params = { params: Promise.resolve({ id: perfil }) }
const rpc = vi.fn()
const snapshot = { perfil: { id: perfil, chave: 'teste', nome: 'Teste', ativo: true }, revisao,
  permissoes: [{ modulo_id: modulo, permitido: true }], modulos: [{ id: modulo, chave: 'dashboard', nome: 'Dashboard', rota_base: '/', categoria: null, ordem: 1 }], janelas: [] }
const casos = [
  { recurso: 'permissoes', rota: permissoes, itens: [{ moduloId: modulo, permitido: true }] },
  { recurso: 'janelas', rota: janelas, itens: [{ tipo: 'seg_sex', ativo: true, horaInicio: '07:00', horaFim: '20:00' }] },
] as const
const request = (body: unknown) => new Request('http://localhost/api/perfil', { method: 'PUT', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } })
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(requireAuthenticatedUser).mockResolvedValue({ ok: true, allowedUser: { id: 'ator-autenticado' } } as never)
  vi.mocked(createServiceClient).mockReturnValue({ rpc } as never)
  rpc.mockResolvedValue({ data: snapshot, error: null })
})

describe.each(casos)('HTTP legado $recurso com transação e revisão', ({ recurso, rota, itens }) => {
  it('GET preserva perfil/campos antigos, acrescenta revisão e não permite cache', async () => {
    const response = await rota.GET(new Request('http://localhost/api/perfil'), params)
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(body).toMatchObject({ ok: true, perfil: snapshot.perfil, revisao })
    if (recurso === 'permissoes') expect(body.permissoes[0]).toMatchObject({ moduloId: modulo, permitido: true, nome: 'Dashboard' })
    else expect(body.janelas).toEqual(['seg_sex', 'sabado', 'domingo'].map(tipo => ({ id: null, tipo, ativo: false, horaInicio: null, horaFim: null, timezone: 'America/Sao_Paulo' })))
    expect(rpc).toHaveBeenCalledExactlyOnceWith('operar_perfil_legado', { p_ator: 'ator-autenticado', p_perfil: perfil, p_recurso: recurso, p_itens: null, p_revisao_esperada: null })
  })
  it('cliente antigo sem revisão mantém PUT e sucesso; ator do payload não é confiado', async () => {
    const response = await rota.PUT(request({ [recurso]: itens, ator: 'forjado' }), params)
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ ok: true, message: expect.any(String), revisao })
    expect(rpc).toHaveBeenCalledExactlyOnceWith('operar_perfil_legado', { p_ator: 'ator-autenticado', p_perfil: perfil, p_recurso: recurso, p_itens: itens, p_revisao_esperada: null })
  })
  it('cliente novo envia revisão e recebe 409 sem tentativa de upsert/audit separados', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '40001' } })
    const response = await rota.PUT(request({ [recurso]: itens, revisaoEsperada: revisao }), params)
    expect(response.status).toBe(409)
    expect(await response.json()).toMatchObject({ ok: false, conflito: true, message: expect.stringContaining('mantidas') })
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc.mock.calls[0][1].p_revisao_esperada).toBe(revisao)
  })
  it.each([null, 0, '', 'invalida'])('revisão presente inválida (%s) não degrada para cliente antigo', async revisaoEsperada => {
    expect((await rota.PUT(request({ [recurso]: itens, revisaoEsperada }), params)).status).toBe(400)
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it.each([401, 403])('Auth %i impede leitura e escrita antes do serviço', async status => {
    vi.mocked(requireAuthenticatedUser).mockResolvedValue({ ok: false, response: NextResponse.json({ ok: false }, { status }) } as never)
    expect((await rota.GET(new Request('http://localhost/api/perfil'), params)).status).toBe(status)
    expect((await rota.PUT(request({ [recurso]: itens }), params)).status).toBe(status)
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it.each([['42501', 403], ['P0002', 404], ['P0001', 422], ['P0099', 500], ['PGRST202', 503]])('falha SQL %s mantém resposta sem sucesso (%i)', async (code, status) => {
    rpc.mockResolvedValue({ data: null, error: { code } })
    expect((await rota.PUT(request({ [recurso]: itens, revisaoEsperada: revisao }), params)).status).toBe(status)
  })
  it('mantém rejeição de lista vazia antes do serviço', async () => {
    expect((await rota.PUT(request({ [recurso]: [] }), params)).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })
  it('mantém 404 para identificador de perfil malformado', async () => {
    const alvo = { params: Promise.resolve({ id: 'invalido' }) }
    expect((await rota.GET(new Request('http://localhost/api/perfil'), alvo)).status).toBe(404)
    expect((await rota.PUT(request({ [recurso]: itens }), alvo)).status).toBe(404)
    expect(createServiceClient).not.toHaveBeenCalled()
  })
})
