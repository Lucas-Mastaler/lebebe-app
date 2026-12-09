# Escopo — Auditoria geral e evolução de permissões

**Estado:** RASCUNHO

Auditoria e planejamento autorizados em 08/12/2026. Complexidade grande; risco crítico por autorização, custos e fluxos operacionais. Esta etapa entrega diagnóstico verificável e plano para revisão. Implementação futura depende de aprovação explícita.

## Objetivos

- A: mapear usuários, perfis, módulos, exceções, horários, interfaces e backend; inventariar todas as páginas e capacidades reais; propor matriz granular, arquitetura compatível, migração e interface administrativa no Design System.
- B: identificar desperdícios confirmados e hipóteses de desempenho, com fontes, efeitos colaterais e protocolo de medição.
- C: revisar defensivamente erros, concorrência, consistência, integrações, testes e proteção de informações; sem testes ofensivos.
- Comparar DEV/PROD por metadados MCP, quando disponíveis, e definir preparação segura do DEV.
- Executar verificações locais seguras, documentar resultados e limitações, estabelecer fases, gates, reversão e dependências com outros projetos.

## Limites e invariantes

Somente documentos deste projeto e registro necessário no índice do Harness podem persistir. Sem código funcional, migration, configuração, dados, usuários, infraestrutura, integrações, atualização de dependências/lockfiles, commit, push ou deploy. Temporários próprios devem ser removidos. Preservar diffs preexistentes. Consultas remotas em transação READ ONLY, sem dados pessoais ou comerciais desnecessários.

Preservar regras de Recebimento (NF es, volumes/OS, divergências, timer/pausas, finalização/cancelamento, SKU, Sheets/Calendar), SGI como origem primária comercial, sigilo de custos de consultora/supervisora, superadmin e exceções operacionais. `/procurar-datas`: Frente 0/Controle nesta auditoria; sem avanço do motor/Frente 2, OSRM/Haversine/ranking/frete.

## Entregáveis e aceite da etapa

- Inventário individual de páginas e funcionalidades com referências reais, dependências, consultas e cobertura explícita.
- Matriz de permissões por capacidade e arquitetura/interface propostas, sem concessão aplicada.
- Registro único de achados P0–P3, distinguindo confirmação, oportunidade, hipótese e decisão.
- Diagnóstico dos ambientes, migrations, políticas e integrações com limitações explícitas.
- Resultados reproduzíveis de verificações e plano multifásico com arquivos, testes, critérios e reversão.
- STATUS em PLANEJAMENTO, diagnóstico aguardando revisão/aprovação; lacunas não podem ser declaradas concluídas.

## Fontes de estado

Continuação do projeto já existente no índice; não criar segundo slug. Base local `ae2823ba150d719eb8f2bb056758d0c29c32b5f2`, branch `codex/procurar-datas-encomendas-ferias`, incluindo diffs locais de 08/12/2026. A base local não prova paridade com produção. Evidências de banco são capturas datadas; revalidar drift somente antes de implementar.
