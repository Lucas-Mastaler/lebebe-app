# Plano — Evolução de permissões, desempenho e confiabilidade

**Estado do planejamento:** DEFINIDO — rodada D-030 encerrada tecnicamente; homologação/integrações externas e ativação real reservadas, com gates por pacote.

## Meta D-030 — R-01 a R-05: rodada encerrada

- [x] Registrar autorização DEV, conferir Git/worktrees/PR/PROD e integrar as frentes sem DDL concorrente.
- [x] R-01: preparar identidade Auth Matic exclusiva e homologar tecnicamente os fluxos autenticados reais, incluindo corte, negações, concorrência, perda de resposta e reconciliação; limpar/desativar recursos próprios.
- [x] R-02: extrair LAB+A para migration própria e concluir controles/Snapshot/auxiliares/cancelamento/origem/leituras; aplicar12migrations de produto apenasDEV após ensaios/peer/MCP; preservar histórico aplicado.
- [x] R-03: integrar HTTP/SSR/middleware/SAMEJWT/RPC/RLS por entidade; GET read-only e catálogo relacionado; cron DEV com segredo próprio/auditoria sem falsa revogação. Confirmar com Auth real.
- [x] R-04: concluir protocolo atômico dos writers, recálculo/polling/late writes e outbox/claim/ACK/reconciliação sem retry incerto; executar mocks/PG17.12 e homologação Auth DEV dos efeitos locais.
- [x] R-05: preparar matriz92/460células,88valores+4pendências por perfil, comparação/auditoria/reversão/checklist, sem concessões reais.
- [x] Publicar somente pacote mínimo independente PR14, condição de segredo obrigatório do cron+13testes; main b51e62626 e production READY; sem DDL/config/flags DEV.
- [x] Consolidar QA7830/0/8 (geral+correção de contrato+13testes novos, sem alterar runtime); Node809/0; TS/lint/build aprovados. Atualizar Harness/commits/PR4Draft/deployment bloqueado.
- [x] Encerrar Auth/sessões/fixtures próprios, restaurar whitelist e remover schema temporário/envs de teste; preservar5históricos imutáveis revogados e cadastro/perfil inativos, coreOFFepoch11.
- [ ] Aceite operacional humano Matic e homologação visual real.
- [ ] Integração externa completa do app com Sheets/VPS/Calendar em sandbox e credenciais legítimas isoladas.
- [ ] Homologar4chaves/16células técnicas de Negociações/Datas nos contratos operacionais compatíveis; RPCs ausentes no DEV e Apps Script sem sandbox.
- [ ] Revisão expressa do responsável e rollout funcional por módulo após gates; ativação em funcionários permanece reservada.

As pendências restantes são de homologação/infraestrutura externa e revisão reservada. Não constituem autorização para publicar a PR4 inteira, abrir auditorias ou mudar regras D-026. [Estado vigente](STATUS.md), [QA](verificacoes-integrado-final-d030.json), [Auth e cleanup](verificacoes-homologacao-final-dev-d030.json).

## Encerramento desta rodada — D-029

- [x] Registrar a fronteira aprovada: somente timer/pausas manuais, concorrência do Recebimento e horários/continuidade HTTP+banco já em implementação.
- [x] Concluir e integrar os recortes viáveis; corrigir somente bloqueadores do funcionamento/aceite atual. Demais achados serão tarefas posteriores.
- [x] Executar testes dirigidos necessários e regressão geral final sobre a versão consolidada, com evidências e limites explícitos.
- [x] Atualizar Harness, publicar commits e atualizar PR #4, preservando bloqueio de deployment automático. Evidências30cfedbb1 enviadas; corpo Draft conferido integralmente, fonte funcional66d inalterada.
- [x] Consolidar os nove pacotes publicados e as pendências específicas, distinguindo dependências do usuário, identidade operacional, integração externa e homologação humana.
- [x] Encerrar esta rodada em estado seguro e retomável, sem exigir conclusão integral do projeto, publicação crítica ou ativação das permissões reais. R-01–R-05 registradas, revisão independente final0achados materiais e ambiente isolado próprio limpo.

## Lote técnico D-028 em execução

- [x] Reproduzir/corrigir seis leituras inconclusivas de finalização em99ee3b3ce:53antigos/24falhas antes,77/0 depois e lint0; nenhum DML/provedor real.
- [x] Integrar consulta factual de retomada e SSR302/0fe2,400focais/93SQL/peer0;NativeDEV16reader153412/OFF e4negativas,semAuth/DML. Fimexp/not_after no instante de decisão corrigido em4casosON/OFF após2repros falsopositivos históricos.
- [x] FecharQA0fe2:6.834/0/8 em409arquivos,TypeScript0/lint0erros59avisos/build0; provas distintas e peer0.
- [x] Preparar/revisar guard+runner fechado de logout Auth isolado: sete arquivos, peer sem achados, 447 testes Node integrados/zero falhas/skips após recibo factual; sintaxe/lint aprovados e oito módulos de cache iguais byte a byte. Modos antigos preservados.
- [x] Concluir ensaio nativo de duas sessões DEV em reserva independente: MCP A1/B1 antes e após ban/unban, A0/B1 após localA, A0/B0 após globalB; DELETE próprio e cleanup independente Auth0/sessões0, baselines intactas. Tentativa1 inconclusiva e recuperação preservadas; falsa negativa de relógio corrigida por recibo factual, sem tolerância/replay.
- [x] Comprovar concorrência em PostgreSQL17.12 local:3casosbaseline/5apóscorreção de locks/3checksrollback; preservar Auth simulado separado do nativoDEV. Migration170641 aplicada DEV171546/OFFepoch1,93SQL/TS/lint/peer aprovados e3negativas reais.
- [x] Integrar snapshot7be1/78a: cache/SKU/timer/fecho/pendência na mesmaTX,234focais/0/0, peer0 e cinco cenários PG17.12/0 com nove bloqueios reais. Migration posteriormente aplicada sóDEV184811; CON005 global não encerrado.
- [x] Ensaiar fronteira SQL LAB4b174:41SQL17.5/0, oito dirigidos e cinco concorrentes PG17.12/0, sem remoto. LAB não é migration, flagsOFF.
- [x] QA snapshotdd505:6.960/0/8,TS/lint/build0; aditivo aplicado sóDEV184811,135anteriores/dados/metadados preservados,6negativas42501 e coreOFFepoch1.
- [x] Integrar HTTP894a:10paths/peer0/394Rootfocais; decisão delta6 autoritativaSQL/PT410 preservada.
- [x] QA conjunta5ffd:7.096/0/8 em414arquivos,TS/lint/build0;59avisos da base.
- [x] Integrar LAB+A66d e ensaiar conjunto local:102SQL17.5/13cenáriosPG17.12/12amostras;QA7199/0/8+TS/lint/build,Node563. Não é migration nem homologação remota, flagsOFF.
- [x] Integrar A28f/4af delta6+timer/pausa na mesmaTX:320owner/412Rootfocais/peer0;15cenários PG17.12 e quatro checksrollback/compat. LAB agora aborta em6diferente, sem adaptação automática.
- [x] QA5ffd e revisãoABI6 aplicada sóDEV192923/OFFepoch1:136outrasfunções/dados/metadados/histórico preservados,3negativas e pósidêntico. Não é aditivoPRODgenérico. Falha4af de teste preservada/corrigida.
- [x] Concluir Bmanual023edf/59c4,188dirigidos/Native5/12amostras;aplicado sóDEV205345 com pré/pós/6negativas/coreOFF. Demais writers/outbox/idempotência externa separados em R-04, sem proibir manutenção fresca por inferência.
- [ ] R-01/R-02/R-03 posteriores: homologação operacional, migration implantável e logout/auxiliares antes de qualquer ativação; fora do fechamento D-029, sem skip global ou APIinventada.

