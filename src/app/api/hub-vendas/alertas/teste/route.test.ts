import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextResponse } from 'next/server'
import type { RequireModuleAccessResult } from '@/lib/auth/module-access'

// Mocks
vi.mock('@/lib/auth/module-access', () => ({
  requireHubVendasManageAccess: vi.fn(),
}))

vi.mock('@/lib/digisac/hub-vendas/alertas', () => ({
  alertarTesteManual: vi.fn(),
}))

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: () => ({}),
}))

const { requireHubVendasManageAccess } = await import('@/lib/auth/module-access')
const { alertarTesteManual } = await import('@/lib/digisac/hub-vendas/alertas')
const { POST } = await import('./route')

function criarAuthResponse(ok: boolean, acessoTotal = false): RequireModuleAccessResult {
  if (!ok) {
    return {
      ok: false as const,
      response: new NextResponse(JSON.stringify({ ok: false, message: 'Acesso negado' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      }),
    }
  }
  return {
    ok: true as const,
    user: { id: 'user-1', app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '2026-01-01T00:00:00Z' },
    email: 'admin@example.com',
    allowedUser: { id: 'user-1', email: 'admin@example.com', role: 'superadmin', ativo: true },
    acessoTotal,
    moduleKey: 'hub_vendas_gestao',
    origem: 'superadmin' as const,
  }
}

describe('POST /api/hub-vendas/alertas/teste', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('exige autenticação — retorna 403 se não autenticado', async () => {
    vi.mocked(requireHubVendasManageAccess).mockResolvedValueOnce(criarAuthResponse(false))
    const res = await POST()
    expect(res.status).toBe(403)
  })

  it('gerenciamento autorizado envia alerta sem exigir acesso total', async () => {
    vi.mocked(requireHubVendasManageAccess).mockResolvedValueOnce(criarAuthResponse(true, false))
    vi.mocked(alertarTesteManual).mockResolvedValueOnce({ ok: true, deduplicado: false })
    const res = await POST()
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.ok).toBe(true)
  })

  it('usuário sem permissão recebe 403', async () => {
    vi.mocked(requireHubVendasManageAccess).mockResolvedValueOnce(criarAuthResponse(false))
    const res = await POST()
    expect(res.status).toBe(403)
  })

  it('superadmin autorizado envia alerta de teste com sucesso', async () => {
    vi.mocked(requireHubVendasManageAccess).mockResolvedValueOnce(criarAuthResponse(true, true))
    vi.mocked(alertarTesteManual).mockResolvedValueOnce({ ok: true, deduplicado: false })

    const res = await POST()
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.ok).toBe(true)
    expect(body.deduplicado).toBe(false)
    expect(body.enviadoEm).toBeTruthy()
  })

  it('alerta deduplicado retorna ok com deduplicado=true', async () => {
    vi.mocked(requireHubVendasManageAccess).mockResolvedValueOnce(criarAuthResponse(true, true))
    vi.mocked(alertarTesteManual).mockResolvedValueOnce({ ok: true, deduplicado: true })

    const res = await POST()
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.ok).toBe(true)
    expect(body.deduplicado).toBe(true)
  })

  it('falha no envio retorna 502', async () => {
    vi.mocked(requireHubVendasManageAccess).mockResolvedValueOnce(criarAuthResponse(true, true))
    vi.mocked(alertarTesteManual).mockResolvedValueOnce({ ok: false, erro: 'erro_digisac' })

    const res = await POST()
    expect(res.status).toBe(502)
    const body = await res.json()
    expect(body.ok).toBe(false)
    expect(body.error).toBe('falha_envio_teste')
  })

  it('exceção interna retorna 500', async () => {
    vi.mocked(requireHubVendasManageAccess).mockResolvedValueOnce(criarAuthResponse(true, true))
    vi.mocked(alertarTesteManual).mockRejectedValueOnce(new Error('boom'))

    const res = await POST()
    expect(res.status).toBe(500)
    const body = await res.json()
    expect(body.ok).toBe(false)
    expect(body.error).toBe('erro_interno')
  })

  it('não aceita contactId/serviceId/userId do frontend — rota não lê body', async () => {
    vi.mocked(requireHubVendasManageAccess).mockResolvedValueOnce(criarAuthResponse(true, true))
    vi.mocked(alertarTesteManual).mockResolvedValueOnce({ ok: true, deduplicado: false })

    // A rota POST() não recebe request nem lê body — qualquer payload é ignorado
    const res = await POST()
    expect(res.status).toBe(200)
    // Verifica que alertarTesteManual foi chamado sem parâmetros do frontend
    expect(alertarTesteManual).toHaveBeenCalledWith()
  })

  it('não retorna IDs técnicos na resposta', async () => {
    vi.mocked(requireHubVendasManageAccess).mockResolvedValueOnce(criarAuthResponse(true, true))
    vi.mocked(alertarTesteManual).mockResolvedValueOnce({ ok: true, deduplicado: false })

    const res = await POST()
    const body = await res.json()
    const bodyStr = JSON.stringify(body)
    expect(bodyStr).not.toContain('contactId')
    expect(bodyStr).not.toContain('serviceId')
    expect(bodyStr).not.toContain('userId')
    expect(bodyStr).not.toContain('Bearer')
    expect(bodyStr).not.toContain('token')
  })

  it('usa alertarTesteManual (autoria bot, contato técnico, tipo teste_manual)', async () => {
    vi.mocked(requireHubVendasManageAccess).mockResolvedValueOnce(criarAuthResponse(true, true))
    vi.mocked(alertarTesteManual).mockResolvedValueOnce({ ok: true, deduplicado: false })

    await POST()
    expect(alertarTesteManual).toHaveBeenCalledTimes(1)
    // A função alertarTesteManual internamente usa origin=bot, fromMe=true,
    // userId=DIGISAC_BOT_USER_ID, contactId=HUB_VENDAS_ALERTAS_CONTACT_ID,
    // serviceId=HUB_VENDAS_ALERTAS_SERVICE_ID, tipo='teste_manual'
  })
})
