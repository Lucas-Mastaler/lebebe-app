// A chave de cliente preserva as duas ações existentes do catálogo.
export const CAPACIDADES_CONTROLE = {
  'bloquear-24h': 'pos_venda_atendimento_automatico.bloqueio_temporario',
  'bloquear-cliente': 'pos_venda_atendimento_automatico.bloqueio_cliente',
  'desbloquear-cliente': 'pos_venda_atendimento_automatico.bloqueio_cliente',
  parar: 'pos_venda_atendimento_automatico.parar',
} as const

export type AcaoControleAdministrativo = keyof typeof CAPACIDADES_CONTROLE
