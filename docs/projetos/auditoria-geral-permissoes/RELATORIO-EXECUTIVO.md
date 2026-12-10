# Relatório executivo — Le Bébé App

## Checkpoint vigente — D-026, 10/12/2026

As decisões humanas D-026 estão registradas. As 92 capacidades do catálogo foram integradas no candidato DEV, com o mesmo resolvedor na interface e na API. A proposta local tem 88 valores definidos e quatro pendências técnicas por perfil ativo, sem dependências inválidas. Valores false não são concessões positivas. Nenhuma matriz, concessão funcional ou modo de aplicação foi ativado para funcionários; produção mantém o legado.

Pedidos preserva o fechamento de rascunho pelos vendedores autorizados; etapas posteriores exigem Gestão/Pós-venda/Superadmin, com os demais controles. Custos exigem o sigilo fixo e a capacidade: Consultora/Supervisora continuam sem receber campos internos, enquanto preço e total da venda permanecem. As concessões iniciais aprovadas são dados editáveis, sem listas fixas de perfis nos seis novos controles.

QA conjunta do código `062d2bbf4`: **5.869 testes aprovados, zero falhas, oito skips**, 388 arquivos, TypeScript aprovado, lint sem erros/59 avisos e build completo. Os oito skips são seis preexistentes de geocache e dois opt-in reais Drive/Redis. Depois, uma linha corrigiu o clique da observação em tabelas com arraste: seis combinações de tela/viewport passaram em browser com transporte simulado, 24 testes SSR passaram e o build/TypeScript final `3a61e2519` passou. A geral não foi repetida nem somada ao reteste. Também passaram 41 testes Node. [Prova de integração](verificacoes-implementacoes-d026.json) e [browser](verificacoes-browser-controles-d026.json).

Os testes SQL da geral usaram PostgreSQL 18.3/PGlite 0.5.8, confirmado por consulta; não são prova de PostgreSQL 17.6. Os novos ensaios de C e de horário usam separadamente o runtime oficial 17.5, com suas limitações registradas. O banco DEV real 17.12 teve ensaios próprios das migrations aplicadas.

## Publicações independentes

| Pacote | PR / merge | Deployment |
| --- | --- | --- |
| A — confiabilidade/runtime | #5 / b1a8dafc9e522513639d644bf4550bfab8079a2e | dpl_2zfQG8rVszd3bNZGza8TGawmcbMr |
| B1 — histórico comercial | #6 / ad7ea5442574cb9f450aa64b9a6202e059e4637e | dpl_A61C7KRPYj23b9m2tYq5rSNUpDKF |
| A2 — transporte da auditoria | #7 / c7466f4a232f6e336cbcc9f135a707f312e08c09 | dpl_Enx4r1sCPYBZVRvLYMPTd9DJH6z5 |
| B2–B5 — desempenho | #8 / c5acb6e9b01f47f5fbb011c24c5d7a116577061d | dpl_3gUm5ESi6V2v5D31oeXfmGsGARXp |
| A4 — laboratórios | #9 / f564724aabefa90606b7fedc06c8a280e2d889ca | dpl_FmWPsa6zyUY9p7ra8Q89PKEFjFkj |
| A5 — clique de observações | #10 / bfeb7b1f4023280f9b87aece2e10e43bd50cfb64 | dpl_CqCiPt4UDuaDdyapxwaHautf5yRi |

Produção atual A5, READY, aliases canônicos confirmados. Pós-check autenticado: Início/menu carregados, permissões 200, console/imagens sem erros; quatro laboratórios 404, login 200 e API anônima 401. Logs filtrados de erro/fatal sem linhas na amostra. Sem operação comercial fictícia, migration PROD ou rollback executado. A PR #4 continua Draft e com deployment automático bloqueado. [Releases, manifestos e rollback](RELEASES-CONTROLADAS.md). A5 passou pelos gates e foi publicado isoladamente pela PR #10: 4.731/0/8, TS/lint/build aprovados; pós-check autenticado de consulta, clique e Escape, sem gravar observação. [Prova A5](verificacoes-pos-publicacao-a5-d026.json).

## Banco e funcionalidades ainda não ativadas

Dez migrations aditivas D-021–D-026 foram aplicadas somente em DEV: OS com versão, controle administrativo automático, criação atômica de Recebimento, conferência exclusiva DEV, perfil legado, vínculo de perfil, unidades, role/status, ampliações de horário e restrição Matic de cadastro desativado. Sem reset, repair ou replay. Role/status confirmou efeito/auditoria e rollback completo sob service_role, com resíduos zero; publicação impedida pela configuração do trigger antigo de produção. [Prova role/status](verificacoes-role-status-dev-d025.json) e [estado completo](STATUS.md).

