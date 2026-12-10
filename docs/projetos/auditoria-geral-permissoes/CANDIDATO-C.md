# Candidato C — fundação de permissões, legado preservado

Estado: PUBLICADO_READY_POS_CHECK_APROVADO_AMOSTRAL — PR #11, merge a0c904edc5b77d9d153fa5b46dc0af1e087a46b2 em10/12/2026 às06:07:38UTC. Deployment production dpl_7gNp2gWwFXuz3ZLqEvntMJJi2g5S, lebebe-jubmd81e5-lebebes-projects.vercel.app, aliases lebebe.cloud.
A autorização é D-022 e o lifecycle humano foi resolvido em D-026. Quatro migrations PROD aplicadas e verificadas; nenhuma concessão funcional, modo de aplicação ou API/UI consumidora de C publicada. A ativação em funcionários permanece reservada para revisão posterior.

## Pacote isolado

Branch codex/release-c-fundacao, base main A5 bfeb7b1f4023280f9b87aece2e10e43bd50cfb64. Commit8c6160fa84d2607d1dc1d1386bc7af8ad794d1c4 / árvore0599940126d78764c2e752bc36af038b563b19f5. Exatamente quatro arquivos SQL; src, package/lock, scripts, .agents, UI, Provider, crons, Auth e configuração não têm alterações. Sem infraestrutura DEV, identidade, fixture, reserva, matriz ou concessão funcional no pacote.

| Ordem | Migration | SHA256 canônico do blob Git-LF |
| --- | --- | --- |
| 1 | 20261209120740_fundacao_permissoes_funcionais.sql | 5cc452fdfce7b404b48b89d86b73d3c8b9ba4c15d63abd7d7e5eb5af8ea7b8db |
| 2 | 20261209120741_catalogo_permissoes_funcionais.sql | 3e648b044cb45ec900d4936164af9450740c32b6e3c7a3340fbfc40e9d7c4ae9 |
| 3 | 20261209142619_validar_dependencias_permissoes_funcionais.sql | 6959a3dfd4f9c9de2a68b80bd0a82d0e555cc6a60ca454682796c2ef619a7483 |
| 4 | 20261210050800_atualizar_metadados_d013_catalogo_permissoes.sql | 02bb8a0576ea540fbf4815347c81a9f2461d8419618369b4cdd947d5b7f34d7f |

As três canônicas aplicadas anteriormente no DEV estão intactas. Seus arquivos Windows têm CRLF, enquanto os blobs Git são LF; a equivalência normalizada foi provada byte a byte e os mesmos60casos repetidos com os quatro blobs Git exatos, sem somar baterias. Os hashes acima são Git-LF; raw/CRLF estão separados no manifesto. A quarta atualiza exclusivamente o texto regrasPreservadas de CAP-047 para D-013/D-026; valida cardinalidade, entrada, módulo, rota, dependência e texto anterior/atual. Não altera versão, estado ativo, concessões ou modos. Revisões Root/peer sem achado concreto. Aplicada primeiro DEV20261210051230 e depois PROD20261210060308, com pós-check dos demais campos,92registros/26legados/zero grants e hashSGI preservados.

## Estrutura e acesso confirmados

Schema privado permissoes_privado e seis tabelas novas: app_permissoes(92metadados/112entradas), app_permissoes_migracao(26legado, versão0) e tabelas de concessões por perfil/usuário, versões e auditoria vazias. A constraint app_permissoes_fundacao_sem_aplicacao continua bloqueando aplicação. Não chamar RPC de concessão para pessoas/perfis reais nem mudar modos.

Todas as tabelas com RLS; clientes PUBLIC/anon/authenticated sem acesso; serviço somente SELECT. Escrita exclusiva pelo wrapper público INVOKER alterar_permissoes_funcionais e definer mínimo privado, ambos service-only, ator superadmin ativo confirmado, CAS, dependências e auditoria no mesmo commit. consultar_contexto_permissoes e helper privado de dependências INVOKER/service-only. Quatro funções finais com search_path vazio, proprietário/ACLs conferidos via MCP após as aplicações.

Nenhuma coluna, policy ou concessão legada é substituída. Auth, sessão, menus, gates e módulos operacionais continuam com o código A5. Os scripts de ensaio de C, novos adapters e mecanismos DEV do primário não fazem parte desta release.

## Compatibilidade e recuperação demonstradas em isolamento

