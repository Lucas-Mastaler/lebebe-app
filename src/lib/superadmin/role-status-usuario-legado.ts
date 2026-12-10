import 'server-only'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'

type Alteracao = { tipo: 'role'; role: 'user' | 'superadmin' } | { tipo: 'status'; ativo: boolean }

// Auth e preflights continuam nos handlers. Apenas contexto da requisição SSR
// e identidade já autenticada seguem à RPC; nenhum desses campos vem do body.
export async function alterarRoleStatusUsuarioLegado(ator: string, email: string, usuario: string, alteracao: Alteracao) {
  const contexto = await headers()
  const parametros = {
    p_ator: ator, p_email_ator: email, p_usuario: usuario,
    p_ip: contexto.get('x-forwarded-for')?.split(',')[0]?.trim() || contexto.get('x-real-ip') || 'unknown',
    p_user_agent: contexto.get('user-agent') || 'unknown',
  }
  const { data, error } = alteracao.tipo === 'role'
    ? await createServiceClient().rpc('alterar_role_usuario_legado', { ...parametros, p_role: alteracao.role })
    : await createServiceClient().rpc('alterar_status_usuario_legado', { ...parametros, p_ativo: alteracao.ativo })
  if (error) {
    const conhecidos = {
      usuario_administracao_nao_encontrado: ['Usuário não encontrado', 404],
      usuario_administracao_acesso_negado: ['Acesso negado', 403],
      usuario_administracao_ultimo_superadmin: ['Não é possível remover o último superadmin ativo', 409],
    } as const
    const conhecido = conhecidos[error.message as keyof typeof conhecidos]
    // Mensagens do trigger e falhas de auditoria conservam erro 500 genérico.
    console.error('[SUPERADMIN ROLE/STATUS TRANSACAO] Operação não confirmada:', { tipo: alteracao.tipo, codigo: error.code })
    return { ok: false as const, response: NextResponse.json({ ok: false, message: conhecido?.[0] ?? 'Erro ao processar requisição' }, { status: conhecido?.[1] ?? 500 }) }
  }
  if (!data || typeof data !== 'object' || data.ok !== true) {
    return { ok: false as const, response: NextResponse.json({ ok: false, message: 'Erro ao processar requisição' }, { status: 500 }) }
  }
  return { ok: true as const }
}
