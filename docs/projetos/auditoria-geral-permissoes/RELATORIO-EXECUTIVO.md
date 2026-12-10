# Relatório executivo — Le Bébé App

## Checkpoint vigente — D-026/D-028, 10/12/2026

As decisões humanas D-026 estão registradas. As 92 capacidades do catálogo foram integradas no candidato DEV, com o mesmo resolvedor na interface e na API. A proposta local tem 88 valores definidos e quatro pendências técnicas por perfil ativo, sem dependências inválidas. Valores false não são concessões positivas. Nenhuma matriz, concessão funcional ou modo de aplicação foi ativado para funcionários; produção mantém o legado.

Pedidos preserva o fechamento de rascunho pelos vendedores autorizados; etapas posteriores exigem Gestão/Pós-venda/Superadmin, com os demais controles. Custos exigem o sigilo fixo e a capacidade: Consultora/Supervisora continuam sem receber campos internos, enquanto preço e total da venda permanecem. As concessões iniciais aprovadas são dados editáveis, sem listas fixas de perfis nos seis novos controles.

Última QA completa: **5ffd:7.096 aprovados, zero falhas e oito skips em414arquivosPG17.5; TypeScript0, lint0erros/59avisos da base e build0.** [QA integrada](verificacoes-integrado-timer-d028.json). Inclui snapshot/HTTP/timer6, semBmanual ainda isolado.503Node separados/0falhas/skips; Native15+rollback4 sob fixtures documentadas. Baterias anteriores são históricas; nenhuma simulação equivale a AuthMatic/fluxo comercial real. Flags/matriz permanecem desativadas.

Histórico preservado:602907e4b teve6.254/0/8 em396arquivosPG17.5,42Node/TS/lint/build;062d2bbf4 teve5.869/0/8 em388arquivosPG18.3 e41Node. Depois daquele marco, o atributo da célula passou seis pares de browser,24SSR e build/TS3a61e2519. Não somar baterias ou atribuí-las ao mesmo SHA. A tentativa preliminar em18.3 que falhou no assert de engine foi preservada. PGlite17.5 é WASM/um backend, separado de DEV17.12/PROD17.6 e dos ensaios nativos. [Browser histórico](verificacoes-browser-controles-d026.json).

## Publicações independentes

| Pacote | PR / merge | Deployment |
| --- | --- | --- |
| A — confiabilidade/runtime | #5 / b1a8dafc9e522513639d644bf4550bfab8079a2e | dpl_2zfQG8rVszd3bNZGza8TGawmcbMr |
| B1 — histórico comercial | #6 / ad7ea5442574cb9f450aa64b9a6202e059e4637e | dpl_A61C7KRPYj23b9m2tYq5rSNUpDKF |
| A2 — transporte da auditoria | #7 / c7466f4a232f6e336cbcc9f135a707f312e08c09 | dpl_Enx4r1sCPYBZVRvLYMPTd9DJH6z5 |
| B2–B5 — desempenho | #8 / c5acb6e9b01f47f5fbb011c24c5d7a116577061d | dpl_3gUm5ESi6V2v5D31oeXfmGsGARXp |
| A4 — laboratórios | #9 / f564724aabefa90606b7fedc06c8a280e2d889ca | dpl_FmWPsa6zyUY9p7ra8Q89PKEFjFkj |
| A5 — clique de observações | #10 / bfeb7b1f4023280f9b87aece2e10e43bd50cfb64 | dpl_CqCiPt4UDuaDdyapxwaHautf5yRi |
| C — fundação sem ativação | #11 / a0c904edc5b77d9d153fa5b46dc0af1e087a46b2 | dpl_7gNp2gWwFXuz3ZLqEvntMJJi2g5S |
| A7 — role/status transacionais | #12 / 52039856e980b9c802c59336bd0802935cf8a7ff | dpl_3Rai1JMgpD8b37eKUPimi5VQHE7o |
| A3 — recuperação de senha | #13 / 51b41f142fcc04633a2c56b076c202784bffe96a | dpl_3Y8zitYQiJPRXGJGgEgjTfUjRZBv |

