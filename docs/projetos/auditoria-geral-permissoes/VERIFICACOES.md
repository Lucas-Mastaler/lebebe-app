# Verificações executadas e plano de regressão


Complemento: A5 publicado pela PR10/bfeb7b1f4, deployment dpl_CqCiPt4UDuaDdyapxwaHautf5yRi READY; 4.731/0/8, TS/lint0/build/smoke29 e pós-check autenticado sem gravação. Horários aplicados somenteDEV20261210044739; novas ACLs/service-only, cinco campos nullable, zero janelas e hashSGI preservados. AUT-002 integrado em554be9cdc/4d6547255; 218 casos dirigidos PG17.5 passaram, sem somar aos totais históricos ou substituir a geral conjunta.

## Checkpoint vigente D-026 — 09/12/2026

**Complemento10/12:92capacidades integradas no candidato DEV**, registro5403754e2, incluindo consulta ConfigDatas e custos. Proposta local92/88valoresdefinidos+4Ptécnicos porperfil, zero dependências inválidas; nenhum grant/modo funcional em usuários reais. Novos testes dirigidos:205capacidades/ConfigDatas,282Pedidos,91custos,44laboratórios e70catálogo/ativação; há sobreposição, não somar.41Node passaram e renderer confirma matriz460células semdrift. Avaliador temporal somente puro/semconsumidores; persistência e cron/guards ainda pendentes. **Geral062d2bbf4:5.869/0/8,388arquivos,TS0/lint0erros59avisos/build0; apósatributocélula, reteste24 ebuild/TSfinal3a61 aprovados**; resultados abaixo correspondem aos SHAs históricos explicitados. [Prova D-026](verificacoes-implementacoes-d026.json).

**83 capacidades no candidato integrado**, com oito complementos confirmados de Pós-venda/NFe/Usuários; sete chaves com contrato D-026 em implementação e duas fora desses lotes continuam legadas. Guards, escopos, sigilo e whitelist preservados; decisões humanas D-004/D-007/D-013 resolvidas porD-026, implementação em andamento. Não houve carga de matriz ou ativação funcional em usuários reais.

**QA local do integrado aprovada com limites em24519f7b5.** TypeScript0, lint0erros/59avisos, build completo16.5.1, **5.456 aprovações únicas/zero falhas/oito não executados** e27 testes Node. Geral inicial5.261/0/203, seguida dos195 casos SQL antes omitidos (195/0/0); não há duplicação na soma. Oito restantes: seis skips preexistentes de geocache e dois opt-in reais Drive/Redis, sem supressão de checks. [Prova sanitizada atual](verificacoes-complementos-d024.json). Isso não encerra homologação operacional ou fases inteiras.

| Recorte / evidência | Resultado confirmado | Limite |
| --- | --- | --- |
| Banco D-021–D-025 — [STATUS](STATUS.md) / [DECISOES](DECISOES.md) | **8 aditivos DEV / 0 migrations PROD**, com pós-checks | Não é paridade integral DEV/PROD nem allowlist automática de C. |
| Perfil CAS — [prova real D-024](verificacoes-con001-concorrencia-real-d024.json) | SQL MCP + PostgREST HTTP reais; sete amostras de bloqueio, uma alteração/uma auditoria e revisão obsoleta recusada | HTTP 500/código 40001; o mapeamento do aplicativo para 409 não foi exercido com Auth real. |
| Vínculo de perfil e unidades — [D-024](DECISOES.md) / [unidades DEV](verificacoes-unidades-dev-d024.json) | Mutação/auditoria transacionais nesses dois recortes; operações, negações e rollback integral conferidos | Last-write-wins sem CAS obrigatório; sem concorrência/Auth de operador nesses recortes; role/status/cadastro/convite separados. |
| Controles NFe — [browser D-024](verificacoes-importacao-nfe-browser-d024.json) | **28 cenários** em dois clientes e duas larguras; 20 sem POST, 16 POSTs interceptados e 24 validações de período sem POST; zero pageErrors | Auth/whitelist/permissões/HTTP fixtures. Nenhuma API Next, DB, provedor ou importação operacional executada. |
| Writer de auditoria — [STATUS](STATUS.md) / [D-024](DECISOES.md) | Transporte direto server-only corrigido,113 testes dirigidos/revisão independente e checks gerais aprovados | Sem alegar vazamento ocorrido, atomicidade geral ou saneamento dos logs antigos dos providers. |
| QA geral atual de 83 capacidades/RPCs/writer | **Aprovada localmente com limites**:5.456/0/8,27 Node,TS/lint/build | Prova atual em verificacoes-complementos-d024.json; não é validação operacional completa. |