## Marco vigente D-021/D-022

As restrições históricas abaixo são lidas à luz da autorização mais recente D-022. Checkboxes das fases inteiras não são encerrados por homologação parcial.

### Complemento operacional D-026

- [x] Registrar as decisões humanas sobre continuidade, exceções de horário, Pedidos, laboratórios, desativação e concessões iniciais editáveis; ativação real permanece posterior.
- [x] Atualizar contratos/matriz/proposta/aceite D-026;460células preservadas, proposta92/88valores+4Ptécnicos porperfil/zerodependênciasinválidas, gerador seminferência de direitos. Nenhuma carga real.
- [ ] Integrar evidência de comando efetivamente aceito, ator/entidade/etapa/sessão e consumidores de continuidade; persistência/API/UI de ampliação estão preparadas nos recortes abaixo, sem liberação por página aberta.
- [x] Implementar localmente avanço por etapa D-013/cba6cfce4,282dirigidos/TS/lint aprovados e contratos preservados; geral/build do integrado cobertos pela QA941, publicação funcional própria continua pendente.
- [x] Integrar seiscontroles, consulta ConfigDatas e custos no mesmo resolvedor UI/API,92registros candidatos. Geral histórica3fb:6.395/0/8 em399arquivosPG17.5,TS0/lint0erros59avisos/build0;6029=6.254 e062=5.869 são históricos separados, sem ativação real.
- [x] Implementar bloqueios dos quatro laboratórios no servidor, inclusive middleware exato Datas:44dirigidos/peerRO/lint semerros, componentes operacionais intactos. A4 publicado emPR9/mainf564/deploymentREADY, pós-check4labs404/Auth200/logs0; semDDL/rollback.
- [x] Revalidar lifecycle/compatibilidade/ACL/recuperação de C:60SQLPG17.5,208decisõesporfase/112deps,4blobsGitLF e QA4.731/0/8+TS/lint/build. Publicado PR11/maina0c904edc/READY,4PRODmigrations conferidas e pós-check amostral aprovado; zero grants/modoaplicado.
- [x] Regredir/preparar/publicar nove pacotes A/B1/A2/B2–B5/A4/A5/C/A7/A3 sob gates próprios, sem ativação automática da matriz. Dezesseis migrations DEV (15aditivas+1alinhamentoautorizadoD027) e cinco PROD (quatroC e umaA7), sem rollback de publicação executado.
- [x] Preparar UI individual de ampliações em DEV local/SA/alvos sintéticos, mesmo parser, sem consumidores:7arquivos/6fce5d146 integrados941c340f5;152focais/58browser mocks desktop/mobile, duas capturas inspecionadas, zero chamadas reais.
- [x] Canonizar A3 em3bf e integrar3fc:66focais/4.779isolados/TS/lint/build aprovados; não publicar nem enviar email até confirmar URL pública e gates próprios.
- [x] Preparar/revisar SQL role/status609c2f671:37SQLPG17.5/TSescopado/lint0/peer; aplicar exclusivamenteDEV20261210071635 com pós-DDL, sem alterar trigger/corpos do app. Ensaio nativo rollback aprovado/limpo, A7/PROD ainda sujeitos a QA/preflight de release.
- [ ] Fechar positivo nativo/aceite A6; A3/A7 publicados e pós-checados sob gates próprios; manter consumidores de horário/sessão sem ativação até homologação própria.
- [x] Homologar A7/AuthHTTPDEV no candidato6c: oito passos401/403/200 e quatro auditorias, restauração/cleanup independente zero; preservar primeira falha de transporte e diagnóstico anônimo separado. Não é publicação nem consumidor de horário.
- [x] Checkpoint3fb: geral6.395/0/8 em399arquivosPG17.5,176Node separados, TS0/lint0erros59avisos/build0. Plano puro de finalização3fb sem consumidor,31novos/66focais e peerRO0; não encerra atomicidade ou homologa Auth/provedor de Recebimento.
- [x] Integrar SAMEJWT preparatório e9a885778 e ensaioAuthce3b00f66;249NodeRoot/0 e peerRO, sem consumidor/ativação.
- [x] Integrar fechamento+pendênciaa78c144d9,195focais49SQL17.5incluídos/peer0/TSescopado-lint0;CON005parcial,SQLantesapp obrigatório.
- [x] IntegrarCAScancelar974739d96:predicadoestadoaberto/retornolinha/0row400;106focaisexecutor/peer0,Root208focais/TS0/lint0/build0 nafonte974.
- [x] Aplicar sóDEV20261210130223/fechamento+pendência; pré/pós/ACL/3negativas42501/rollbacksemDML aprovados, baseline/schema/helperiguais.
- [x] ConcluirQAgerala78:6.498/0/8PG17.5,TS0/lint0erros59avisos/build0; provas registradas.
- [ ] FecharpositivoMaticlegítimo/concorrêncianativa/recuperação; sem publicaçãoPRODaté gates próprios.
- [x] Concluir AuthHTTPDEV de ampliações14/14,4auditorias,expiração/revogação/409/422 e cleanupindependente0/baseline-schema inalterados. Tentativa1 incompleta e causa indeterminada preservadas; não homologa consumidor operacional.
- [x] Integrar consumidor deampliações noaccess-window sobflagDEVfechada;127focais/TS0/lint0/peer0,sempadrãoPRODnovo/cron/continuidade.
- [x] Integrar piloto SQL/HTTP/SAMEJWT/cliente com contexto persistido; geral ea3246.695/0/8,TS/lint/build aprovados e browser18; naquele checkpoint mantinhaOFF e ainda não haviaDDLcore; aplicação posteriorOFF registrada abaixo.
- [x] Recuperar contexto obsoleto em055995f90/85130bb88:346focais/60SQL/browser30/peer0; sóPOST410 pareado permite reset, incerto preservado.
- [x] Instalar núcleo exclusivamenteDEV/OFF20261210144441;12funções/ACL/4privadas/2triggers,baseline integral preservada e4negativas semAuth/DML.
- [x] Concluir QA85130:6.723/0/8,TS0/lint0erros59avisos/build0; browser30 e peer aprovados, árvoresfuncionais idênticas após scriptfac7.
- [ ] Completar positivoMatic/concorrência nativa/cron/guards antes de ativar continuidade ou preparar release crítica.
- [x] Fechar QA integrada da fontece3:6.435/0/8 em400arquivos,249Node separados, TS0/lint0erros59avisos/build0; evidência versionada.

