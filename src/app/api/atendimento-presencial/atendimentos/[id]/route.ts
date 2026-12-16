import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { PRODUTOS_V2_HABILITADOS } from '@/lib/atendimento-presencial/produtos-config'
import { resolverVendasSgi } from '@/lib/atendimento-presencial/vendas-sgi'
import { NextResponse } from 'next/server'
import { checkAccessWindowForUser } from '@/lib/auth/access-window'
import { requireModuleAccess } from '@/lib/auth/module-access'
import { requireAtendimentoPresencialHistoricoAccess } from '@/lib/atendimento-presencial/api-auth'
import { createServiceClient } from '@/lib/supabase/service'
import {
  carregarPerfilAtendimento,
  isUuid,
  listarUnidadesDoContexto,
  serializarAtendimentoPresencial,
  usuarioPodeAcessarRascunho,
  type AtendimentoPresencialRow,
} from '@/lib/atendimento-presencial/rascunhos'
import { serializarClienteRegistro, type ClienteRegistroRow } from '@/lib/atendimento-presencial/registros'
import {
  normalizarNomeConsultora,
  validarFichaDadosRascunho,
  validarFichaParaConclusao,
} from '@/lib/atendimento-presencial/ficha-schema'
import { calcularAlteracoesEssenciaisAtendimento, validarConfirmacoesEssenciaisEdicao, type AlteracaoEssencialAtendimento, type ConfirmacoesEssenciaisEdicao } from '@/lib/atendimento-presencial/essenciais-edicao'
import type { ProdutoEssencial } from '@/lib/atendimento-presencial/essenciais'

export const runtime = 'nodejs'

// Leitura compativel antes/depois da migration v2; resposta limitada pelos DTOs.
const SELECT_ATENDIMENTO = '*'

function jsonErro(message: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ ok: false, message, ...extra }, { status })
}

function calcularPermissaoEdicao(params: {
  row: AtendimentoPresencialRow
  perfil: string
  usuarioId: string
  role?: string
}) {
  if (params.role === 'superadmin' || params.perfil === 'superadmin') {
    return { podeEditar: true, motivoBloqueio: null, limiteEdicaoEm: null }
  }
  if (params.perfil === 'gestao') {
    return { podeEditar: false, motivoBloqueio: 'Voce nao possui permissao para editar este atendimento.', limiteEdicaoEm: null }
  }
  if (params.perfil === 'supervisora_loja') {
    return { podeEditar: true, motivoBloqueio: null, limiteEdicaoEm: null }
  }
  if (params.perfil === 'consultora') {
    if (params.row.consultora_usuario_id !== params.usuarioId) {
      return { podeEditar: false, motivoBloqueio: 'Voce nao possui permissao para editar este atendimento.', limiteEdicaoEm: null }
    }
    if (!params.row.concluido_em) {
      return { podeEditar: false, motivoBloqueio: 'Atendimento sem data de conclusao.', limiteEdicaoEm: null }
    }
    const limite = new Date(params.row.concluido_em)
    limite.setDate(limite.getDate() + 3)
    if (Date.now() > limite.getTime()) {
      return { podeEditar: false, motivoBloqueio: 'Prazo de edicao encerrado.', limiteEdicaoEm: limite.toISOString() }
    }
    return { podeEditar: true, motivoBloqueio: null, limiteEdicaoEm: limite.toISOString() }
  }
  return { podeEditar: false, motivoBloqueio: 'Voce nao possui permissao para editar este atendimento.', limiteEdicaoEm: null }
}