60cenários/zero falhas/zero skips em PostgreSQL17.5/PGlite0.3.16:49de fundação/compatibilidade e11de metadata/negativos. Os quatro SQL foram relidos do candidato congelado. Foram comparadas208decisões do guard TypeScript real A5 por fase (antes/depois/leave-additive),112dependências e catálogo completo SQL/TS. Sem drift dos dados/schema legados; RLS/ACL/CAS/auditoria/rollback e lifecycle cobertos. Não somar fases repetidas como casos novos.

D-026 exige desativação/reativação de usuários, perfis e módulos, preservando histórico. As FKs RESTRICT bloqueiam exclusão física dos pais; esse efeito intencional permanece mesmo em leave-additive. Os callers legados mapeados removem vínculos ou atualizam ativo; não oferecem exclusão física desses pais. Não trocar RESTRICT por CASCADE/SET NULL para liberar o pacote. Procedimentos excepcionais de eliminação continuam próprios/controlados.

Recuperação preferencial: retornar ao deployment anterior e deixar estruturas aditivas inertes,26modos legados/zero concessões, sem drop/restore/replay. Rollback SQL local confirmou ausência de estruturas após falha transacional; leave-additive com aplicação antiga também passou. Não promete recuperar semântica de exclusão física, nem apagar auditoria/identidades históricas.

Transporte MCP DEV também foi ensaiado sem DDL/DML persistente: SET LOCAL+txid concordaram entre instruções e a sentinela intencional P0267 abortou a migration; pós-check independente confirmou GUC/histórico ausentes e grants0. Não houve repair/replay. [Prova DEV de metadata e transporte](verificacoes-metadados-c-dev-d026.json).

PGlite é WASM/um backend, sem Auth/JWT/cookies reais, concorrência nativa ou equivalência integral a PROD17.6. Os ensaios não homologam consumidores futuros nem revogação global atômica de todos os writers.

## Aplicação e pós-check PROD

O preflight histórico confirmou PROD phsoawbdvhurroryfnok/PostgreSQL17.6, objetos C ausentes,26módulos/88concessões legadas por perfil/zero individuais,22lookups modulo_id e a23ªchave de entrada(Clientes) presentes. As seis tabelas legadas tinham RLS/SELECT de serviço e owner postgres/BYPASSRLS. Esses fatos de pré-aplicação não são o estado atual dos objetos C.

As quatro aplicações reais constam de [verificacoes-fundacao-c-prod-d026.json](verificacoes-fundacao-c-prod-d026.json), nesta ordem:20261210055940,20261210060216,20261210060240,20261210060308. Contagens, fingerprints legados, seis funções SGI, ACL/RLS/owner/search_path e bloqueio de aplicação foram conferidos imediatamente. Estado final:92metadados/112entradas,26modos legado versão0;zero concessões funcionais,versões e auditorias funcionais. Nenhum rollback executado.

QA próprio do candidato fechado:4.731/0/8 em327arquivos comPG17.5,TS0,lint0erros60avisos existentes e build0.60SQL já incluem11metadata; rawCRLF normalizado é byteidêntico a GitLF e os mesmos casos passaram com os quatro blobs Git exatos. A reprodução versionada fica na PR4, separada da allowlist SQL desta release.

A integração GitHub foi conferida somente por leitura no Dashboard PROD/DEV: não conectada, sem toggles/configuração alterada. Isso encerrou a incerteza do MCP que não expunha as opções; não foi inferido da lista de branches ou da ausência de Actions.

Pós-check canônico:login200/anon401/quatro laboratórios404; sessão legítima Início/me200 em duas leituras,RecebimentoGET200 e console0. Consulta filtrada error/fatal com janela15min sem linhas, reconfirmada às06:39:18UTC, é amostral e não observação contínua15min. Não houve DML comercial de teste. [Manifesto](manifesto-release-c-d026.json) / [pós-publicação](verificacoes-pos-publicacao-c-d026.json).

## Limites que permanecem

A release C não ativa capacidades, grants, modo de aplicação, UI ou API funcional. PGlite17.5 não demonstra concorrência/Auth nativos; o pós-check legítimo é uma amostra e não homologação de todos funcionários/consumidores futuros. Exclusão física excepcional requer procedimento próprio por causa de RESTRICT. Em regressão relevante, reverter o app para A5 dpl_CqCiPt4UDuaDdyapxwaHautf5yRi e deixar os objetos aditivos inertes; não executar DROP/reset/replay/restore indiscriminado. Reversão de tráfego não foi executada nesta rodada.