- [x] Integrar os recortes confirmados 4D/4E/4F/4G ao mesmo resolvedor, com entrada explícita, whitelists e regras operacionais preservadas.
- [x] Ensaiar/aplicar individualmente em DEV OS com versão, criação atômica/idempotente e controle administrativo transacional; preparar a conferência canônica ausente sem replay.
- [x] Homologar Promoções com repositório/Storage DEV real, compensação/reconciliação e limpeza; Auth sintética com negação/concessão/revogação na mesma sessão.
- [x] Encadear Auth DEV real, capacidades, HTTP Next e CRUD/Storage privado de Promoções; cleanup MCP dirigido e escopo expirado, sem levar gerador UUID fixture ao produto.
- [x] Contratos positivos 4A/4C com provedores simulados, incluindo timeout/erro/concorrência; sem equiparar ao provedor operacional.
- [x] Corrigir CON-002/010 no editor legado e catálogo administrativo; browser desktop/mobile com respostas fora de ordem e falha explícita.
- [x] Implementar recortes CON-003/004/008/011/012 e DES-001/003/004/005/007 com limites registrados no relatório.
- [x] Preparar proposta local de carga das 75 capacidades integradas e ensaio puro de canário/comparação/reversão; nenhuma conexão de ativação operacional.
- [x] Concluir regressão geral/build do candidato integrado, evidência sanitizada e commits por finalidade; publicação documental na PR #4 em fechamento.
- [x] Encerrar avaliação/publicação dos nove pacotes já entregues sob D-022, incluindo C/PR11, A7/PR12 e A3/PR13. Isso não encerra as fases inteiras nem libera A6 ou consumidores futuros.
- [x] Publicar A e B por PRs5/6 e deployments separados, sem migration PROD; pós-check A aprovado.
- [x] Concluir consulta autenticada pós-B após login normal/devolução do navegador pelo usuário: Filtrar e paginação200,142 resultados/20 linhas, console0 e MCPerror/fatal15min sem linhas; C e próximos pacotes seguem com gates próprios.
- [x] Extrair candidatos locais B2 e B3 sobre a produçãoad7ea5442, sem gates4F ou estruturas DEV, com testes de paridade/contagem e QA completo próprios; sem publicação.
- [x] Encerrar checks dos candidatos B4/B5 após as regressões de resposta lenta/erro isolado/sinal de sincronização; manifestos separados, nenhuma publicação desses candidatos até este marco.
- [x] Integrar oito complementos confirmados para83 capacidades, preservando sete P/duas fora dos lotes e rollout conjunto NFe sem AND de concessões.
- [x] Ensaiar e aplicar somente DEV vínculo de perfil e unidades transacionais; conferir ACL, rollback integral e limpeza sem Auth/promover contas.
- [x] Demonstrar concorrência real do perfil CAS via SQL MCP/PostgREST HTTP com PIDs distintos e sete amostras de espera; segunda escrita40001, uma auditoria, limpeza dirigida zero.
- [x] Corrigir destino HTTP não confiável da auditoria no candidato; writer server-only,19 calls preservadas,113 testes dirigidos e revisão independente.
- [x] Aprovar TypeScript/lint/geral/build do integrado83/RPCs/writer:5.456/0/8,27Node,TS0/lint0erros59avisos/build completo; proposta83 regenerada. Atualização documental/PR em fechamento.
- [x] Extrair/publicar A2 pela PR7/mainc746 sem CON-009/gates DEV/DDL;4.658/0/8,TS/lint/build/Preview/smoke e pós-check Auth/adminAPIs200/console0/logs0.
- [x] Compor/publicar B2–B5 emPR8/mainc5acb6e9b:12arquivos,4.694/0/8,163dirigidos/TS/lint/build/Preview; pós-check autenticado de quatro rotas/logs amostrais, semDDL/rollback.
- [x] Integrar/revisar/ensaiar CON-001 role/status inicial emDEV:5554casosúnicos/0/8+TS/lint/build no recorte, migration20261210024906 e rollback/resíduoszero. A limitação histórica do path PROD motivou o delta609 abaixo; não é claim global de todos writers.
- [ ] CON-001 legado, CON-005/006, DES-002, homologação Matic representativa, provedores reais e versões de dependências continuam com gates próprios.
- [x] Integrar CON005-A0c352edab/b82b1f422: pré-validar volumes/normais/OS/pausas antes do flush/SKU e negar leituras desconhecidas com503 diagnosticável; peerRO e150casos Root/0falhas em6arquivos. Não encerra CON005: timer/manual, concorrência, erros DML e Matic nativo continuam pendentes.

Fundação estrutural autorizada em D-016. Interface administrativa isolada autorizada em D-017; D-020 autoriza integração funcional e aplicação somente em alvos sintéticos isolados. Checkbox concluído significa entrega verificada, não autorização de mudança futura. Não há estimativa de prazo. A fundação anterior está em FUNDACAO-IMPLEMENTADA.md; a entrega vigente D-020 está em CONTINUIDADE-D020.md. Propostas operacionais não aprovadas continuam propostas.

