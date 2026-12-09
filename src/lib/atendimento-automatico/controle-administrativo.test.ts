import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { requireModuleAccess } from '@/lib/auth/module-access'
import { createServiceClient } from '@/lib/supabase/service'
import { controlarAtendimentoAdministrativo } from './controle-administrativo'

vi.mock('@/lib/auth/module-access', () => ({ requireModuleAccess: vi.fn() }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
const id = '00000000-0000-4000-8000-000000000001', operacao = '00000000-0000-4000-8000-000000000003'
const rpc = vi.fn()
const request = () => new NextRequest('http://localhost/api/teste', { method: 'POST', headers: { 'Idempotency-Key': operacao } })
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(requireModuleAccess).mockResolvedValue({ ok: true, allowedUser: { id: 'ator' }, email: 'sintetico@example.invalid' } as never)
  vi.mocked(createServiceClient).mockReturnValue({ rpc } as never)
})
describe('HTTP do controle administrativo', () => {
  it.each([401, 403])('preserva %i sem criar cliente ou tocar RPC', async status => {
    vi.mocked(requireModuleAccess).mockResolvedValue({ ok: false, response: NextResponse.json({ ok: false }, { status }) })
    expect((await controlarAtendimentoAdministrativo(request(), id, 'parar')).status).toBe(status)
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it('valida identificadores antes de chamar o serviço', async () => {
    expect((await controlarAtendimentoAdministrativo(request(), 'invalido', 'parar')).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })
  it.each(['bloquear-24h','bloquear-cliente','desbloquear-cliente','parar'] as const)('envia %s como uma única RPC transacional, com ator do servidor', async acao => {
    rpc.mockResolvedValue({ data: { ok: true, reutilizado: false }, error: null })
    expect((await controlarAtendimentoAdministrativo(request(), id, acao)).status).toBe(200)
    expect(rpc).toHaveBeenCalledExactlyOnceWith('controlar_atendimento_automatico', { p_sessao: id, p_executor: 'ator', p_acao: acao, p_operacao: operacao })
  })
  it.each([['42501',403],['P0002',404],['22023',400],['PGRST202',503],['XX000',503]])('mapeia erro %s sem afirmar sucesso', async (code, status) => {
    rpc.mockResolvedValue({ data: null, error: { code } })
    expect((await controlarAtendimentoAdministrativo(request(), id, 'bloquear-24h')).status).toBe(status)
  })
  it('resposta inválida ou falha de transporte é incerta e permite replay', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: null }).mockRejectedValueOnce(Error('rede'))
    expect((await controlarAtendimentoAdministrativo(request(), id, 'parar')).status).toBe(503)
    expect((await controlarAtendimentoAdministrativo(request(), id, 'parar')).status).toBe(503)
  })
})
