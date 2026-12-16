import { afterEach, describe, expect, it, vi } from 'vitest'
import { integracoesExternasBloqueadasNoPreview } from './preview-integracoes-bloqueadas'
import { enviarRecebimentoParaPlanilha } from './google/sheets-service'
import { dispararAutomacaoBaixaEncomendas } from './integracoes/automacao-vps'
import { sincronizarAgendaRecebimento } from './recebimento/sincronizar-agenda'

afterEach(() => vi.unstubAllEnvs())
describe('isolamento de integrações do Preview', () => {
  it('restringe a branch e o ambiente', () => {
    const env = { VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'codex/auditoria-geral-permissoes' }
    expect(integracoesExternasBloqueadasNoPreview(env)).toBe(true)
    expect(integracoesExternasBloqueadasNoPreview({ ...env, VERCEL_ENV: 'production' })).toBe(false)
    expect(integracoesExternasBloqueadasNoPreview({ ...env, VERCEL_GIT_COMMIT_REF: 'outra' })).toBe(false)
  })
  it('bloqueia antes de consultar banco ou rede, mesmo com credenciais presentes', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    vi.stubEnv('VERCEL_GIT_COMMIT_REF', 'codex/auditoria-geral-permissoes')
    vi.stubEnv('GOOGLE_SHEET_RECEBIMENTO_ID', 'fixture')
    vi.stubEnv('AUTOMACAO_VPS_URL', 'https://example.invalid')
    vi.stubEnv('AUTOMACAO_VPS_TOKEN', 'fixture')
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const from = vi.fn()
    expect(await enviarRecebimentoParaPlanilha({} as never)).toMatchObject({ sucesso: false })
    expect(await dispararAutomacaoBaixaEncomendas('fixture', 'fixture', 'fixture')).toMatchObject({ sucesso: false })
    await expect(sincronizarAgendaRecebimento({ from } as never, 'fixture')).rejects.toMatchObject({ status: 503 })
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(from).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })
})