## Ordem recomendada

Preparação/reconciliação → estabilização/triagem (F0B) → arquitetura/contratos/núcleo → interface → migração por módulo → confiabilidade → desempenho → homologação → publicação controlada. Não é necessário renumerar F1–F8. Pequenas correções P1 podem seguir em paralelo depois de aprovadas, com reserva de arquivos.

AUT-004/005, CON-002/007/009 e mocks/tipagens são candidatos a entregas pequenas. Atomicidade Matic, RLS, whitelist e sigilo exigem aprovação específica e regressão crítica. DEP-001 merece triagem própria prioritária, sem upgrade indiscriminado.

Dependências: F0→F1→F2; F2 permite F3 e lotes F4. F5 deve anteceder otimizações dos mesmos fluxos. F6 depende de baseline e paridade. F7 valida cada lote e o candidato; F8 exige autorização própria.

## Fase 0 — Diagnóstico e preparação dos ambientes

**Objetivo:** Consolidar as evidências e preparar um ambiente compatível com a base de implementação.

**Dependências:** Revisão humana; responsável do DEV; projeto SGI e releases de Promoções/Recebimento.

**Escopo:** Diagnóstico revisado; preparação autorizada em D-014 e executada parcialmente. Disponibilidade DEV/base/configuração e um aditivo confirmados; equivalência integral e homologação por módulo continuam abertas, conforme PREPARACAO-BASE.

**Tarefas:**

- [x] Ler Harness, conferir Git/worktrees, projeto equivalente e atividades concorrentes.
- [x] Inventariar 40 páginas, 130 capacidades/fluxos, 189 arquivos de API e suas dependências.
- [x] Mapear autorização atual e consultar metadados/configuração funcional do PROD pelo MCP.
- [x] Identificar DEV e registrar a indisponibilidade SQL após três tentativas, sem intervir no ambiente.
- [x] Executar verificações locais seguras e 25 testes SQL em memória; documentar falhas e limitações.
- [x] Produzir matriz, arquitetura, proposta administrativa, achados, cobertura e plano para revisão.
- [x] Registrar aprovação da direção arquitetural/recorte em D-014; naquele checkpoint D-004/D-007/D-013 estavam pendentes e foram resolvidos posteriormente em D-026.
- [ ] Cumprir a preparação específica de AMBIENTES: disponibilidade/reserva DEV, catálogo atual, manifesto aditivo, configuração isolada e validação de recuperação.
- [x] Confirmar SHA main/PROD 9ea091ef7, já contendo Promoções/Recebimento/Upstash; preservar branches/diffs sem integrar projetos alheios.
- [x] Recuperar SQL/health DEV, capturar metadados comparáveis e confirmar intenção SGI.
- [x] Configurar worktree/env DEV ignorado, guards e integrações externas bloqueadas.
- [x] Ensaiar e aplicar exclusivamente aditivo DEV de categorias; validar RLS/ACL/SGI intacto.
- [ ] Fechar equivalência de conteúdo restante e pacotes específicos Prancheta/Promoções/Matic antes de homologação remota de cada módulo.

**Arquivos envolvidos:** Documentos deste projeto; futuramente configuração de teste ignorada, manifesto de migrations e fontes conflitantes apontadas em AMBIENTES. Configurações autorizadas estão em scripts/dev-safety, instrumentation, package e environments/supabase-dev; env real nunca versionado.

**Riscos:** Local aponta para PROD; DEV contém evolução SGI; replay histórico e reset do banco compartilhado são inseguros.

**Entregáveis:** Diagnóstico revisado, manifesto de equivalência por objeto, SHA candidato, ambiente isolado e evidências por alvo.

**Testes:** SELECT e catálogos DEV em READ ONLY; comparar funções/assinaturas/ACL, constraints, índices, policies, triggers, Auth e Storage. Ensaiar o pacote incremental em PostgreSQL efêmero com fixtures.

**Critérios de aceite:** Alvo DEV explícito e saudável, diferenças intencionais SGI preservadas, integrações de teste separadas e restauração ensaiada sem dados pessoais.

**Estratégia de reversão:** Descartar temporários próprios; reverter somente configuração de teste. Restauração DEV, se necessária, é dirigida e coordenada, nunca reset global.

**Condição para avançar:** Aprovação da proposta. Fase 1 e testes puros podem começar em paralelo à preparação DEV após autorização; integração remota espera a prontidão do ambiente.

## Fase 0B — Estabilização técnica antecipada

**Objetivo/escopo:** fechar baseline técnico local antes do novo sistema de permissões; somente falhas comprovadas e correções localizadas, sem mudar regra operacional.

- [x] Repetir TypeScript/lint/testes/build na base candidata publicada, preservando baseline separado da auditoria antiga.
- [x] Corrigir tipos/mocks/fixtures/const/efeito de aviso local; manter validação de motivo e DTO/motor existentes.
- [x] Construir provider de email somente ao enviar; testar payload/erros/import sem chave.
- [x] Typecheck aprovado; lint sem erros; suíte geral e SQL em memória aprovados; build completo aprovado.
- [x] Triar23 alertas/árvores/versões/uso; nenhuma dependência/lock atualizados.
- [x] Consolidar alias de Clientes, delta Promoções e contrato/modelo aditivo sem ativar autorização.
- [x] Atualizar evidências/Harness e preparar commits por finalidade na PR Draft.

**Dependências:** SHA9ea091ef7 e isolamento local; não depende de promover SGI nem de executar integrações reais. **Arquivos:** fontes/testes listados em PREPARACAO-BASE e diff; scripts/dev-safety; env ignorado; documentos. **Risco:** mock encobrir falha real/alterar regra para teste; proibido remover assertions ou desabilitar checks. **Entregáveis/testes/aceite:** baseline por alvo, zero erros TS/lint/testes e build concluído; limitações de DEV/8skip explícitas. **Reversão:** reverter commits técnicos por finalidade; conservar tabela DEV aditiva sem dados e worktrees externas. **Avanço:** revisar catálogo/contratos e autorizar arquitetura estrutural; gates remotos pendentes não liberam módulos incompatíveis. Dependências podem ser planejadas em paralelo, mas nenhum upgrade sem pacote/versão aprovado.

