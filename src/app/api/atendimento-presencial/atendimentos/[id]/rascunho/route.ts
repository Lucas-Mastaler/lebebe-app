import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { alterouVinculosCriancas } from '@/lib/atendimento-presencial/permissoes-criancas'
import { PRODUTOS_V2_HABILITADOS } from '@/lib/atendimento-presencial/produtos-config'
import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import {
  calcularExpiracaoRascunho,
  carregarPerfilAtendimento,
  isUuid,
  listarUnidadesDoContexto,
  rascunhoExpirado,
  requireAtendimentoPresencialFichaAccess,
  serializarAtendimentoPresencial,
  usuarioPodeAcessarRascunho,
  validarDadosRascunho,
  type AtendimentoPresencialRow,
} from '@/lib/atendimento-presencial/rascunhos'

export const runtime = 'nodejs'

const SELECT_RASCUNHO = [
  'natureza', 'negociacao_origem_id', 'canal_digital', 'canal_digital_outro', 'data_comercial', 'venda_anulada',
  'id',
  'cliente_id',
  'consultora_usuario_id',
  'unidade_id',
  'status',
  'draft_client_id',
  'dados_rascunho',
  'consultora_nome',
  'iniciado_em',
  'ultima_atividade_em',
  'expira_em',
  'version',
  'criado_por',
  'atualizado_por',
  'created_at',
  'updated_at',
].join(', ')

function jsonErro(message: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ ok: false, message, ...extra }, { status })
}

async function carregarContexto() {
  const auth = await requireAtendimentoPresencialFichaAccess('atendimento_presencial.rascunhos_operar')
  if (!auth.ok) return { ok: false as const, response: auth.response }

  const supabase = createServiceClient()
  const perfil = await carregarPerfilAtendimento(supabase, auth.allowedUser)
  if (!perfil) return { ok: false as const, response: jsonErro('Perfil nao encontrado', 403) }

  const unidadesPermitidas = await listarUnidadesDoContexto(supabase, auth.allowedUser, perfil)

  return {
    ok: true as const,
    auth,
    supabase,
    contexto: {
      perfil,
      usuarioId: auth.allowedUser.id,
      unidadesPermitidas,
    },
  }
}

