import type { ChavePermissao } from '@/lib/auth/permissoes-app'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import { isMaticEmail } from '@/lib/auth/matic-emails'
import { criarMigracaoServidor, gatesConsulta, integracaoDevHabilitada } from '@/lib/auth/permissoes/migracao-servidor'

// Usar somente depois do guard legado Matic. A whitelist/RLS não é substituída
// por uma capacidade. Fora da integração isolada não acrescenta Auth/queries.
export function criarVerificadorPermissoesRecebimento() {
  async function carregar() {
    const auth = await requireAuthenticatedUser({ requireAllowedUser:true, requireActive:true })
    return auth.ok ? {ok:true as const,email:auth.email,migracao:criarMigracaoServidor(auth)} : auth
  }
  let contexto: ReturnType<typeof carregar> | undefined
  return async (chave: ChavePermissao, rota = '/recebimento') => {
    if (!integracaoDevHabilitada()) return null
    const acesso = await (contexto ??= carregar())
    if (!acesso.ok) return acesso.response
    const gates = { ...gatesConsulta(), whitelist:{aplica:true as const,permitido:isMaticEmail(acesso.email)} }
    return acesso.migracao.exigir(chave,gates,{modulo:'recebimento',rota})
  }
}

export function exigirPermissaoRecebimento(chave: ChavePermissao, rota = '/recebimento') {
  return criarVerificadorPermissoesRecebimento()(chave,rota)
}
