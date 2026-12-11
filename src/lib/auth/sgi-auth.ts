import { createClient } from '@/lib/supabase/server'
import type { RequireAuthenticatedUserSuccess } from './api-auth'

export type ComercialUser = { authorized: false; userId?: undefined; email?: undefined; autenticacao?: undefined } | {
  authorized: true; userId: string; email: string; autenticacao: RequireAuthenticatedUserSuccess
}

export async function validateComercialUser(): Promise<ComercialUser> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user?.email) {
    return { authorized: false }
  }

  const { data } = await supabase
    .from('usuarios_permitidos')
    .select('id, role, ativo')
    .eq('email', user.email.toLowerCase())
    .single()

  if (!data?.ativo) {
    return { authorized: false }
  }

  return { authorized: true, userId: user.id, email: user.email, autenticacao: {
    ok: true, user, email: user.email.toLowerCase(),
    allowedUser: { id: data.id, role: data.role, ativo: data.ativo, email: user.email.toLowerCase() },
  } }
}
