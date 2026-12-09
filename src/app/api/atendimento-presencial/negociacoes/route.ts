import type { ChavePermissao } from '@/lib/auth/permissoes-app'
import { criarMigracaoServidor, exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'
import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { requireAtendimentoPresencialHistoricoAccess } from '@/lib/atendimento-presencial/api-auth'
import { requireModuleAccess } from '@/lib/auth/module-access'
import { checkAccessWindowForUser } from '@/lib/auth/access-window'
import { carregarPerfilAtendimento, listarUnidadesDoContexto, isUuid, serializarAtendimentoPresencial, requireAtendimentoPresencialFichaAccess, type AtendimentoPresencialRow } from '@/lib/atendimento-presencial/rascunhos'
import { normalizarTelefone } from '@/lib/atendimento-presencial/telefone'
import { explicarConflitoNegociacao, mensagemAtualizacao, prepararFichaRetorno, validarVendaDigital } from '@/lib/atendimento-presencial/negociacoes'
import { normalizarDetalheParaFichaEdicao, type RegistroAtendimentoDetalheDTO } from '@/lib/atendimento-presencial/registros'
import { normalizarNomeConsultora } from '@/lib/atendimento-presencial/ficha-schema'

export const runtime = 'nodejs'
const erro = (message: string, status: number, field?: string) => NextResponse.json({ ok: false, message, ...(field ? { field } : {}) }, { status })

export async function GET(request: Request) {
  const auth = await requireAtendimentoPresencialHistoricoAccess()
  if (!auth.ok) return auth.response
  const supabase = createServiceClient()
  const perfil = await carregarPerfilAtendimento(supabase, auth.allowedUser)
  if (!perfil) return erro('Perfil não encontrado.', 403)
  const unidades = await listarUnidadesDoContexto(supabase, auth.allowedUser, perfil)
  if (!unidades.length) return erro('Nenhuma filial autorizada.', 403)
  const params = new URL(request.url).searchParams
  if (params.has('origens')) {
    const origens = (params.get('origens') ?? '').split(',').filter(Boolean)
    if (!origens.length || origens.length > 100 || origens.some(id => !isUuid(id))) return erro('Identificadores inválidos.', 400)
    const r = await supabase.rpc('atendimento_presencial_negociacoes_resumos', { p_executor: auth.allowedUser.id, p_origens: origens })
    if (r.error) return erro('Não foi possível consultar a situação atual da negociação.', r.error.code === '42501' ? 403 : 503)
    return NextResponse.json({ ok: true, resumos: r.data }, { headers: { 'Cache-Control': 'private, no-store' } })
  }
  if (params.get('telefone')) { const telefone = normalizarTelefone(params.get('telefone')); if (telefone.valido) params.set('telefone', telefone.telefoneNormalizado!) }
  const pagina = Number(params.get('pagina') ?? 1)
  if (!Number.isSafeInteger(pagina) || pagina < 1) return erro('Página inválida.', 400)
  for (const campo of ['origemId', 'clienteId']) if (params.get(campo) && !isUuid(params.get(campo))) return erro('Identificador inválido.', 400)
  for (const campo of ['de', 'ate']) {
    const valor = params.get(campo)
    if (valor && (!/^\d{4}-\d{2}-\d{2}$/.test(valor) || !Number.isFinite(Date.parse(`${valor}T12:00:00Z`)) || new Date(`${valor}T12:00:00Z`).toISOString().slice(0, 10) !== valor)) return erro('Período inválido.', 400)
  }
  const candidatos = params.get('modo') === 'atendimentos'
  if (candidatos && !isUuid(params.get('origemId'))) return erro('Identifique a negociação original.', 400)
  if (params.get('unidadeId') && !isUuid(params.get('unidadeId'))) return erro('Filial inválida.', 400)
  let resumoDaOrigem: import('@/lib/atendimento-presencial/negociacoes').ResumoNegociacao | undefined
  if (params.get('origemId')) {
    const id = params.get('origemId')!
    const contexto = await supabase.rpc('atendimento_presencial_negociacoes_resumos', { p_executor: auth.allowedUser.id, p_origens: [id] })
    if (contexto.error) return erro('Não foi possível identificar a negociação.', contexto.error.code === '42501' ? 403 : 503)
    resumoDaOrigem = contexto.data?.[id]
    if (contexto.data?.[id]?.origemId) params.set('origemId', contexto.data[id].origemId)
    if (candidatos && resumoDaOrigem && resumoDaOrigem.situacao !== 'aberta') return erro(`Esta negociação já foi encerrada ${resumoDaOrigem.situacao === 'venda' ? 'com venda' : 'como perdida'}${resumoDaOrigem.encerradoEm ? ' em ' + new Date(resumoDaOrigem.encerradoEm).toLocaleString('pt-BR', {timeZone:'America/Sao_Paulo'}) : ''}. Consulte o registro no histórico antes de vincular outro atendimento.`, 409)
  }
  const { data, error } = await supabase.rpc(candidatos ? 'atendimento_presencial_negociacoes_candidatos' : 'atendimento_presencial_negociacoes_buscar', {
    p_executor: auth.allowedUser.id, p_pagina: pagina, p_filtros: Object.fromEntries(params), ...(candidatos ? { p_origem: params.get('origemId') } : {}),
  })
  if (error) {
    console.error('[NEGOCIACOES GET]', { code: error.code })
    if (error.code === '42501') return erro('Sem permissão para consultar negociações.', 403)
    if (['23514', '22P02', '22007', '22008'].includes(error.code)) return erro('Revise os filtros da consulta.', 400)
    return erro(error.code === 'PGRST202' ? 'A estrutura de negociações ainda não está instalada neste ambiente.' : 'Não foi possível consultar as negociações.', 503)
  }
  if (resumoDaOrigem && data?.negociacoes?.length) data.negociacoes = data.negociacoes.map((linha: { origem_id: string }) => ({...linha, ...resumoDaOrigem}))
  const mutacao = await autorizarMutacao()
  const ficha = await requireAtendimentoPresencialFichaAccess('atendimento_presencial.negociacoes_operar')
  return NextResponse.json({ ok: true, ...data, unidades, podeGerir: mutacao.ok, podeCriarRetorno: ficha.ok }, { headers: { 'Cache-Control': 'private, no-store' } })
}

async function autorizarMutacao(capacidade: ChavePermissao | null = 'atendimento_presencial.negociacoes_corrigir', anterior?: Extract<Awaited<ReturnType<typeof requireModuleAccess>>, { ok: true }>) {
  let migracao: ReturnType<typeof criarMigracaoServidor> | undefined
  for (const chave of ['atendimento_presencial_ficha', 'atendimento_presencial_registros'] as const) {
    const auth = anterior?.moduleKey === chave ? anterior : await requireModuleAccess(chave, anterior)
    if (!auth.ok) {
      if (auth.response.status === 401 || auth.response.status >= 500) return auth
      continue
    }
    const janela = await checkAccessWindowForUser({ usuarioId: auth.allowedUser.id, role: auth.allowedUser.role as 'user' | 'superadmin' })
    if (!janela.ok) return { ok: false as const, response: erro('Fora da janela de acesso.', 403) }
    if (capacidade) {
      migracao ??= criarMigracaoServidor(auth)
      const negado = await migracao.exigir(capacidade, gatesConsulta(true), { modulo: chave, rota: chave === 'atendimento_presencial_ficha' ? '/atendimento-presencial/prancheta' : '/atendimento-presencial/registros' })
      if (negado) {
        if (negado.status !== 403) return { ok: false as const, response: negado }
        continue
      }
    }
    return auth
  }
  return { ok: false as const, response: erro('Sem permissão para atualizar negociações.', 403) }
}

export async function POST(request: Request) {
  let auth = await autorizarMutacao(null)
  if (!auth.ok) return auth.response
  let valor: unknown
  try { valor = await request.json() } catch { return erro('Pedido inválido.', 400) }
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return erro('Pedido inválido.', 400)
  const p = valor as Record<string, unknown>
  if (p.acao !== 'retorno' && p.acao !== 'digital_integral') {
    const aprovado = await autorizarMutacao('atendimento_presencial.negociacoes_corrigir', auth)
    if (!aprovado.ok) return aprovado.response
    auth = aprovado
  }
  if (!isUuid(p.origemId) || !isUuid(p.operacaoId)) return erro('Identifique a negociação e a operação.', 422)
  const supabase = createServiceClient()
  let rpc: string
  let args: Record<string, unknown>
  if (p.acao === 'anular' && isUuid(p.atendimentoId)) {
    if (!Number.isInteger(p.version) || typeof p.motivo !== 'string' || p.motivo.trim().length < 2) return erro('Informe a versão e o motivo da anulação.', 422)
    const registro = await supabase.from('atendimento_presencial_atendimentos').select('id,version,negociacao_origem_id').eq('id', p.atendimentoId).single()
    const origem = await supabase.from('atendimento_presencial_negociacoes').select('origem_id').eq('id', registro.data?.negociacao_origem_id).single()
    if (registro.error || origem.error || origem.data?.origem_id !== p.origemId) return erro('Venda digital incompatível com esta negociação.', 422)
    const referencia = await supabase.from('atendimento_presencial_vendas_digitais').select('version').eq('atendimento_id', p.atendimentoId).single()
    if (referencia.error) return erro('Não foi possível conferir a versão da venda.', 503)
    if (referencia.data?.version !== p.version) {
      const repetida = await supabase.from('atendimento_presencial_negociacao_eventos').select('id').eq('executor_id', auth.allowedUser.id).eq('operacao_id', p.operacaoId).maybeSingle()
      if (repetida.error || !repetida.data) return erro('A venda foi alterada. Reabra os dados antes de anular.', 409)
      // A RPC confere novamente identidade e motivo antes de devolver o replay.
    }
    rpc = 'atendimento_presencial_digital_anular'
    args = { p_atendimento: p.atendimentoId, p_executor: auth.allowedUser.id, p_version: registro.data.version, p_operacao: p.operacaoId, p_motivo: p.motivo }
  } else if (p.acao === 'associar') {
    if (!isUuid(p.atendimentoId) || !Number.isInteger(p.version)) return erro('Selecione o atendimento e a versão.', 422)
    rpc = 'atendimento_presencial_negociacao_associar_atendimento'
    args = { p_origem: p.origemId, p_atendimento: p.atendimentoId, p_executor: auth.allowedUser.id, p_operacao: p.operacaoId, p_version: p.version }
  } else if (p.acao === 'retorno' || p.acao === 'digital_integral') {
    const fichaAccess = await requireAtendimentoPresencialFichaAccess('atendimento_presencial.negociacoes_operar')
    if (!fichaAccess.ok) return fichaAccess.response
    if (!isUuid(p.unidadeId) || typeof p.consultora !== 'string' || !normalizarNomeConsultora(p.consultora)) return erro('Confirme a filial e a consultora do retorno.', 422)
    const resultados = await Promise.all([
      supabase.from('atendimento_presencial_atendimentos').select('*').eq('id', p.origemId).eq('status', 'concluido').single(),
      supabase.from('atendimento_presencial_criancas').select('*').eq('atendimento_id', p.origemId).order('ordem'),
      supabase.from('atendimento_presencial_departamentos').select('*').eq('atendimento_id', p.origemId).order('ordem'),
      supabase.from('atendimento_presencial_produtos_interesse').select('*').eq('atendimento_id', p.origemId).order('ordem'),
    ])
    if (resultados.some(r => r.error)) return erro('Não foi possível preparar o retorno.', 503)
    if (resultados[1].data?.length) {
      const criancasNegadas = await exigirCapacidade(fichaAccess, 'atendimento_presencial.criancas_gerenciar', gatesConsulta(true), { modulo: 'atendimento_presencial_ficha', rota: '/atendimento-presencial/prancheta' })
      if (criancasNegadas) return criancasNegadas
    }
    if (!resultados[0].data) return erro('Atendimento de origem não encontrado.', 404)
    const atendimento = serializarAtendimentoPresencial(resultados[0].data as AtendimentoPresencialRow)
    if (atendimento.resultadoAtendimento !== 'negociacao') return erro('Selecione um atendimento em negociação.', 422)
    const detalhe = { atendimento, criancas: resultados[1].data, departamentos: resultados[2].data, produtosInteresse: resultados[3].data, motivos: [] } as Pick<RegistroAtendimentoDetalheDTO, 'atendimento' | 'criancas' | 'departamentos' | 'produtosInteresse' | 'motivos'>
    const ficha = prepararFichaRetorno(normalizarDetalheParaFichaEdicao(detalhe))
    ficha.consultoraNome = normalizarNomeConsultora(p.consultora)
    rpc = p.acao === 'digital_integral' ? 'atendimento_presencial_digital_criar' : 'atendimento_presencial_negociacao_criar_retorno'
    args = { p_origem: p.origemId, p_executor: auth.allowedUser.id, p_operacao: p.operacaoId, p_unidade: p.unidadeId, p_dados: ficha }
    if (p.acao === 'digital_integral') {
      if (!['whatsapp', 'telefone', 'outro'].includes(String(p.canal)) || typeof p.dataComercial !== 'string' || !Number.isFinite(Date.parse(p.dataComercial))) return erro('Confirme o canal e a data do fechamento.', 422)
      args = { ...args, p_canal: p.canal, p_outro: typeof p.canalOutro === 'string' ? p.canalOutro : null, p_data: p.dataComercial }
    }
  } else if (p.acao === 'corrigir_vinculo') {
    if (!isUuid(p.novaOrigemId) || !Number.isInteger(p.version) || !Number.isInteger(p.novaVersion) || typeof p.motivo !== 'string' || p.motivo.trim().length < 2) return erro('Selecione a negociação correta e informe o motivo.', 422)
    rpc = 'atendimento_presencial_negociacao_corrigir_vinculo'
    args = { p_origem: p.origemId, p_nova_origem: p.novaOrigemId, p_executor: auth.allowedUser.id, p_operacao: p.operacaoId, p_version: p.version, p_nova_version: p.novaVersion, p_motivo: p.motivo }
  } else if (p.acao === 'perda' || p.acao === 'desvincular') {
    if (!Number.isInteger(p.version) || !p.dados || typeof p.dados !== 'object' || Array.isArray(p.dados)) return erro('Revise o motivo e a versão.', 422)
    rpc = 'atendimento_presencial_negociacao_encerrar'
    args = { p_origem: p.origemId, p_executor: auth.allowedUser.id, p_operacao: p.operacaoId, p_version: p.version, p_acao: p.acao, p_dados: p.dados }
  } else if (p.acao === 'vincular') {
    if (!isUuid(p.vendaId) || !Number.isInteger(p.version)) return erro('Identifique a venda e a versão.', 422)
    rpc = 'atendimento_presencial_negociacao_associar_atendimento'
    args = { p_origem: p.origemId, p_atendimento: p.vendaId, p_executor: auth.allowedUser.id, p_operacao: p.operacaoId, p_version: p.version }
  } else if (['rascunho', 'concluir', 'corrigir', 'anular'].includes(String(p.acao))) {
    if (!isUuid(p.id) || !Number.isInteger(p.version) || Number(p.version) < 0) return erro('Identifique a venda digital e sua versão.', 422)
    let dados: unknown = p.dados
    if (p.acao === 'concluir' || p.acao === 'corrigir') {
      const validacao = validarVendaDigital(dados)
      if (!validacao.ok) return erro(validacao.message, 422, validacao.field)
      dados = validacao.dados
    }
    if (p.acao === 'anular' || p.acao === 'corrigir') {
      if (typeof p.motivo !== 'string' || p.motivo.trim().length < 2 || p.motivo.length > 2000) return erro('Informe o motivo da alteração.', 422, 'motivo')
    }
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return erro('Revise os dados da venda digital.', 422)
    rpc = 'atendimento_presencial_negociacao_digital'
    args = { p_origem: p.origemId, p_executor: auth.allowedUser.id, p_operacao: p.operacaoId, p_acao: p.acao, p_id: p.id, p_version: p.version, p_dados: dados, p_motivo: p.motivo ?? null }
  } else {
    return erro('Operação não disponível.', 422)
  }
  const { data, error } = await supabase.rpc(rpc, args)
  if (error) {
    console.error('[NEGOCIACOES POST]', { action: p.acao, code: error.code, origem: p.origemId })
    if (error.code === '42501') return erro('Sem permissão para esta operação.', 403)
    if (error.code === 'P0003' || error.code === '23505') {
      const contexto = await supabase.rpc('atendimento_presencial_negociacoes_resumos', { p_executor: auth.allowedUser.id, p_origens: [p.origemId] })
      const resumo = contexto.error ? undefined : contexto.data?.[String(p.origemId)] as import('@/lib/atendimento-presencial/negociacoes').ResumoNegociacao | undefined
      const encerrada = error.code === 'P0003' && resumo && resumo.situacao !== 'aberta'
      const message = encerrada ? `Esta negociação já foi encerrada ${resumo.situacao === 'venda' ? 'com venda' : 'como perdida'}${resumo.encerradoEm ? ' em ' + new Date(resumo.encerradoEm).toLocaleString('pt-BR', {timeZone:'America/Sao_Paulo'}) : ''}. Consulte o registro no histórico. Seus rascunhos continuam salvos.` : explicarConflitoNegociacao(error.code, error.message ?? '')
      return NextResponse.json({ok:false,message,contextoNegociacao:resumo}, {status:409})
    }
    if (error.message?.includes('lancamento_ja_utilizado') || error.message?.includes('venda_digital_existente')) return erro(explicarConflitoNegociacao(error.code, error.message), 422)
    if (['23514', '22P02', '22007', '22008', '22003'].includes(error.code)) return erro('Os dados não são compatíveis com esta negociação. Revise a cliente, a venda e o lançamento.', 422)
    return erro('Não foi possível salvar a operação.', 503)
  }
  return NextResponse.json({ ok: true, resultado: data, message: mensagemAtualizacao(String(p.acao), data) }, { headers: { 'Cache-Control': 'private, no-store' } })
}
