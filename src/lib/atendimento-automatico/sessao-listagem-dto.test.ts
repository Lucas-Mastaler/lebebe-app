import { describe, expect, it } from 'vitest'
import { projetarSessaoListagem } from './sessao-listagem-dto'

const cpf = '12345678901', cnpj = '12.345.678/0001-90'
describe('DTO mínimo da lista de atendimento automático', () => {
  it('omite dados operacionais livres, inclusive objetos aninhados, preservando a tela', () => {
    const resultado = projetarSessaoListagem({
      id: 'sessao', digisac_ticket_id: 'ticket', telefone: 'telefone exibido',
      status: 'ativa', estado: 'aguardando', tipo_solicitacao: 'entrega',
      documento_informado: cpf, pausa_ate: '2026-12-10', bloqueio_permanente: false,
      ultima_mensagem_cliente: `CPF ${cpf}; CNPJ ${cnpj}; contato (11) 99999-0000`, created_at: '2026-12-09',
      resumo_contexto: 'SEGREDO', digisac_contact_id: 'SEGREDO', ultima_mensagem_bot: 'SEGREDO',
      metadata: {
        busca_agenda_status: 'encontrado', total_agendamentos_encontrados: 2, total_grupos_agendamento: 1,
        grupo_agendamento_selecionado: 1, pedido_confirmado: false, motivo_pedido_negado: 'cliente negou',
        documento_retentativa_mascarado: '123***', acao_alteracao: 'postergar', endereco_confirmado: true,
        data_desejada_br: '10/12/2026', motivo_bloqueio_acao: 'pendencia', consulta_datas_status: 'ok',
        total_datas_disponiveis: 2, data_opcao_selecionada_br: '11/12/2026', confirmacao_reagendamento_pendente: true,
        data_original_br: '10/12/2026', data_nova_br: '11/12/2026', calendar_write_status: 'ok', calendar_eventos_total: 2,
        motivo_transferencia_humano: 'regra', resposta_sugerida: `Confirme CPF 123.456.789-01`,
        resposta_sugerida_tipo: 'confirmacao', resposta_automatica_enviada: false,
        calendar_erros: [{ token: 'SEGREDO', documento: cpf }, 'SEGREDO'],
        grupos_agendamento: [{ nome_cliente: 'Cliente', data_entrega: '10/12/2026', endereco_curto: 'Rua A',
          pedidos_venda: ['1234'], produtos: ['Berço'], status_estoque: 'ok', pendente_pagamento: 'não', equipe_agenda: 'A',
          endereco_completo: 'SEGREDO', eventos: [{ token: 'SEGREDO' }], itens_originais: [{ cpf }], cpf }],
        agendamentos_encontrados: [{ cpf }], ia_prompt: 'SEGREDO', credencial: 'SEGREDO',
      },
    })
    expect(resultado).toMatchObject({ id: 'sessao', digisac_ticket_id: 'ticket', telefone: 'telefone exibido',
      status: 'ativa', estado: 'aguardando', documento_informado: '123***', pausa_ate: '2026-12-10',
      ultima_mensagem_cliente: 'CPF [documento informado]; CNPJ [documento informado]; contato (11) 99999-0000',
      metadata: { pedido_confirmado: false, endereco_confirmado: true, total_datas_disponiveis: 2,
        resposta_automatica_enviada: false, resposta_sugerida: 'Confirme CPF [documento informado]',
        calendar_erros: [null, null], grupos_agendamento: [{ nome_cliente: 'Cliente', pedidos_venda: ['1234'], produtos: ['Berço'] }] } })
    const json = JSON.stringify(resultado)
    expect(json).not.toContain('SEGREDO')
    expect(json).not.toContain(cpf)
    expect(json).not.toContain(cnpj)
    expect(Object.keys(resultado)).toHaveLength(12)
    expect(Object.keys(resultado.metadata!)).toHaveLength(25)
    expect(Object.keys((resultado.metadata!.grupos_agendamento as object[])[0])).toHaveLength(8)
  })
  it('valida JSON desconhecido sem repassar arrays/objetos em campos escalares', () => {
    const resultado = projetarSessaoListagem({ metadata: { resposta_sugerida: { token: 'SEGREDO' },
      pedido_confirmado: 'sim', total_datas_disponiveis: NaN,
      grupos_agendamento: [null, 'inválido', { pedidos_venda: [1, '1234'], produtos: [{ token: 'SEGREDO' }] }] } })
    expect(resultado.metadata).toEqual({ grupos_agendamento: [{ nome_cliente: '', data_entrega: '', endereco_curto: '',
      status_estoque: '', pendente_pagamento: '', equipe_agenda: '', pedidos_venda: ['1234'], produtos: [] }] })
    expect(projetarSessaoListagem({ metadata: [] }).metadata).toBeNull()
    expect(() => projetarSessaoListagem(null)).toThrow('sessao_listagem_invalida')
  })
})
