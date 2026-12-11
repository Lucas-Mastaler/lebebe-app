/** Contrato da lista administrativa: apenas o que PageClient efetivamente exibe. */
export const COLUNAS_SESSAO_LISTAGEM = 'id,digisac_ticket_id,telefone,status,estado,tipo_solicitacao,documento_informado,pausa_ate,bloqueio_permanente,ultima_mensagem_cliente,metadata,created_at'

function registro(valor: unknown): Record<string, unknown> | null {
  return valor !== null && typeof valor === 'object' && !Array.isArray(valor)
    ? valor as Record<string, unknown> : null
}

function texto(valor: unknown): string | null {
  if (typeof valor !== 'string') return null
  return valor.replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b|\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b|(?<!\d)(?:\d{14}|\d{11})(?!\d)/g, '[documento informado]')
}

const TEXTOS_METADATA = [
  'busca_agenda_status', 'busca_agenda_erro', 'motivo_pedido_negado',
  'documento_retentativa_mascarado', 'acao_alteracao', 'data_desejada_br',
  'motivo_bloqueio_acao', 'motivo_bloqueio_data', 'motivo_bloqueio_endereco',
  'consulta_datas_status', 'data_opcao_selecionada_br', 'data_original_br',
  'data_nova_br', 'calendar_write_status', 'motivo_transferencia_humano',
  'resposta_sugerida', 'resposta_sugerida_tipo',
] as const
const NUMEROS_METADATA = [
  'total_agendamentos_encontrados', 'total_grupos_agendamento',
  'grupo_agendamento_selecionado', 'total_datas_disponiveis', 'calendar_eventos_total',
] as const
const BOOLEANOS_METADATA = [
  'pedido_confirmado', 'endereco_confirmado', 'confirmacao_reagendamento_pendente',
  'resposta_automatica_enviada',
] as const
const TEXTOS_GRUPO = [
  'nome_cliente', 'data_entrega', 'endereco_curto', 'status_estoque',
  'pendente_pagamento', 'equipe_agenda',
] as const

function projetarMetadata(valor: unknown): Record<string, unknown> | null {
  const origem = registro(valor)
  if (!origem) return null
  const resultado: Record<string, unknown> = {}
  for (const chave of TEXTOS_METADATA) {
    const valor = texto(origem[chave])
    if (valor !== null) resultado[chave] = valor
  }
  for (const chave of NUMEROS_METADATA) {
    const valor = origem[chave]
    if (typeof valor === 'number' && Number.isFinite(valor)) resultado[chave] = valor
  }
  for (const chave of BOOLEANOS_METADATA) {
    if (typeof origem[chave] === 'boolean') resultado[chave] = origem[chave]
  }
  if (Array.isArray(origem.grupos_agendamento)) {
    resultado.grupos_agendamento = origem.grupos_agendamento.flatMap(valor => {
      const grupo = registro(valor)
      if (!grupo) return []
      const projetado: Record<string, unknown> = {}
      for (const chave of TEXTOS_GRUPO) projetado[chave] = texto(grupo[chave]) ?? ''
      for (const chave of ['pedidos_venda', 'produtos'] as const) {
        projetado[chave] = Array.isArray(grupo[chave])
          ? grupo[chave].flatMap(item => typeof item === 'string' ? [texto(item)] : []) : []
      }
      return [projetado]
    })
  }
  // A tela usa somente length; diagnósticos livres dos erros não saem do servidor.
  if (Array.isArray(origem.calendar_erros)) resultado.calendar_erros = origem.calendar_erros.map(() => null)
  return resultado
}

export function projetarSessaoListagem(valor: unknown) {
  const sessao = registro(valor)
  if (!sessao) throw new Error('sessao_listagem_invalida')
  const documento = typeof sessao.documento_informado === 'string' ? sessao.documento_informado : null
  return {
    id: typeof sessao.id === 'string' ? sessao.id : '',
    digisac_ticket_id: typeof sessao.digisac_ticket_id === 'string' ? sessao.digisac_ticket_id : '',
    telefone: typeof sessao.telefone === 'string' ? sessao.telefone : null,
    status: typeof sessao.status === 'string' ? sessao.status : '',
    estado: typeof sessao.estado === 'string' ? sessao.estado : '',
    tipo_solicitacao: typeof sessao.tipo_solicitacao === 'string' ? sessao.tipo_solicitacao : null,
    documento_informado: documento ? `${documento.substring(0, 3)}***` : null,
    pausa_ate: typeof sessao.pausa_ate === 'string' ? sessao.pausa_ate : null,
    bloqueio_permanente: sessao.bloqueio_permanente === true,
    ultima_mensagem_cliente: texto(sessao.ultima_mensagem_cliente),
    metadata: projetarMetadata(sessao.metadata),
    created_at: typeof sessao.created_at === 'string' ? sessao.created_at : '',
  }
}