**Nove pacotes publicados. Produção atual A3/PR#13, main51b41f142fcc04633a2c56b076c202784bffe96a**, deployment dpl_3Y8zitYQiJPRXGJGgEgjTfUjRZBv READY/lebebe.cloud. Cinco migrations PROD nesta meta (quatroC/umaA7); A3 não exige banco. A7 tornou role/status e auditoria transacionais; A3 corrigiu elegibilidade e origem da recuperação. Sessão/permissões existentes e rotas afetadas passaram nos pós-checks, sem erro na amostra de runtime. Nenhum email/reset positivo, alteração de credencial, usuário real, matriz ou grant funcional durante os testes. RollbackA3=A7 identificado e habilitado na interface autorizada, sem execução. [Releases](RELEASES-CONTROLADAS.md), [pós-A3](verificacoes-pos-publicacao-a3-d026.json), [pós-A7](verificacoes-pos-publicacao-a7-d026.json). PR#4 segue Draft/deployment bloqueado. Nova leitura às16:33:57UTC confirmou A3 READY/aliases/main51b41f14 e nenhum grupo error/fatal retornado na amostra15min, sem nova publicação ou teste comercial.

## Banco e funcionalidades ainda não ativadas

Dezessete migrations controladas D-021–D-028 foram aplicadas em DEV: quinze aditivas, um alinhamento de whitelist autorizado somenteDEV e uma revisão compatível de dois locks da função de contexto. O núcleo de continuidade foi instalado como20261210144441 e readerfactual como20261210153412, permaneceOFF/epoch1, com baseline/ACL preservadas e negativas reais próprias. Nenhum Auth, fixture comercial ou ON; positivo Matic e concorrência nativa pendentes. A compatibilidade role/status também foi promovida individualmente em PROD20261210093507: INVOKER, execução apenas por serviço, path/corpos/ACL conferidos, sem alterar trigger ou dados. A fundação C mantém92metadados/112entradas,26modos legados e zero concessões/versões/auditorias funcionais. AuthHTTPDEV de A7 passou oito passos e quatro auditorias, com alvo restaurado e limpeza independente zero. A primeira falha local de transporte permaneceu registrada e não foi atribuída a uma causa não demonstrada. [Auth A7](verificacoes-a7-auth-dev-d026.json) / [estado completo](STATUS.md).

O avaliador de horário é puro:87casos; persistência61SQL únicos em17.5 e API114/sessão53 em recortes próprios. UI6fce5d146 integrada em941:152focais e58browser desktop/mobile com mocks explícitos,0chamadas reais e duas capturas inspecionadas pelo Root. Somente DEV local/SA/alvos sintéticos;24:00/segundos,409 preservando edição e503/reconciliação cobertos. Nenhum consumidor operacional, concessão/backfill/ativação ou alteração automática de cron/guards. [Contrato](CONTRATO-JANELAS-D026.md) e [prova UI](verificacoes-horarios-ui-d026.json).

## Avanço de sessão e horários

SAMEJWT preparatório e ensaio Auth integrado/pushce3b00f66;249NodeRoot aprovados. Geral integrada6.435/0/8 já passou, TypeScript/lint sem erros e build completo aprovados (59 avisos da base). AuthHTTPDEV confirmou11/14passos, incluindo expiração e conflito409; interrompido antes da revogação sem causa atribuída. DoisAuthremovidos e cleanupindependenteMCP0resíduos, dados externos/schema preservados; servidor próprio encerrado. Nova tentativa completou14/14HTTP, quatroauditorias, expiração/revogação/409/422, Auth2removidos e cleanupMCPindependente0/schema-baseline preservados. API de ampliações homologada emDEV; continuidade operacional ainda pendente. [Evidência e limites](verificacoes-ampliacoes-auth-dev-d026.json).

## Fechamento e pendência — integração local

