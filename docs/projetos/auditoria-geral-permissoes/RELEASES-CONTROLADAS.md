# Releases controladas — D-022/D-023

10/12/2026. Estado: **dez pacotes independentes publicados**, com PR14 na rodada D-030. A PR4 permanece Draft e bloqueada para deployment. Permissões reais e piloto funcional continuam legados; nenhum recurso DEV foi publicado.

## Publicação independente D-030 — segredo obrigatório do cron

[PR14](https://github.com/Lucas-Mastaler/lebebe-app/pull/14), candidato b002f865583c49f4b8b2dd8b32e73208dbbde006 sobre main51b41f142, merge b51e62626a68152d6685e382219aaeebf0ba596f. Árvore candidata e merge idênticos f8194a3cd9949003fbd12211fa95bc85bfc2e2de. Exatos2arquivos: uma condição de segredo obrigatório na rota e13testes. Nenhum helper/flag/whitelist DEV, dependência, migration ou alteração de configuração.

QA4848/0/8 em330arquivosPG17.5/1worker, TS0, lint0erros60avisos da base e build padrão Turbopack completo0. Root repetiu13dirigidos/0. O primeiro build encontrou junction fora do workspace; o fallback Webpack compilou mas seu gerador de tipos recusou assinatura opcional existente na base. Não se alterou rascunhos: dependências físicas próprias com636versões idênticas/lockpreservado resolveram o build padrão, que concluiu128páginas. Tentativas preservadas, sem ignorar checks.

Preview dpl_5wmBE4Y3rFFgVffV4nW8pUivPZYj READY/checksSUCCESS, login200/me401/cron401. Merge autorizado pelos gates disparou automaticamente o deployment production dpl_2x7xoC4jqtLBYibqgevaPa3Bnfxy, READY com alias lebebe.cloud e SHA b51e62626. CLI estava sem login; MCP oficial criou/conferiu o Preview e acompanhou a publicação Git, sem intervenção manual ou credencial extra.

Pós-check público:login200,recuperação200,me anônimo401,cron anônimo e token inválido401. Sem chamada com segredo válido em PROD, novo login de funcionário ou operação comercial fictícia. Logs da amostra inicial:6linhas de erro do guard de cron para os2probes401, sendo2Unauthorized; nenhum outro grupo de erro/fatal retornado. Não representa monitoramento contínuo. Banco PROD preservou16usuários,0grants,0modos não legados,whitelist original e última migration20261210093507; D030zeroDDLPROD.

Rollback: deployment A3 dpl_3Y8zitYQiJPRXGJGgEgjTfUjRZBv READY, sem reversão de dados. Alternativa pelo pipeline Git: reverter apenas o merge PR14 para a árvore A3 e acompanhar novo build; nenhum rollback foi executado. Não se publicou a PR4 integralmente.

[Manifesto e pré-gates](manifesto-release-cron-d030.json) · [QA da meta](verificacoes-integrado-final-d030.json). As9publicações anteriores permanecem registradas abaixo.

## Consolidação D-029

Permanecem nove pacotes publicados, listados com SHAs/deployments no [relatório](RELATORIO-EXECUTIVO.md). Nenhum décimo pacote, nova migration PROD ou rollback nesta etapa. Leitura final por MCP confirmou domínio lebebe.cloud→A3/PR13 READY/production, mesmo SHA main remoto51b41f142; consulta agregada de erros15min sem ocorrências. Trata-se de amostra, sem novo fluxo autenticado/comercial ou monitoramento contínuo. [Conferência final](verificacoes-producao-fechamento-d029.json). Timer/pausas B e LAB+A não foram publicados; DEV20/coreOFF, PRODlegado. Os pós-checks e estratégias de reversão de cada pacote permanecem registrados nas seções próprias abaixo.

## Publicação A3 — recuperação de senha

[PR #13](https://github.com/Lucas-Mastaler/lebebe-app/pull/13), candidato22354eed2e46b3153b15c90a78aa5ec5dfb6d524, merge51b41f142fcc04633a2c56b076c202784bffe96a. Árvore idêntica178b8c8c97460b70d659783481fcc2b7e9e5bc8f e somente três arquivos de recuperação/testes, preservando A7. QA própria4.835/0/8 em329arquivos,122dirigidos incluídos, TS0/lint0erros60avisos/build0. URLProduction https://lebebe.cloud confirmada pelo usuário; SiteURL e callbacks HTTPS conferidos no Auth sem mudanças. Preview READY/checksSUCCESS.

Deployment dpl_3Y8zitYQiJPRXGJGgEgjTfUjRZBv READY/production/lebebe.cloud. Rotas públicas200, me anônimo401 e quatro laboratórios404. POST inválido400; email previamente confirmado inexistente pelo MCP recebeu200 uniforme/no-store, sem link/token. Sessão legítima Início/me200 e console0. A recuperação autenticada redireciona a Início por middleware já existente; formulário público teve GET200 separado, sem submissão positiva, email ou alteração de credencial. MCP confirmou saúde, legado e zero grants funcionais; amostra error/fatal15m sem grupos às12:01:56UTC, sem alegar monitoramento contínuo.

Sem migration A3. Rollback identificável para A7/dpl_3Rai1JMgpD8b37eKUPimi5VQHE7o, READY e opção InstantRollback habilitada na conta autorizada, sem executar. Sem novas credenciais ou restauração de dados. [QA](verificacoes-release-a3-d026.json), [pós-check](verificacoes-pos-publicacao-a3-d026.json), [manifesto](manifesto-release-a3-d026.json).

## Publicação A7 — 10/12/2026

[PR#12](https://github.com/Lucas-Mastaler/lebebe-app/pull/12), candidato6c03686e7b8ff858fd560bd87573d8608519e37d, merge52039856e980b9c802c59336bd0802935cf8a7ff às09:35:41UTC. Árvores idênticas4445f418d4be6e5837430e26c7826e15e2f5ecb8, exatamente seis arquivos. Duas RPCs INVOKER/service-only tornam role/status e auditoria transacionais; guards/trigger legado preservados, sem matriz, infraestrutura DEV, convites ou demais writers no mutex.

QA própria4.787/0/8 em328arquivos,116dirigidos incluídos, TS0/lint0erros60avisos/build0 e38SQLPG17.5 externos. AuthHTTPDEV oito passos401/403/200, quatro auditorias e cleanup independente zero. Primeira falha de transporte foi preservada/limpa; diagnóstico anônimo401x2 e nova execução completa passaram sem atribuir causa. Preview dpl_4gFJWHRHXyGP4SQC8xU5uL6aYX1u READY/checksSUCCESS, login200/me401/handlersGET405.

Migration fonte20261210070104 aplicada uma vez em PRODcomo20261210093507, SHA256GitLF316c9c28a9afb2325f5dd5c90a6be9b3cbc099e178f347a972b02d9e37d632ec, lock3s/statement30s. Pós-DDL owner/ACL/path/corpos aprovados;16usuários/2superadminsativos/3002auditorias, fingerprints/triggers e SGIe4d26e53e576e0e94b6fa94836c68db4 preservados. Saúde MCP e cinco serviços confirmados, DashboardHealthy/GitHubdesconectado; sinal inicialUnhealthy não persistiu, sem causa atribuída.

Deployment dpl_3Rai1JMgpD8b37eKUPimi5VQHE7o/lebebe-lqqv3yjwn-lebebes-projects.vercel.app READY/production/lebebe.cloud. Pós-check: login200/meanon401/quatrolabs404; PATCHanon401x2 emUUIDconfirmadoinexistente, semidentidade criada. Sessão legítima/adminUsuários/perfis/unidades/permissões200, Inicio carregado/console0. Primeira consulta error/fatal15m vazia com deployment menor15min; não é observação contínua ou mutação real de usuários.

Rollback: appC/dpl_7gNp2gWwFXuz3ZLqEvntMJJi2g5S, mantendo duas funções aditivas e auditorias. MCP da lista específica rollback recebeu403, CLIsemLogin; contaautorizadaVercel mostrou CReady/InstantRollback habilitado, semclicar. Nenhum rollback, restore ou credencial nova. [Manifesto](manifesto-release-a7-d026.json), [AuthDEV](verificacoes-a7-auth-dev-d026.json), [PROD](verificacoes-role-status-prod-d026.json) e [pós-check](verificacoes-pos-publicacao-a7-d026.json).

## Publicação C — 10/12/2026


[PR #11](https://github.com/Lucas-Mastaler/lebebe-app/pull/11), candidato8c6160fa84d2607d1dc1d1386bc7af8ad794d1c4, árvore0599940126d78764c2e752bc36af038b563b19f5, base A5/bfeb7b1f4. Merge a0c904edc5b77d9d153fa5b46dc0af1e087a46b2 às06:07:38UTC/03:07:38SãoPaulo. Exatamente quatro SQL; nenhum consumidor HTTP/UI/Provider/fixture/isolamento DEV ou mudança de Auth/cron/dependências. D-026 resolveu lifecycle; as FKs RESTRICT e retenção de histórico são preservadas.

Gates locais:4.731/0/8PG17.5,TS0/lint0erros60avisos/build0;60SQL/208decisões do guard A5 por fase/112dependências. GitLF canônico provado byte a byte após normalizar CRLF do working tree e60casos repetidos com os quatro blobs exatos, sem somar repetições. Metadata CAP047 SQL=TS; nenhuma concessão ou modo de aplicação. Integração GitHub PROD/DEV não conectada foi confirmada por leitura do Dashboard; nenhuma configuração alterada.

Quatro aplicações PROD via MCP, com pós-check imediato individual:20261210055940/20261210060216/20261210060240/20261210060308. Estado final92metadados/112entradas,26modos legado versão0;zero concessões/versões/auditorias funcionais. RLS/ACL/owner/search_path e constraint sem aplicação confirmados; fingerprints legados e seis funções SGI preservados. Não houve reset/repair/replay nem DML comercial de teste.

Deployment dpl_7gNp2gWwFXuz3ZLqEvntMJJi2g5S, lebebe-jubmd81e5-lebebes-projects.vercel.app, READY/production/maina0c904edc/aliaseslebebe.cloud. Pós-check canônico login200/anon401/quatro laboratórios404; sessão legítima Início/me200 duas leituras/RecebimentoGET200/console0. Consulta error/fatal com janela15min sem linhas, incluindo leitura posterior06:39:18UTC, é amostral e não observação contínua15min. Compatibilidade operacional confirmada nessa sessão; não representa todos usuários ou Auth/UI nova de C, que não existe no pacote.

Rollback identificável: retornar ao app A5 dpl_CqCiPt4UDuaDdyapxwaHautf5yRi e deixar estruturas aditivas inertes, sem DROP/restaurar dados ou retirar RESTRICT. Não executado. [Candidato](CANDIDATO-C.md), [manifesto](manifesto-release-c-d026.json), [banco PROD](verificacoes-fundacao-c-prod-d026.json) e [pós-check](verificacoes-pos-publicacao-c-d026.json).

## Publicação A5 — 10/12/2026

[PR #10](https://github.com/Lucas-Mastaler/lebebe-app/pull/10), merge bfeb7b1f4023280f9b87aece2e10e43bd50cfb64, deployment dpl_CqCiPt4UDuaDdyapxwaHautf5yRi READY. Uma linha data-no-drag no wrapper interativo da célula legada, sem hooks/gates funcionais DEV ou mudança do Design System. QA4.731/0/8,TS0/lint0erros60avisos/build0 e29smokes; browser real desktop/mobile em fixture com callbacks somenteRAM. Pós-check legítimo de consulta/célula/editor/Escape,40células com atributo, console0 e logs amostrais sem linhas; nenhuma observação salva em PROD. Sem DDL/rollback naquele pacote. [Manifesto](manifesto-release-a5-d026.json) / [pós-check](verificacoes-pos-publicacao-a5-d026.json).

## Publicação A4 — 10/12/2026

[PR #9](https://github.com/Lucas-Mastaler/lebebe-app/pull/9), candidato `b7ab9933d5b93f3489e2b8ac7bc7b81965163294`, merge `f564724aabefa90606b7fedc06c8a280e2d889ca` às03:35:28UTC/00:35:28SãoPaulo. Delta11arquivos/7fontes4testes sobrec5ac; árvorecandidato/merge idêntica `e5aa4f04c855c3be194be261558752e7c557171e`. Quatroentradaslaboratório404emProduction e somenteDEV/Previewcontrolados, semcopiarProvider/matriz/gatesfuncionaisDEV. APIs/crons/webhooks/Authcentral/DSoperacional/dependências/banco intactos; componentePVmovido byteidêntico.

Gates:4.731/0/8,44dirigidos,TS0,lint0erros60avisos iguaisbaseline,build0,28requisiçõeslocais epeerROsemachados. Audit0críticos/8altos9moderados remanescentes. Preview `dpl_77Wp9Rw6ifbatird1YDhN2AEj1qM` READY/checksSUCCESS, login200/permissõesanon401/4labs404 viaMCP. Nenhumartefato .nextDEVpromovido.

Produção `dpl_FmWPsa6zyUY9p7ra8Q89PKEFjFkj`, `lebebe-5gnd1c1we-lebebes-projects.vercel.app`, READY/mainf564/aliasescanônicos. Pós-check03:41:08UTC: canonical login200/anon401/4labs404; sessãolegítima Inicio/menu/mepermissoes200, console0/imagens0 e laboratórioDS404visívelautenticado. Primeirogoto retornoutimeoutdaferramenta, AXposterior/reload/redeconfirmaramcarga; seminferirregressãode timeoutisolado. Monitorerror/fatal15mfiltradosem linhas; deploymentaindamenor15minnaprimeiracoleta, não15mincontínuos. Semtestecomercialfictício oubootstrapPROD. Rollbackidentificado c5ac/deployment`dpl_3gUm5ESi6V2v5D31oeXfmGsGARXp`, isRollbackCandidateverdadeiro/semDDL. Nãoexecutado. [Manifesto](manifesto-release-a4-d026.json) / [pós-check](verificacoes-pos-publicacao-a4-d026.json).

## Publicação B2–B5 — 09/12/2026

[PR #8](https://github.com/Lucas-Mastaler/lebebe-app/pull/8), candidato `b65079d1a7a185cd03bac4edbefa6e0f9d6b0fc6`, merge `c5acb6e9b01f47f5fbb011c24c5d7a116577061d` às02:03:13UTC/23:03:13SãoPaulo. Delta exato12arquivos (7fontes/5testes) sobreA2/c746; sem migrations, concessões, ambientes ou fixtures DEV. B2 agrega métricas em passagem única; B3 adia seções opcionais do detalhe comercial; B4 compartilha polling preservando edição; B5 evita detalhe de cartões fechados. POST de criação de Recebimento permaneceu byteidêntico à base. Árvore final `3c56df898353c5705ea77c16219dd06539044b81` preservada no alinhamento da base.

Gates compostos: TypeScript0, lint0erros/60avisos,4.694/0/8 com PGlite,163 dirigidos e build completo16.5.1. Preview `dpl_CRx3Tnz4QLDSERqGd5fqKWAypWT2` READY/checksSUCCESS, login200/me401 via MCP. Os oito skips preservados são seis preexistentes de geocache e dois opt-in Drive/Redis. Ensaios individuais de browser/paridade complementam esses gates; não são benchmark de latência produtiva.

Deployment `dpl_3gUm5ESi6V2v5D31oeXfmGsGARXp`, `lebebe-mp6isdfap-lebebes-projects.vercel.app`, READY/production/mainc5ac/aliaseslebebe.cloud. Pós-check autenticado somente leitura: métricas POST200 e Resumo principal/faixas/provedores renderizados; Comercial consulta200/3.074 resultados/20linhas e detalhe semerro, somente GETs estruturais, zero leituras opcionais automáticas; Pedidos opções/contagem/lista200; Recebimento lista200, indicadorbooleano/resumosnuméricos válidos e zeroGETs de detalhes fechados. Período real da consulta comercial01/01–09/12, sem alegar que o preenchimento DOM de datas alterou o estado React. Console0, sem sync/IA/finalização ou escrita comercial fictícia. MCP final02:28:04UTC: aliases/SHA/READY e monitor error/fatal15min sem linhas retornadas. É amostra de uma sessão, não todos funcionários/integrações.

Rollback identificável paraA2 `dpl_Enx4r1sCPYBZVRvLYMPTd9DJH6z5`, compatível semDDL; não executado. [Manifesto](manifesto-release-b2-b5-d024.json), [pós-check](verificacoes-pos-publicacao-b2-b5-d024.json). PR #4 reconciliada com main emf22d40b2a, mantendo seu conteúdo integrado e bloqueio automático.

## Publicação A2 — 09/12/2026

[PR #7](https://github.com/Lucas-Mastaler/lebebe-app/pull/7), candidato `050f1f514a8814df0721b08b49b792072d612ab2`, merge `c7466f4a232f6e336cbcc9f135a707f312e08c09` às01:37:46UTC/22:37:46SãoPaulo.16 arquivos (11fontes/5testes) sobre mainad7; árvore merge/candidato idêntica. Writer server-only direto no sink existente elimina destino HTTP derivado de Origin e envio do token pelos sete callers.19 chamadas/argumentos/ordem/validação preservados;16 opções Origin removidas na base publicada. IP/UA agora da requisição original. Falhas best-effort observáveis, sem claim de atomicidade geral ou vazamento ocorrido. Contrato legado de recuperação preservado; CON-009 e gates funcionais DEV permanecem na PR #4.

Gates: TypeScript0, lint integral0erros/60avisos idênticos ao baseline,4.658/0/8 com PGlite ativo,73 dirigidos, build completo16.5.1 e24 requisições locais (login/assets200, páginas307login, me401 e auditoria400/401). Oito skips: seis geocache preexistentes e dois opt-in Drive/Redis. Sink PROD conferido MCPRO: schema/RLS/serviceINSERT/triggers0; nenhuma linha lida/escrita para teste, nenhuma migration/env/cron alterado. Preview `dpl_EmfkRtmEKyfEV3Tu8pkPSoQqrLN8` READY/checksSUCCESS; MCP login200/me401.

Produção `dpl_Enx4r1sCPYBZVRvLYMPTd9DJH6z5`, `lebebe-holfdvmnr-lebebes-projects.vercel.app`, READY/production/mainc746/aliaseslebebe.cloud reconfirmados. Pós-check: sessão legítima existente em nova aba temporária, Início/admin carregados, APIs usuários/perfis/unidades/me200, meJSONok, zero erros console/imagens quebradas e MCPerror/fatal15min sem linhas. Recuperação redirecionou usuário autenticado ao Início; não foi disparado email/logout/convite/role/status ou operação comercial fictícia. Persistência positiva real do novo writer não foi provocada em PROD: contratos positivos/erros/ordem foram testados com Auth/DB/providers em memória. Uma amostra não valida todos funcionários/integrações.

Rollback identificável para B `dpl_A61C7KRPYj23b9m2tYq5rSNUpDKF`, READY/base compatível, zero DDL. Não executado como ensaio ou por regressão. Manifesto [A2](manifesto-release-a2-d024.json) e [pós-check](verificacoes-pos-publicacao-a2-d024.json). PR #4 reconciliada com main em40ccd5e94, mantendo seu código CON-009/teste atual; árvore funcional integrada permaneceu idêntica à verificada. B2–B5 só avançam depois de seus gates próprios na basec746.

## Publicação B — 09/12/2026

PR independente [#6](https://github.com/Lucas-Mastaler/lebebe-app/pull/6), candidato `bde5292861cf759496c11581cbea9ef98fe44666`, merge `ad7ea5442574cb9f450aa64b9a6202e059e4637e` às22:57:30UTC (19:57:30 São Paulo). Delta sobre A: somente `api/sgi/vendas/route.ts` e seu teste dedicado. Preview `dpl_2RLGm48LG5f99jUFAR9DmV5xv8Sq` READY no candidato, checks Vercel aprovados. Auth/card/JSON/metodologia preservados; nenhuma migration/dependência/permissão alterada. Após alinhar base A, a árvore do candidato continuou idêntica à testada (`4d3f9cf07`→`bde529286`). A árvore do merge também foi comparada e é idêntica ao candidato.

Gates: TypeScript0, lint0erros/60avisos,4.586 aprovados/zero falhas/oito não executados, PGlite,11 casos dirigidos e build completo. Fixture10ms/query:8 requests, histórico1.000→2 linhas, caminho crítico40→40ms; o trial serial de50ms foi corrigido. PROD somente leitura confirmou tipos/índices/RLS; EXPLAIN sem ANALYZE custo1106,35(unidade do planner, não ms), filtro usa índice de telefone/ticket. Amostra20 documentos recentes sem filtro:zero vínculos,359 linhas totais de histórico/zero pertinentes. Não é benchmark de TTFB nem consulta com Auth do aplicativo.

Publicação só avançou após A apresentar sessão normal/rotas/HTTP/imagem e múltiplas consultas de logs sem linhas error/fatal (ao menos duas leituras com janela de15min, sem afirmar30min contínuos). B: `dpl_A61C7KRPYj23b9m2tYq5rSNUpDKF`, `lebebe-ezi8i2d3x-lebebes-projects.vercel.app`, READY/aliases canônicos confirmados. POST da consulta sem cookies respondeu403; monitor15min filtrado no deployment sem erros/fatais agrupados. O navegador passou a exigir login; causa não inferida, Auth da aplicação não mudou neste pacote. O login normal foi concluído pelo usuário e o controle do navegador devolvido. Pós-check D-024: filtro01–09/12 e paginação2/8 concluídos,142 resultados/20 linhas, rede /api/sgi/vendas200, console0 e nenhuma escrita/sync/IA. MCP reconfirmou deploymentREADY/mainad7/aliases canônicos e monitor error/fatal15min sem linhas. Sem bootstrap PROD ou credencial extraída. **Consulta autenticada pós-B concluída nesta amostra**, sem regressão relevante identificada; próximos pacotes dependem dos próprios gates. Prova verificacoes-pos-publicacao-b-d024.json; não valida todos funcionários nem ganho de latência. Nenhum rollback executado. Rollback B aponta para o deployment A `dpl_2zfQG8rVszd3bNZGza8TGawmcbMr`, sem alterar banco.

## Publicação A — 09/12/2026

PR independente [#5](https://github.com/Lucas-Mastaler/lebebe-app/pull/5), candidato `f536a611d3d9a9bba4c2eabc3457c095534d9ed3`, merge `b1a8dafc9e522513639d644bf4550bfab8079a2e` às22:36:58UTC (19:36:58 São Paulo).23 arquivos exatos:21 do A1 + package/lock de runtime; sem SQL ou estrutura funcional DEV. Preview `dpl_EBh91CZM8cN14dDvE1P4DNd7scGY` READY no SHA candidato e checks Vercel aprovados. MCP oficial confirmou login200 e API de permissões anônima401.

Gates locais da combinação final: TypeScript0; lint0erros/60avisos com regras efetivas iguais ao baseline;4.575 testes aprovados/zero falhas/oito não executados, PGlite; build16.5.1 completo;25 GETs de smoke local, incluindo login/CSS/fontes e imagem WebP128×128 com Sharp0.35.6. No gate local pré-publicação, Auth positivo ficou para o pós-check; a sessão normal da amostra A foi confirmada depois, conforme registro abaixo. Audit final zero críticos/oito altos/nove moderados. O ensaio do linter novo com137 diagnósticos permanece pendente e não integra esta release. Relatórios/manifesto sanitizados específicos registram fontes e limites.

Antes do merge, main9ea e deployment anterior `dpl_9FJTnnTuYiVQTiQve6J7hJNpZtzC` READY/aliases confirmados; monitor MCP30min sem linhas de erro/fatal. Vercel CLI não estava autenticada; foi usado o processo GitHub/Vercel já conectado, sem obter/transferir tokens nem mudar auto-assignment/proteções. Merge foi restrito ao head validado, após revisão e liberação da PR separada. Nenhum banco alterado; rollback do app não requer reversão de dados/schema. Esse era o gate pré-B: a publicação B só avançaria após a estabilidade observada de A; B já foi publicada e seu aceite Auth positivo amostral foi concluído em D-024.

Pós-check A, histórico anterior a B: `dpl_2zfQG8rVszd3bNZGza8TGawmcbMr`, `lebebe-peho53jvm-lebebes-projects.vercel.app`, READY, production, SHA mergeb1a8dafc9 e aliaseslebebe.cloud confirmados. Browser reutilizou sessão normal existente: Início/menu/cards, Novo Pedido e Inteligência Comercial carregados; zero erros de console/imagens quebradas observados. Nenhum campo comercial preenchido ou comando executado. MCP no domínio canônico: login200, permissões/superadmin anônimos401, Recebimento/SGI403, agente404; imagem pública logo.png otimizada128px retornou200 image/png. Ao menos duas consultas de monitoramento error/fatal com janela de15min filtradas no deployment sem linhas agrupadas; não se somam como30min contínuos confirmados. É uma amostra e uma sessão legítima, não valida todos os funcionários/integrações. Sem regressão relevante identificada, nenhum rollback executado. Esse marco permitiu avançar B nos seus próprios gates; é distinto do aceite autenticado positivo pós-B, concluído posteriormente em D-024.

## Baseline anterior à publicação A — histórico

- Antes de A, origin/main havia sido confirmado por fetch: `9ea091ef7b4970efdf671c96f8a062eb03083238`.
- Vercel `lebebe-app`, projeto `prj_2FG9ZqbGLBU4ffzFZIWPIfdefEIJ`, equipe `team_I0WBfDxBumXilSluZJLusvfp`, conta Le Bébé.
- Deployment anterior a A `dpl_9FJTnnTuYiVQTiQve6J7hJNpZtzC`, READY, production, Git main/9ea091ef7, `lebebe-7uubde1uz-lebebes-projects.vercel.app`; domínio `lebebe.cloud`.
- No baseline, Supabase PROD confirmado via MCP: `phsoawbdvhurroryfnok`, `lebebe.app`, ACTIVE_HEALTHY, PostgreSQL 17.6. Leituras de metadados confirmaram os contratos legados, unicidade de perfil por usuário e dos pares de concessões. Contagens de duplicidade: zero nos três contratos. Nenhuma escrita.
- MCP Vercel de runtime disponível; baseline inicial de 30 minutos sem linhas agrupadas de erro/fatal. Isso é uma amostra, não prova ausência de incidente.
- Sessão normal já existente do navegador abriu `/inicio` e carregou menu/cards autorizados. Cookies/credenciais não foram extraídos nem persistidos. Bootstrap técnico não foi usado em PROD.

## Pacote A1 — extração histórica incorporada à release A

Checkout exclusivo `codex/release-a-d022`, baseado em 9ea091ef7. Não contém a arquitetura DEV da PR #4.

Allowlist por origem (21 arquivos então staged na extração):

1. Commit `98d9054842111d6cd54b2744271cb0fb55130cc9` inteiro: 14 arquivos de estabilização de tipos/mocks/testes e inicialização Resend lazy; ajuste equivalente de lint DigiSac e reset de aviso no seletor de cores. Nenhuma dependência/lock alterada.
2. Commit `c84042fc523b567a5479bc328c9abb7fe1a59a78` inteiro: quatro arquivos AUT-004/005, erro de consulta de exceção não recorre ao perfil, seleção de perfil limitada a ativo e tratamento de erro.
3. Do commit `767557a15001febb6060bcfef4108258ab109224`, somente `src/components/inteligencia-comercial/ModalObservacoes.tsx`, `src/lib/inteligencia-comercial/excluir-observacao.ts` e seu teste: exclusão visual somente após HTTP confirmado, confirmação DS e erro explícito.

Cada blob staged foi comparado à sua origem. Nenhum script/fixture/env, migration, package/lock ou alteração Vercel integra A1. Runtime de QA e ambiente DEV ficam ignorados em node_modules/.cache e .env*, sem credenciais PROD. Não há efeito novo em cron/webhook/integração nem DDL; aplicação anterior e nova usam o mesmo schema.

Validação A1 concluída com Next16.1.4: TypeScript e build completos aprovados; 254 testes dirigidos; suíte integral 4.575 aprovados/zero falhas/oito não executados; lint zero erros/60 avisos preexistentes. Commit `e3c8481d718cdb372bd70f92851883e53f413663`. Nenhum artefato .next local DEV pode ser promovido prebuilt para PROD.

### Ensaio histórico A0 + A1 — D-023, não publicado nessa composição

Checkout `codex/release-a0-dependencias` sobre a mesma main9ea; A1 reproduzido como commit `39920772d`. Package passa somente Next/eslint-config-next16.1.4→16.5.1. Lock resolve sharp0.35.6 e cross-spawn7.1.2 (árvore ESLint e foreground-child). React/DOM19.2.3, TypeScript5.9.3 e ESLint9.39.2 preservados. Revisão independente:110 entradas alteradas no lock,86 versões/23 adições/uma remoção; seis entradas bundled opcionais Tailwind WASM são serialização de pacote existente, sem upgrade Tailwind. Demais alterações pertencem às árvores solicitadas; nenhum lifecycle novo. Todos os resolved alterados são registry.npmjs.org.

Node local24.13.0 compatível com o requisito mais estrito do lint (^20.19/^22.13/>=24). Next instalado16.5.1 e sharp0.35.6/libvips8.18.8 carregaram com sucesso após npm ci ignorando scripts de instalação; os checks/build posteriores confirmaram a composição testada, com a ressalva de lint abaixo. Audit omit=dev final do novo lock: **zero críticos/oito altos/nove moderados**,17 entradas. Isso não prova ausência de vulnerabilidades; os17 alertas restantes não foram corrigidos por arrasto. O audit pré-cross-spawn tinha um crítico e foi substituído pelo resultado final. Nesse ensaio, TypeScript, suíte4.575/oito skips/zero falhas e build passaram, mas lint falhou com137 erros/64avisos; essa composição de lint não foi publicada. A release A final preservou eslint-config-next16.1.4 e o toolchain baseline, com lint zero erros/60avisos, como registrado na publicação A e nos JSONs específicos. Os137 diagnósticos continuam pendentes, sem supressão.

## Pacote B — B1 e B2–B5 publicados

B1 DES-003 foi publicado na PR #6: consulta de histórico restrita aos telefones/tickets vinculados em `api/sgi/vendas`, preservando auth/JSON/joins legados. O pós-check Auth positivo de B1 foi concluído em D-024 após login normal do usuário. O arquivo do candidato integrado da PR #4 também contém CON-008 e 4F; esses hunks não integraram B1 e não devem ser copiados por inteiro para os próximos recortes. B2 DES-005: rota de performance + paginador e testes, preservando economia global. B3 DES-004: seções lazy/abort e elegibilidade IA compartilhada. B4 DES-007: polling compartilhado com preservação de edição/versão/custos. B5 DES-001: apenas GET/card, sem transportar POST/RPC de criação.

Nenhum destes recortes requer migration. Contagens locais de requests não demonstram ganho de latência em PROD. B1 e a composição B2–B5 foram publicadas separadamente, sob os próprios gates documentados acima. Novas publicações dependem de base atual, regressões e todos os gates pertinentes.

## Limite do pacote C publicado — estrutura sem ativação

A PR #4 mantém a interface e integrações candidatas sob gate DEV. C publicou somente quatro SQL de fundação/catalogo/dependências/metadata, não o editor ou consumidores. Proposta de carga/ensaio de ativação seguem puros e sem transporte; nenhuma matriz/grant/modo operacional foi aplicado a funcionário. Nenhuma outra migration da PR4 vira migration PROD por associação. A3/A6 e próximos pacotes mantêm os próprios gates.

## Gate de dependências

DEP-001 permanece aberto na base antiga: Next16.1.4 e sharp0.34.5. Revalidação nas fontes oficiais confirmou advisories de Image Optimization: [AVIF](https://github.com/advisories/GHSA-2xp9-vwfh-vxw4) e [SVG](https://github.com/advisories/GHSA-2464-fhr4-w9xw). O segundo cita sharp>=0.35.5 como workaround. A composição runtime publicada em A usa Next16.5.1/sharp0.35.6, fora dos ranges citados, e concluiu os ensaios locais descritos no registro A; não foi feito teste de exploração em PROD.

Alertas específicos de [Windows](https://github.com/advisories/GHSA-p293-qw3h-jr36) e [`use cache`](https://github.com/advisories/GHSA-673q-mjm6-r5xr) têm condições distintas; não inferir exposição só pelo rótulo. Não foi demonstrada execução comercial de cross-spawn no servidor. D-023 aprovou expressamente o recorte seletivo e seus ensaios; não existe autorização para ignorar risco crítico ou atualizar o restante indiscriminadamente. A combinação final publicada em A foi confirmada nos checks registrados; isso não elimina os17 alertas remanescentes nem os137 diagnósticos do linter alternativo. C e outros pacotes continuam sujeitos aos próprios gates; a validação autenticada amostral pós-B foi concluída em D-024.

## Procedimento para próximos pacotes, após todos os gates

1. Reconfirmar main/produção, comparar allowlist e SHA imutável, checks e ausência de conflito; registrar PR/release independente. Não remover o bloqueio da branch de trabalho.
2. Se houver DDL, MCP do destino exato, revisão individual e ensaio anterior; pós-check imediato. Não usar db push/reset/repair/replay. A e B1 não exigiram banco e tiveram zero migrations PROD.
3. Preferir build production sem atribuir domínios, validar o mesmo deployment e só então promover; MCP oficial ou CLI autenticada com projeto/equipe explícitos. Não criar preview com identidades DEV no banco PROD.
4. Validar rotas, Auth/permissões legadas, integrações por leitura e logs, sem escrita administrativa/comercial fictícia. Registrar horário, SHA, deployment e sinais observados.
5. Não prosseguir ao próximo pacote sem estabilidade verificável. Qualquer acesso indevido, regressão relevante, erro novo persistente ou efeito externo incerto exige interromper e reverter.

Rollback A: voltar tráfego ao deployment anterior a A (`dpl_9FJTnnTuYiVQTiQve6J7hJNpZtzC`), cuja existência/estado/aliases foram conferidos, sem alterar banco ou dados. MCP `request_rollback` e `request_promote` estão disponíveis. Essa disponibilidade e a compatibilidade sem DDL tornam a estratégia identificável, mas **reversão de tráfego ainda não foi executada/ensaiada nesta rodada**. Rollback B: voltar ao deployment A `dpl_2zfQG8rVszd3bNZGza8TGawmcbMr`. Nenhuma alteração foi revertida em produção.


## A5 — clique de observações publicado

PR #10; candidato bf6eb163ed81b5770798eb7cc14c13a00769aca7 sobre A4; merge bfeb7b1f4023280f9b87aece2e10e43bd50cfb64, árvores idênticas89e2d7c9f703353167e74df121e24c25d85615aa. Deployment dpl_CqCiPt4UDuaDdyapxwaHautf5yRi READY/production, alias lebebe.cloud. Uma linha data-no-drag na Cell legada; sem permissões novas/DDL/infra DEV.

4.731/0/8, TS0, lint0erros/60avisos idênticos à baseline, build completo0, 29 smokes; browser fixture reproduz causa e correção desktop, preserva toque, teclado, cancelamento e arraste fora da célula. Preview READY/checks SUCCESS. Pós-check de sessão legítima confirmou consulta200/GET200/clique físico/editor/Escape, sem salvar nem digitar dados; console0 e logs amostrais15m sem linhas. Não houve overflow na amostra PROD. Rollback previsto: deployment A4 dpl_FmWPsa6zyUY9p7ra8Q89PKEFjFkj, sem reversão de dados. Sem rollback executado.

[Manifesto](manifesto-release-a5-d026.json) · [Pós-check](verificacoes-pos-publicacao-a5-d026.json).
