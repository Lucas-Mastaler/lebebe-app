import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'

const falha = (message: string, status: number) => ({ ok: false as const, response: NextResponse.json({ ok: false, message }, { status }) })

export async function operarVinculoPerfilLegado(ator: string, usuario: string, operacao: 'atribuir' | 'remover', perfil: string | null = null) {
  const { data, error } = await createServiceClient().rpc('operar_vinculo_perfil_legado', {
    p_ator: ator, p_usuario: usuario, p_operacao: operacao, p_perfil: perfil,
  })
  if (error) {
    const conhecido = {
      vinculo_perfil_usuario_nao_encontrado: ['Usuario nao encontrado', 404],
      vinculo_perfil_nao_encontrado: ['Perfil não encontrado', 404],
      vinculo_perfil_ausente: ['Usuario nao possui perfil atribuido', 404],
      vinculo_perfil_inativo: ['Não é possível atribuir perfil inativo', 422],
      vinculo_perfil_administrativo: ['Perfil não permitido para esta operação', 403],
      vinculo_perfil_acesso_negado: ['Acesso negado', 403],
    } as const
    const resultado = conhecido[error.message as keyof typeof conhecido]
    console.error('[SUPERADMIN VINCULO PERFIL] Operação não confirmada:', { operacao, codigo: error.code })
    if (resultado) return falha(resultado[0], resultado[1])
    return falha('Erro ao processar requisicao', 500)
  }
  if (!data || typeof data !== 'object' || data.ok !== true) return falha('Erro ao processar requisicao', 500)
  return { ok: true as const }
}