Recorte integrado a78c144d9/origem0e6639070: quatroarquivos, INVOKER/ACLauthenticated, lockpai/status e UPDATEfinal+INSERTopcional na mesma transação, sem alterarRLS/policies/constraints. Falha de pendência agora reverte o fechamento e retorna500controlado; zero-row e resultado incerto não disparam integrações. Ordem anterior deSKU/timer e posteriorSheets/VPS/Calendar preservadas. Executor195focais/0,49SQLPG17.5 incluídos,TSescopado0/lint0 e peerRO0; RootleuSQL/diff/metadadosMCPfresh. QA geral da fontea78 concluída:6.498/0/8 em401arquivosPG17.5,TS0/lint0erros59avisos/build0. [QA atual](verificacoes-integrado-fechamento-local-d026.json). Migrationfonte20261210124444 aplicada sóDEVcomo20261210130223 viaMCP; pós-DDLcorpo/owner/INVOKER/path/ACL aprovados, trêsnegativas42501 e rollbacksemDML. Metadata/dados/constraints/RLS/helpers preservados. Naquele marco havia13migrationsDEVcontroladas; apósD027 ecoreOFF são15, enquantoPRODcontinua5. PositivoMatic e concorrência nativa ainda pendentes, semPROD. [Prova](verificacoes-fechamento-local-d026.json).

CON005continuaPARCIAL: timer/cache/SKU prévios e writerslegados fora da transação, sem outbox/idempotência global. Concorrência nativa/recuperação de resposta perdida e positivo Matic legítimo seguem gates; não ampliarwhitelist nem alterarconta real. Reversãoapp mantém função aditiva semuso, semreabrir recebimentos/restaurar dados.

## Checkpoint anterior — cancelamento CAS

CAScancelar974739d96 impede sobrescrever fechamento que venceu a disputa;13casosnovos, peer0 e Root208focais/0/0,TS0/lint0/buildcompleto0 aprovados. Geral6.498 é dafontea78 anterioraestesdoisarquivos; não somar baterias. [ProvaCAS](verificacoes-cancelar-cas-d026.json).

PermaneceEMEXECUÇÃO, com commits enviados àPR#4Draft. HoráriosAPI homologado14HTTP/4audits/cleanup0; falta consumidor operacional com continuidade real. Fechamento+pendência eCAScancelar implementados/testados, SQLpreparadoDEV; faltam positivoMaticlegítimo, concorrêncianativa e coordenação doswriters/recuperação. Semativaçãofuncionários ou nova publicaçãoPROD; aplicaçãoantiga compatívelcom funçãoDEVaditiva, sem restauração/reabertura.

## Limite do positivo Matic

AntesD027, MCPDEV confirmou duas entradas por whitelist sem interseção. Após o alinhamento expressamente autorizado e aplicado, CODE×SQLDEV tem interseção2, Authcorrespondente0 e cadastroativocorrespondente0. O gate remanescente é disponibilizar identidade/cadastro operacional DEV legítimos; alinhamento da lista está concluído. Não criar/promover/impersonar operador para simular aprovação. [Prova](proposta-alinhamento-whitelist-dev-d026.json).

## Continuidade: piloto integrado e desligado

Cliente/HTTP/SAMEJWT e SQL persistido foram integrados e passaram na QA geral. Novo comando no mesmo contexto pode continuar após corte; origem, sessão, perfil, encerramento e epoch são revalidados. Sem flag ativa ou rollout. Recuperação de contexto obsoleto integrada em85130:POST410 pareado confirma rollback daquela tentativa; GET/ausência/incerto nunca liberam pendência, sem replay automático.346focais/60SQL/browser30 aprovados; QA85130 6.723/0/8,TypeScript0/lint0erros59avisos/build0 aprovada. Core instalado somenteDEV/OFF. Faltam Auth/cadastro Matic DEV legítimos, concorrência nativa e integração de cron/middleware/página/auxiliares.

D-027 autorizou e concluiu somente o alinhamento da whitelist DEV à lista operacional CODE=PROD, com reversão ensaiada e pós-check. Nenhuma conta foi criada. A primeira tentativa abortou com rollback intacto por duplicação CRLF no leitor Python; transporte JSON exato corrigiu sem afrouxar guard. Produção não foi alterada.

## Entrega D-028: retomada e leituras antes do fechamento

