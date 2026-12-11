import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { normalizarNomeConsultora, validarFichaDadosRascunho, validarFichaParaConclusao } from '@/lib/atendimento-presencial/ficha-schema'
import {
  carregarPerfilAtendimento,
  isUuid,
  listarUnidadesDoContexto,
  rascunhoExpirado,
  requireAtendimentoPresencialFichaAccess,
  serializarAtendimentoPresencial,
  usuarioPodeAcessarRascunho,
  type AtendimentoPresencialRow,
} from '@/lib/atendimento-presencial/rascunhos'

export const runtime = 'nodejs'

// Leitor aditivo: funciona antes e depois da migration de produtos. O DTO limita a resposta.
const SELECT_ATENDIMENTO = '*'

function jsonErro(message: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ ok: false, message, ...extra }, { status })
}

async function carregarContexto() {
  const auth = await requireAtendimentoPresencialFichaAccess('atendimento_presencial.concluir')
  if (!auth.ok) return { ok: false as const, response: auth.response }

  const supabase = createServiceClient()
  const perfil = await carregarPerfilAtendimento(supabase, auth.allowedUser)
  if (!perfil) return { ok: false as const, response: jsonErro('Perfil nao encontrado', 403) }

  const unidadesPermitidas = await listarUnidadesDoContexto(supabase, auth.allowedUser, perfil)
  return {
    ok: true as const,
    auth,
    supabase,
    allowedUser: auth.allowedUser,
    contexto: {
      perfil,
      usuarioId: auth.allowedUser.id,
      role: auth.allowedUser.role,
      unidadesPermitidas,
    },
  }
}

function mapearErroRpc(error: { code?: string; message?: string }) {
  const message = error.message ?? ''
  if (error.code === 'P0003' || message.includes('version_conflict')) {
    return jsonErro('Conflito de versao', 409)
  }
  if (error.code === 'P0004' || message.includes('rascunho_expirado')) {
    return jsonErro('Rascunho expirado', 410)
  }
  if (error.code === 'P0002' || message.includes('atendimento_not_found')) {
    return jsonErro('Rascunho nao encontrado', 404)
  }
  if (error.code === 'P0001' || message.includes('atendimento_not_draft')) {
    return jsonErro('Atendimento ja concluido', 409)
  }
  if (error.code === '42501' || message.includes('access_denied')) {
    return jsonErro('Acesso negado ao rascunho', 403)
  }
  if (error.code === '23514') {
    if (message.includes('essenciais_')) return jsonErro(message.includes('fase') ? 'Confirme gestação ou idade das crianças antes de concluir.' : 'Responda ou reconfirme os produtos essenciais antes de concluir.', 422, { field: 'essenciais' })
    if (message.includes('dados_rascunho_chave_invalida')) {
      console.error('[ATENDIMENTO PRESENCIAL CONCLUIR] Contrato SQL incompativel com os campos do rascunho')
      return jsonErro('Nao foi possivel finalizar por uma incompatibilidade no salvamento. Seus dados foram preservados.', 500)
    }
    if (message.includes('consultora_perfil_invalido')) {
      return jsonErro('A consultora responsavel nao possui o perfil de consultora ativo.', 422, { field: 'consultora' })
    }
    if (message.includes('consultora_unidade_invalida')) {
      return jsonErro('A consultora responsavel nao esta vinculada a unidade selecionada.', 422, { field: 'unidade' })
    }
    if (message.includes('consultora_inativa')) {
      return jsonErro('A consultora responsavel esta inativa.', 422, { field: 'consultora' })
    }
    if (message.includes('unidade_inativa')) {
      return jsonErro('A unidade selecionada esta inativa.', 422, { field: 'unidade' })
    }
    if (message.includes('numero_lancamento_obrigatorio')) {
      return jsonErro('Informe o numero do lancamento.', 422, { field: 'numeroLancamento' })
    }
    if (message.includes('numero_lancamento_indevido')) {
      return jsonErro('Numero do lancamento so deve ser informado para resultado Sim.', 422, { field: 'numeroLancamento' })
    }
    if (message.includes('telefone_recusa_obrigatoria')) {
      return jsonErro('Informe como ficou o telefone da cliente antes de concluir.', 422, { field: 'telefoneRecusa' })
    }
    if (message.includes('cliente_obrigatoria')) {
      return jsonErro('Selecione uma cliente antes de concluir.', 422, { field: 'clienteId' })
    }
    if (message.includes('cliente_inativa')) {
      return jsonErro('A cliente selecionada esta inativa.', 422, { field: 'clienteId' })
    }
    if (message.includes('consultora_nome_obrigatorio')) {
      return jsonErro('Informe o nome da consultora.', 422, { field: 'consultoraNome' })
    }
    if (message.includes('consultora_nome_invalido')) {
      return jsonErro('Nome da consultora invalido.', 422, { field: 'consultoraNome' })
    }
    if (message.includes('motivo_visita_outro_invalido')) {
      return jsonErro('Descreva o motivo de Outros apenas com letras, até 30 caracteres.', 422, { field: 'motivoVisitaOutro' })
    }
    if (message.includes('motivo_visita_invalido')) {
      return jsonErro('Motivo da visita invalido.', 422, { field: 'motivoVisita' })
    }
    return jsonErro('Dados obrigatorios da conclusao nao foram preenchidos', 422)
  }
  return null
}