async function buscarRascunhoVisivel(id: string) {
  const loaded = await carregarContexto()
  if (!loaded.ok) return loaded

  const { data, error } = await loaded.supabase
    .from('atendimento_presencial_atendimentos')
    .select(SELECT_RASCUNHO)
    .eq('id', id)
    .eq('status', 'rascunho')
    .maybeSingle()

  if (error) {
    console.error('[ATENDIMENTO PRESENCIAL RASCUNHO] Erro ao buscar rascunho:', error)
    return { ok: false as const, response: jsonErro('Erro ao processar requisicao', 500) }
  }

  if (!data) return { ok: false as const, response: jsonErro('Rascunho nao encontrado', 404) }

  const row = data as unknown as AtendimentoPresencialRow
  if (!usuarioPodeAcessarRascunho({
    row,
    authUserId: loaded.contexto.usuarioId,
    perfil: loaded.contexto.perfil,
    unidadesPermitidas: loaded.contexto.unidadesPermitidas,
  })) {
    return { ok: false as const, response: jsonErro('Acesso negado ao rascunho', 403) }
  }

  return { ...loaded, ok: true as const, row }
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  if (!isUuid(id)) return jsonErro('ID do rascunho invalido', 400)

  const loaded = await buscarRascunhoVisivel(id)
  if (!loaded.ok) return loaded.response

  if (rascunhoExpirado(loaded.row.expira_em)) {
    return jsonErro('Rascunho expirado', 410, {
      rascunho: serializarAtendimentoPresencial(loaded.row),
    })
  }

  return NextResponse.json({
    ok: true,
    rascunho: serializarAtendimentoPresencial(loaded.row),
  })
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    if (!isUuid(id)) return jsonErro('ID do rascunho invalido', 400)

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return jsonErro('Payload invalido', 400)
    }

    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      return jsonErro('Payload invalido', 400)
    }

    const payload = body as Record<string, unknown>
    const expectedVersion = Number(payload.version)
    if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
      return jsonErro('Versao esperada invalida', 422, { field: 'version' })
    }

    const validacaoDados = validarDadosRascunho(payload.dadosRascunho)
    if (!validacaoDados.ok) return jsonErro(validacaoDados.message, 422, { field: validacaoDados.field })

    const loaded = await buscarRascunhoVisivel(id)
    if (!loaded.ok) return loaded.response

    if (validacaoDados.dados.versaoProdutos === 2 && !PRODUTOS_V2_HABILITADOS && loaded.row.dados_rascunho?.versaoProdutos !== 2) {
      return jsonErro('O registro de quantidade e venda ainda não foi ativado.', 422, { field: 'produtosInteresse' })
    }
    if (loaded.row.dados_rascunho?.versaoProdutos === 2 && validacaoDados.dados.versaoProdutos !== 2) {
      return jsonErro('Atualize a página para preservar as quantidades e vendas dos produtos.', 422, { field: 'produtosInteresse' })
    }

    if (alterouVinculosCriancas(loaded.row.dados_rascunho?.criancas ?? [], validacaoDados.dados.criancas)) {
      const negado = await exigirCapacidade(loaded.auth, 'atendimento_presencial.criancas_gerenciar', gatesConsulta(true), { modulo: 'atendimento_presencial_ficha', rota: '/atendimento-presencial/prancheta' })
      if (negado) return negado
    }

    if (loaded.row.dados_rascunho?.versaoEssenciais !== validacaoDados.dados.versaoEssenciais) return jsonErro('A versão de essenciais deste atendimento deve ser preservada. Recarregue o rascunho.', 409, { field: 'essenciais' })

    if (rascunhoExpirado(loaded.row.expira_em)) {
      return jsonErro('Rascunho expirado', 410, {
        rascunho: serializarAtendimentoPresencial(loaded.row),
      })
    }

    let clienteIdAtualizado: string | null | undefined
    if (Object.prototype.hasOwnProperty.call(payload, 'clienteId')) {
      if (payload.clienteId === null || payload.clienteId === '') {
        clienteIdAtualizado = null
      } else if (isUuid(payload.clienteId)) {
        const { data: cliente, error: clienteError } = await loaded.supabase
          .from('atendimento_presencial_clientes')
          .select('id')
          .eq('id', payload.clienteId)
          .eq('status', 'ativo')
          .maybeSingle()

        if (clienteError) {
          console.error('[ATENDIMENTO PRESENCIAL RASCUNHO] Erro ao validar cliente:', clienteError)
          return jsonErro('Erro ao processar requisicao', 500)
        }
        if (!cliente) return jsonErro('Cliente nao encontrada', 422, { field: 'clienteId' })
        clienteIdAtualizado = payload.clienteId
      } else {
        return jsonErro('Cliente invalida', 422, { field: 'clienteId' })
      }
    }

    const agora = new Date()
    if (loaded.row.natureza === 'digital' && (validacaoDados.dados.tipoAtendimento !== 'cliente' || (clienteIdAtualizado !== undefined && clienteIdAtualizado !== loaded.row.cliente_id))) return jsonErro('Esta venda digital deve permanecer vinculada à cliente da negociação.', 422)
    const expiraEm = calcularExpiracaoRascunho(agora)
    const updatePayload: Record<string, unknown> = {
      dados_rascunho: validacaoDados.dados,
      ultima_atividade_em: agora.toISOString(),
      expira_em: expiraEm.toISOString(),
      atualizado_por: loaded.contexto.usuarioId,
    }
    if (clienteIdAtualizado !== undefined) {
      updatePayload.cliente_id = clienteIdAtualizado
    }

    const { data: atualizado, error: updateError } = await loaded.supabase
      .from('atendimento_presencial_atendimentos')
      .update(updatePayload)
      .eq('id', id)
      .eq('version', expectedVersion)
      .select(SELECT_RASCUNHO)
      .maybeSingle()

    if (updateError) {
      if (updateError.message?.includes('produtos_cliente_antigo')) return jsonErro('Atualize a página para preservar as quantidades e vendas dos produtos.', 422, { field: 'produtosInteresse' })
      console.error('[ATENDIMENTO PRESENCIAL RASCUNHO] Erro ao atualizar rascunho:', updateError)
      return jsonErro('Erro ao processar requisicao', 500)
    }

    if (!atualizado) {
      const { data: atual } = await loaded.supabase
        .from('atendimento_presencial_atendimentos')
        .select(SELECT_RASCUNHO)
        .eq('id', id)
        .maybeSingle()

      return NextResponse.json(
        {
          ok: false,
          message: 'Conflito de versao',
          rascunho: atual ? serializarAtendimentoPresencial(atual as unknown as AtendimentoPresencialRow) : null,
        },
        { status: 409 }
      )
    }

    console.log(`[ATENDIMENTO PRESENCIAL RASCUNHO] autosave usuario=${loaded.contexto.usuarioId}`)

    return NextResponse.json({
      ok: true,
      rascunho: serializarAtendimentoPresencial(atualizado as unknown as AtendimentoPresencialRow),
    })
  } catch (error) {
    console.error('[ATENDIMENTO PRESENCIAL RASCUNHO] Erro geral no PATCH:', error)
    return jsonErro('Erro ao processar requisicao', 500)
  }
}