Retomada SSR mantém wrapper original, módulo, whitelist e capacidade; só prova SQL própria, específica da entidade/sessão/perfil/epoch/origem e primeirorecibo/auditoria pode permitir a página após corte. NovoGET não cria ou renova contexto/atividade. Clockboundary exp/not_after corrigido com93SQL e400SDK/SSR fixtures. Native16 confirmouduasfunções/ACL/body e4negativas semAuth, preservando toda baseline15. FullQA0fe2 aprovada; cron/middleware e caminhos API/RPC/RLS diretos ainda exigem integração antesativação. [Native](verificacoes-retomada-dev-d028.json).

Seis leituras inconclusivas da finalização agora retornam503 antes do primeiroDML:24repros históricos (18sucessos indevidos/6exceções) passaram apóscorreção,77casos de rota/peer0 e geral completa aprovados. Cache/SKU/timer e o trecho inteiro a partir do primeiroDML são byteidênticos ao pai; não é atomicidade global ou outbox. [Prova](verificacoes-finalizacao-leituras-d028.json).

Ensaio real de logout DEV concluído em reserva própria: duas sessões permaneceram após ban1s/unban; localA removeu somente A e globalB removeu a restante. As contagens MCP foram A1/B1 → A1/B1 → A0/B1 → A0/B0. getUser negou400 após remoção; getClaims continuou verificado e não prova sessão viva. DELETE próprio e cleanup independente Auth0/sessões0, demais baselines preservadas. Nenhum email/cadastro/perfil/grant/whitelist/comércio ou PROD alterado.

Guard/runner integrado em5d05539fc/39689121f: **447 testes Node/zero falhas/skips**, sintaxe/lint0, peer sem achados, oito módulos de cache iguais byte a byte. Recibo factual Root corrige falsa negativa por relógios diferentes, sem tolerância/reutilização de reserva. Tentativa1 inconclusiva e recuperação foram preservadas separadamente. Na fonte396, aplicação/SQL eram idênticos à QA0fe2. O ensaio não homologa cron/middleware/SSR/Matic/concorrência de recebimentos nem Auth PROD; esses gates continuam antes de ativar continuidade. [Prova atual](verificacoes-logout-duas-sessoes-dev-d028.json) / [histórico](verificacoes-logout-auth-dev-d028.json).

## Concorrência local e contenção corrigida

Ensaios em PostgreSQL17.12 real isolado confirmaram deltas concorrentes sem perda e reconciliação de comando duplicado. A serialização entre usuários/recebimentos distintos por locks comuns de perfil/módulo foi corrigida com dois FOR SHARE, preservando o bloqueio de alterações administrativas durante o comando. Baseline3casos, pós-correção5 e rollback/compatibilidade3, com PIDs/bloqueios e sobreposição reais; Auth/whitelist/clock permanecem simulados nessa fixture, sem positivo Matic real.

Migration170641/commit1e738 aplicada somenteDEVcomo171546, OFFepoch1.93SQLPG17.5,TypeScript/lint e peer aprovados; pós-MCP confirmou apenas o corpo previsto e uma entrada de histórico, preservando134outrasfunções, tabelas/policies/ACL/dados e histórico anterior. Três negativas reais aprovadas. Produção permanece inalterada; a QA geral6.834 e447Node são do estágio anterior e não são atribuídas à nova migration. [Prova/rollback](verificacoes-locks-contexto-dev-d028.json).

## Snapshot e fronteira de escrita — checkpoint local

Snapshot integrado7be1/78a: cache/SKU/timer/fecho/pendência na mesmaTX, comparação sob locks, reader JSON escalar e rollback para NULL.234focais/0/0 e peer0; cinco cenários PG17.12 aprovados com nove amostras reais de bloqueio. SQL LAB passou41SQL17.5, oito dirigidos e cinco concorrentes PG17.12, baterias separadas. Auth/Matic/clock simulados; não é homologação operacional remota. [Provas](verificacoes-fronteira-snapshot-nativo-d028.json).