function mapearErroRpcEdicao(error: { code?: string; message?: string }) {
  const message = error.message ?? ''
  if (message.includes('produtos_cliente_antigo')) return jsonErro('Atualize a página para preservar as quantidades e vendas dos produtos.', 422, { field: 'produtosInteresse' })
  if (error.code === 'P0003' || message.includes('version_conflict')) {
    return jsonErro('Este atendimento foi alterado por outra pessoa. Recarregue os dados antes de salvar novamente.', 409)
  }
  if (error.code === 'P0002' || message.includes('atendimento_not_found')) {
    return jsonErro('Atendimento nao encontrado', 404)
  }
  if (error.code === '42501' || message.includes('access_denied')) {
    return jsonErro('Voce nao possui permissao para editar este atendimento.', 403)
  }
  if (message.includes('nenhuma_alteracao')) {
    return NextResponse.json({ ok: true, semAlteracoes: true, message: 'Nao houve mudancas para salvar.' })
  }
  if (message.includes('consultora_perfil_invalido')) {
    return jsonErro('O usuario responsavel por este atendimento nao possui perfil de consultora ativo. Solicite a revisao do cadastro.', 400)
  }
  if (message.includes('consultora_unidade_invalida')) {
    return jsonErro('O usuario responsavel por este atendimento nao possui vinculo com a filial. Solicite a revisao do cadastro.', 400)
  }
  if (message.includes('consultora_inativa')) {
    return jsonErro('O usuario responsavel por este atendimento esta inativo. Solicite a revisao do cadastro.', 400)
  }
  if (message.includes('unidade_inativa')) {
    return jsonErro('A filial deste atendimento esta inativa. Solicite a revisao do cadastro.', 400)
  }
  if (message.includes('virada_cartao_obrigatoria')) {
    return jsonErro('Informe o dia e o mes da virada do cartao (DD/MM), sem ano.', 400, { field: 'viradaCartao' })
  }
  if (message.includes('virada_cartao_invalida')) {
    return jsonErro('Data de virada do cartao invalida. Ajuste o dia (01 a 31) e o mes (01 a 12) para uma data valida, sem ano.', 400, { field: 'viradaCartao' })
  }
  if (error.code === '23514') {
    if (message.includes('negociacao_visita_vinculada')) return jsonErro('Este atendimento possui uma negociação vinculada. Use a atualização comercial ou corrija o vínculo antes de alterar a cliente ou o resultado.', 422)
    if (message.includes('motivo_visita_outro_invalido')) {
      return jsonErro('Descreva o motivo de Outros apenas com letras, até 30 caracteres.', 400, { field: 'motivoVisitaOutro' })
    }
    if (message.includes('motivo_visita_invalido')) {
      return jsonErro('Motivo da visita invalido.', 400, { field: 'motivoVisita' })
    }
    return jsonErro('Dados obrigatorios da edicao nao foram preenchidos corretamente.', 400)
  }
  if (error.code === 'P0001') {
    return jsonErro('Atendimento nao pode ser editado neste estado.', 409)
  }
  return null
}