O avaliador de horário é puro, sem consumidores: 87 casos cobrem união de horários, vigência, expiração/revogação e continuidade por ator/entidade/etapa com recibo confiável. A nova persistência de exceções tem 61 casos únicos aprovados em 17.5 e repetidos em 18.3, revisão/auditoria atômicas e digest UTC; foi aplicada somente DEV20261210044739, sem concessão, backfill, API ou cron. Ensaio real service_role aprovado: criação/expiração/revogação/3auditorias/CAS40001/digest estável, rollback subtransação e total, resíduos independentes zero. Não somar os dois ensaios como 122 casos únicos. [Contrato](CONTRATO-JANELAS-D026.md).

## Pendências reais e próximos passos

- Concluir ensaio DEV das exceções e implementar registros confiáveis de operações iniciadas, adapters por fluxo, cliente e integração coordenada de middleware/cron, preservando conclusões legítimas e impedindo novos inícios fora do horário.
- Encerrar compatibilidade/ACL/recuperação de C em isolamento 17, com app antiga e sem overlays DEV, antes de avaliar qualquer DDL produtivo.
- Concluir revisão/ensaio DEV/QA completo AUT-002: bloquear cadastro explicitamente inativo em Matic, preservando whitelist e ausência/null legados. SQL deve preceder app; 40SQL/117novoshelper-HTTP e61horário passaram no integrado PG17.5 (218 dirigidos). A3 recuperação mantém pendência técnica de URL efetiva/allowlist; role/status mantém o impedimento de trigger em PROD.
- CON-001 continua parcial; CON-005/006/DES-002, finalização/outbox, Matic representativo, caminhos diretos RLS e provedores reais têm gates próprios. Simulações não equivalem a homologação operacional.
- Não há nova decisão humana solicitada sobre D-026. A ativação em funcionários permanece reservada à revisão posterior, conforme pedido do usuário.

Nenhuma fase inteira foi encerrada apenas por integração parcial. Crons, webhooks, whitelist Matic, escopos, autoria, prazo, estado e sigilo permanecem sob seus contratos. O log legado congelado não recebeu novas entradas.

## Checkpoint histórico de preparação — D-014

Atualização09/12/2026: direção arquitetural aprovada (D-014); preparação/estabilização executada. DEV recuperado; worktree DEV isolada; uma migration aditiva DEV aplicada e SGI preservado; TS0/lint0/4532 testes+25SQL aprovados/build completo. Catálogo revisado41páginas/131capacidades/92chaves. Reconciliação integral e homologação por módulo têm limites explícitos. Entradas abaixo preservam a auditoria histórica; evidências daquela preparação em [PREPARACAO-BASE](PREPARACAO-BASE.md), [VERIFICACOES](VERIFICACOES.md), [DEPENDENCIAS](DEPENDENCIAS.md), [CONTRATOS-PERMISSOES](CONTRATOS-PERMISSOES.md) e STATUS. Naquele marco, a implementação estrutural de permissões ainda não estava autorizada/ativada; os avanços posteriores estão no checkpoint D-024 acima. PR#4 permanece Draft.

## Diagnóstico histórico — 08/12/2026

Referência: 08/12/2026. Projeto `auditoria-geral-permissoes`, continuado para evitar duplicidade. **Naquele levantamento, diagnóstico e propostas aguardavam revisão/aprovação; nenhuma implementação autorizada havia sido iniciada.** Os itens abaixo preservam a evidência e os limites daquela etapa, sem substituir o checkpoint vigente acima.