Snapshot aplicado somenteDEV184811 apósQA completa; pós-MCP confirmou2RPCs novas,135anteriores/dados/metadados/histórico intactos,6negativas42501 e pósidêntico. [DEV](verificacoes-snapshot-dev-d028.json). DEV18controladas/OFFepoch1. HTTP894a integrado/peer0/394Rootfocais; LAB não é migration nem foi aplicado remoto. A integrado28f/4af elimina timer/pausa SSR posterior só no piloto6:320owner/412Rootfocais/doispeers0runtime e15cenários NativePG17.12+4checksrollback/compat, fixtures explícitas. A184430 aplicada somenteDEV192923 após QA completa5ffd;136outrasfunções/dados/metadados/histórico preservados,3negativas/pósidêntico,coreOFFepoch1. DEV agora19controladas; PROD não alterado. Bmanual em preparo; demaiswriters/horárioDB+HTTP/cron/middleware/AuthMaticreal/outbox seguem gates. Nenhuma nova publicação/ativaçãoPROD; CON005 parcial.

## Pendências reais e próximos passos

- Integrar e homologar consumidores de horário/sessão e seu início persistido por comando real. A UI preparatória já passou QA local, mas fixtures não homologam sessão/ator/RPC reais nem continuidade fora do horário. Preservar conclusões legítimas e impedir novos inícios fora da janela.
- Conservar C publicado sob legado padrão:60SQL17.5,208decisões por fase,112dependências,QA4.731/0/8+TS/lint/build e aplicação PROD verificada. Recuperação leave-additive mantém RESTRICT/histórico; não ativar matriz ou extrapolar para consumidores futuros.
- A6 AUT-002: QA da fonte 641563999 com 4.888/0/8, TS/lint sem erros, 60 avisos e build aprovado. HEAD 771f3fcd1 alinhado à main C sem alteração de runtime; isso não é uma nova QA. Falta o positivo nativo da whitelist legítima. A conta técnica Auth disponível não é whitelisted; não modificar a lista para forçar teste. SQL deve preceder app, sem concessão ou nova exigência de perfil/módulo.
- **Recuperação/A3 concluída:** URL confirmada, recorte de três arquivos alinhado à A7,4.835/0/8 e checks completos aprovados, PR#13 publicada e pós-checada. A entrega de email real não foi ensaiada. [Prova](verificacoes-pos-publicacao-a3-d026.json).
- CON-001 continua parcial; CON-005/006/DES-002, finalização/outbox, Matic representativo, caminhos diretos RLS e provedores reais têm gates próprios. Dependências mantêm17entradas prod e28incluindoDEV; os67URLs dos17remanescentes coincidem com a baseline, sem alertas novos demonstrados por essa comparação. Risco residual aberto; zeroCritical não significa segurança e não aprova upgrades. [Triagem seletiva](DEPENDENCIAS.md).
- Não há nova decisão humana solicitada sobre D-026. A ativação em funcionários permanece reservada à revisão posterior, conforme pedido do usuário.

Nenhuma fase inteira foi encerrada apenas por integração parcial. Crons, webhooks, whitelist Matic, escopos, autoria, prazo, estado e sigilo permanecem sob seus contratos. O log legado congelado não recebeu novas entradas.

## Checkpoint histórico de preparação — D-014

Atualização09/12/2026: direção arquitetural aprovada (D-014); preparação/estabilização executada. DEV recuperado; worktree DEV isolada; uma migration aditiva DEV aplicada e SGI preservado; TS0/lint0/4532 testes+25SQL aprovados/build completo. Catálogo revisado41páginas/131capacidades/92chaves. Reconciliação integral e homologação por módulo têm limites explícitos. Entradas abaixo preservam a auditoria histórica; evidências daquela preparação em [PREPARACAO-BASE](PREPARACAO-BASE.md), [VERIFICACOES](VERIFICACOES.md), [DEPENDENCIAS](DEPENDENCIAS.md), [CONTRATOS-PERMISSOES](CONTRATOS-PERMISSOES.md) e STATUS. Naquele marco, a implementação estrutural de permissões ainda não estava autorizada/ativada; os avanços posteriores estão no checkpoint D-026 acima. PR#4 permanece Draft.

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
