import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { MATIC_ALLOWED_EMAILS } from './matic-emails'

export async function validateMaticUser(): Promise<{ authorized: boolean; userId?: string; email?: string; status?: 403 | 503; message?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user?.email) {
    return { authorized: false }
  }

  const email = user.email.toLowerCase()

  if (!MATIC_ALLOWED_EMAILS.includes(email)) {
    return { authorized: false }
  }

  // A ausência de cadastro preserva o acesso legado da whitelist. Somente um
  // registro explicitamente inativo nega; perfil/módulo não são novos requisitos.
  try {
    const { data, error } = await createServiceClient().rpc('verificar_usuario_matic_nao_desativado', { p_email: email })
    if (error || typeof data !== 'boolean') {
      console.error('[matic-auth] Falha ao confirmar atividade', { etapa: 'rpc', codigo: error ? 'consulta_erro' : 'resposta_invalida' })
      return { authorized: false, status: 503, message: 'Não foi possível confirmar o acesso. Tente novamente.' }
    }
    if (!data) return { authorized: false, status: 403 }
  } catch {
    console.error('[matic-auth] Falha ao confirmar atividade', { etapa: 'rpc', codigo: 'consulta_falhou' })
    return { authorized: false, status: 503, message: 'Não foi possível confirmar o acesso. Tente novamente.' }
  }

  return { authorized: true, userId: user.id, email }
}
