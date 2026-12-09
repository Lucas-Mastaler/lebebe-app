# Status — Evolução de permissões, desempenho e confiabilidade

Projeto: auditoria-geral-permissoes
Estado: EM_EXECUCAO — entrega técnica aguardando revisão; sem autorização estrutural
Fase atual: F0B estabilizada; F0A com lacunas por módulo documentadas
Atualizado:09/12/2026
PR: https://github.com/Lucas-Mastaler/lebebe-app/pull/4 — Draft
Branch: codex/auditoria-geral-permissoes → main

## Última entrega validada

- D-014 registra aprovação arquitetural e autorização desta etapa; D-004/D-007/D-013 continuam pendentes.
- Main/PROD9ea091ef7 confirmados via Git/Vercel. Worktree exclusiva lebebe-auditoria-documentacao; sem merge de projetos alheios ou alteração de diffs anteriores.
- DEV lwsahhiivxewvwlctppx voltou a responder SQL/health/Auth200/REST service200; restore solicitado foi recusado por projeto já ativo. Sem plano/custo/PROD alterado.
- Env DEV ignorado preparado automaticamente; integrações externas sem credenciais e transporte bloqueado; testes sem chaves reais. Runtime remoto em leitura nesta preparação. Supressão de auto deployment restrita a esta branch.
- Migration DEV de categorias executada, registro20261209015235; RLS/ACL e fingerprint SGI verificados. Nenhum dado operacional inserido, reset/repair ou replay.
- TypeScript0; lint0erros/60avisos; Vitest4532passam/0falhas/33skip;25SQL opcionais passaram em memória:4557aprovações únicas/8não executados. Build completo aprovado duas vezes.
-23 alertas de dependência triados, sem versões/lock alterados. Catálogo documental atualizado41páginas/131capacidades/92chaves, sem consumo na aplicação.

Commits técnicos: `ce0dea7ec` (ambiente/DEV) e `98d905484` (qualidade); consolidação documental no commit seguinte.

## Próximo passo

Revisar PREPARACAO-BASE, CONTRATOS-PERMISSOES/catalogo-proposto-v2, manifesto-migrations e DEPENDENCIAS. Autorizar recorte estrutural de arquitetura/resolvedor somente após revisão do catálogo/contratos. Não migrar telas, conceder direitos, atualizar dependências, fazer merge/deploy ou escrita PROD automaticamente.

## Pendências reais

- DEV não é espelho integral: essenciais/negociações/vendas digitais/Promoções e RPCs Matic têm lacunas. Preparar incrementais por módulo; SQL antigos podem alterar perfis, constraints, consumidores ou funções. Ver PREP-001 a005 em PREPARACAO-BASE.
- SGI DEV2 por filial/revisão é intencional; main ainda tem consumidores antigos. Preservar índice composto, wrappers e oito tabelas privadas; não promover Fase4B ou restaurar unicidade global.
- Manifesto149SQL: equivalência de conteúdo comprovada100PROD;49PROD e138DEV sem prova integral, não classificados como pendentes automaticamente. Nove arquivos têm efeitos estruturais pendentes DEV; um aditivo separado foi aplicado. Não usar manifesto como db push.
- Horários/continuidade/janelas individuais (D-004), status Pedidos (D-013), laboratórios (D-007), versões seletivas de dependências e ativação estrutural aguardam aprovação.
- Sem login técnico/browser/E2E/visual/integração operacional; providers/redirects/SMTP/MFA atuais não comprovados. Auth/Storage foram inspecionados estruturalmente. Restore nativo full não ensaiado.
- Temporário legado da auditoria teve remoção rejeitada naquela etapa e não foi tocado nem contornado; env local preparado/node_modules/builds próprios ficam ignorados para uso posterior.

## Retomada sem repetir auditoria

PREPARACAO-BASE resume o recorte. VERIFICACOES e verificacoes-preparacao-20261209.json comprovam o baseline; snapshots DEV antes/depois e PROD + manifesto são a fonte por objeto. CONTRATOS-PERMISSOES prevalece nos deltas da matriz histórica (alias Clientes/CAP-131). Scripts dev-safety têm testes de destino/transportes/catálogo e ensaio PGlite. PLANO mantém F1–F8 e acrescenta F0B. Log legado congelado intacto.

**Veredito:** base técnica local estabilizada; DEV preparado parcialmente e isolado; revisão dos contratos e autorização estrutural pendentes. Nenhuma frente operacional declarada homologada/validada em produção.
