# Matriz administrativa de compatibilidade

09/12/2026. **Somente revisão; nenhuma concessão aplicada.** 92 chaves × cinco perfis existentes (quatro ativos). Configuração PROD reconfirmada por MCP em transação READ ONLY, sem usuários ou dados comerciais. DEV contém apenas um perfil sintético de gestão e não foi usado como espelho dos perfis operacionais.

**C**: concessão atual confirmada; **B**: bloqueio atual confirmado do fluxo normal; **R**: autorização com restrição; **P**: decisão pendente. Todas exigem sessão/ativo e gates atuais. Ausência de módulo bloqueia a tela; não prova que toda API legada esteja fechada. Uma API aceitar a operação sozinha não foi usada como prova de direito.

As células detalhadas, fontes, dependências por entrada, restrições e hashes de código estão em `compatibilidade-operacional-revisada.json`. O relatório anterior de consultas básicas permanece histórico e passa a apontar esta revisão.

## Delta de integração D-020

As 92 × cinco classificações C/B/R/P continuam como referência legada, sem carga em perfis operacionais. O JSON de revisão preserva os hashes da captura anterior; o diff de integração e suas evidências estão em CONTINUIDADE-D020.md. Foram integradas **21 chaves** de 4A–4C, somente em DEV explícito e alvos sintéticos. Aplicação operacional continua bloqueada. Dados/versões/grants das fixtures foram removidos na limpeza. Nenhuma célula P foi convertida em deny ou grant automático; observações de Chamados conservam a ação legada condicionada à consulta. Custos, whitelist, unidade/autoria/status/prazo/janelas existentes preservados.

## Atividades que devem ser preservadas

- Consultora: cadastrar/editar cliente, criar pedido e concluir o próprio atendimento válido estão confirmados (C/R). Edição de atendimento concluído é própria e até três dias. Nenhuma carga deve ignorar essas ações.
- Supervisora: edição de atendimento por unidade continua permitida. Custos internos continuam bloqueados.
- Gestão: acesso à Prancheta não concede edição de atendimento concluído. Consulta do Hub não concede gestão do Hub.
- Pós-venda: mantém criação de pedido e atendimento no escopo atual; não ganha edição de atendimento concluído.
- D-013: RASCUNHO → VENDA FECHADA continua para todos com acesso; a pendência se refere às etapas posteriores. P não significa revogação.
- Recebimento e importação NF-e exigem whitelist independente; ser superadmin ou ter perfil não a substitui.

## Resumo por perfil

| Perfil | Ativo | C | B | R | P |
|---|---|---:|---:|---:|---:|
| consultora | Sim | 5 | 63 | 19 | 5 |
| gestao | Sim | 20 | 5 | 57 | 10 |
| pos_venda | Sim | 9 | 39 | 35 | 9 |
| recebimento | Não | 0 | 92 | 0 | 0 |
| supervisora_loja | Sim | 14 | 31 | 41 | 6 |

## As 92 chaves