## Fase 1 — Catálogo e arquitetura de permissões

**Objetivo:** Definir e materializar um catálogo estável, reaproveitando perfis, módulos e escopos existentes.

**Dependências:** Fase 0 e decisões D-003, D-004, D-010 e D-011; DEV disponível para integração SQL.

**Escopo:** Modelo aditivo com um perfil por usuário, permissões de módulo preservadas e capacidades de negócio adicionais.

**Tarefas:**

- [x] Revisar as 92 chaves propostas, dependências, capacidades herdadas e entradas alternativas em OR.
- [x] Materializar src/lib/auth/permissoes-app.ts e catálogo tipado com descrições, sensibilidade, ordem, rastreabilidade e modo inicial legado.
- [x] Manter APP_MODULES/NAVIGATION_GROUPS; representar Hub gestão→visualização e a restrição fixa de custos sem ampliar concessões.
- [x] Preparar/ensaiar migrations aditivas; validar FK, UNIQUE, ACL/RLS, versões e índices; aplicar exclusivamente no DEV conforme D-016.
- [x] Definir contexto por requisição, DTO compacto e atualização/invalidação isolados da sessão.
- [x] Gerar proposta revisável por perfil/override, dependências/restrições e diferenças; nenhuma carga efetiva aplicada.

**Arquivos envolvidos:** Novo catálogo/tipos/testes propostos; src/lib/auth/modulos-app.ts, src/types/supabase.ts e futuras migrations novas.

**Riscos:** Herança ambígua, ciclos, concessões excessivas, múltiplos perfis introduzidos sem requisito e perda de gates de objeto.

**Entregáveis:** Catálogo aprovado, contrato de decisão, desenho SQL validado localmente e carga de compatibilidade revisável.

**Testes:** Chaves únicas, dependências existentes e sem ciclos; fixtures de ausência/deny/override e regras de dados sensíveis; DDL em PostgreSQL isolado.

**Critérios de aceite:** Nenhuma capacidade remove janela, unidade, autoria, status, prazo, whitelist ou sigilo. Módulo aplicado nega capacidade ausente; novos módulos continuam sem concessão automática.

**Estratégia de reversão:** Não consumir tabelas novas até ativação; catálogo antigo continua funcional. Manter schema aditivo sem efeito no modo legado.

**Condição para avançar:** Aprovação do contrato e dos aditivos; integração no DEV somente sob autorização própria e com evidência de prontidão.

## Fase 2 — Núcleo de autorização e atualização de sessão

**Objetivo:** Preparar todas as camadas para resolver e impor a mesma política.

**Dependências:** Fase 1; definição da janela de API e das exceções operacionais; DEV isolado para integração.

**Escopo:** Resolvedor, adapters, contexto, DTO, provider cliente, auditoria e modos de migração.

**Recorte D-016 entregue:** resolvedor puro/adapters opt-in; contexto por requisição; DTO/provider isolados; RPC transacional/auditoria e versão; modos testáveis com aplicação bloqueada no banco; 81 testes novos. Os checkboxes de integração abaixo permanecem abertos onde exigem mudar consumidores atuais ou decidir política operacional. Não interpretar a preparação como migração funcional. Gate de build completo concluído em D-017; detalhes atuais em INTERFACE-IMPLEMENTADA.md.

**Tarefas:**

- [ ] Implementar resolvedor puro e adapters checkPermission/requirePermission propostos, reutilizando autenticação na mesma requisição.
- [ ] Adicionar a tabela de verdade e tratar erros de exceções/delegação conforme AUT-004/005, em entregas mínimas aprovadas.
- [ ] Compartilhar permissões no cliente com versão, invalidação após administração, foco e logout; manter backend como autoridade.
- [ ] Salvar concessões e auditoria em transação com versão esperada e conflito 409.
- [ ] Criar modos explícitos legado/comparação/aplicação por módulo, sem payload comercial nos logs.
- [ ] Mapear caminhos diretos de cada lote em RLS/RPC/Storage; service_role não herda RLS e não pode confiar em concessão enviada pelo cliente.

