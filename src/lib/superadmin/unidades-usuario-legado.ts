import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'

export async function substituirUnidadesUsuarioLegado(ator: string, usuario: string, unidades: string[]) {
  const { data, error } = await createServiceClient().rpc('substituir_unidades_usuario_legado', {
    p_ator: ator, p_usuario: usuario, p_unidades: unidades,
  })
  if (error) {
    const conhecido = {
      unidades_usuario_nao_encontrado: ['Usuário não encontrado', 404],
      unidades_usuario_acesso_negado: ['Acesso negado', 403],
      unidades_usuario_invalidas: ['Uma ou mais unidades são inválidas ou inativas', 422],
    } as const
    const resultado = conhecido[error.message as keyof typeof conhecido]
    console.error('[SUPERADMIN UNIDADES TRANSACAO] Operação não confirmada:', { codigo: error.code })
    return { ok: false as const, response: NextResponse.json({ ok: false, message: resultado?.[0] ?? 'Erro ao processar requisição' }, { status: resultado?.[1] ?? 500 }) }
  }
  if (!data || typeof data !== 'object' || data.ok !== true) {
    return { ok: false as const, response: NextResponse.json({ ok: false, message: 'Erro ao processar requisição' }, { status: 500 }) }
  }
  return { ok: true as const }
}
