import { createServiceClient } from '@/lib/supabase/service'
import { requireSuperadminUsersAccess } from '@/lib/auth/superadmin-users-access'
import { validarPerfilAtribuivel } from '@/lib/superadmin/usuarios'
import { operarVinculoPerfilLegado } from '@/lib/superadmin/vinculo-perfil-legado'
import { exigirCapacidadeUsuarios } from '@/lib/superadmin/permissoes-usuarios'
import { NextResponse } from 'next/server'

export const runtime = 'nodejs'

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireSuperadminUsersAccess()

    if (!auth.ok) {
      return auth.response
    }
    const negada = await exigirCapacidadeUsuarios(auth,'usuarios.perfil_atribuir')
    if (negada) return negada

    const { id } = await params

    if (!id?.trim()) {
      return NextResponse.json(
        { ok: false, message: 'ID do usuario e obrigatorio' },
        { status: 400 }
      )
    }

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json(
        { ok: false, message: 'Payload invalido' },
        { status: 400 }
      )
    }

    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      return NextResponse.json(
        { ok: false, message: 'Payload invalido' },
        { status: 400 }
      )
    }

    const { perfilId } = body as Record<string, unknown>

    if (typeof perfilId !== 'string' || !perfilId.trim()) {
      return NextResponse.json(
        { ok: false, message: 'perfilId e obrigatorio' },
        { status: 400 }
      )
    }

    const supabaseAdmin = createServiceClient()

    const { data: usuario, error: usuarioError } = await supabaseAdmin
      .from('usuarios_permitidos')
      .select('id, email, role')
      .eq('id', id)
      .single()

    if (usuarioError || !usuario) {
      return NextResponse.json(
        { ok: false, message: 'Usuario nao encontrado' },
        { status: 404 }
      )
    }

    if (auth.acessoLimitadoUsuarios) {
      if (usuario.id === auth.allowedUser.id || usuario.role === 'superadmin') {
        return NextResponse.json(
          { ok: false, message: 'Acesso negado' },
          { status: 403 }
        )
      }
    }

    const perfilResult = await validarPerfilAtribuivel(
      supabaseAdmin,
      perfilId,
      auth.acessoLimitadoUsuarios
    )

    if (!perfilResult.ok) {
      return NextResponse.json(
        { ok: false, message: perfilResult.message },
        { status: perfilResult.status }
      )
    }

    // Mantém as validações/precedência HTTP; a RPC as revalida sob lock e
    // confirma vínculo + auditoria em um único commit.
    const resultado = await operarVinculoPerfilLegado(auth.allowedUser.id, id, 'atribuir', perfilId)
    if (!resultado.ok) return resultado.response

    return NextResponse.json({
      ok: true,
      message: 'Perfil atribuido com sucesso',
    })
  } catch (error) {
    console.error('[SUPERADMIN USUARIOS PERFIL PUT] Erro geral:', error)
    return NextResponse.json(
      { ok: false, message: 'Erro ao processar requisicao' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireSuperadminUsersAccess()

    if (!auth.ok) {
      return auth.response
    }
    const negada = await exigirCapacidadeUsuarios(auth,'usuarios.perfil_atribuir')
    if (negada) return negada

    const { id } = await params

    if (!id?.trim()) {
      return NextResponse.json(
        { ok: false, message: 'ID do usuario e obrigatorio' },
        { status: 400 }
      )
    }

    const supabaseAdmin = createServiceClient()

    const { data: usuario, error: usuarioError } = await supabaseAdmin
      .from('usuarios_permitidos')
      .select('id, email, role')
      .eq('id', id)
      .single()

    if (usuarioError || !usuario) {
      return NextResponse.json(
        { ok: false, message: 'Usuario nao encontrado' },
        { status: 404 }
      )
    }

    if (auth.acessoLimitadoUsuarios) {
      if (usuario.id === auth.allowedUser.id || usuario.role === 'superadmin') {
        return NextResponse.json(
          { ok: false, message: 'Acesso negado' },
          { status: 403 }
        )
      }
    }

    const resultado = await operarVinculoPerfilLegado(auth.allowedUser.id, id, 'remover')
    if (!resultado.ok) return resultado.response

    return NextResponse.json({
      ok: true,
      message: 'Perfil removido com sucesso',
    })
  } catch (error) {
    console.error('[SUPERADMIN USUARIOS PERFIL DELETE] Erro geral:', error)
    return NextResponse.json(
      { ok: false, message: 'Erro ao processar requisicao' },
      { status: 500 }
    )
  }
}