**Arquivos envolvidos:** src/lib/auth/module-access.ts, api-auth.ts, access-window.ts, superadmin-users-access.ts, hooks/usePermissoes.ts, /api/me/permissoes, /api/superadmin/*, helpers de contexto e migrations aprovadas.

**Riscos:** Cache obsoleto, erro tratado como ausência, grants que mantêm outro caminho e janela interrompendo operação legítima.

**Entregáveis:** Núcleo testado, auditoria atômica, atualização de sessão e evidências de comparação com a decisão anterior.

**Testes:** Tabela de verdade de ARQUITETURA; integração SQL por anon/authenticated/service_role, contexto inválido, unidade/autoria e versão concorrente; chamadas diretas de API.

**Critérios de aceite:** Falha de leitura nunca concede; revogação vale no servidor; Início continua disponível ao usuário ativo sem perfil; comparação não muda o resultado entregue.

**Estratégia de reversão:** Retornar o lote ao modo legado e à aplicação anterior, preservando schema aditivo/auditoria. Não abrir policies para recuperar a tela.

**Condição para avançar:** Piloto sem divergências não aprovadas e carga de compatibilidade revisada.

## Fase 3 — Interface administrativa de perfis

**Objetivo:** Administrar as capacidades com matriz compacta, edição direta, busca/agrupamento e salvamento único (D-018).

**Dependências:** Contrato de catálogo/API da Fase 2 estável; proposta visual documentada revisada.

**Escopo:** Evolução da interface existente, mantendo Perfis superadmin-only e horários separados.

**D-017:** editor local/fixtures/testes/build entregue. Aceite visual concluído em D-019, com parada expressa solicitada pelo usuário; homologação autenticada pendente, sem autorização para iniciá-la agora. RPC integrada e ensaiada em SQL sintético, com correção ainda local e perfis existentes somente leitura. A tarefa de persistência/homologação abaixo permanece aberta por esse limite. Matriz revisada sem carga.

**Tarefas:**

- [x] Compor INTERFACE-PERFIS com componentes reais do Design System, grupos/páginas expansíveis, contadores e busca local.
- [x] Implementar seleção coletiva de escopo explícito, estado indeterminado, descrições e dependências.
- [x] Associar respostas ao perfil selecionado, cancelar resultados antigos e impedir save do conjunto errado (CON-002).
- [x] Preservar edição em erro/conflito, apresentar quantidade de mudanças e tratar 409 sem sobrescrever automaticamente. D-018 remove a revisão/modal pré-save.
- [x] Reformular a composição em matriz compacta, classificação sem CRUD fictício, mixed visual, expansão por página e seleção coletiva filtrada; detalhes técnicos secundários.
- [x] Aplicar alterações/dependências inequívocas localmente sem modal, reaproveitar alternativas válidas e oferecer escolha inline em ambiguidade; manter persistência/lock/versão existentes.
- [x] Concluir validação visual final, capturas desktop/mobile/expandida e checks da reformulação D-018; entrega para revisão na PR Draft, sem iniciar piloto.
- [x] Refinar hierarquia em três níveis, remover expansões somente de acesso e substituir informação inline por balão oficial com texto simples; conferir recuos/colunas, páginas abertas/fechadas, mobile e save direto.
- [x] Obter aprovação visual do usuário e registrar no Harness (D-019, 09/12/2026); parar sem iniciar a próxima etapa.
- [x] Salvar pelo contrato transacional em alvo sintético; Auth real DEV/cookies SSR, persistência/revogação, dependências 422, dois administradores concorrentes 200/409 e auditoria confirmados em D-020. Janelas, overrides e restrições administrativas preservados; sem nova delegação operacional.

**Arquivos envolvidos:** src/app/superadmin/PageClient.tsx, _components/PerfilEditor.tsx, endpoints de permissões/janelas e composição local/testes. Não alterar src/components/ui/*.

**Riscos:** Editar o perfil errado, seleção coletiva ambígua, perda de edição e falhas de teclado/mobile.

**Entregáveis:** Editor com revisão de diferença/versão, feedback e instruções concisas para o gestor.

**Testes:** Critérios de INTERFACE-PERFIS: busca/alterados/dependências, teclado/foco/checkbox mixed, A lento→B rápido, duplo clique, 403/409/500 e preservação de edição; E2E técnico em DEV.

**Critérios de aceite:** Filtrar/expandir/cancelar nunca altera direitos; não há save com contexto incompleto; UI e API concordam; custo/role/cron não ganham delegação acidental.

**Estratégia de reversão:** Manter tela antiga para a camada de módulo durante a transição, sem apagar concessões funcionais já aprovadas.

**Condição para avançar:** Aceite de UX, acessibilidade e persistência; nenhum padrão novo global do DS criado sem decisão própria.

## Fase 4 — Migração progressiva dos módulos

**Objetivo:** Aplicar capacidades ao fluxo completo de cada lote com aceite individual.

**Dependências:** Fase 2; Fase 3 quando a administração do lote depender dela; base reconciliada e DEV pronto.

**Escopo:** UI, consultas, handlers, RLS/RPC e Storage pertinentes. A ordem dos lotes aparece na tabela abaixo.

**Tarefas:**

- [ ] Revalidar somente drift nos arquivos reservados; reutilizar os registros TEL/CAP e a superfície de APIs.
- [ ] Revisar carga compatível para perfis/overrides, sem ler dados de clientes nem liberar ações indiscriminadamente.
- [ ] Proteger render/queries, ações/API e caminhos diretos SQL/Storage/RPC; não carregar dados de capacidade negada.
- [ ] Comparar legado e novo; ativar aplicação apenas depois de resolver diferenças e aprovar o lote.
- [ ] Registrar testes por perfil, unidade, prazo/status, erro e integração; distinguir mocks de homologação real.

**Arquivos envolvidos:** Wrappers, PageClients, filhos/hooks/serviços e APIs por TEL/CAP; operações e linhas específicas em inventario-funcional.json e MATRIZ-PERMISSOES.

**Riscos:** Implementação apenas visual, caminho direto ainda autorizado, mudança silenciosa de regra e conflito com projetos ativos.

**Entregáveis:** Matriz por lote aprovada, proteção em todas as camadas relevantes e relatório de regressão.

**Testes:** Cenários específicos de VERIFICACOES e da matriz: allow/deny/erro, acesso direto, dados ausentes no JSON e regra operacional preservada.

**Critérios de aceite:** Quem já podia operar mantém a capacidade prevista com seus gates; revogação é imposta em UI/API/SQL; não há concessão automática nova.

**Estratégia de reversão:** Desativar aplicação do lote e reverter código, mantendo schema aditivo. Reconciliar apenas concessões afetadas com auditoria, sem restaurar banco inteiro.

**Condição para avançar:** Aceite individual. Bloqueio de um lote não permite ignorar seu gate nem impede trabalho independente autorizado.

### Progresso técnico D-020 — 09/12/2026

| Lote | Implementado | Local | DEV integrado | Homologação operacional |
|---|---|---|---|---|
| 4A | Páginas/menu/10 handlers + RLS de observações | Allow/deny/erro/legado/comparação/aplicação | Auth real, oito APIs 403, concessão/revogação na mesma sessão e RLS zero→1→zero | Pendente DigiSac positivo; ação P mantida legada |
| 4B | Páginas/CRUD/handlers e URLs privadas | 52 testes dirigidos + 4 SQL de preparação | Aditivo aplicado; consulta Auth real desktop/mobile, CRUD negado para leitor | Upload/CRUD completo/Storage pendentes |
| 4C | Páginas e 22 handlers, DTO de conexões mínimo | 24 testes de negação/projeção + regressão existente | 403 com Auth real nos 22 handlers, sem efeitos externos | Pendente provedor de teste e fluxos positivos |

- [x] Fechar persistência técnica F3 com alvos sintéticos e Auth real, mantendo o aceite visual do usuário separado.
- [x] Corrigir AUT-004/AUT-005 com regressão, sem alterar delegação legítima.
- [x] Corrigir CON-007 e CON-009; testes de erros HTTP/rede e recuperação sem envio real.
- [x] Conectar provider/store existentes (AUT-006); 1 GET compartilhado confirmado em browser.
- [x] Pausar polling Hub oculto/single-flight e retomar no foco (DES-006), preservando 60s visível.
- [x] Ensaiar e aplicar quatro aditivos exclusivamente DEV, preservar SGI e limpar reservas/identidades/fixtures; resíduo de cadastro em quarentena explicitado no STATUS.
- [ ] Fechar build/regressão do candidato e runbook/commits finais desta continuidade.

Os checkboxes gerais F4–F7 não são encerrados pelos recortes acima. D-020 autoriza o avanço isolado; os limites históricos D-016/D-017 que vedavam integração foram substituídos nesse recorte. Publicação/ativação operacional permanecem proibidas.

## Fase 5 — Confiabilidade e recuperação

**Objetivo:** Corrigir problemas confirmados de consistência antes de otimizar os mesmos fluxos.

**Dependências:** Aprovação dos recortes críticos; contratos operacionais preservados; núcleo para lotes já migrados.

**Escopo:** Achados de persistência, concorrência, recuperação, erros e qualidade; sem refactor por estilo.

**Tarefas:**

- [ ] Tratar CON-001/002/007/009/010/011 em entregas distintas: auditoria/versão, race, HTTP, recuperação Auth, erros e bloqueios atômicos.
- [ ] Corrigir OS pendente, validação/lock e finalização local atômica/idempotente (CON-003/004/005/012), preservando volumes/timer/pausas/manual.
- [ ] Registrar entrega externa por recebimento e recuperação dirigida de estado incerto, sem bloquear fechamento por erro Sheets (CON-006).
- [ ] Tornar agregados SGI completos e falhas explícitas, preservando metodologia e identidade vigente (CON-008).
- [ ] Enumerar DTO da sessão/metadata e política contextual de cache local (PRIV-001), sem extrair dados pessoais.
- [ ] Corrigir fixtures/mocks e tipagens por causa documentada (QA-001/002); não mudar regra operacional para fazer teste passar.

**Arquivos envolvidos:** Trechos exatos em ACHADOS, helpers/rotas e testes diretamente afetados; migrations novas somente quando aprovadas.

**Riscos:** Ordem de efeitos alterada, retries duplicando integração, teste que mascara erro e sobreposição com Recebimento em andamento.

**Entregáveis:** Caso de regressão por achado, feedback explícito, recuperação e trilha sem duplicação.

**Testes:** Falhar cada escrita/integração, timeout antes/depois do efeito, resposta perdida, dois atores/duplo clique e rollback. Em Matic: NF normal/OS/avulso, pausa/manual e concorrência com fechamento.

**Critérios de aceite:** Nenhuma perda silenciosa de OS pendente; nenhuma repetição de delta incerto; finalização mantém regras e Sheets best-effort; erro não vira sucesso visual.

**Estratégia de reversão:** Pacote pequeno por achado; SQL aditivo/versionado; reverter aplicação e suspender apenas o processamento aprovado daquele fluxo, sem reexecutar dados comerciais.

**Condição para avançar:** Teste significativo aprovado e risco residual/homologação operacional explicitados. Correções pequenas autorizadas podem anteceder Fases 3/4.

## Fase 6 — Otimizações fundamentadas

**Objetivo:** Reduzir trabalho desnecessário preservando dados, autorização e experiência.

**Dependências:** Baseline comparável em DEV; consistência corrigida no fluxo; contrato de capacidades estável.

**Escopo:** DES confirmados; hipóteses entram somente após medição. Sem percentual de ganho inventado.

**Tarefas:**

- [ ] Coletar baseline pelos cenários DESEMPENHO: requests/bytes/queries, tempo até resumo útil, primeira expansão e frescor.
- [ ] Aplicar lotes, projeções, lazy load, contexto compartilhado e status leve de AUT-006/DES-001/003/004/005/007, com paridade.
- [ ] Otimizar finalização DES-002 junto do fluxo estabilizado, sem reabrir regra de SKU/volumes.
- [ ] Tratar polling DES-006 após acordo de frescor e índices DES-008 apenas com revisão DDL autorizada.
- [ ] DES-009/010 só avançam se profiler/plano/medição mostrar impacto; sem memoização ou índice indiscriminado.

**Arquivos envolvidos:** Fontes DES em ACHADOS; nenhum framework/cache/dependência nova sem necessidade demonstrada.

**Riscos:** Filtro ou agregado alterado, cache obsoleto, custo exposto e lentidão transferida para a primeira expansão.

**Entregáveis:** Relatório antes/depois com cenário, amostra, ambiente, resultado real e diff mínimo.

**Testes:** Mesmas fixtures, perfis, filial, rede e cache; paridade exata, consultas negadas ausentes e comportamento de erro/foco/expansão preservado.

**Critérios de aceite:** Benefício medido no cenário alvo, sem regressão funcional ou de dados. Requisições menores não bastam se a interação relevante piorar.

**Estratégia de reversão:** Reverter cada otimização isoladamente, manter definições anteriores de índices e invalidar cache do fluxo com segurança.

**Condição para avançar:** Benefício evidenciado e aceite de UX/regressão; hipóteses sem benefício permanecem fora do escopo de implementação.

## Fase 7 — Validação geral e homologação

**Objetivo:** Demonstrar preservação operacional e proteção completa do candidato.

**Dependências:** Lotes candidatos, correções/otimizações integradas e DEV preparado.

**Escopo:** Checks, E2E técnico, regressão operacional, recuperação e avaliação de dependências.

**Tarefas:**

- [ ] Estabilizar os gates typecheck/lint/suites/SQL/build completo e concluir a triagem DEP-001 com decisões documentadas.
- [ ] Executar E2E técnico conforme autenticacao-tecnica-agentes em DEV, sem credenciais PROD, desktop/mobile e perfis representados por fixtures.
- [ ] Validar API/RLS/Storage por chamada direta, revogação com sessão aberta, carregamentos negados e omissão de campos.
- [ ] Regredir Recebimento, Pedidos, Prancheta, SGI e Datas; usar mocks/sandboxes primeiro e homologação operacional em janela própria.
- [ ] Ensaiar recuperação/rollback e monitoramento sanitizado; produzir matriz CAP×cenário×resultado.

**Arquivos envolvidos:** Testes afetados, catálogo/contratos e evidências deste projeto; nenhum log global.

**Riscos:** Confundir local/DEV com PROD, substituir aceite operacional por simulação e criar efeitos reais fora do ambiente de teste.

**Entregáveis:** Relatório de aceite, evidências autenticadas, cobertura por capacidade e pendências reais.

**Testes:** Toda a regressão de VERIFICACOES; build completo do candidato; recuperação de falhas e ausência de concessão indevida.

**Critérios de aceite:** Nenhum bloqueador P0/P1 sem decisão explícita; implementação, integração, fluxo completo e homologação são distinguidos; responsável aceita os fluxos críticos.

**Estratégia de reversão:** Interromper teste com efeito imprevisto, preservar evidência e restaurar somente fixtures alvo; nenhuma correção automática em PROD.

**Condição para avançar:** Aceite do candidato e decisão explícita sobre preparação/publicação; não inferir autorização de deploy.

## Fase 8 — Preparação de publicação e rollback

**Objetivo:** Produzir um pacote imutável e revisável, publicando apenas sob autorização explícita.

**Dependências:** Fase 7 aceita, base alinhada e autorização própria para cada efeito de publicação.

**Escopo:** SHA, allowlist, migrations aditivas, concessões, sequência de publicação, monitoramento e reversão.

**Tarefas:**

- [x] Fixar SHA e manifesto do candidato D-020, migrations DEV e compatibilidade legada ensaiada; manifesto PROD depende de revisão própria do destino.
- [ ] Validar backup/restauração e sequência banco→app→ativação por módulo sem remover legado prematuramente.
- [ ] Definir canário aprovado e contadores de 403/500, auditoria, versão, integrações incertas e latência sem conteúdo pessoal.
- [ ] Homologar reversão futura de flags/concessões e canário operacional. Para os pacotes publicados há deployments-alvo identificados; C validou leave-additive com app antiga, sem reverter RESTRICT/histórico. Nenhum rollback PROD executado, DROP ou restauração comercial global.
- [x] Apresentar candidato e evidências na PR #4 Draft sob D-020. D-022 autorizou releases independentes condicionadas:nove pacotes publicados e cinco migrations PROD (quatroC/umaA7). A PR4 integral e a ativação em funcionários continuam sem publicação/ativação autorizadas por mera integração.

**Arquivos envolvidos:** Pacote e runbook deste projeto; arquivos funcionais aprovados nominalmente no candidato.

**Riscos:** Drift entre validado/publicado, concorrência de migrations, concessão incompleta, perda de dados e duplicação externa no rollback.

**Entregáveis:** Candidato imutável, runbook, monitoramento, critérios de abortar e reversão ensaiada.

**Testes:** Aplicação antiga com SQL novo, Auth/navegação/capacidades/API/Storage e fluxos críticos do candidato; canário conforme autorização.

**Critérios de aceite:** Evidência corresponde ao SHA publicado e os sinais operacionais permanecem dentro do critério aprovado; validação PROD só após publicação autorizada e no escopo acordado.

**Estratégia de reversão:** Reverter aplicação/ativação do lote primeiro; manter schema aditivo e dados. Recuperação comercial é dirigida, nunca replay global.

**Condição para avançar:** Autorização expressa de publicação. Aprovação deste diagnóstico ou do plano não equivale a essa autorização.

## Lotes da Fase 4

| Lote | Escopo e arquivos | Gate e regressão |
|---|---|---|
| 4A — Piloto | Agendamentos, Horários, Dashboard, Chamados e APIs/filhos correspondentes | Filtros/paginação/modal e observações separadas; RLS acompanha a escrita; não inventar CRUD de agenda. |
| 4B — Promoções | Release de 02/12 reconciliado, módulos view/gestão, handlers/repositorio/Storage e vigentes na Prancheta | Resolver AUT-007; vigência, URLs privadas, formato/tamanho, CRUD/limpeza e leitura sem gestão. |
| 4C — Hub/DigiSac | PageClients, guards Hub, APIs de filas/execuções e SQL pertinente | Gestão implica visualização; motivos/confirmado/status e cron separado; testes sem mensagens ou fechamento reais. |
| 4D — Pedidos | Formulários/gestão, server/contexto/handlers/status/anexos, RPCs e workers | Moriah/Exclusive/Decorisi, unidade, estado/versão/idempotência, custo fora do JSON, fechamento e SGI. Coordenar poltronas apenas se entrar no candidato. |
| 4E — Atendimento | Ficha, Registros, Clientes, Fluxo e rascunhos/crianças/essenciais/negociações/histórico/RPCs | Autoria/unidade/prazo 3 dias e rascunho 5 dias; gestao continua sem edição; snapshot, cache, flush e negociação preservados. |
| 4F — Comercial/Datas | SGI venda/detalhe/observações/sync/IA e Datas UI/API/config/auditoria/performance | Coordenar identidade por filial; SGI primário e sem cliente; Datas Frente 0 com engine intacto; IA sem custo real no teste. |
| 4G — Recebimento | PageClients, OSItemCard, categorias/SKU/XML/DF-e, APIs/RLS/RPC, timer/pausas/finalização/Sheets/Calendar | Condicionado a CON-003 a CON-006 e decisão de whitelist/janela. Último lote pela criticidade, com homologação operacional completa. |

## Paralelismo e reservas propostas

| Frente futura | Pode ocorrer em paralelo com | Reserva/condição |
|---|---|---|
| Preparação DEV | Catálogo e testes puros F1 | Um responsável por schema/migrations; coordenar SGI, sem reset. |
| Editor DS | Adapters de módulos após contrato F2 estável | Reservar PerfilEditor/PageClient; DTO/API central tem responsável único. |
| Lotes 4A/4B/4C | Entre si após núcleo estável | Reservar arquivos exatos por módulo; alterações de auth/catalogo são coordenadas e sequenciais. |
| Correções pequenas | Plano estrutural e testes | Aprovação por recorte, fontes distintas e teste do fluxo, sem sobreposição. |
| Recebimento, Prancheta e Pedidos | Fontes distintas | Coordenar DDL, sigilo e contratos centrais; respeitar worktrees ativas. |
| Medição frontend e revisão de índices | Regressão com fixtures | Sem carga PROD ou DDL implícito; hipótese só avança com benefício demonstrado. |

A tabela descreve possibilidades futuras. Nenhum agente paralelo ou trabalho de implementação foi iniciado nesta etapa.

## Fechamento da continuidade D-020

F3 técnica fechada. 4A–C implementados e integrados em isolamento; aceite operacional positivo não concluído. F5 AUT-004/005, CON-007/009 e F6 leitura compartilhada/polling entregues. F7 do candidato: 4.797 pass/0 fail/8 não executados, lint 0 erros/60 avisos existentes e build/TypeScript aprovados. DEP-001 e os demais módulos preservam gates originais. F8: SHA, manifesto DEV, monitoramento proposto e reversão preparados em PUBLICACAO-CONTROLADA.md; backup/restore nativo, canário operacional e ativação não executados. Fixture em quarentena e bloqueios restantes em STATUS.md.
