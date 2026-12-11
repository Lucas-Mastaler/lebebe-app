# Escopo — Auditoria geral e evolução de permissões

**Estado:** APROVADO — meta delimitada D-030, preservando D-022/D-026; publicação por gates e ativação dos funcionários reservada

## Limite vigente da rodada D-030 — R-01 a R-05

O pedido expresso ampliou a preparação autônoma exclusivamenteDEV: identidade Auth Matic própria, cadastro/perfil/módulo, whitelist temporária isolada com expiração/limpeza, sessões normais e fixtures. Autorizou a migration definitiva somenteDEV após MCP/ensaios e a conclusão dos recortes R-01 a R-05. Não usar funcionário, promover conta técnica, copiar credenciaisPROD, alterar whitelistPROD ou introduzir bypass.

Publicação controlada continua por pacote que cumpra integralmente gates; zero ativação real dos92direitos sem revisão do responsável. Não publicar PR4 inteira ou recortes dependentes de aceite humano ausente. Integrações apenas em mocks/sandboxes/recursos exclusivos; incerto exige reconciliação antes de repetir. Não criar projeto novo, abrir nova auditoria ou modificar decisões D-026.

A rodada pode encerrar quando restarem dependências efetivas de infraestrutura/homologação/autorizações externas a esta meta. Estado final e limites estão no [STATUS](STATUS.md); a autorização integral foi registrada em [D-030](DECISOES.md). A fronteira D-029 abaixo é histórica.

## Limite histórico — D-029

A maximização aberta de D-022 fica limitada nesta rodada aos recortes já em implementação: controles manuais de timer/pausas; proteção das gravações concorrentes do Recebimento; integração HTTP/banco de horários e continuidade. Concluir o viável, integrar, executar testes dirigidos e regressão geral final da versão consolidada, atualizar Harness/commits/PR #4 e consolidar os nove pacotes publicados. Pendências devem indicar exatamente o que falta e o que depende do responsável.

Não iniciar novas auditorias ou melhorias. Corrigir somente achados que impeçam o funcionamento/aceite do recorte atual; demais achados viram tarefas posteriores. Bloqueios por identidade legítima, integração indisponível ou homologação humana devem ser registrados sem investigação indefinida. Encerrar a rodada não exige encerrar todo o projeto. Publicação crítica depende dos gates existentes; permissões reais permanecem sem ativação. Decisão integral: [D-029](DECISOES.md).

## Contrato operacional vigente D-026

O usuário resolveu horários/continuidade, ampliação individual com vigência e auditoria, avanço de Pedidos conforme a interface, laboratórios somente DEV/Preview, desativação/reativação com histórico e concessões iniciais editáveis. Contrato completo e critérios de aceite em [D-026](DECISOES.md). As referências históricas a D-004/D-007/D-013 pendentes abaixo ficam superadas por essa decisão; implementação/testes não são declarados concluídos pela aprovação.

Permitir conclusão somente de operação efetivamente iniciada; página aberta não basta. A ampliação individual tem início/fim de vigência, horário, autorizador, auditoria e expiração automática, sem substituir permanentemente o perfil. Após Venda fechada, avanço de Pedidos para Gestão/Pós-venda/Superadmin, preservando criação/fechamento inicial pelos vendedores autorizados. Usuário/perfil/módulo desativado não concede acesso; reativação autorizada e proteção do último superadmin preservadas. Exclusões definitivas excepcionais exigem procedimento próprio.

As concessões iniciais aprovadas em D-026 são dados de configuração, alteráveis pelo administrador, sem hardcode dessas listas no runtime. Custos, whitelist Matic e demais restrições continuam válidos. Nenhuma carga/ativação em funcionários reais; essa revisão permanece posterior. Multiagentes com reservas e integração coordenadas; sem novas aprovações para decisões exclusivamente técnicas dentro do escopo.

## Autorização vigente D-022

O pedido de meta amplia a execução para o máximo viável e autoriza releases independentes A (confiabilidade), B (desempenho) e C (estrutura de permissões), somente após todos os critérios de segurança, compatibilidade, testes, rollback e monitoramento. Não publicar a PR #4 integralmente. Banco PROD somente com aditivos necessários, destino MCP confirmado, ensaio e recuperação demonstrados. Nenhuma carga/ativação de permissões em usuários reais; decisões P, horários, status, laboratórios, whitelist, sigilo e versões de dependências continuam preservados. Crons, webhooks e integrações existentes permanecem operacionais. A PR #4 segue Draft de acompanhamento e a branch mantém o bloqueio de deploy automático.

D-022 prevalece sobre as proibições históricas de publicação abaixo apenas para pacotes que satisfaçam seus critérios. Não equivale a liberar migrations exclusivas DEV, fixtures, reservas ou configurações temporárias. Estado dos candidatos e gates: [RELEASES-CONTROLADAS.md](RELEASES-CONTROLADAS.md).

## Continuidade autorizada D-020

Interface visual e funcional homologada pessoalmente pelo usuário. Preservar integralmente o layout e o salvamento direto aprovados em D-018/D-019. Autorizadas integração progressiva por lotes F4, correções técnicas fundamentadas F5, desempenho medido F6, regressões F7 e preparação do candidato F8. F3 deve fechar lacunas autenticadas com identidades/perfis sintéticos. Migrations somente DEV, aditivas, ensaiadas e sem conflito; aplicação/comparação somente em alvo sintético ou descartável expressamente reservado, mantendo bloqueio padrão e todos os perfis/usuários operacionais legados. Não parar ao concluir uma fase; avançar nas atividades independentes viáveis. Commit/push na PR #4 Draft após conferir bloqueio de deployment. Sem merge/deploy/PROD ou atualização indiscriminada de dependências. D-004/D-013/D-007, whitelist e sigilo continuam pendentes. Os limites de execução históricos abaixo são substituídos apenas nesse recorte.