Os sete aditivos são OS CAS, controle administrativo automático, criação atômica de Recebimento, conferência canônica exclusivamente DEV, perfil legado transacional, vínculo de perfil e unidades. Os dois últimos têm registros remotos UTC `20261210001428` e `20261210005105`; a data operacional é 09/12. Os demais registros constam no STATUS. Sem reset/replay/repair; modos globais legados e constraint contra aplicação preservados.

### D-025 / D-026 — complemento vigente

D-026 aprova continuidade de operações realmente iniciadas, exceção individual de horário com vigência/auditoria, regra de avanço pós-Venda fechada, laboratórios exclusivosDEV/Preview e desativação/reativação preservando histórico. Matriz revisada em16células; concessões iniciais editáveis, nenhuma carga/ativação real.

Role/status emf60f3eba5:177dirigidos,TypeScript/build/lint aprovados. Geral5553/1/8 seguida de correção da comparaçãoCRLF e reteste4/4 resulta5.554casosúnicos/zero falhas/oito skips; não é nova geral. MigrationDEV20261210024906 aplicada; ensaio com service_role confirmou duasoperações/duasauditorias e rollback de subtransação/total, resíduoszero. [Prova](verificacoes-role-status-dev-d025.json). TriggerPROD usa tabela semschema e não fixa search_path: incompatível com RPCnova nas transições protegidas; publicação desse recorte pendente, semalterartriggerPROD.

### CON-001 — concorrência real demonstrada no recorte de perfil

A [prova real D-024](verificacoes-con001-concorrencia-real-d024.json) registra PIDs distintos e sete observações `pg_blocking_pids` de B aguardando A. A gravou uma alteração/uma auditoria; B retornou **HTTP 500 com código 40001** por revisão obsoleta. A sobreposição foi demonstrada pelo banco, não pelo alinhamento de timestamps de hosts diferentes. O adapter do aplicativo mapeia 40001 para 409, mas esse caminho não foi um teste HTTP com sessão Auth real de operador.

Alvos/auditoria descartáveis foram removidos, o escopo foi consumido/expirado e outro administrador ativo foi preservado; nenhum Auth foi criado. Isso não demonstra ausência global de deadlocks, adesão dos demais writers ou resolução integral de CON-001. Nos recortes de vínculo de perfil/unidades, falhas de escrita/auditoria foram injetadas somente em PGlite; a prova [unidades DEV](verificacoes-unidades-dev-d024.json) separa isso das operações reais revertidas.

