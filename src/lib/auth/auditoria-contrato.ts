import type { AcaoAuditoria } from '@/types/supabase'

export const ACOES_PERMITIDAS: readonly AcaoAuditoria[] = [
  'LOGIN_SUCESSO', 'LOGIN_FALHA', 'LOGOUT', 'AUTO_LOGOUT_19H',
  'RESET_SOLICITADO', 'RESET_CONCLUIDO', 'SENHA_DEFINIDA',
  'USUARIO_PERMITIDO_CRIADO', 'USUARIO_BLOQUEADO', 'USUARIO_DESBLOQUEADO',
  'ROLE_ALTERADA', 'INVITE_EMAIL_SENT', 'INVITE_EMAIL_FAILED',
  'RESET_EMAIL_SENT', 'RESET_EMAIL_FAILED',
]
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
// Nome/contagem legados: o receiver mede JSON.stringify(metadata).length.
export const METADATA_MAX_BYTES = 2048
