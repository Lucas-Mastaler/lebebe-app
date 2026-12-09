# Decisões — Evolução de permissões, desempenho e confiabilidade

## D-001 — Somente investigação, documentação e checks seguros

Data: 08/12/2026. **APROVADA pelo pedido atual.**

Sem código funcional, permissões, dados, migrations, configuração, integrações, infraestrutura, atualização de dependência/lockfile, commit, push ou deploy. Consultas remotas somente de leitura; persistência somente nos documentos deste projeto e sua entrada necessária no índice. Preservar diffs anteriores e remover temporários próprios.

## D-002 — Continuar o projeto equivalente

**APLICADA conforme Harness.** Já existiam este slug, quatro esqueletos, duas capturas PROD e linha no índice. Continuar aqui evita duplicidade. Capturas novas datadas prevalecem sobre os auxiliares anteriores. Nenhum projeto paralelo foi criado.

## D-003 — Catálogo, granularidade e compatibilidade

**PROPOSTA aguardando aprovação.** Revisar 130 capacidades/fluxos e 92 chaves. São 85 linhas de operações independentes, correspondentes a 70 chaves independentes reutilizadas entre telas; filtros/paginação/zoom/cópia herdam consulta. Algumas capacidades têm entradas alternativas por páginas em OR, não exigência de acesso a todas elas.

Recomendação: manter um perfil por usuário, overrides explícitos e módulo antigo como gate. No modo aplicado, exigir capacidade adicional; ausência nega. Validar dependências e oferecer modo legado/comparação por módulo. A carga preserva capacidades atualmente efetivas, sem liberar indiscriminadamente novas ações. Aprovar a matriz não aplica concessão nem autoriza migration.

## D-004 — Exceções operacionais e janela de API

**PENDENTE; comportamento atual preservado.** Matic usa whitelist JS/SQL e módulo na página; APIs antigas não consultam ativo/módulo. Superadmin fora da whitelist não passa. Recomenda-se acrescentar os guards sem remover whitelist na primeira onda.

Definir se a janela bloqueia somente início ou também continuidade/finalização. Não interromper operação legítima por uniformização. Janelas individuais permanecem sem efeito até decidir se complementam, restringem ou substituem o perfil. Manter delegação de Usuários, escopos de unidade/autoria e consultora com prazo de três dias; gestao não ganha edição na Prancheta.

## D-005 — Preparação DEV

**PENDENTE de autorização própria para preparação.** DEV não respondeu SQL; prontidão não demonstrada. Cumprir AMBIENTES após disponibilidade e coordenação com SGI, sem reset, replay de baseline, cópia de PROD ou integração comercial em testes. Catálogo/testes puros podem começar depois de aprovados, em paralelo à preparação; integração remota espera o gate DEV.

## D-006 — Ordem e recortes de confiabilidade

**PROPOSTA.** AUT-004/005, CON-002/007/009 e mocks/tipagens são candidatos a entregas pequenas. CON-001/003 a CON-006/011/012 são pacotes de persistência, transação e recuperação. Otimização da criação/finalização vem depois de estabilizar consistência. Não mudar regra para ajustar teste. Nenhum P0 foi demonstrado; prioridade P1 não autoriza correção automática sob D-001.

## D-007 — Exposição de laboratórios

**PENDENTE, sem alteração atual.** /design-system e teste de essenciais têm role administrativa; /preview-pv-batido é demonstração sem gate próprio. Definir se previews/laboratórios entram no futuro release. Não criar direito por demonstração nem declarar vazamento comercial por uma demo sem persistência.

## D-008 — Dependências

**PROPOSTA de triagem separada.** npm audit retornou 23 entradas, duas críticas. Avaliar alcançabilidade e compatibilidade antes de escolher upgrade. Sem audit fix, install ou lockfile agora. Aprovação exige pacote específico e regressão.

## D-009 — Base de release e atividades concorrentes

**PENDENTE de definição do candidato.** Reconciliar Promoções (view no PROD em 02/12), Recebimento OS/agenda e contratos SGI/Prancheta antes de assumir o checkout como produção. Preservar diffs/worktrees e revalidar somente arquivos/contratos que mudaram. Este projeto não promove SGI Fase4B, poltronas ou nova POC Mère implicitamente.

## D-010 — Informação sensível

**PROPOSTA, preservando restrições obrigatórias.** Custo interno continua omitido para consultora/supervisora_loja e em erro/sem perfil; preço de venda, frete cobrado e total comercial permanecem. Visualização de conversas e análises IA é separada de execução IA pelo conteúdo/efeito/custo. Enumerar DTO de sessão pós-venda e revisar retenção de cache local sem extrair dados reais. Direito financeiro não sobrepõe a restrição fixa por perfil sem decisão específica.

## D-011 — Modelo SQL aditivo

**PROPOSTA, nomes novos ainda inexistentes.** Manter app_modulos/perfis/associações/janelas/unidades e adicionar app_permissoes/associações funcionais, versão e auditoria transacional. Não transformar app_modulos em lista de botões nem introduzir multiperfil. Schema/grants/RLS/RPC precisam de validação no DEV antes de aplicação. Direitos não ficam em user_metadata ou em concessão enviada pelo cliente.

## D-012 — Aprovação do diagnóstico não autoriza publicação

**LIMITE APROVADO pelo pedido atual.** STATUS permanece PLANEJAMENTO, diagnóstico aguardando revisão/aprovação. A próxima autorização deve definir o recorte de implementação. Commit, push, migration remota, integração com efeitos reais e deploy dependem de autorização apropriada; nenhum é inferido deste estudo.

## D-013 — Avanço de status em Pedidos: UX e autorização atual diferem

**PENDENTE.** status-fluxo.ts:84 documenta restrição intencional somente de UX: após RASCUNHO, o botão aparece para gestao/pos_venda/superadmin, mas a API admite os outros perfis que passam módulo/escopo/estado/versão. Em RASCUNHO o avanço é mostrado a todos que já acessam.

Definir se a nova capacidade pós-venda reproduz o acesso de backend ou formaliza a lista operacional da UI. Essa decisão altera a carga de compatibilidade e precisa de aprovação explícita; não converter comentário de UX em proibição já existente.
