import type { AcaoAuditoria } from '@/types/supabase'

export async function registrarAuditoria(
  acao: AcaoAuditoria,
  email?: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  // Callers de servidor usam auditoria-servidor; nunca envia credenciais ou
  // metadados para um destino HTTP a partir deste helper compartilhado.
  if (typeof window === 'undefined') {
    console.error('[AUDITORIA CLIENTE] Registro não confirmado', { etapa: 'contexto', codigo: 'USAR_WRITER_SERVIDOR' })
    return
  }
  try {
    const response = await fetch('/api/auditoria/registrar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acao, email, metadata }),
    })
    if (!response.ok) console.error('[AUDITORIA CLIENTE] Registro não confirmado', { etapa: 'http', status: response.status })
  } catch { console.error('[AUDITORIA CLIENTE] Registro não confirmado', { etapa: 'transporte', codigo: 'ERRO_NAO_CONFIRMADO' }) }
}

export function getErrorMessage(error: unknown): string {
  const errorWithMessage = error as { message?: string };
  if (errorWithMessage?.message?.includes('Invalid login credentials')) {
    return 'Credenciais inválidas'
  }
  if (errorWithMessage?.message?.includes('Email not confirmed')) {
    return 'Email não confirmado'
  }
  if (errorWithMessage?.message?.includes('User not found')) {
    return 'Usuário não encontrado'
  }
  return 'Erro ao processar requisição'
}
