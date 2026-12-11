import { lerRevisaoPerfilLegado, operarPerfilLegado, respostaPerfilLegado } from '@/lib/superadmin/perfil-legado'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import {
  getProfilePermissionGroupLabel,
  getProfilePermissionOrder,
  type AppModuleKey,
} from '@/lib/auth/modulos-app'
import { NextResponse } from 'next/server'

export const runtime = 'nodejs'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
      requiredRole: 'superadmin',
    })

    if (!auth.ok) {
      return auth.response
    }

    const { id } = await params

    if (!id?.trim()) {
      return NextResponse.json(
        { ok: false, message: 'ID do perfil é obrigatório' },
        { status: 400 }
      )
    }

    const resultado = await operarPerfilLegado(auth.allowedUser!.id, id, 'permissoes')
    if (!resultado.ok) return resultado.response
    const { perfil, modulos, permissoes: permissoesRaw, revisao } = resultado.snapshot
    const permissoesMap = new Map(permissoesRaw.map(p => [p.modulo_id, p.permitido]))

    const permissoes = modulos
      .map((m) => {
        const moduleKey = m.chave as AppModuleKey
        return {
          moduloId: m.id,
          chave: m.chave,
          nome: m.nome,
          rotaBase: m.rota_base,
          categoria: m.categoria,
          ordem: m.ordem,
          grupo: getProfilePermissionGroupLabel(moduleKey),
          permitido: permissoesMap.get(m.id) ?? false,
        }
      })
      .sort((a, b) => {
        const orderA = getProfilePermissionOrder(a.chave as AppModuleKey)
        const orderB = getProfilePermissionOrder(b.chave as AppModuleKey)
        if (orderA !== orderB) return orderA - orderB
        return (a.ordem ?? Number.MAX_SAFE_INTEGER) - (b.ordem ?? Number.MAX_SAFE_INTEGER)
      })

    return respostaPerfilLegado({
      ok: true,
      revisao,
      perfil: { id: perfil.id, chave: perfil.chave, nome: perfil.nome, ativo: perfil.ativo },
      permissoes,
    })

  } catch (error) {
    console.error('[SUPERADMIN PERFIS PERMISSOES GET] Erro geral:', error)
    return NextResponse.json(
      { ok: false, message: 'Erro ao processar requisição' },
      { status: 500 }
    )
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
      requiredRole: 'superadmin',
    })

    if (!auth.ok) {
      return auth.response
    }

    const { id } = await params

    if (!id?.trim()) {
      return NextResponse.json(
        { ok: false, message: 'ID do perfil é obrigatório' },
        { status: 400 }
      )
    }

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json(
        { ok: false, message: 'Payload inválido' },
        { status: 400 }
      )
    }

    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      return NextResponse.json(
        { ok: false, message: 'Payload inválido' },
        { status: 400 }
      )
    }

    const { permissoes } = body as Record<string, unknown>

    if (!Array.isArray(permissoes) || permissoes.length === 0) {
      return NextResponse.json(
        { ok: false, message: 'permissoes deve ser array não vazio' },
        { status: 400 }
      )
    }

    for (const item of permissoes) {
      if (
        typeof item !== 'object' || item === null ||
        typeof (item as Record<string, unknown>).moduloId !== 'string' ||
        typeof (item as Record<string, unknown>).permitido !== 'boolean'
      ) {
        return NextResponse.json(
          { ok: false, message: 'Cada item de permissoes deve ter moduloId (string) e permitido (boolean)' },
          { status: 400 }
        )
      }
    }

    const revisao = lerRevisaoPerfilLegado(body as Record<string, unknown>)
    if (!revisao.ok) return revisao.response
    const resultado = await operarPerfilLegado(auth.allowedUser!.id, id, 'permissoes', permissoes, revisao.revisao)
    if (!resultado.ok) return resultado.response
    return respostaPerfilLegado({ ok: true, message: 'Permissões atualizadas com sucesso', revisao: resultado.snapshot.revisao })

  } catch (error) {
    console.error('[SUPERADMIN PERFIS PERMISSOES PUT] Erro geral:', error)
    return NextResponse.json(
      { ok: false, message: 'Erro ao processar requisição' },
      { status: 500 }
    )
  }
}
