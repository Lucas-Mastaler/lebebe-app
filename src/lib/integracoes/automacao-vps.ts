import { integracoesExternasBloqueadasNoPreview } from '@/lib/preview-integracoes-bloqueadas'

const TIMEOUT_MS = 10_000

export interface ResultadoDisparo {
  sucesso: boolean
  erro?: string
}

export async function dispararAutomacaoBaixaEncomendas(
  recebimentoId: string,
  finalizadoEm: string,
  usuarioEmail: string
): Promise<ResultadoDisparo> {
  if (integracoesExternasBloqueadasNoPreview()) return { sucesso: false, erro: 'Integração externa bloqueada na homologação' }
  const url = process.env.AUTOMACAO_VPS_URL
  const token = process.env.AUTOMACAO_VPS_TOKEN

  if (!url || !token) {
    console.warn('[LOG][VPS] ⚠️ AUTOMACAO_VPS_URL ou AUTOMACAO_VPS_TOKEN ausente. Gatilho não enviado.')
    return { sucesso: false, erro: 'ENV ausente' }
  }

  const payload = {
    evento: 'recebimento_finalizado',
    recebimentoId,
    finalizadoEm,
    usuarioEmail,
  }

  console.log(`[LOG][VPS] Iniciando envio do gatilho para recebimento ${recebimentoId}...`)

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS)

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })

    if (!response.ok) {
      // Corpo/erro bruto do provedor pode conter credenciais ou payload.
      console.error('[LOG][VPS] Resposta não confirmada', { recebimentoId, status: response.status })
      return { sucesso: false, erro: `HTTP ${response.status}` }
    }

    console.log(`[LOG][VPS] ✅ Gatilho enviado com sucesso para recebimento ${recebimentoId}`)
    return { sucesso: true }
  } catch {
    console.error('[LOG][VPS] Comunicação não confirmada; reconciliar antes de reenviar', { recebimentoId })
    return { sucesso: false, erro: 'Comunicação não confirmada; reconciliação necessária' }
  } finally {
    clearTimeout(timeoutId)
  }
}