export async function POST(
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

    const confirmacao = payload.confirmacaoTelefone
    if (confirmacao !== undefined && confirmacao !== null) {
      if (typeof confirmacao !== 'object' || Array.isArray(confirmacao)) return jsonErro('Confirmação de telefone inválida', 422, { field: 'telefoneRecusa' })
      const c = confirmacao as Record<string, unknown>
      const recusado = c.solicitadoERecusado === true && c.naoSolicitadoClienteAusente !== true
      const clienteAusente = c.naoSolicitadoClienteAusente === true && c.solicitadoERecusado !== true
      if (c.atendimentoId !== id || c.version !== expectedVersion || (!recusado && !clienteAusente) || !isUuid(c.clienteId)) return jsonErro('Confirmação de telefone inválida para esta finalização', 422, { field: 'telefoneRecusa' })
    }
    const loaded = await carregarContexto()
    if (!loaded.ok) return loaded.response

    const { data, error } = await loaded.supabase
      .from('atendimento_presencial_atendimentos')
      .select(SELECT_ATENDIMENTO)
      .eq('id', id)
      .eq('status', 'rascunho')
      .maybeSingle()

    if (error) {
      console.error('[ATENDIMENTO PRESENCIAL CONCLUIR] Erro ao buscar rascunho:', error)
      return jsonErro('Erro ao processar requisicao', 500)
    }
    if (!data) return jsonErro('Rascunho nao encontrado', 404)

    const row = data as unknown as AtendimentoPresencialRow
    if (row.dados_rascunho?.criancas?.some(crianca => !crianca.criancaPermanenteId)) {
      const negado = await exigirCapacidade(loaded.auth, 'atendimento_presencial.criancas_gerenciar', gatesConsulta(true), { modulo: 'atendimento_presencial_ficha', rota: '/atendimento-presencial/prancheta' })
      if (negado) return negado
    }
    if (!usuarioPodeAcessarRascunho({
      row,
      authUserId: loaded.contexto.usuarioId,
      perfil: loaded.contexto.perfil,
      unidadesPermitidas: loaded.contexto.unidadesPermitidas,
    })) {
      return jsonErro('Acesso negado ao rascunho', 403)
    }
    if (rascunhoExpirado(row.expira_em)) {
      return jsonErro('Rascunho expirado', 410, { rascunho: serializarAtendimentoPresencial(row) })
    }

    const validacaoDados = validarFichaDadosRascunho(row.dados_rascunho)
    if (!validacaoDados.ok) {
      return jsonErro(validacaoDados.message, 422, { field: validacaoDados.field })
    }


    const validacaoConclusao = validarFichaParaConclusao({
      ficha: validacaoDados.dados,
      clienteId: row.cliente_id,
      numeroLancamento: payload.numeroLancamento,
    })
    if (!validacaoConclusao.ok) {
      return jsonErro(validacaoConclusao.message, 422, { field: validacaoConclusao.field })
    }

    const consultoraNome = typeof payload.consultoraNome === 'string' ? normalizarNomeConsultora(payload.consultoraNome) : ''

    const vinculo = await loaded.supabase.from('atendimento_presencial_negociacao_retornos').select('negociacao_id').eq('atendimento_id', id).maybeSingle()
    if (vinculo.error && !['42P01', 'PGRST205'].includes(vinculo.error.code)) return jsonErro('Não foi possível conferir o vínculo de retorno. Seus dados foram preservados.', 503)
    const { error: rpcError } = await loaded.supabase.rpc(row.natureza === 'digital' ? 'atendimento_presencial_digital_concluir' : vinculo.data ? 'atendimento_presencial_negociacao_concluir_retorno' : 'atendimento_presencial_concluir', {
      p_atendimento_id: id,
      p_expected_version: expectedVersion,
      p_usuario_id: loaded.contexto.usuarioId,
      p_numero_lancamento: validacaoConclusao.numeroLancamento,
      p_consultora_nome: consultoraNome || null,
      p_confirmacao_telefone: confirmacao ?? null,
      ...(row.natureza !== 'digital' && vinculo.data ? { p_independente: payload.concluirIndependente === true } : {}),
    })

    if (rpcError) {
      if (rpcError.message === 'negociacao_encerrada_digital') return jsonErro('Esta negociação já foi encerrada. Seu rascunho digital foi preservado.', 409)
      if (rpcError.message === 'negociacao_encerrada_confirmar_independente') return jsonErro('Esta negociação já foi encerrada por outra operação. Você pode registrar este atendimento de forma independente, preservando todos os dados.', 409, { negociacaoEncerrada: true })
      const response = mapearErroRpc(rpcError)
      if (response) return response
      console.error('[ATENDIMENTO PRESENCIAL CONCLUIR] Erro ao concluir atendimento:', rpcError)
      return jsonErro('Erro ao processar requisicao', 500)
    }

    const { data: concluido, error: selectError } = await loaded.supabase
      .from('atendimento_presencial_atendimentos')
      .select(SELECT_ATENDIMENTO)
      .eq('id', id)
      .single()

    const concluidoRow = concluido as unknown as AtendimentoPresencialRow | null
    if (selectError || !concluidoRow || concluidoRow.id !== id || concluidoRow.status !== 'concluido'
      || !Number.isSafeInteger(concluidoRow.version) || concluidoRow.version <= expectedVersion) {
      console.error('[ATENDIMENTO PRESENCIAL CONCLUIR] Erro ao recarregar atendimento:', selectError)
      return jsonErro('Erro ao processar requisicao', 500)
    }

    console.log(`[ATENDIMENTO PRESENCIAL CONCLUIR] atendimento=${id} usuario=${loaded.contexto.usuarioId}`)

    return NextResponse.json({
      ok: true,
      atendimento: serializarAtendimentoPresencial(concluidoRow),
    })
  } catch (error) {
    console.error('[ATENDIMENTO PRESENCIAL CONCLUIR] Erro geral:', error)
    return jsonErro('Erro ao processar requisicao', 500)
  }
}