| Chave / funcionalidade | consultora | gestao | pos_venda | recebimento | supervisora_loja |
|---|:---:|:---:|:---:|:---:|:---:|
| `agendamentos.visualizar` — Pesquisar, paginar e ler agendamentos | B | C | B | B | C |
| `atendimento_presencial.clientes_criar` — Cadastrar cliente | C | C | C | B | C |
| `atendimento_presencial.clientes_editar` — Editar cliente e telefone | C | C | C | B | C |
| `atendimento_presencial.clientes_visualizar` — Consultar e selecionar cliente | C | C | C | B | C |
| `atendimento_presencial.concluir` — Concluir atendimento | R | R | R | B | R |
| `atendimento_presencial.criancas_gerenciar` — Cadastrar ou vincular criança | R | R | R | B | R |
| `atendimento_presencial.historico_visualizar` — Consultar histórico e essenciais | R | R | R | B | R |
| `atendimento_presencial.negociacoes_corrigir` — Corrigir vínculo ou anular venda digital | P | P | P | B | P |
| `atendimento_presencial.negociacoes_operar` — Operar negociação e retorno | P | P | P | B | P |
| `atendimento_presencial.rascunhos_operar` — Criar, salvar e retomar rascunho | R | R | R | B | R |
| `atendimento_presencial.registros_editar` — Editar atendimento salvo | R | B | B | B | R |
| `atendimento_presencial_ficha.visualizar` — Consultar enxoval e materiais vigentes | R | R | R | B | R |
| `atendimento_presencial_fluxo_lojas.atualizar` — Forçar atualização externa | B | R | B | B | R |
| `atendimento_presencial_fluxo_lojas.visualizar` — Consultar comparação e auditoria | B | R | B | B | R |
| `atendimento_presencial_registros.visualizar` — Consultar salvos e detalhe | R | R | R | B | R |
| `chamados_finalizados.observacoes_editar` — Editar observação de contato | B | P | B | B | P |
| `chamados_finalizados.visualizar` — Pesquisar chamados e agendamentos vinculados | B | C | B | B | C |
| `configuracoes_procurar_datas.editar` — Editar parâmetro | B | P | P | B | B |
| `configuracoes_procurar_datas.importar` — Importar configuração da planilha | B | P | P | B | B |
| `configuracoes_procurar_datas.visualizar` — Consultar configuração e comparação | B | C | C | B | B |
| `dashboard.visualizar` — Consultar métricas e detalhamento | B | C | B | B | C |
| `digisac_finalizacoes_automaticas.configurar` — Habilitar ou desabilitar conexão | B | R | B | B | R |
| `digisac_finalizacoes_automaticas.executar` — Executar automação manual | B | R | B | B | R |
| `digisac_finalizacoes_automaticas.fechar` — Fechar chamado e repetir fechamento | B | R | B | B | R |
| `digisac_finalizacoes_automaticas.fechar_lote` — Fechar selecionados | B | R | B | B | R |
| `digisac_finalizacoes_automaticas.sincronizar` — Registrar pendentes | B | R | B | B | R |
| `digisac_finalizacoes_automaticas.verificar` — Verificar situação de chamado | B | R | B | B | R |
| `digisac_finalizacoes_automaticas.visualizar` — Consultar histórico e execução | B | C | B | B | C |
| `financeiro.custos_visualizar` — Ver custo interno | B | R | R | B | B |
| `horarios_agendamentos.visualizar` — Pesquisar e copiar horários | B | C | B | B | C |
| `hub_vendas_gestao.alerta_testar` — Enviar alerta de teste | B | B | B | B | R |
| `hub_vendas_gestao.estado_alterar` — Pausar e reativar automação | B | B | B | B | R |
| `hub_vendas_gestao.fila_operar` — Cancelar ou reprocessar fila | B | B | B | B | R |
| `hub_vendas_gestao.limite_editar` — Alterar limite | B | B | B | B | R |
| `hub_vendas_recuperacao.visualizar` — Consultar status, período, filas e detalhe | B | C | B | B | C |
| `inteligencia_comercial.conversas_visualizar` — Ler conversas e mensagens | B | C | B | B | C |
| `inteligencia_comercial.ia_executar` — Executar e reanalisar IA | B | R | B | B | R |
| `inteligencia_comercial.ia_visualizar` — Ler análises existentes | B | C | B | B | C |
| `inteligencia_comercial.observacoes_criar` — Adicionar observação | B | R | B | B | R |
| `inteligencia_comercial.observacoes_excluir` — Excluir observação | B | R | B | B | R |
| `inteligencia_comercial.sincronizar` — Sincronizar DigiSac individualmente | B | R | B | B | R |
| `inteligencia_comercial.sincronizar_lote` — Sincronizar vendas em lote | B | R | B | B | R |
| `inteligencia_comercial.visualizar` — Consultar vendas, métricas e detalhe | B | C | B | B | C |
| `pedidos_personalizados.administrativo_editar` — Editar dados administrativos | R | R | R | B | R |
| `pedidos_personalizados.anexos_gerenciar` — Gerenciar anexos do pedido novo | R | R | R | B | R |
| `pedidos_personalizados.anexos_visualizar` — Abrir anexos autorizados | R | R | R | B | R |
| `pedidos_personalizados.cancelar` — Cancelar pedido | R | R | R | B | R |
| `pedidos_personalizados.comercial_editar` — Editar dados comerciais | R | R | R | B | R |
| `pedidos_personalizados.criar` — Criar pedido ou rascunho | R | R | R | B | R |
| `pedidos_personalizados.decorisi_fechar` — Fechar cotação Decorisi | R | R | R | B | R |
| `pedidos_personalizados.observacoes_criar` — Adicionar observação | R | R | R | B | R |
| `pedidos_personalizados.produto_sgi_solicitar` — Solicitar produto SGI | R | R | R | B | R |
| `pedidos_personalizados.produtos_editar` — Editar produtos | R | R | R | B | R |
| `pedidos_personalizados.status_alterar` — Avançar status | P | R | R | B | P |
| `pedidos_personalizados_gestao.visualizar` — Pesquisar pedidos e detalhe | R | R | R | B | R |
| `pedidos_personalizados_novo.visualizar` — Consultar opções e catálogo | R | R | R | B | R |
| `pos_venda.nfe_importar` — Importar NFes de email | B | R | B | B | B |
| `pos_venda.visualizar` — Entrar no Pós-venda | B | C | B | B | B |
| `pos_venda_atendimento_automatico.bloqueio_cliente` — Bloquear cliente permanentemente | B | P | P | B | B |
| `pos_venda_atendimento_automatico.bloqueio_temporario` — Bloquear por 24 horas | B | P | P | B | B |
| `pos_venda_atendimento_automatico.parar` — Parar atendimento | B | P | P | B | B |
| `pos_venda_atendimento_automatico.visualizar` — Consultar sessões e diagnóstico | B | C | C | B | B |
| `procurar_datas.pesquisar` — Pesquisar datas e acompanhar resultados | P | P | P | B | P |
| `procurar_datas.pre_agendar` — Pré-agendar candidato | P | P | P | B | P |
| `procurar_datas.visualizar` — Consultar endereço e confirmar localização | C | C | C | B | C |
| `procurar_datas_auditoria.visualizar` — Ler auditoria de pesquisas | B | C | C | B | B |
| `procurar_datas_performance.visualizar` — Consultar indicadores técnicos | B | C | C | B | B |
| `promocoes_mes.criar` — Criar promoção | B | R | B | B | B |
| `promocoes_mes.editar` — Editar promoção e anexos | B | R | B | B | B |
| `promocoes_mes.excluir` — Excluir promoção | B | R | B | B | B |
| `promocoes_mes.vigentes_visualizar` — Consultar vigentes, abrir promoção, navegar/zoom/baixar anexos privados autorizados | C | C | C | B | C |
| `promocoes_mes.visualizar` — Consultar promoções e arquivos | B | C | B | B | B |
| `recebimento.agenda_sincronizar` — Reprocessar agenda de OS | B | R | R | B | B |
| `recebimento.cancelar` — Cancelar recebimento na listagem | B | R | R | B | B |
| `recebimento.categorias_editar` — Configurar classificação por categoria | B | R | R | B | B |
| `recebimento.conferir` — Conferir volumes normais | B | R | R | B | B |
| `recebimento.criar` — Criar recebimento | B | R | R | B | B |
| `recebimento.divergencias_gerenciar` — Registrar e resolver divergência pendente | B | R | R | B | B |
| `recebimento.finalizar` — Finalizar recebimento | B | R | R | B | B |
| `recebimento.metricas_visualizar` — Consultar métricas/categorias | B | R | R | B | B |
| `recebimento.nfe_importar` — Importar XML ou consultar chave DF-e | B | R | R | B | B |
| `recebimento.notas_visualizar` — Consultar notas e itens | B | R | R | B | B |
| `recebimento.sku_editar` — Corrigir local e referências SKU | B | R | R | B | B |
| `recebimento.sku_visualizar` — Pesquisar produtos e localização | B | R | R | B | B |
| `recebimento.tempo_revisar` — Revisar pausas e informar duração excepcional | B | R | R | B | B |
| `recebimento.timer_operar` — Pausar e retomar timer | B | R | R | B | B |
| `recebimento.visualizar` — Consultar recebimentos e progresso | B | R | R | B | B |
| `superadmin_usuarios.visualizar` — Consultar usuários e seus vínculos | B | R | B | B | R |
| `usuarios.criar` — Adicionar usuário e convite | B | R | B | B | R |
| `usuarios.perfil_atribuir` — Atribuir ou remover perfil | B | R | B | B | R |
| `usuarios.status_alterar` — Bloquear ou desbloquear usuário | B | R | B | B | R |
| `usuarios.unidades_atribuir` — Definir unidades de usuário | B | R | B | B | R |

## Pendências delimitadas

Negociações: confirmar os recortes efetivos de RPC/estado/autor antes da carga. Configuração de Datas, pré-agendamento e comandos específicos de atendimento automático: células P conservadoras até confirmar o direito operacional por ação. Não alterado motor nem regras. D-004/D-013/D-007/whitelist/custos/dependências permanecem. Esta matriz não é seed, migration ou autorização de ativação.