1. **Resumo executivo:** há base reaproveitável de módulos, um perfil por usuário, overrides, horários e escopos. A evolução deve centralizar capacidades sem substituir Auth nem descartar essas estruturas. Diferenças entre UI, API e RLS, erros administrativos e persistência parcial precisam de prioridade.
2. **Páginas:** 40 encontradas e inventariadas individualmente, inclusive Auth, redirecionamentos e laboratórios. 189 arquivos de API e 743 fontes na rastreabilidade AST. Levantamento e limites por página em [INVENTARIO-TELAS](INVENTARIO-TELAS.md) e [COBERTURA](COBERTURA.md).
3. **Funcionalidades:** 130 capacidades/fluxos: 129 ligados à interface/entrada técnica e uma operação backend sem botão da página confirmado. Campos, filtros, paginação e zoom não viraram direitos separados.
4. **Matriz proposta:** 92 chaves, incluindo visualização; 85 linhas de operação independente correspondem a 70 chaves independentes reutilizadas entre telas. [MATRIZ-PERMISSOES](MATRIZ-PERMISSOES.md) e [registros completos por capacidade](inventario-funcional.json) incluem comportamento, perfis de módulo PROD, dependências, componentes/trechos, backend, dados/UI, migração, regras, aceite, testes e decisões.
5. **Arquitetura atual:** sessão Supabase, usuarios_permitidos por email, app_usuarios_perfis único, permissões por módulo/perfil/usuário, janelas do perfil e catálogo/menu central. Whitelist Matic, autorização comercial ampla, unidades/autoria, sigilo de custos e níveis Hub são mecanismos complementares confirmados. [Diagnóstico detalhado](ARQUITETURA-PERMISSOES.md).
6. **Arquitetura recomendada:** catálogo funcional aditivo, chaves estáveis, resolvedor único com erro bloqueante, contexto por requisição, provider cliente com versão/invalidação e auditoria transacional. Migração legado→comparação→carga revisada→aplicação por módulo; backend/RLS/RPC/Storage precisam acompanhar a UI.
7. **Interface administrativa:** grupos por módulo/página, expansão, busca, contadores, seleção coletiva explícita, dependências e revisão de diferenças; salvar com versão, erro preservando edição e conflito 409. Mantém Perfis superadmin-only e reutiliza DS oficial. [Proposta documentada](INTERFACE-PERFIS.md).
8. **Desempenho confirmado:** fetch de permissões por instância; detalhe por cartão fechado de Recebimento; leituras por item na finalização; histórico telefônico SGI amplo; seções opcionais de venda carregadas no abrir; agregação repetida de auditoria; polling duplicado/oculto em cenários delimitados; três pares de índices iguais. [Evidências e medição](DESEMPENHO.md).
9. **Estabilidade confirmada:** auditoria separada da concessão, respostas antigas no editor de perfil, save OS descartado ao desmontar, writes absolutos sem versão, criação/finalização parcial Matic, DELETE ignorando status HTTP, recuperação anônima incompatível com a policy e falhas de agregação tratadas como vazio. Casos condicionais e não reproduzidos estão explicitados em [ACHADOS](ACHADOS.md).
10. **Oportunidades:** lazy load por capacidade, DTO mínimo, agrupamento de consultas, recuperação durável de integração e reaproveitamento de mecanismos existentes de lock/versão/idempotência. Renderizações e índices adicionais dependem de medição; não há percentual de ganho inventado. [Contratos preservados](FLUXOS-CRITICOS.md).
11. **DEV/PROD:** PROD respondeu com 112 tabelas public com RLS, 22 views, 126 funções e 117 migrations, além de índices/constraints/policies/triggers/grants/Auth estrutural/Storage. DEV é separado, mas três consultas recusadas e advisors indisponíveis por hibernação impedem confirmar prontidão ou paridade. Local aponta PROD. Plano específico sem reset/cópia cega em [AMBIENTES](AMBIENTES.md).
12. **Testes:** tsc com 17 erros; lint com 13 erros/56 avisos; suite geral com 4609 aprovados, 19 falhas e 33 pulados; 25 desses pulados passaram depois em SQL isolado. Por casos únicos: 4634 aprovados, 19 falhas e oito não executados. Build compilou, mas não concluiu por configuração Resend e depois fontes na tentativa sintética. npm audit: 23 entradas, duas críticas, sem prova de explorabilidade. [Resultados e comandos](VERIFICACOES.md).
13. **Prioridades:** 38 achados: 19 P1, 16 P2, três P3; nenhum P0 demonstrado. Cada um tem evidência, consequência, recomendação, complexidade, dependências, efeitos colaterais e testes. Alertas de pacote/banco não são incidentes comprovados.
14. **Harness:** ESCOPO/PLANO/STATUS/DECISOES mantidos juntos; complementos de inventário/matriz, arquitetura, DS, fluxos críticos, achados, desempenho, ambientes, verificações, cobertura, método e JSON/logs de evidência. O índice recebeu somente a atualização desta linha. Log legado congelado preservado.
15. **Plano multifásico:** nove fases, de diagnóstico/preparação até publicação, com tarefas, fontes, risco, entregáveis, testes, aceite, reversão e gates. Lotes independentes e reservas em [PLANO](PLANO.md).
16. **Aprovações pendentes:** granularidade/herança, janela de API/whitelist, modelo SQL, dados sensíveis, avanço de status Pedidos (UX hoje difere intencionalmente do backend), preparação DEV/base de release, laboratórios e triagem de dependências. [D-003 a D-013](DECISOES.md). Não foi interrompida a investigação para decidir esses pontos.
17. **Limitações:** DEV atual, configuração Management API de Auth, equivalência integral de conteúdo das migrations, release Promoções, HAR/Profiler e integrações/fluxos reais não foram concluídos/validados. O engine Datas não foi migrado nem recálculos comerciais executados. Nenhuma validação local foi chamada de validação PROD.
18. **Ordem recomendada:** base/DEV e tabela de verdade → catálogo/núcleo e piloto simples → editor → lotes de módulos → consistência crítica → desempenho medido → regressão operacional → publicação sob autorização própria. Correções pequenas P1 e testes puros podem seguir em paralelo depois de aprovados, sem disputar arquivos centrais.

Escopo da auditoria original: as únicas alterações persistentes daquele levantamento eram a documentação deste projeto e sua entrada no índice. Código funcional, banco, permissões, integrações, infraestrutura, dependências/lockfiles e Git não foram alterados para implementar melhorias naquela etapa.

**Pendência local histórica, não revalidada neste checkpoint:** a revisão automática bloqueou a exclusão do temporário próprio por política. Foi registrada a pasta `C:\Users\lebeb\AppData\Local\Temp\lebebe-auditoria-aw7z0h6y`, sem env reais; ver VERIFICACOES/validacao-documental.json.
