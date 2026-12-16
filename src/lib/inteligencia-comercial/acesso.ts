import { NextResponse } from 'next/server'
import { validateComercialUser } from '@/lib/auth/sgi-auth'
import type { ChavePermissao } from '@/lib/auth/permissoes-app'
import { criarMigracaoServidor } from '@/lib/auth/permissoes/migracao-servidor'

// O guard comercial existente continua sendo a primeira barreira. O adapter
// reutiliza a identidade já confirmada e o mesmo snapshot para cada requisição.
export async function validarAcessoComercial(chave: ChavePermissao) {
  const auth = await validateComercialUser()
  if (!auth.authorized) return { ok: false, response: NextResponse.json({ error: 'Acesso negado' }, { status: 403 }) } as const
  const migracao = criarMigracaoServidor(auth.autenticacao)
  const response = await migracao.exigir(chave)
  return response ? { ok: false, response } as const : { ok: true, auth, migracao } as const
}
