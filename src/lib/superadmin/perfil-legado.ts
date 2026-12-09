import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'

export type RecursoPerfilLegado = 'permissoes' | 'janelas'
export type SnapshotPerfilLegado = {
  revisao: string
  perfil: { id: string; chave: string; nome: string; ativo: boolean }
  permissoes: { modulo_id: string; permitido: boolean }[]
  modulos: { id: string; chave: string; nome: string; rota_base: string | null; categoria: string | null; ordem: number | null }[]
  janelas: { id: string; tipo: string; ativo: boolean; hora_inicio: string | null; hora_fim: string | null; timezone: string }[]
}
export const respostaPerfilLegado = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
export const revisaoPerfilValida = (valor: unknown): valor is string => typeof valor === 'string' && /^[a-f0-9]{64}$/.test(valor)

export function lerRevisaoPerfilLegado(body: Record<string, unknown>) {
  // Clientes antigos mantêm atomicidade; sem revisão não têm proteção contra sobrescrita.
  if (!Object.hasOwn(body, 'revisaoEsperada')) return { ok: true as const, revisao: null }
  if (revisaoPerfilValida(body.revisaoEsperada)) return { ok: true as const, revisao: body.revisaoEsperada }
  return { ok: false as const, response: respostaPerfilLegado({ ok: false, message: 'Revisão esperada inválida' }, 400) }
}

export async function operarPerfilLegado(ator: string, perfil: string, recurso: RecursoPerfilLegado, itens: unknown[] | null = null, revisao: string | null = null) {
  // A consulta UUID anterior também respondia 404 para identificador inválido.
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(perfil)) {
    return { ok: false as const, response: respostaPerfilLegado({ ok: false, message: 'Perfil não encontrado' }, 404) }
  }
  const { data, error } = await createServiceClient().rpc('operar_perfil_legado', {
    p_ator: ator, p_perfil: perfil, p_recurso: recurso, p_itens: itens, p_revisao_esperada: revisao,
  })
  if (error) {
    const status = error.code === '40001' ? 409 : error.code === '42501' ? 403 : error.code === 'P0002' ? 404
      : error.code === 'P0001' ? 422 : error.code === '22023' ? 400 : error.code === 'PGRST202' ? 503 : 500
    const message = status === 409 ? 'Este perfil foi alterado por outro administrador. Suas alterações foram mantidas. Recarregue os dados antes de salvar novamente.'
      : status === 404 ? 'Perfil não encontrado' : status === 422 ? `Não é possível editar ${recurso} de perfil inativo`
        : status === 403 ? 'Acesso negado' : status === 400 ? 'Dados de perfil inválidos' : 'Erro ao processar requisição'
    console.error('[SUPERADMIN PERFIL LEGADO] Operação não confirmada:', { recurso, codigo: error.code })
    return { ok: false as const, response: respostaPerfilLegado({ ok: false, message, ...(status === 409 ? { conflito: true } : {}) }, status) }
  }
  if (!data || typeof data !== 'object' || !revisaoPerfilValida(data.revisao)
    || !data.perfil || typeof data.perfil.id !== 'string' || typeof data.perfil.chave !== 'string'
    || typeof data.perfil.nome !== 'string' || typeof data.perfil.ativo !== 'boolean'
    || (recurso === 'permissoes' ? !Array.isArray(data.permissoes) || !Array.isArray(data.modulos) : !Array.isArray(data.janelas))) {
    return { ok: false as const, response: respostaPerfilLegado({ ok: false, message: 'Alteração ou leitura não confirmada' }, 503) }
  }
  return { ok: true as const, snapshot: data as SnapshotPerfilLegado }
}
