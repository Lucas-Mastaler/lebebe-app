# Decisões operacionais aprovadas e pendências técnicas

09/12/2026. [D-026](DECISOES.md) registra a decisão expressa do usuário. D-004/D-007/D-013 e as concessões iniciais enumeradas estão resolvidas; implementação e homologação continuam necessárias. Nenhuma matriz, grant ou ativação em usuários reais foi aplicada por esta revisão. Contrato completo em CONTRATOS-PERMISSOES.md; células e fontes em `compatibilidade-operacional-revisada.json`.

| Tema | Contrato aprovado em D-026 | Aceite ainda necessário |
|---|---|---|
| Horário e continuidade | Bloquear novos inícios após o limite; permitir concluir operação efetivamente iniciada, ainda válida e no seu escopo. Página aberta não conta como início. | Evidência confiável do início; fim/revogação invalida continuidade; nenhum bypass de sessão, ativo ou restrições operacionais. |
| Exceção individual | Amplia a janela do perfil durante a vigência, com início/fim, horário permitido, autorizador, auditoria e expiração automática. | Exceção futura/expirada não amplia acesso; não substituir o perfil nem ativar linhas legadas indiscriminadamente. |
| Avanço de Pedidos | Vendedores autorizados criam e fecham RASCUNHO → VENDA FECHADA; após Venda fechada, somente Gestão/Pós-venda/Superadmin avançam. | Gate por etapa no servidor; consultora/supervisora preservam fechamento inicial, sem acesso a etapas posteriores. Unidade, estado, versão e permissões permanecem. |
| Laboratórios | Somente DEV/Preview controlados, indisponíveis em Production. | Cobrir todas as entradas; manter bibliotecas/componentes usados em funcionalidades operacionais reais. |
| Desativação e reativação | Desativar usuários/perfis/módulos sem apagar vínculos, histórico ou auditoria; desativado não concede acesso. Reativação administrativa validada. | Regredir último superadmin válido e exceções de exclusão definitiva por procedimento próprio; não contornar trigger para limpar fixtures. |
| Concessões iniciais editáveis | Observações de contatos finalizados: Gestão + Supervisora. Configurar/importar Datas e bloquear permanente/24h/parar atendimento automático: Gestão + Pós-venda. | Dados editáveis pelo administrador; não hardcode dessas listas no runtime. Preservar dependências, limites da ação e regras existentes. |

As seis chaves são `chamados_finalizados.observacoes_editar`, `configuracoes_procurar_datas.editar`, `configuracoes_procurar_datas.importar`, `pos_venda_atendimento_automatico.bloqueio_cliente`, `pos_venda_atendimento_automatico.bloqueio_temporario` e `pos_venda_atendimento_automatico.parar`. A chave de bloqueio permanente já agrupa bloquear/desbloquear no catálogo; esta revisão preserva suas entradas, sem criar nova operação ou habilitar POC/respostas Mère.

Whitelist Matic, sigilo de custos internos, unidade, autoria, prazo e estado permanecem. Consultora/supervisora não recebem custo interno no JSON; preços comerciais, descontos, frete cobrado e total continuam. Perfil, checkbox ou role não substituem a whitelist. Ativação real permanece para revisão posterior.

As **16 células P restantes**, nas quatro chaves `atendimento_presencial.negociacoes_corrigir`, `atendimento_presencial.negociacoes_operar`, `procurar_datas.pesquisar` e `procurar_datas.pre_agendar`, são pendências técnicas de homologação dos recortes/estado/autor e do fluxo. Não pedem voto humano, não significam deny e não autorizam concessão por ausência. Conservar o legado no recorte ainda não homologado; não alterar motor, OSRM/Haversine/ranking/frete para fechar essas pendências.

A triagem histórica de dependências não é decisão operacional pendente: o pacote seletivo aprovado foi publicado separadamente, conforme STATUS.md e RELEASES-CONTROLADAS.md. A aprovação D-026 também não substitui os gates técnicos de compatibilidade, ensaio, recuperação e publicação da estrutura de permissões.
