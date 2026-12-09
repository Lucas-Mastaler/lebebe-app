# Escopo — Auditoria geral e evolução de permissões

**Estado:** APROVADO — direção arquitetural e recorte de preparação/estabilização (D-014); implementação estrutural de permissões aguarda autorização

Auditoria e planejamento autorizados em 08/12/2026. Complexidade grande; risco crítico por autorização, custos e fluxos operacionais. Diagnóstico revisado. A etapa corrente prepara DEV/base e corrige falhas técnicas locais, conforme D-014; preserva os entregáveis anteriores. O novo sistema de permissões continua sem autorização de ativação.

## Objetivos

- A: mapear usuários, perfis, módulos, exceções, horários, interfaces e backend; inventariar todas as páginas e capacidades reais; propor matriz granular, arquitetura compatível, migração e interface administrativa no Design System.
- B: identificar desperdícios confirmados e hipóteses de desempenho, com fontes, efeitos colaterais e protocolo de medição.
- C: revisar defensivamente erros, concorrência, consistência, integrações, testes e proteção de informações; sem testes ofensivos.
- Comparar DEV/PROD por metadados MCP, quando disponíveis, e definir preparação segura do DEV.
- Executar verificações locais seguras, documentar resultados e limitações, estabelecer fases, gates, reversão e dependências com outros projetos.

## Limites e invariantes

Recorte vigente D-014: configuração DEV isolada e ignorada, proteção de ambiente/transporte, inspeção de metadados, reconciliação, ensaios e migration DEV comprovada/aditiva, correções técnicas localizadas, testes puros/contratos, commits e PR Draft. Sem alteração PROD, deploy, merge, reset, atualização de dependências/lock, mudança comercial ou ativação de novas permissões. A implementação estrutural futura exige revisão do catálogo/contratos e autorização própria. Consultas remotas de diagnóstico em READ ONLY, sem dados pessoais/comerciais desnecessários. D-001/D-012 são limites históricos substituídos somente nesse recorte.

Preservar regras de Recebimento (NF es, volumes/OS, divergências, timer/pausas, finalização/cancelamento, SKU, Sheets/Calendar), SGI como origem primária comercial, sigilo de custos de consultora/supervisora, superadmin e exceções operacionais. `/procurar-datas`: Frente 0/Controle nesta auditoria; sem avanço do motor/Frente 2, OSRM/Haversine/ranking/frete.

## Entregáveis e aceite da etapa

- Inventário individual de páginas e funcionalidades com referências reais, dependências, consultas e cobertura explícita.
- Matriz de permissões por capacidade e arquitetura/interface propostas, sem concessão aplicada.
- Registro único de achados P0–P3, distinguindo confirmação, oportunidade, hipótese e decisão.
- Diagnóstico dos ambientes, migrations, políticas e integrações com limitações explícitas.
- Resultados reproduzíveis de verificações e plano multifásico com arquivos, testes, critérios e reversão.
- STATUS com recorte técnico entregue, revisão de contratos/autorização estrutural pendente; lacunas não podem ser declaradas concluídas.

## Fontes de estado

Continuação do projeto já existente no índice; não criar segundo slug. Base local `ae2823ba150d719eb8f2bb056758d0c29c32b5f2`, branch `codex/procurar-datas-encomendas-ferias`, incluindo diffs locais de 08/12/2026. A base local não prova paridade com produção. Evidências de banco são capturas datadas; revalidar drift somente antes de implementar.

## Base vigente da preparação

Main/PROD 9ea091ef7 e worktree exclusiva da PR #4; o estado ae2823ba acima é a fonte histórica da auditoria. PREPARACAO-BASE e snapshots de09/12 registram o delta sem reinvestigar arquivos intactos.
