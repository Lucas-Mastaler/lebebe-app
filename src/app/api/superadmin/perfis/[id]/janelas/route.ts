import { lerRevisaoPerfilLegado, operarPerfilLegado, respostaPerfilLegado } from '@/lib/superadmin/perfil-legado'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import { NextResponse } from 'next/server'
import type { TipoJanelaPerfil } from '@/types/supabase'

export const runtime = 'nodejs'

const TIPOS_VALIDOS: TipoJanelaPerfil[] = ['seg_sex', 'sabado', 'domingo']

const DEFAULT_TIMEZONE = 'America/Sao_Paulo'

type JanelaResponse = {
  id: string | null
  tipo: TipoJanelaPerfil
  ativo: boolean
  horaInicio: string | null
  horaFim: string | null
  timezone: string
}

function defaultJanelasAusentes(tiposPresentes: Set<TipoJanelaPerfil>): JanelaResponse[] {
  return TIPOS_VALIDOS.filter((t) => !tiposPresentes.has(t)).map((tipo) => ({
    id: null,
    tipo,
    ativo: false,
    horaInicio: null,
    horaFim: null,
    timezone: DEFAULT_TIMEZONE,
  }))
}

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

    const resultado = await operarPerfilLegado(auth.allowedUser!.id, id, 'janelas')
    if (!resultado.ok) return resultado.response
    const { perfil, janelas: janelasRaw, revisao } = resultado.snapshot

    const janelas: JanelaResponse[] = (janelasRaw ?? []).map((j) => ({
      id: j.id,
      tipo: j.tipo as TipoJanelaPerfil,
      ativo: j.ativo,
      horaInicio: j.hora_inicio,
      horaFim: j.hora_fim,
      timezone: j.timezone,
    }))

    const tiposPresentes = new Set(janelas.map((j) => j.tipo))
    const janelasCompletas = [
      ...janelas,
      ...defaultJanelasAusentes(tiposPresentes),
    ].sort((a, b) => TIPOS_VALIDOS.indexOf(a.tipo) - TIPOS_VALIDOS.indexOf(b.tipo))

    return respostaPerfilLegado({
      ok: true,
      revisao,
      perfil: { id: perfil.id, chave: perfil.chave, nome: perfil.nome, ativo: perfil.ativo },
      janelas: janelasCompletas,
    })

  } catch (error) {
    console.error('[SUPERADMIN PERFIS JANELAS GET] Erro geral:', error)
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

    const { janelas } = body as Record<string, unknown>

    if (!Array.isArray(janelas) || janelas.length === 0) {
      return NextResponse.json(
        { ok: false, message: 'janelas deve ser array não vazio' },
        { status: 400 }
      )
    }

    // Validar cada janela
    for (const item of janelas) {
      if (typeof item !== 'object' || item === null) {
        return NextResponse.json(
          { ok: false, message: 'Cada janela deve ser um objeto' },
          { status: 400 }
        )
      }

      const j = item as Record<string, unknown>

      if (!TIPOS_VALIDOS.includes(j.tipo as TipoJanelaPerfil)) {
        return NextResponse.json(
          { ok: false, message: `tipo inválido: ${j.tipo}. Use seg_sex, sabado ou domingo` },
          { status: 400 }
        )
      }

      if (typeof j.ativo !== 'boolean') {
        return NextResponse.json(
          { ok: false, message: 'ativo deve ser boolean' },
          { status: 400 }
        )
      }

      if (j.ativo === true) {
        if (typeof j.horaInicio !== 'string' || !j.horaInicio.trim()) {
          return NextResponse.json(
            { ok: false, message: `horaInicio é obrigatório quando ativo=true (tipo: ${j.tipo})` },
            { status: 400 }
          )
        }
        if (typeof j.horaFim !== 'string' || !j.horaFim.trim()) {
          return NextResponse.json(
            { ok: false, message: `horaFim é obrigatório quando ativo=true (tipo: ${j.tipo})` },
            { status: 400 }
          )
        }
        if (j.horaFim <= j.horaInicio) {
          return NextResponse.json(
            { ok: false, message: `horaFim deve ser maior que horaInicio (tipo: ${j.tipo})` },
            { status: 400 }
          )
        }
      }
    }

    // Verificar tipos duplicados no payload
    const tiposNoPayload = janelas.map((j) => (j as Record<string, unknown>).tipo as string)
    if (new Set(tiposNoPayload).size !== tiposNoPayload.length) {
      return NextResponse.json(
        { ok: false, message: 'Tipos duplicados no payload' },
        { status: 400 }
      )
    }

    const revisao = lerRevisaoPerfilLegado(body as Record<string, unknown>)
    if (!revisao.ok) return revisao.response
    const resultado = await operarPerfilLegado(auth.allowedUser!.id, id, 'janelas', janelas, revisao.revisao)
    if (!resultado.ok) return resultado.response
    return respostaPerfilLegado({ ok: true, message: 'Janelas atualizadas com sucesso', revisao: resultado.snapshot.revisao })

  } catch (error) {
    console.error('[SUPERADMIN PERFIS JANELAS PUT] Erro geral:', error)
    return NextResponse.json(
      { ok: false, message: 'Erro ao processar requisição' },
      { status: 500 }
    )
  }
}