## Reformulação autorizada D-018

Matriz compacta com as 92 chaves existentes, agrupamento pela navegação real, controles de acesso/CRUD/outras ações, detalhes expansíveis e estados parciais. Perfil, busca local, módulo e contadores no topo; seleção coletiva apenas visível; edição imediata com dependências automáticas/alternativas válidas e escolhas inline quando ambíguas. Uma barra inferior com descarte e salvamento direto, sem confirmações intermediárias. Preservar backend, segurança, versão/auditoria/conflitos e isolamento da demonstração. Entregar URL, capturas desktop/mobile/expansão, testes e commits na PR #4 Draft. Sem piloto, merge, deployment, PROD ou permissões reais. D-018 prevalece sobre propostas anteriores de revisão/modal/aplicação ao rascunho.

Auditoria e planejamento autorizados em 08/12/2026. Complexidade grande; risco crítico por autorização, custos e fluxos operacionais. A preparação foi aprovada. Em 09/12/2026, D-016 autoriza implementar Fase 1 e partes independentes da Fase 2, com testes e migrations aditivas DEV sob os critérios do pedido. O novo sistema de permissões continua sem autorização de ativação.

## Objetivos

- A: mapear usuários, perfis, módulos, exceções, horários, interfaces e backend; inventariar todas as páginas e capacidades reais; propor matriz granular, arquitetura compatível, migração e interface administrativa no Design System.
- B: identificar desperdícios confirmados e hipóteses de desempenho, com fontes, efeitos colaterais e protocolo de medição.
- C: revisar defensivamente erros, concorrência, consistência, integrações, testes e proteção de informações; sem testes ofensivos.
- Comparar DEV/PROD por metadados MCP, quando disponíveis, e definir preparação segura do DEV.
- Executar verificações locais seguras, documentar resultados e limitações, estabelecer fases, gates, reversão e dependências com outros projetos.

## Limites e invariantes

Recorte vigente D-016: catálogo oficial, resolvedor/adapters isolados, schema aditivo, auditoria atômica e versões, geração de prévia de compatibilidade, DTO/contexto/provider isolados e modos legado/comparação/aplicação com aplicação desativada. DEV somente com aditivos ensaiados, alvo confirmado, recuperação e sem conflito. Preservar guards de ambiente, estruturas e concessões antigas. Sem alteração PROD, deploy, merge, reset, atualização de dependências/lock, mudança comercial ou ativação de novas permissões. Nova interface administrativa e integração operacional das telas dependem da próxima aprovação. D-001/D-012/D-014 são limites históricos substituídos somente nesse recorte.

Preservar regras de Recebimento (NF es, volumes/OS, divergências, timer/pausas, finalização/cancelamento, SKU, Sheets/Calendar), SGI como origem primária comercial, sigilo de custos de consultora/supervisora, superadmin e exceções operacionais. `/procurar-datas`: Frente 0/Controle nesta auditoria; sem avanço do motor/Frente 2, OSRM/Haversine/ranking/frete.

## Entregáveis e aceite da etapa

- Inventário individual de páginas e funcionalidades com referências reais, dependências, consultas e cobertura explícita.
- Matriz de permissões por capacidade e arquitetura/interface propostas, sem concessão aplicada.
- Registro único de achados P0–P3, distinguindo confirmação, oportunidade, hipótese e decisão.
- Diagnóstico dos ambientes, migrations, políticas e integrações com limitações explícitas.
- Resultados reproduzíveis de verificações e plano multifásico com arquivos, testes, critérios e reversão.
- Fundação F1 e partes independentes F2, com catálogo, resolvedor/adapters isolados, migrations aditivas, auditoria/versionamento e proposta de compatibilidade; STATUS registra verificações reais e gates pendentes, sem declarar homologação funcional.

## Fontes de estado

Continuação do projeto já existente no índice; não criar segundo slug. Base local `ae2823ba150d719eb8f2bb056758d0c29c32b5f2`, branch `codex/procurar-datas-encomendas-ferias`, incluindo diffs locais de 08/12/2026. A base local não prova paridade com produção. Evidências de banco são capturas datadas; revalidar drift somente antes de implementar.

## Base vigente da preparação

Main/PROD 9ea091ef7 e worktree exclusiva da PR #4; o estado ae2823ba acima é a fonte histórica da auditoria. PREPARACAO-BASE e snapshots de09/12 registram o delta sem reinvestigar arquivos intactos.

## Recorte autorizado D-017 — interface antes da migração

Validar build/fundação, corrigir contratos técnicos localizados, implementar editor administrativo isolado, preparar demonstração sintética local, revisar matriz operacional das 92 chaves e explicar decisões pendentes. Validar componentes/contratos/SQL, suíte, typecheck, lint, build e desktop/mobile quando possível. Sem conceder direitos funcionais a perfis reais, sem ativar aplicação, sem migrations PROD, merge/deploy ou mudança de dependências/DS global. Fonte: pedido atual anexado em 09/12/2026; detalhamento em D-017 e INTERFACE-IMPLEMENTADA.md.
