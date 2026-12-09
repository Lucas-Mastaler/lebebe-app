# Status — Permissões, confiabilidade e desempenho

Projeto: auditoria-geral-permissoes
Estado: EM_EXECUCAO — D-021/D-022/D-023, regressão e releases separados
Atualizado: 09/12/2026
PR: https://github.com/Lucas-Mastaler/lebebe-app/pull/4 — Draft
Branch/worktree: codex/auditoria-geral-permissoes — C:/Users/lebeb/.codex/worktrees/lebebe-auditoria-documentacao

## Estado técnico

- Interface homologada pessoalmente pelo usuário; EditorCapacidades e ui/* preservados. Legado é o padrão operacional; nenhuma carga de matriz ou ativação funcional em usuários reais.
- Lotes4D–4G integrados nos recortes confirmados ao mesmo resolvedor: **75 capacidades**, entrada explícita, unidade/autoria/versão/status/sigilo/whitelist preservados. Células P e D-004/D-007/D-013 continuam legadas. RLS direto de módulos legados não foi promovido automaticamente.
- CON-002/003/008/010/012 e PRIV-001 implementados no candidato. CON-001/004/011 têm recortes transacionais com limites explícitos. CON-005/006/DES-002 permanecem pendentes de contrato global, recuperação e homologação Matic representativa.
- DES-001/003/004/005/007 implementados com paridade/contagens locais; IA antes do Histórico e badge de avulso antigo foram corrigidos após nova bateria. Nenhum ganho de TTFB/percentual PROD alegado.
- Promoções passou repositório/Storage DEV real, compensação/reconciliação e HTTP Next autenticado completo: projeção das quatro capacidades, criação201, consulta/edição/troca de PDF200, exclusão200 e leitura final404; bytes privados conferidos. Auth/cookies reais somente em RAM. Fixture tinha gerador privado de três UUIDs no checkout exclusivo; não é UI/PROD. MCP confirmou zero objetos/linhas, Auth/perfil/usuário/grants/reservas removidos e escopo expirado. Contratos positivos4A/4C usam provedores simulados; isso não é homologação operacional.
- Proposta local das75 capacidades e ensaiador puro de ativação/comparação/canário/reversão preparados sem conexão runtime ou escrita de concessões.

Relatório e limites: [CONTINUIDADE-D021.md](CONTINUIDADE-D021.md). Histórico anterior: [CONTINUIDADE-D020.md](CONTINUIDADE-D020.md).

## DEV e limpeza

Destino exclusivo de escrita nesta continuidade: lwsahhiivxewvwlctppx. Cinco aditivos aplicados via MCP e pós-checados: OS CAS20261209210532, controle transacional20261209211907, criação atômica20261209212121, conferência canônica ausente20261209212815 e perfil legado transacional20261209220536. Sem reset/replay/repair ou promoção SGI por filial.

CON-001 passou integração SQL real como serviço em transação descartável: GET/PUT dos dois recursos, revisão obsoleta, auditoria/cliente antigo e rollback integral. Um ensaio MCP adicional teve PIDs distintos e CAS serial correto (uma escrita/uma auditoria, equivalentesSQL200/409), mas nenhum overlap pelos timestamps: lock concorrente não demonstrado. Limpeza dirigida de atores/perfil/concessão/auditoria: todos zero. Não é sessão Auth de administrador ou resultado HTTP.

26 modos globais legados/constraint contra aplicação intacta, zero reservas/grants funcionais/identidades Auth desta rodada. Hash SGI bd49b7f44208a1081b71109702e276ba preservado com a fórmula deste relatório. Resta a quarentena herdada D-020: uma linha sintética sem Auth/perfil/grants/reserva, protegida pelo trigger de último superadmin; não contornado, nenhuma conta real/técnica promovida para limpar.

DEV é parcial. O caminho de duração manual consolidado em timer_segundos_totais diverge de uma constraint de início/fim; não remover/relaxar a regra para forçar homologação. Finalização/outbox e compatibilidade dos demais consumidores exigem recortes próprios.

## Validação em fechamento

- Revisão adicional isolou regressões introduzidas nos recortes de desempenho: detalhe lento descartado pelo reinício do polling, lista válida retida por falha do detalhe e sinal de sincronização perdido ao reabrir seção. Corrigidas em0e9465a30/7c955e04e/bd59aeab7. Browser real/HTTP fixture passou resposta lenta, edição, detalhe500 com lista válida, recuperação e callback de sincronização;48 testes dirigidos aprovados. Nova bateria geral/build/lint em fechamento; não substituir os checks finais antigos por resultados ainda pendentes.
- Mainad7ea5442 reconciliada emc6238458f: conflito restrito ao ModalObservacoes resolvido preservando a exclusão confirmada de A e os gates4F; única adição de árvore foi o teste histórico de B,11 casos aprovados. Nenhuma alteração funcional publicada por essa reconciliação.
- Lint integrado: **zero erros/59 avisos**,14 testes Node de isolamento/catálogo aprovados. Suites dirigidas SQL/HTTP/browser passaram nos recortes relatados.
- Geral intermediária:5.100 aprovados/uma falha/oito não executados; falha era import de SDK Google no teste de negação. Mock de provider e assertions de não execução corrigidos;27 guards dirigidos passaram. A rodada final com Next16.5.1 passou:5.103 aprovações/zero falhas/oito não executados, build completo com TypeScript e lint zero erros/59 avisos. Evidência verificacoes-continuidade-d021.json.
- Componentes reais desktop/mobile com transporte fixture: Pedidos/Novo/Clientes/Fluxo, Recebimento, Comercial, catálogo/admin legado e conflitos409. Zero pageerrors nos cenários; aviso Radix preexistente identificado.

## Candidatos de publicação D-022/D-023

A e B publicados por PRs5/6 separadas, sem migration PROD. Main atualad7ea5442; deploymentREADY dpl_A61C7KRPYj23b9m2tYq5rSNUpDKF. A passou pós-check autenticado/HTTP/logs; B tem403 anônimo e logs sem erros, mas consulta autenticada aguarda login manual do usuário. Nenhuma outra publicação até validar. Supabase PROD saudável e contratos legados/ausência de duplicidade conferidos por leitura. Browser confirmou sessão normal e navegação existente; bootstrap técnico não foi usado em PROD. Monitoramento MCP disponível.

- A1:21 arquivos extraídos sobre main, commit e3c8481d718cdb372bd70f92851883e53f413663 em codex/release-a-d022.4.575 testes/zero falhas/oito skip, lint zero erros/60 avisos, TypeScript/build aprovados com Next16.1.4; ainda sujeito ao gate de dependências.
- Ensaio A0 conjunto: Next/eslint16.5.1, sharp0.35.6/cross-spawn7.1.2. Audit zero críticos/17 altos-moderados, TypeScript/geral4.575/build aprovados, lint com137 diagnósticos adicionais/64 avisos. Não liberado; logs preservados, sem desligar regras.
- A runtime: codex/release-a-runtime, base A1, apenas Next16.5.1 e lock seletivo; preserva configuração/plugin/parser de lint. Comparação efetiva confirmou113 regras TS/TSX e90 JS idênticas, sem redução de severidade. TypeScript e lint zero erros/60 avisos aprovados; geral4.575/zero falhas/oito skips e build aprovados; publicado em A. D-023 registra explicitamente a migração de linter adiada e seus137 apontamentos.
- B: codex/release-b-historico em checkout exclusivo; extração DES-003 sem CON-008/4F, com paridade e medição de volume/serialização próprias. Publicado após os pós-checks de A, como PR6; validação autenticada de B pendente de login manual.
- C: manifesto mínimo preparado por leitura; FKs RESTRICT introduzem diferença de lifecycle não demonstrada compatível, então C não liberado. Fundação na PR não é allowlist automática de DDL PROD.

Próximos recortes independentes, **somente locais, sem push/deploy**: B2 DES-005 ed87d9ad4 (quatro arquivos;4.601/0/8, lint0/60, TS/build aprovados,12 paridades); B3 DES-004 d5046f0b2 (um componente;4.586/0/8, lint0/60, TS/build e browser aprovados); B4 DES-007 8705f4f99 (quatro arquivos, regressão final após isolamento de falha); B5 DES-001 (três arquivos,4.603/0/8 e20→0 GETs de detalhe no mount, checks finais em curso). Gates de produção continuam independentes e bloqueados pelo pós-check autenticado de B. Artefatos .next usados no QA DEV nunca serão promovidos prebuilt para PROD.

Procedimentos, fontes, gates e rollback: [RELEASES-CONTROLADAS.md](RELEASES-CONTROLADAS.md). Bloqueio de deployment automático de codex/auditoria-geral-permissoes continua ativo; PR #4 permanece acompanhamento Draft.

## Próximos passos

1. Organizar as evidências e os commits finais na PR #4 Draft; geral/build/TypeScript e lint do código eb5dcdf8e já aprovados.
2. Após o usuário concluir login normal e devolver o navegador, validar consulta somente leitura de Inteligência Comercial no pacote B, Auth/permissões e logs. Não usar bootstrap em PROD. Nenhuma nova publicação enquanto esse pós-check estiver pendente.
3. C permanece sem publicação por compatibilidade de lifecycle FKRESTRICT, ensaio/recuperação e gates próprios. Demais recortes de desempenho exigem extração e QA independentes sobre a base então vigente.
4. Continuar recortes independentes viáveis; decisões D-004/D-007/D-013, ativação/matriz real, Matic representativo/concorrência real, finalização/efeitos externos e restante CON-001 seguem pendentes. Regressão relevante exige parar releases e usar rollback do app, nunca restore indiscriminado do banco.