async function carregarContextoRegistros(somenteLeitura = false) {
  const auth = somenteLeitura ? await requireAtendimentoPresencialHistoricoAccess() : await requireModuleAccess('atendimento_presencial_registros')
  if (!auth.ok) return { ok: false as const, response: auth.response }

  const windowAccess = await checkAccessWindowForUser({
    usuarioId: auth.allowedUser.id,
    role: auth.allowedUser.role as 'user' | 'superadmin',
  })
  if (!windowAccess.ok) return { ok: false as const, response: jsonErro('Fora da janela de acesso', 403) }

  if (!somenteLeitura) {
    const negado = await exigirCapacidade(auth, 'atendimento_presencial.registros_editar', gatesConsulta(true), { modulo: 'atendimento_presencial_registros', rota: '/atendimento-presencial/registros' })
    if (negado) return { ok: false as const, response: negado }
  }


  const supabase = createServiceClient()
  const perfil = await carregarPerfilAtendimento(supabase, auth.allowedUser)
  if (!perfil) return { ok: false as const, response: jsonErro('Perfil nao encontrado', 403) }

  const unidadesPermitidas = await listarUnidadesDoContexto(supabase, auth.allowedUser, perfil)
  return {
    ok: true as const,
    supabase,
    contexto: {
      perfil,
      usuarioId: auth.allowedUser.id,
      unidadesPermitidas,
    },
  }
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    if (!isUuid(id)) return jsonErro('ID do atendimento invalido', 400)

    const loaded = await carregarContextoRegistros(true)
    if (!loaded.ok) return loaded.response

    const { data, error } = await loaded.supabase
      .from('atendimento_presencial_atendimentos')
      .select(SELECT_ATENDIMENTO)
      .eq('id', id)
      .eq('status', 'concluido')
      .maybeSingle()

    if (error) {
      console.error('[ATENDIMENTO PRESENCIAL REGISTRO] Erro ao buscar atendimento:', error)
      return jsonErro('Erro ao processar requisicao', 500)
    }
    if (!data) return jsonErro('Atendimento nao encontrado', 404)

    const row = data as unknown as AtendimentoPresencialRow
    const podeAcessarEdicao = usuarioPodeAcessarRascunho({
      row,
      authUserId: loaded.contexto.usuarioId,
      perfil: loaded.contexto.perfil,
      unidadesPermitidas: loaded.contexto.unidadesPermitidas,
    }) && (loaded.contexto.perfil === 'superadmin' || loaded.contexto.unidadesPermitidas.some(unidade => unidade.id === row.unidade_id))
    if (loaded.contexto.perfil !== 'superadmin' && !loaded.contexto.unidadesPermitidas.length) return jsonErro('Nenhuma filial autorizada', 403)
    if (!podeAcessarEdicao && row.cliente_id === null) return jsonErro('Acesso negado ao atendimento', 403)

    const [cliente, criancas, departamentos, produtos, motivos, historico] = await Promise.all([
      row.cliente_id
        ? loaded.supabase
          .from('atendimento_presencial_clientes')
          .select('id, nome, telefone_informado, telefone_normalizado, telefone_normalizado_ddi, parentesco, parentesco_outro')
          .eq('id', row.cliente_id)
          .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      loaded.supabase.from('atendimento_presencial_criancas').select('*').eq('atendimento_id', id).order('ordem', { ascending: true }),
      loaded.supabase.from('atendimento_presencial_departamentos').select('*').eq('atendimento_id', id).order('ordem', { ascending: true }),
      loaded.supabase.from('atendimento_presencial_produtos_interesse').select('*').eq('atendimento_id', id).order('ordem', { ascending: true }),
      loaded.supabase.from('atendimento_presencial_motivos').select('*').eq('atendimento_id', id).order('ordem', { ascending: true }),
      loaded.supabase.from('atendimento_presencial_historico').select('*').eq('atendimento_id', id).order('created_at', { ascending: false }),
    ])

    if (cliente.error || criancas.error || departamentos.error || produtos.error || motivos.error || historico.error) {
      console.error('[ATENDIMENTO PRESENCIAL REGISTRO] Erro ao carregar detalhes:', {
        cliente: cliente.error,
        criancas: criancas.error,
        departamentos: departamentos.error,
        produtos: produtos.error,
        motivos: motivos.error,
        historico: historico.error,
      })
      return jsonErro('Erro ao processar requisicao', 500)
    }

    const resolucaoSgi = row.resultado_atendimento === 'sim' && row.cliente_id && cliente.data
      ? await resolverVendasSgi(loaded.supabase, {
          clienteId: row.cliente_id,
          usuarioId: loaded.contexto.usuarioId,
          perfil: loaded.contexto.perfil,
          unidades: loaded.contexto.unidadesPermitidas,
          atendimentoId: id,
          cliente: cliente.data,
        })
      : { vendas: [], diagnosticos: {} }

    let essenciais = []
    if (row.versao_essenciais === 1 && row.cliente_id) {
      const resposta = await loaded.supabase.rpc('atendimento_presencial_historico_essenciais', { p_cliente: row.cliente_id, p_executor: loaded.contexto.usuarioId, p_atendimento: id, p_pagina: 0 })
      if (resposta.error) { console.error('[PRANCHETA ESSENCIAIS] Falha no detalhe', { code: resposta.error.code }); return jsonErro('Não foi possível consultar os produtos essenciais deste atendimento.', 503) }
      essenciais = resposta.data?.historico ?? []
    }

    let historicoRetorno = historico.data ?? []
    const idsHistorico = historicoRetorno.map((item) => item.id)
    if (row.versao_essenciais === 1 && idsHistorico.length > 0) {
      const revisoes = await loaded.supabase
        .from('atendimento_presencial_essenciais_revisoes')
        .select('historico_id, crianca_id, produto, resposta_anterior, resposta_nova, confirmada_anterior, confirmada_nova')
        .in('historico_id', idsHistorico)
      if (revisoes.error && revisoes.error.code !== 'PGRST205' && revisoes.error.code !== '42P01') {
        console.error('[ATENDIMENTO PRESENCIAL REGISTRO] Falha ao consultar revisões essenciais:', { code: revisoes.error.code })
        return jsonErro('Não foi possível consultar as revisões de Produtos Essenciais.', 503)
      }
      if (revisoes.error) {
        console.warn('[ATENDIMENTO PRESENCIAL REGISTRO] Migração de revisões essenciais ainda não aplicada.', { code: revisoes.error.code })
      } else {
        const alteracoesPorHistorico = new Map<string, Array<{ criancaId: string; produto: string; respostaAnterior: 'sim' | 'nao'; respostaNova: 'sim' | 'nao'; confirmadaAnterior: boolean; confirmadaNova: boolean }>>()
        for (const revisao of revisoes.data ?? []) {
          const alteracoes = alteracoesPorHistorico.get(revisao.historico_id) ?? []
          alteracoes.push({
            criancaId: revisao.crianca_id,
            produto: revisao.produto,
            respostaAnterior: revisao.resposta_anterior,
            respostaNova: revisao.resposta_nova,
            confirmadaAnterior: revisao.confirmada_anterior,
            confirmadaNova: revisao.confirmada_nova,
          })
          alteracoesPorHistorico.set(revisao.historico_id, alteracoes)
        }
        historicoRetorno = historicoRetorno.map((item) => ({
          ...item,
          ...(alteracoesPorHistorico.has(item.id) ? { essenciaisAlterados: alteracoesPorHistorico.get(item.id) } : {}),
        }))
      }
    }

    return NextResponse.json({
      ok: true,
      essenciais,
      vendaSgi: resolucaoSgi.vendas[0] ?? null,
      diagnosticosSgi: resolucaoSgi.diagnosticos,
      atendimento: serializarAtendimentoPresencial(row),
      cliente: serializarClienteRegistro(cliente.data as ClienteRegistroRow | null),
      criancas: criancas.data ?? [],
      departamentos: departamentos.data ?? [],
      produtosInteresse: produtos.data ?? [],
      motivos: motivos.data ?? [],
      historico: podeAcessarEdicao ? historicoRetorno : [],
      ...(podeAcessarEdicao ? calcularPermissaoEdicao({
        row,
        perfil: loaded.contexto.perfil,
        usuarioId: loaded.contexto.usuarioId,
        role: loaded.contexto.perfil === 'superadmin' ? 'superadmin' : undefined,
      }) : { podeEditar: false, motivoBloqueio: 'Consulta comercial compartilhada. Você não possui permissão para editar este atendimento.', limiteEdicaoEm: null }),
    })
  } catch (error) {
    console.error('[ATENDIMENTO PRESENCIAL REGISTRO] Erro geral:', error)
    return jsonErro('Erro ao processar requisicao', 500)
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    if (!isUuid(id)) return jsonErro('ID do atendimento invalido', 400)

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

    const clienteId = typeof payload.clienteId === 'string' && isUuid(payload.clienteId)
      ? payload.clienteId
      : null

    const validacaoDados = validarFichaDadosRascunho(payload.dadosRascunho)
    if (!validacaoDados.ok) {
      return jsonErro(validacaoDados.message, 400, { field: validacaoDados.field })
    }

    const naoCliente = validacaoDados.dados.versaoFluxo === 2 && validacaoDados.dados.tipoAtendimento === 'nao_cliente'
    if (!clienteId && !naoCliente) return jsonErro('Cliente invalida', 400, { field: 'clienteId' })

    const validacaoConclusao = validarFichaParaConclusao({
      ficha: validacaoDados.dados,
      clienteId,
      numeroLancamento: payload.numeroLancamento,
    })
    if (!validacaoConclusao.ok) {
      return jsonErro(validacaoConclusao.message, 400, { field: validacaoConclusao.field })
    }

    const loaded = await carregarContextoRegistros()
    if (!loaded.ok) return loaded.response

    const { data, error } = await loaded.supabase
      .from('atendimento_presencial_atendimentos')
      .select(SELECT_ATENDIMENTO)
      .eq('id', id)
      .eq('status', 'concluido')
      .maybeSingle()

    if (error) {
      console.error('[ATENDIMENTO PRESENCIAL REGISTRO PATCH] Erro ao buscar atendimento:', error)
      return jsonErro('Erro ao processar requisicao', 500)
    }
    if (!data) return jsonErro('Atendimento nao encontrado', 404)

    const row = data as unknown as AtendimentoPresencialRow
    if (!usuarioPodeAcessarRascunho({
      row,
      authUserId: loaded.contexto.usuarioId,
      perfil: loaded.contexto.perfil,
      unidadesPermitidas: loaded.contexto.unidadesPermitidas,
    })) {
      return jsonErro('Acesso negado ao atendimento', 403)
    }
    if (row.version !== expectedVersion) {
      return jsonErro('Este atendimento foi alterado por outra pessoa. Recarregue os dados antes de salvar novamente.', 409)
    }

    const respostasEssenciaisEnviadas = validacaoDados.dados.essenciais ?? {}
    if (row.versao_essenciais === 1) {
      if (validacaoDados.dados.versaoEssenciais !== 1) return jsonErro('Atualize a página para preservar as respostas essenciais deste atendimento.', 409)
      if (!validarConfirmacoesEssenciaisEdicao(payload.confirmacoesEssenciais, validacaoDados.dados.criancas.map((crianca) => crianca.id))) {
        return jsonErro('Revise as confirmações de Produtos Essenciais.', 400, { field: 'essenciais' })
      }
    } else if (validacaoDados.dados.versaoEssenciais === 1 || Object.keys(respostasEssenciaisEnviadas).length > 0) {
      return jsonErro('Este atendimento não possui coleta de Produtos Essenciais. As respostas atuais da criança não podem ser inseridas retroativamente.', 409, { field: 'essenciais' })
    }

    if (validacaoDados.dados.versaoProdutos === 2 && !PRODUTOS_V2_HABILITADOS && row.versao_produtos !== 2) {
      return jsonErro('O registro de quantidade e venda ainda não foi ativado.', 422, { field: 'produtosInteresse' })
    }
    if (row.versao_produtos === 2 && validacaoDados.dados.versaoProdutos !== 2) {
      return jsonErro('Atualize a página para preservar as quantidades e vendas dos produtos.', 422, { field: 'produtosInteresse' })
    }
    if (row.versao_fluxo != null && validacaoDados.dados.versaoFluxo !== row.versao_fluxo) {
      return jsonErro('Nao e permitido converter um atendimento v2 para o fluxo legado.', 409)
    }

    const dadosEdicao = {
      ...validacaoDados.dados,
      ...(!naoCliente ? { clienteId } : {}),
    }

    const consultoraNome = typeof payload.consultoraNome === 'string' ? normalizarNomeConsultora(payload.consultoraNome) : ''

    let alteracoesEssenciais: AlteracaoEssencialAtendimento[] = []
    if (row.versao_essenciais === 1) {
      const [criancasSalvas, snapshotsSalvos] = await Promise.all([
        loaded.supabase.from('atendimento_presencial_criancas').select('id, local_id, crianca_permanente_id').eq('atendimento_id', id),
        loaded.supabase.from('atendimento_presencial_essenciais_snapshots').select('crianca_id, respostas').eq('atendimento_id', id),
      ])
      if (criancasSalvas.error || snapshotsSalvos.error) {
        console.error('[ATENDIMENTO PRESENCIAL REGISTRO PATCH] Falha ao carregar snapshots da edição:', {
          criancas: criancasSalvas.error?.code,
          essenciais: snapshotsSalvos.error?.code,
        })
        return jsonErro('Não foi possível validar as respostas essenciais deste atendimento.', 503)
      }
      const calculo = calcularAlteracoesEssenciaisAtendimento({
        criancas: (criancasSalvas.data ?? []) as Array<{ id: string; local_id: string | null; crianca_permanente_id: string | null }>,
        snapshots: (snapshotsSalvos.data ?? []).map((snapshot) => ({
          criancaId: snapshot.crianca_id,
          respostas: Array.isArray(snapshot.respostas) ? snapshot.respostas as Array<{ produto: ProdutoEssencial; resposta: 'sim' | 'nao'; confirmada: boolean }> : [],
        })),
        respostas: respostasEssenciaisEnviadas,
        confirmacoes: (payload.confirmacoesEssenciais ?? {}) as ConfirmacoesEssenciaisEdicao,
      })
      if (!calculo.ok) return jsonErro(calculo.mensagem, 409, { field: 'essenciais' })
      alteracoesEssenciais = calculo.alteracoes
    }

    const usarRpcComEssenciais = row.versao_essenciais === 1 && alteracoesEssenciais.length > 0
    const digital = row.natureza === 'digital'
    if (digital && (typeof payload.motivoDigital !== 'string' || payload.motivoDigital.trim().length < 2)) return jsonErro('Informe o motivo da correção da venda digital.', 422)
    const { data: rpcData, error: rpcError } = await loaded.supabase.rpc(digital ? 'atendimento_presencial_digital_editar' : usarRpcComEssenciais ? 'atendimento_presencial_editar_concluido_com_essenciais' : 'atendimento_presencial_editar_concluido', {
      p_atendimento_id: id,
      p_expected_version: expectedVersion,
      p_usuario_id: loaded.contexto.usuarioId,
      p_dados: dadosEdicao,
      p_numero_lancamento: validacaoConclusao.numeroLancamento,
      p_consultora_nome: consultoraNome || null,
      ...(digital ? { p_essenciais: alteracoesEssenciais, p_metadados: payload.metadadosDigitais ?? {}, p_motivo: payload.motivoDigital } : usarRpcComEssenciais ? { p_essenciais: alteracoesEssenciais } : {}),
    })

    if (rpcError) {
      if (usarRpcComEssenciais && (rpcError.code === 'PGRST202' || rpcError.code === '42883')) {
        return jsonErro('A revisão histórica de Produtos Essenciais depende da migração aditiva ainda não aplicada.', 503, { field: 'essenciais' })
      }
      const response = mapearErroRpcEdicao(rpcError)
      if (response) return response
      console.error('[ATENDIMENTO PRESENCIAL REGISTRO PATCH] Erro ao editar atendimento:', rpcError)
      return jsonErro('Erro ao processar requisicao', 500)
    }

    const retorno = (Array.isArray(rpcData) ? rpcData[0] : rpcData) as { id?: unknown; version?: unknown } | null | undefined
    return NextResponse.json({
      ok: true,
      id: typeof retorno?.id === 'string' ? retorno.id : id,
      version: typeof retorno?.version === 'number' ? retorno.version : null,
      message: 'Atendimento atualizado.',
    })
  } catch (error) {
    console.error('[ATENDIMENTO PRESENCIAL REGISTRO PATCH] Erro geral:', error)
    return jsonErro('Erro ao processar requisicao', 500)
  }
}