A4laboratórios publicado independentemente em [PR9](https://github.com/Lucas-Mastaler/lebebe-app/pull/9)/mainf564724aa/deploymentdpl_FmWPsa6zyUY9p7ra8Q89PKEFjFkj READY, semDDL. 4.731/0/8,TS/lint/build/Preview e28smokes locais; pós-checkautenticadoInicio/me200/console0/4labs404/logsamostrais0. [Manifesto](manifesto-release-a4-d026.json) / [pós-check](verificacoes-pos-publicacao-a4-d026.json). Custo epermissões92 permanecemDEV, semativação. A5 é candidato local do clique, sempublicação ainda.

### Publicações e candidatos independentes

- **A / [PR #5](https://github.com/Lucas-Mastaler/lebebe-app/pull/5):** merge `b1a8dafc9e522513639d644bf4550bfab8079a2e`, READY, pós-check autenticado/HTTP/logs limitado à amostra descrita em [verificações A](verificacoes-release-a-d023.json).
- **B / [PR #6](https://github.com/Lucas-Mastaler/lebebe-app/pull/6):** merge `ad7ea5442574cb9f450aa64b9a6202e059e4637e`, READY. Negação anônima/logs e **consulta positiva autenticada amostral concluídos**, conforme informado pelo coordenador. Na sessão legítima de Inteligência Comercial, filtro 01–09/12 retornou 142 resultados/20 linhas, com paginação 2/8, `/api/sgi/vendas` 200, console sem erros e monitor error/fatal de 15 minutos sem linhas; sem escrita/sincronização/IA. O login manual antes pendente foi satisfeito, sem extrapolar para todos os usuários ou para TTFB/desempenho real. Deployment canônico dpl_A61C7KRPYj23b9m2tYq5rSNUpDKF/READY/mainad7 reconfirmado via MCP. [Pós-check B D-024](verificacoes-pos-publicacao-b-d024.json) e [verificações da release](verificacoes-release-b-d023.json). A2 foi publicada posteriormente e está registrada abaixo; novas releases dependem de gates próprios.
- **A2:** [PR #7](https://github.com/Lucas-Mastaler/lebebe-app/pull/7), merge `c7466f4a232f6e336cbcc9f135a707f312e08c09`, deployment `dpl_Enx4r1sCPYBZVRvLYMPTd9DJH6z5` READY/aliases canônicos. Pós-check amostral Auth/adminAPIs200/console0/logs15min sem linhas, sem rollback/DDL. [Manifesto](manifesto-release-a2-d024.json) e [pós-check](verificacoes-pos-publicacao-a2-d024.json). Role/status D-025 integrados e ensaiados somenteDEV, sem publicação; cadastro/convite permanecem separados.
- **C:** não publicado/liberado; compatibilidade, ensaio e recuperação em [CANDIDATO-C](CANDIDATO-C.md), incluindo lifecycle das FKs `RESTRICT`. Zero migrations PROD.

B2–B5 individuais estão completos **somente no recorte de QA local** dos manifestos, sem push/deployment. Composição sobre A2/c746:4.694/0/8,163dirigidos,TS/lint0erros60avisos; build em curso na HEADb65079d1a, árvore idêntica a437 e delta exato12arquivos de desempenho:

| Candidato | Commit local | Geral: aprovados / falhas / não executados | Demais checks e fonte |
| --- | --- | --- | --- |
| B2 DES-005 | `ed87d9ad4` | 4.601 / 0 / 8 | TS/lint/build aprovados; 12 paridades de handlers. [Manifesto B2](manifesto-release-b2-d023.json). |
| B3 DES-004 | `d5046f0b2` | 4.586 / 0 / 8 | TS/lint/build e browser com transporte fixture aprovados. [Manifesto B3](manifesto-release-b3-d023.json). |
| B4 DES-007 | `8705f4f99` | 4.590 / 0 / 8 | TS/lint/build e browser após correção da falha isolada do detalhe. [Manifesto B4](manifesto-release-b4-d023.json). |
| B5 DES-001 | `48d6a09e2` | 4.603 / 0 / 8 | TS/lint/build e 17 paridades; browser 20→0 GETs de detalhe no mount, um ao abrir. [Manifesto B5](manifesto-release-b5-d023.json). |

Os quatro candidatos mantiveram lint zero erros/60 avisos e usaram runtime PGlite existente na geral, com um worker. Não são validação Auth/comercial/PROD nem aprovação do integrado D-024. Artefatos `.next` de QA DEV não serão promovidos prebuilt.

## Checkpoints históricos D-021/D-022/D-023 — anteriores aos complementos D-024

O checkpoint `bd59aeab7`, registrado no [STATUS](STATUS.md), teve **5.114 aprovados / 0 falhas / 8 não executados**, TypeScript/build aprovados e lint zero erros/59 avisos. Antecede os complementos de 83 capacidades, as novas RPCs e o writer de auditoria; não é QA vigente.

O [JSON D-021](verificacoes-continuidade-d021.json) conserva um checkpoint ainda anterior de **75 capacidades**, cinco aditivos DEV/zero PROD e os resultados abaixo. As duas baterias históricas não devem ser confundidas nem somadas:

| Verificação daquele checkpoint | Comando / evidência | Resultado histórico |
| --- | --- | --- |
| Suíte com PGlite configurado | `node scripts/dev-safety/run.mjs test --maxWorkers=1 --reporter=json` | 5.103 aprovados / 0 falhas / 8 não executados; 5.111 casos, 357 arquivos. |
| Lint integrado | `node scripts/dev-safety/run.mjs lint --format json` | 0 erros / 59 avisos, sem desativar checks. |
| Build e TypeScript | `node scripts/dev-safety/run.mjs build` | Exit 0; build completo com TypeScript incluído. |
| Isolamento/catálogo | Testes Node registrados no JSON | 14 aprovados / 0 falhas. |
| Banco naquela etapa | Cinco migrations aditivas DEV pós-checadas | 5 DEV / 0 PROD. |

### CON-001 — ensaio anterior sem overlap, histórico

Ensaio SQL transacional com serviço passou GET/PUT de permissões e janelas, revisão obsoleta e cliente antigo auditado, com rollback integral. O ensaio posterior por dois requests MCP usou PIDs **110010 / 110012**, mas os timestamps SQL mostraram **ausência de sobreposição**: equivalentes SQL 200/409, uma concessão e uma auditoria, CAS coerente e `lock_concorrente_demonstrado=false`. Não houve resultado HTTP real nem prova de disputa simultânea de row lock **naquele ensaio**. A limitação foi sucedida pela prova real D-024 acima, sem reclassificar esta tentativa. Evidência histórica: [verificacoes-con001-concorrencia-d023.json](verificacoes-con001-concorrencia-d023.json).

Cleanup dirigido daquele ensaio deixou atores/perfil/permissões/auditoria em 0, preservando outro superadmin ativo. Identidades reais e a quarentena herdada não foram alteradas. CON-001 continua parcial, mesmo após a prova delimitada de concorrência D-024.

## Histórico D-020 — candidato daquela etapa

Código `767557a15001febb6060bcfef4108258ab109224`. `npm run test:safe -- --maxWorkers=2 --reporter=json`: **4.797 pass / 0 fail / 8 não executados**, 4.805 casos, runtime PGlite existente configurado; sem alterar assertion/timeout ou desabilitar cobertura. Os oito são seis casos Datas já pulados e Drive/Redis reais opt-in. `npm run lint:safe`: zero erros/60 avisos preexistentes. `npm run build:safe`: exit 0, TypeScript incluído. Doze testes Node de catálogo/isolamento aprovados.

Auth DEV real: sessão SSR em RAM, 401/403/422, concorrência 200/409, persistência/versionamento/auditoria e revogação. Aplicação sintética na mesma sessão: API/menu e RLS 0→1→0; 22 handlers Hub/DigiSac negaram antes dos efeitos. Promoções desktop/mobile com Auth real: leitor sem CRUD e sem erros de página; upload/CRUD completo ainda não homologado. Observações: browser com componente real/fixture, 403 mantém item e 200 remove; não é E2E operacional SGI.

Build final sequencial após regeneração oficial de tipos Next; tentativa de remoção do gerado foi recusada pela revisão automática e não executada. Execução inicial de testes irrestrita teve falhas de recursos; repetição com dois workers passou, sem relaxar verificações. Ver CONTINUIDADE-D020.md, PUBLICACAO-CONTROLADA.md e verificacoes-continuidade-d020.json. Esta seção e os resultados abaixo são históricos; não substituem o checkpoint D-024 vigente acima.

## Preparação/estabilização de09/12/2026 — histórico

Base candidata publicada9ea091ef7; a auditoria histórica abaixo usava outra base+diffs. Evidências em verificacoes-preparacao-20261209.json, evidencias-build-preparacao.txt e PREPARACAO-BASE.

| Verificação | Candidata antes | Depois / comando |
|---|---|---|
| TypeScript |17 erros |0; `npm run typecheck:safe -- --pretty false`, exit0 |
| Lint |13 erros/60 avisos |0 erros/60 avisos; `npm run lint:safe`, sem fix/desativar regras |
| Vitest geral |4511 passam/19 falham/33skip |4532 passam/0 falham/33skip,4565 casos/313 arquivos; `npm run test:safe -- --reporter=json` |
| SQL opcional |não executado na geral |25 passam em PGlite, antes pulados:4557 aprovações únicas/8não executados |
| Build |auditoria anterior incompleta |duas execuções completas aprovadas; `npm run build:safe`; segunda compilação53s (não duração total), exit0 |
| Guards/catálogo |inexistentes nesta base |6 testes Node de política,3 de catálogo e4 assertions de transporte sem rede aprovados |
| Migration DEV |tabela ausente |ensaio SQL em memória aprovado; DDL aditivo remoto com pós-validação metadados/ACL, sem fixture comercial |
| Dependências |23 entradas |23,2 críticas/11altas/10moderadas; triadas sem atualização/lock |

Dois testes novos verificam Resend lazy/payload/erro. Os19 testes antigos foram corrigidos por causa comprovada; nenhuma assertion relevante removida e nenhuma regra alterada. Avisos lint e middleware deprecated/fail-open de rate limit local sem Redis permanecem explícitos. Logs de auth/cookies durante static discovery fazem parte do build dinâmico concluído; não representam login operacional validado. Só fonts GET foram permitidas ao build; sem chaves/efeitos externos.

Limites: Auth técnico/sessão real, browser/E2E/visual, Storage/integradores reais não executados.8skip permanecem:6 casos já pulados no código, Drive/Redis opt-in desligados. Reversão SQL ensaiada é transacional local; não é restauração nativa/full de DEV/PROD. Estado F0A por módulo continua parcial, sem autorizar permissões estruturais.

## Evidência histórica da auditoria original

Data:08/12/2026. Estado local auditado: HEAD `ae2823ba150d719eb8f2bb056758d0c29c32b5f2` + diffs preexistentes. Não houve correção de código. Falhas abaixo pertencem ao estado auditado; não foi comparado um checkout limpo do HEAD para atribuir cada uma a commit ou diff anterior específico.

## Procedimento seguro

Lidos package.json, vitest.config.ts, tsconfig, configuração Next/ESLint e integrações opt-in antes de executar. Cópia própria em TEMP com src, public, migrations, fixtures/docs de teste, Apps Script e SQLs necessários. Nenhum `.env*` copiado, nenhuma credencial real fornecida. A montagem inicial de node_modules por junction foi incompatível com Turbopack; substituída por cópia física das dependências já instaladas, sem instalar/atualizar pacote ou lockfile. Uma rodada incompleta por falta de fixtures na cópia foi descartada; os números abaixo são da cópia completa.

Drive real e Redis real foram explicitamente desabilitados (TESTAR_DRIVE_XML=0/DFE_TEST_REDIS=0). A suíte local opcional PGlite foi executada depois, usando runtime já existente e banco em memória. Nenhum script de homologação que grava em PROD foi executado. O helper de PGlite lê um script como texto de fixture e não executa suas operações externas.

## Resultados

| Verificação | Comando | Resultado |
|---|---|---|
| Typecheck integral | `tsc --noEmit --incremental false --pretty false` | exit 2,17 erros em testes; log preservado |
| Lint | `npm run lint` sem --fix | exit 1,13 erros e 56 avisos na cópia |
| Unitários/integrações mockadas | `npm run test -- --reporter=json` |319 arquivos;4661 casos,4609 passaram,19 falharam,33 pulados |
| Integração SQL local adicional | Vitest somente negociacoes/route.test.ts + PRANCHETA_PGLITE_RUNTIME |25 casos aprovados; eram 25 dos 33 pulados da rodada geral |
| Build padrão sem env real | `npm run build`, dependências físicas |Compilou em 69 s; avançou além do TypeScript do Next; falhou em collect page data por Resend sem chave |
| Build com env sintético |Mesmo comando, Resend fictício e Supabase loopback |Falhou ao resolver fontes remotas Caveat; não concluiu build |
| Dependências de produção | `npm audit --omit=dev --json` |exit 1;23 entradas:2 críticas,11 altas,10 moderadas |
| Catálogo estático |TypeScript AST e nomes literais from/rpc × metadados PROD |40 páginas,189 arquivos API,743 arquivosfonte processados;0 nomes literais ausentes; não valida contratos dinâmicos/colunas |
| Metadados/planos |MCP READ ONLY, EXPLAIN semANALYZE |PROD respondeu; DEV recusou 3 tentativas;3 planos estimados guardados |

Considerando os casos únicos da rodada geral e a execução SQL complementar:4634 casos passaram,19 falharam,8 não foram executados. Não somar os 25SQL como testes novos além dos 4661. O relatório Vitest também conta blocos describe como suites; por isso 882 suites aprovadas/12 falhas não significam 882 arquivos. Os 5 arquivos com casos falhando estão abaixo.

## Falhas da auditoria original, com causa delimitada — histórico

| Arquivo/grupo | Quantidade | Diagnóstico e próximo tratamento |
|---|---|---|
| atendimento-automatico/respostas.test.ts |1 |Expectativa textual exata de respostaDataAjustadaD2 diverge do texto atual. Não prova falha de data/cálculo nem autoriza mudar texto operacional sem revisar contrato. |
| procurar-datas/motor/agenda-real-helper.test.ts |8 |Mock de googleapis não intercepta OAuth 2Client.refreshAccessToken (`agenda-real-helper.ts:99`); credenciais do teste são sintéticas. Casos falham na autenticação antes de alcançar Sheets mockado. Corrigir fronteira do teste sem colocar credenciais reais. |
| api/procurar-datas/v 2/diagnostico/route.test.ts |8 |Expectativas de null/blocos antigos divergem de DTO que contém executado:false ou blocos preservados de modo diferente. Sem decisão sobre equivalência do motor por esta auditoria; revisar contrato do diagnóstico. |
| api/procurar-datas/v 2/pesquisar-compat/route.test.ts |1 |Expectativa do argumento único do orquestrador diverge da chamada que também passa opções diagnósticas. Revisar assinatura/expectativa, sem remover opções para fazer teste passar. |
| api/atendimento-presencial/atendimentos/[id]/concluir/route.test.ts |1 |Fixture nao_cliente usa motivoVisita=outros sem complemento, enquanto ficha-schema.ts:708 exige motivoVisitaOutro válido. Retorna 422,teste espera 200. Preservar validação; corrigir fixture mediante aprovação futura. |

Detalhes individuais e mensagens sem stacks/identidades reais: `evidencias-testes.json`. Oito casos restantes não executados:6 de consulta-datas-mere já pulados no código e 2 integrações externas opt-in (Drive/Redis). Não são regressões aprovadas nem integração real validada.

### TypeScript

17 diagnósticos:1 atribuição read-only NODE_ENV no teste Auth/agente,10 incompatibilidades Response/NextResponse em Hub/alertas,4 fixtures de ProcessEnv em agent-bootstrap e 2 campos duplicados em fixture DigiSac. Os 2 erros adicionais da primeira cópia eram fixtures faltantes e desapareceram ao completar os arquivos; não entram no baseline 17. Ver log integral.

### Lint

13 erros:6 any em FichaPageClient,1 setState em efeito do teste de essenciais,5 prefer-const no registrador de pendências DigiSac e 1 any no auditador de pesquisa v 2.56 avisos em arquivos diversos. A cópia evita que outputs e scripts paralelos ampliem o lint por arquivos fora da aplicação; não chamar esse resultado de lint de toda a worktree original com seus diretórios temporários preexistentes.

### Dependências e build

`evidencias-npm-audit.json` inclui títulos, links dos advisories, intervalos e encadeamentos do registry na data da execução. Não são 23 vulnerabilidades exploradas no app. As 2 entradas críticas exigem triagem prioritária (next e cross-spawn). Nenhum npm audit fix, install ou mudança de versão foi feito.

`evidencias-build.txt` separa montagem por link, compilação física sem env e tentativa sintética com falha de fonte. Compilar não equivale a build completo, e nenhuma dessas tentativas valida PROD. RESEND_API_KEY é lida no import em `src/lib/email/resend.ts:3`; a dependência de fonte vem de next/font no layout/Início. Valores sintéticos não produziram chamadas funcionais de email/Auth.

## Cobertura e lacunas da auditoria original — histórico

- Vitest usa ambiente node e inclui `.test.ts`, com muitos testes de helpers, contratos/migrations e handlers mockados; existem renderizações estáticas de componentes, mas isso não valida interação/DOM real ou aparência.
- A suíte SQL executada testa operações de negociação, concorrência, idempotência, ACL e histórico em Postgre SQL/WASM efêmero. Não valida Auth/Storage/Google/Redis do DEV.
- Não há testes dedicados module-access.test.ts/access-window.test.ts, runner E2E ou ferramenta de cobertura de linhas configurada no package. Não foi instalado provider de coverage. Não afirmar cobertura 0% nem inventar porcentagem de linha.
- Não executados: login/sessão técnica, browser/E2E/visual, fluxos reais de gravação, importação NF e/Gmail/SEFAZ/Drive, finalização Sheets/VPS/Calendar, mensagens DigiSac, modelo IA pago ou homologação operacional. Isso evita efeitos externos e não substitui a futura validação em DEV preparado.

## Plano de regressão da auditoria original — histórico

| Pacote | Casos obrigatórios |
|---|---|
| Resolvedor central |Sessão/ativo/role, perfil ausente/inativo, override allow/deny/erro, dependências e ciclos, módulos ativos/públicos/admin, custo omitido em erro |
| Janelas |Bordas no timezoneSP,3 tipos de dia, superadmin, operação em curso e política de API aprovada |
| Administração |Delegação/alvo próprio/admin, perfis atribuíveis, versão concorrente, falha de auditoria, transação e rollback; trocaA/Bcom respostas invertidas |
| Recebimento |NF normal/OS/avulso, volumes+/-/todos, dois usuários, recálculo, local/ref/SKU, divergências, timer/inatividade/reload/pausas/manual, finalização/cancelamento concorrentes, resposta perdida e recuperação de integração sem duplicar |
| Prancheta |Autoria/unidade/prazo 3 d, rascunho 5 d/cache/flush/conflito, cliente/telefone/criança, essenciais atual vs snapshot, retorno/negociação/venda digital/perda/correção, versão e efeitos atômicos |
| Pedidos |Moriah/Exclusive/Decorisi, unidades, estado, versão/idempotência, anexos por slot e URL privada, custo fora do JSON, status/cancelamento/fechamento/SGI e resposta incerta |
| Comercial/Datas |Sem cliente, filtros/agregados/telefone/DDI/ciclo, API negada por capacidade, IA visualização vs execução, pré-agendamento condicionado; engine intacto e contrato legado preservado |
| Performance |Mesmas fixtures/roles/ambiente/cache, requests/bytes/queries/TTFB, primeira expansão e frescor no foco; paridade do resultado e sem consultas negadas |

Executar as suites afetadas por cada entrega; suite global e build no fechamento de fase/candidato. Comparar falhas conhecidas sem aceitá-las silenciosamente como novas. Ambiente local com banco PROD não é sandbox.

## Pendência de limpeza local — registro histórico, não revalidado

A revisão automática rejeitou a exclusão do temporário próprio por política, sem motivo mais específico no retorno. Permanece `C:\Users\lebeb\AppData\Local\Temp\lebebe-auditoria-aw7z0h6y`, com cópia de fontes/dependências/fixtures e logs, sem arquivos env reais. Nenhum output/worktree anterior foi removido. A pendência não afeta código ou bancos, mas a limpeza solicitada não foi concluída.
