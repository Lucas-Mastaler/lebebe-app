# Status — Permissões, confiabilidade e desempenho

Projeto: auditoria-geral-permissoes
Estado: EM_EXECUCAO — D-021 a D-024, complementos e releases separados
Atualizado: 09/12/2026
PR: https://github.com/Lucas-Mastaler/lebebe-app/pull/4 — Draft
Branch/worktree: codex/auditoria-geral-permissoes — C:/Users/lebeb/.codex/worktrees/lebebe-auditoria-documentacao

## Estado técnico

- Interface homologada pessoalmente pelo usuário; EditorCapacidades e ui/* preservados. Legado é o padrão operacional; nenhuma carga de matriz ou ativação funcional em usuários reais.
- Lotes4A–4G e complementos confirmados integrados ao mesmo resolvedor: **83 capacidades**. Os oito complementos cobrem leitura Pós-venda, NFe e Usuários (consulta/criação/perfil/status/unidades). Entrada explícita, unidade/autoria/versão/status/sigilo/whitelist preservados. Sete chaves P e duas fora desses lotes continuam legadas; D-004/D-007/D-013 não resolvidas. RLS direto de módulos legados não foi promovido automaticamente.
- CON-002/003/008/010/012 e PRIV-001 implementados no candidato. CON-001/004/011 têm recortes transacionais com limites explícitos. CON-005/006/DES-002 permanecem pendentes de contrato global, recuperação e homologação Matic representativa.
- DES-001/003/004/005/007 implementados com paridade/contagens locais; IA antes do Histórico e badge de avulso antigo foram corrigidos após nova bateria. Nenhum ganho de TTFB/percentual PROD alegado.
- Promoções passou repositório/Storage DEV real, compensação/reconciliação e HTTP Next autenticado completo: projeção das quatro capacidades, criação201, consulta/edição/troca de PDF200, exclusão200 e leitura final404; bytes privados conferidos. Auth/cookies reais somente em RAM. Fixture tinha gerador privado de três UUIDs no checkout exclusivo; não é UI/PROD. MCP confirmou zero objetos/linhas, Auth/perfil/usuário/grants/reservas removidos e escopo expirado. Contratos positivos4A/4C usam provedores simulados; isso não é homologação operacional.
- Proposta local regenerada para83 em80e3b4556 e ensaiador puro de ativação/comparação/canário/reversão preparados sem conexão runtime ou escrita de concessões. Quatro perfis históricos ativos,79 valores definidos/quatro células pendentes em cada perfil; valores false não são concessões positivas. Matriz histórica não demonstra acessos efetivos de funcionários reais.
- Importação NFe compartilhada preserva OR de entradas e legado enquanto o grupo não estiver integralmente em aplicação. Adapter de Recebimento corrigido para carregar identidade ativa/permitida de fonte confiável em DEV, mantendo whitelist e retorno legado PROD. Cadastro/convites, role/status e comandos Pós-venda pendentes não recebem regras de negócio novas.
- AUT-008: transporte de auditoria com Origin/secret identificado no código; writer server-only direto no sink existente corrigido em80e3b4556,113 testes dirigidos e revisão independente aprovados, sem extrair secret ou executar exploração. Falhas continuam best-effort observáveis, sem alegar atomicidade geral. A2 extraído e commitado localmente em050f1f514 sobre mainad7, sem CON-009/gates DEV; QA completo próprio em curso, ainda não publicado.

Relatório e limites: [CONTINUIDADE-D021.md](CONTINUIDADE-D021.md). Histórico anterior: [CONTINUIDADE-D020.md](CONTINUIDADE-D020.md).

## DEV e limpeza

Destino exclusivo de escrita nesta continuidade: lwsahhiivxewvwlctppx. Sete aditivos aplicados via MCP e pós-checados: OS CAS20261209210532, controle transacional20261209211907, criação atômica20261209212121, conferência canônica ausente20261209212815, perfil legado transacional20261209220536, vínculo de perfil20261210001428 e unidades20261210005105. Registros remotos em UTC; data operacional09/12. Sem reset/replay/repair ou promoção SGI por filial. Zero migrations PROD.

CON-001 passou integração SQL real como serviço em transação descartável e, depois, concorrência real SQL MCP + PostgREST HTTP: PIDs distintos, sete amostras com B bloqueado por A, uma escrita/uma auditoria e B recusado por revisão obsoleta (HTTP500/código40001; adapter aplicativo409 não exercido com Auth real). O ensaio MCP anterior sem overlap permanece histórico inconclusivo. Limpeza dirigida: todos os objetos dos dois ensaios zero, sem Auth criado. Vínculo de perfil e unidades passaram operações/negações/auditorias com rollback integral; falhas de escrita/auditoria injetadas apenas em PGlite. Não é comprovação global de deadlocks, de todos os writers ou da atomicidade de role/status/cadastro.

26 modos globais legados/constraint contra aplicação intacta, zero reservas/grants funcionais/identidades Auth desta rodada. Hash SGI bd49b7f44208a1081b71109702e276ba preservado com a fórmula deste relatório. Resta a quarentena herdada D-020: uma linha sintética sem Auth/perfil/grants/reserva, protegida pelo trigger de último superadmin; não contornado, nenhuma conta real/técnica promovida para limpar.

DEV é parcial. O caminho de duração manual consolidado em timer_segundos_totais diverge de uma constraint de início/fim; não remover/relaxar a regra para forçar homologação. Finalização/outbox e compatibilidade dos demais consumidores exigem recortes próprios.

## Validação em fechamento

- Revisão adicional isolou regressões introduzidas nos recortes de desempenho: detalhe lento descartado pelo reinício do polling, lista válida retida por falha do detalhe e sinal de sincronização perdido ao reabrir seção. Corrigidas em0e9465a30/7c955e04e/bd59aeab7. Browser real/HTTP fixture passou resposta lenta, edição, detalhe500 com lista válida, recuperação e callback de sincronização;48 testes dirigidos aprovados. Bateria atual concluída em24519f7b5, conforme prova consolidada abaixo.
- Mainad7ea5442 reconciliada emc6238458f: conflito restrito ao ModalObservacoes resolvido preservando a exclusão confirmada de A e os gates4F; única adição de árvore foi o teste histórico de B,11 casos aprovados. Nenhuma alteração funcional publicada por essa reconciliação.
- Checkpoint integrado anterior bd59aeab7: **5.114 aprovados/zero falhas/oito não executados**, TypeScript/build aprovados e lint zero erros/59 avisos. Esses números antecedem os complementos de83, RPCs e writer de auditoria; não são aprovação do estado atual.
- Complementos: testes dirigidos de APIs/resolvedor, duas RPCs, cenários negativos e browser aprovados; 27 testes Node de isolamento/catálogo/concorrência aprovados. Browser NFe28 cenários com componentes reais e transporte simulado, sem provider/DB real. Catálogo administrativo usa Provider/loader reais sobre snapshot fixture, desktop/mobile, com403/500/respostas obsoletas e regressão409. Fonte congelada; TypeScript0 e lint0erros/59avisos do integrado83/RPCs/writer aprovados. Geral5.261/0/203 seguida dos195 casos SQL antes omitidos, todos aprovados: **5.456 aprovações únicas/zero falhas/oito não executados**. Build completo16.5.1 aprovado; prova [verificacoes-complementos-d024.json](verificacoes-complementos-d024.json) no código24519f7b5. Os oito restantes são seis skips preexistentes de geocache e dois opt-in reais Drive/Redis, sem checks desativados. A primeira tentativa TypeScript identificou mocks de teste sem message/objetos readonly, corrigidos sem alterar contrato runtime.
- Geral intermediária:5.100 aprovados/uma falha/oito não executados; falha era import de SDK Google no teste de negação. Mock de provider e assertions de não execução corrigidos;27 guards dirigidos passaram. A rodada final com Next16.5.1 passou:5.103 aprovações/zero falhas/oito não executados, build completo com TypeScript e lint zero erros/59 avisos. Evidência verificacoes-continuidade-d021.json.
- Componentes reais desktop/mobile com transporte fixture: Pedidos/Novo/Clientes/Fluxo, Recebimento, Comercial, catálogo/admin legado e conflitos409. Zero pageerrors nos cenários; aviso Radix preexistente identificado.

## Candidatos de publicação D-022/D-023

A e B publicados por PRs5/6 separadas, sem migration PROD. Main atualad7ea5442; deploymentREADY dpl_A61C7KRPYj23b9m2tYq5rSNUpDKF e aliases canônicos reconfirmados. A passou pós-check autenticado/HTTP/logs; B agora também passou consulta Filtrar/paginação em sessão normal devolvida pelo usuário:142 resultados/20 linhas, API200, console0, sem escrita/sync/IA. MCPerror/fatal15min filtrado no deployment sem linhas. Amostra de uma sessão/consulta, sem claim de TTFB/todos funcionários. Nenhum rollback. Próximos pacotes podem voltar à avaliação de seus gates próprios. Supabase PROD somente leitura; bootstrap técnico não foi usado em PROD.

- A1:21 arquivos extraídos sobre main, commit e3c8481d718cdb372bd70f92851883e53f413663 em codex/release-a-d022.4.575 testes/zero falhas/oito skip, lint zero erros/60 avisos, TypeScript/build aprovados com Next16.1.4; ainda sujeito ao gate de dependências.
- Ensaio A0 conjunto: Next/eslint16.5.1, sharp0.35.6/cross-spawn7.1.2. Audit zero críticos/17 altos-moderados, TypeScript/geral4.575/build aprovados, lint com137 diagnósticos adicionais/64 avisos. Não liberado; logs preservados, sem desligar regras.
- A runtime: codex/release-a-runtime, base A1, apenas Next16.5.1 e lock seletivo; preserva configuração/plugin/parser de lint. Comparação efetiva confirmou113 regras TS/TSX e90 JS idênticas, sem redução de severidade. TypeScript e lint zero erros/60 avisos aprovados; geral4.575/zero falhas/oito skips e build aprovados; publicado em A. D-023 registra explicitamente a migração de linter adiada e seus137 apontamentos.
- B: codex/release-b-historico em checkout exclusivo; extração DES-003 sem CON-008/4F, com paridade e medição de volume/serialização próprias. Publicado após os pós-checks de A, como PR6; pós-check autenticado concluído em D-024, prova verificacoes-pos-publicacao-b-d024.json.
- C: manifesto mínimo preparado por leitura; FKs RESTRICT introduzem diferença de lifecycle não demonstrada compatível, então C não liberado. Fundação na PR não é allowlist automática de DDL PROD.

Recortes independentes preparados, **somente locais, sem push/deploy**: B2 DES-005 ed87d9ad4 (quatro arquivos;4.601/0/8, lint0/60, TS/build aprovados,12 paridades); B3 DES-004 d5046f0b2 (um componente;4.586/0/8, lint0/60, TS/build e browser aprovados); B4 DES-007 8705f4f99 (quatro arquivos;4.590/0/8, lint0/60, TS/build e browser aprovados após isolamento de falha); B5 DES-001 48d6a09e2 (três arquivos;4.603/0/8, lint0/60, TS/build aprovados e20→0 GETs de detalhe no mount). Gates de produção continuam independentes; pós-check B já concluído. Artefatos .next usados no QA DEV nunca serão promovidos prebuilt para PROD.

Procedimentos, fontes, gates e rollback: [RELEASES-CONTROLADAS.md](RELEASES-CONTROLADAS.md). Bloqueio de deployment automático de codex/auditoria-geral-permissoes continua ativo; PR #4 permanece acompanhamento Draft.

## Próximos passos

1. Organizar evidências e atualizar PR #4 Draft; QA local integrado83/RPCs/writer aprovado com limites, proposta83 regenerada sem escrita remota.
2. Completar QA do A2 auditoria e avaliar próximos recortes de desempenho sobre a base vigente, com manifestação exata/compatibilidade/rollback/monitoramento próprios. Pós-check autenticado de B concluído; nenhum outro pacote publicado neste marco.
3. C permanece sem publicação por compatibilidade de lifecycle FKRESTRICT, ensaio/recuperação e gates próprios. Demais recortes de desempenho exigem extração e QA independentes sobre a base então vigente.
4. Continuar recortes independentes viáveis; decisões D-004/D-007/D-013, ativação/matriz real, Matic representativo, concorrência dos demais writers, finalização/efeitos externos e restante CON-001 seguem pendentes. Regressão relevante exige parar releases e usar rollback do app, nunca restore indiscriminado do banco.
