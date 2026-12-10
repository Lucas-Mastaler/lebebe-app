# Status — Permissões, confiabilidade e desempenho

Projeto: auditoria-geral-permissoes
Estado: EM_EXECUCAO — D-026/D-028; piloto de continuidade desativado
Atualizado: 10/12/2026 (São Paulo)
PR: https://github.com/Lucas-Mastaler/lebebe-app/pull/4 — Draft
Branch: codex/auditoria-geral-permissoes
Worktree: C:/Users/lebeb/.codex/worktrees/lebebe-auditoria-documentacao

## Contrato vigente e prioridade

**Fronteira de encerramento D-029:** concluir somente os três recortes já em implementação (timer/pausas manuais, concorrência de gravações do Recebimento e horários/continuidade HTTP+banco), integrar o viável, executar validação dirigida e regressão geral final, salvar commits/PR #4 e consolidar os nove pacotes publicados. Nenhuma nova frente. Achados independentes viram tarefas posteriores; identidade operacional, integração indisponível e homologação humana são bloqueios documentados, sem busca indefinida. A rodada pode encerrar com o projeto aberto e pendências retomáveis. Sem publicação crítica forçada ou ativação dos funcionários.

D-022 autoriza avanço autônomo e releases independentes somente sob todos os gates. D-026 resolveu as decisões humanas: conclusão controlada de trabalho efetivamente iniciado, ampliação individual temporária/auditada, avanço de Pedidos após Venda fechada, laboratórios DEV/Preview, desativação/reativação e concessões iniciais editáveis. Página aberta ou GET não inicia operação. Custos internos, unidade, autoria, prazo, estado, último superadmin e demais regras aprovadas permanecem protegidos.

Prioridade desta rodada: horários/exceções/continuidade, atomicidade/concorrência/recuperação do Recebimento, validação e consolidação. Não iniciar auditorias adicionais. **Ativação de permissões em funcionários permanece reservada à revisão do responsável.** Não reabrir decisões D-026 como aprovação técnica.

D-027 autorizou **somente alinhar a whitelist DEV à lista operacional exata CODE=PROD**. Aplicação concluída; nenhuma conta criada/promovida e nenhuma alteração PROD. Essa autorização não inclui simular um funcionário nem promover conta técnica.

## Produção: nove pacotes independentes

| Pacote | PR / merge | Deployment |
| --- | --- | --- |
| A confiabilidade/runtime | #5 / b1a8dafc9e522513639d644bf4550bfab8079a2e | dpl_2zfQG8rVszd3bNZGza8TGawmcbMr |
| B1 histórico comercial | #6 / ad7ea5442574cb9f450aa64b9a6202e059e4637e | dpl_A61C7KRPYj23b9m2tYq5rSNUpDKF |
| A2 transporte de auditoria | #7 / c7466f4a232f6e336cbcc9f135a707f312e08c09 | dpl_Enx4r1sCPYBZVRvLYMPTd9DJH6z5 |
| B2–B5 desempenho | #8 / c5acb6e9b01f47f5fbb011c24c5d7a116577061d | dpl_3gUm5ESi6V2v5D31oeXfmGsGARXp |
| A4 laboratórios D-026 | #9 / f564724aabefa90606b7fedc06c8a280e2d889ca | dpl_FmWPsa6zyUY9p7ra8Q89PKEFjFkj |
| A5 clique de observação | #10 / bfeb7b1f4023280f9b87aece2e10e43bd50cfb64 | dpl_CqCiPt4UDuaDdyapxwaHautf5yRi |
| C fundação sem ativação | #11 / a0c904edc5b77d9d153fa5b46dc0af1e087a46b2 | dpl_7gNp2gWwFXuz3ZLqEvntMJJi2g5S |
| A7 role/status transacionais | #12 / 52039856e980b9c802c59336bd0802935cf8a7ff | dpl_3Rai1JMgpD8b37eKUPimi5VQHE7o |
| A3 recuperação de senha | #13 / 51b41f142fcc04633a2c56b076c202784bffe96a | dpl_3Y8zitYQiJPRXGJGgEgjTfUjRZBv |

Última base confirmada: A3/main `51b41f142fcc04633a2c56b076c202784bffe96a`, deployment `dpl_3Y8zitYQiJPRXGJGgEgjTfUjRZBv` READY/production/lebebe.cloud. Não houve publicação crítica adicional do piloto. Cinco migrations PROD desta meta: quatro C e uma A7 (`20261210093507`). Nenhum rollback de publicação executado.

A3: recuperação com origem/elegibilidade corrigidas; QA própria4.835/0/8, TS/lint/build aprovados. Pós-check público e sessão legítima Início/me200/console0, negativas sem email/reset real e logs amostrais sem grupos; nova amostra após mais de50min também sem grupos. Amostras adicionais às14:34:35UTC e16:33:57UTC confirmaram o mesmo deployment/SHA/aliases READY e nenhum grupo error/fatal retornado em suas janelas15min; main remoto51b41f14 também confirmado no último check. Não é prova de entrega positiva de email nem monitoramento contínuo. Rollback A3=A7 READY/InstantRollback habilitado na conta autorizada, sem executar ou restaurar dados. [QA A3](verificacoes-release-a3-d026.json) / [pós-A3](verificacoes-pos-publicacao-a3-d026.json).

A7: role/status e auditoria transacionais, pré/pós-DDL e Auth/admin200 aprovados; nenhuma mutação funcional de usuário real. [Banco](verificacoes-role-status-prod-d026.json) / [pós-A7](verificacoes-pos-publicacao-a7-d026.json). Demais pós-checks e reversões: [releases controladas](RELEASES-CONTROLADAS.md). Amostras não validam todos os funcionários/integrações ou TTFB.

Fundação C publicada sem ativação:92metadados/112entradas,26modos legados e zero concessões funcionais. A PR#4 permanece Draft com deployment automático da branch bloqueado; nunca publicar seu conjunto integralmente.

## Integração e QA atual

92 capacidades integradas no candidato DEV, mesmo resolvedor UI/API. Proposta local:88 valores definidos e quatro pendências técnicas por perfil, zero dependências inválidas,460células revisadas preservadas. Não há transporte de aplicação da matriz a funcionários. Pedidos, custos e seis controles D-026 continuam sujeitos à homologação/publicação funcional própria. [Consolidação](verificacoes-implementacoes-d026.json).

Última QA completa: **5ffd9b9c09a76115b673a76e55f63b57cd0fd731: 7.096 aprovados, zero falhas, oito skips conhecidos em414arquivos, PGlite17.5; TypeScript0, lint0erros/59avisos da base e build0.** Inclui snapshot/HTTP/timer6. [Prova](verificacoes-integrado-timer-d028.json). Node503/0/0 emc28fe é bateria separada (LAB42 incluída). QA snapshotdd505/6.960,0fe2/6.834 e anteriores são históricas, sem somar baterias. AuthMatic/fluxo comercial real/cron/middleware e integração LAB+A continuam pendentes; Bmanual ainda isolado.

## Horários e piloto de continuidade

Ampliações: persistência/API/UI preparadas sob guard DEV local/SA/alvos sintéticos. Auth HTTP real de ampliações completou14/14 passos e quatro auditorias, incluindo expiração, revogação,409 e422. DoisAuth próprios removidos; cleanup MCP independente zero, schema/baseline externos preservados, servidor próprio encerrado. Tentativa1 incompleta e causa indeterminada preservadas, sem replay do escopo. [Prova Auth](verificacoes-ampliacoes-auth-dev-d026.json).

Guard de acesso individual (`917cab879`) soma exceções completas à janela do perfil somente sob flag DEV fechada; perfil ativo obrigatório, fim exclusivo/BRT e falha identificada sem payload. Legado e bypass SA preservados.127focais/TS/lint/peer aprovados, incluídos na geral atual. Flag `LEBEBE_JANELAS_INDIVIDUAIS_DEV` não ativada. [Prova](verificacoes-ampliacoes-guard-d026.json).

Piloto persistido integrado: consumidor `bf7fc7f0a`, script browser `e456188e9`, SQL `ea324b705`. SAMEJWT vincula ator/Auth/sessão, perfil, recebimento, etapa, origem temporal e epoch. Contexto nasce de efeito real aceito e admite continuidade após corte; recibo próprio reconcilia sem reaplicar, ausência conserva IDs. Corrigidos reload preso em Carregando e limite int4 antes de gerar IDs. Timer recebe atividade somente após novo efeito confirmado. SA/bulk/OS conservam protocolo legado.

Baseline consumidor324/núcleo54/browser18 preservada. Correção de recuperação integrada em055995f90/85130bb88: consumidor346focais, núcleo60SQL e browser30/30 desktop/mobile passaram nos recortes próprios; estes totais se sobrepõem à geral. Browser utiliza componente real e Auth/backend simulados; duas capturas novas Root inspecionadas. [Baseline](verificacoes-continuidade-consumidor-d026.json) / [recuperação](verificacoes-recuperacao-contexto-d027.json).

**Núcleo instalado somente DEV como `20261210144441`, fonte `20261210132852`, configuração OFF/epoch1; flags continuam desabilitadas.** Pré/pós MCP confirmaram12funções/body/ACL,4tabelas privadas/RLS,2triggers novos e baseline anterior integralmente preservada. Quatro negativas reais: anon42501x2 e authenticated semclaimsPT403x2; privado vazio e pós-negativas idêntico. Não houve Auth, fixture comercial ou ON; PT503OFF viaRPC não foi ensaiado sem operador legítimo. [Prova nativa](verificacoes-core-continuidade-dev-d027.json).

Cron19h e middleware mantêm o comportamento legado; o ensaio DEV confirmou manutenção das duas sessões após ban/unban; execução do cron e Auth PROD não foram ensaiados; página e ações auxiliares exigem compatibilidade antes de ativar continuidade. Não pular globalmente o logout por existir qualquer contexto. Origem expirada naturalmente difere de revogação explícita. [Contrato completo](CONTRATO-JANELAS-D026.md).

O reset local exige POST original com PT410+HTTP410 e marcador exato, depois de binding próprio confirmado e rollback daquela tentativa. GET410, ausência, resposta contraditória ou transporte incerto mantêm IDs/bloqueio. Recusa de quantidade mantém contexto válido; nova tentativa deliberada após410 cria contexto novo e reavalia horário/gates. Não há tombstone novo numa transação abortada nem reenvio automático. QA completa85130:6.723/0/8 em408arquivos,TypeScript0/lint0erros59avisos/build0 aprovada; revisões sem pendências. Não somar ou atribuir a bateriaea324 à nova fonte.

## Recebimento: progresso e limites

Pré-validação CON005-A (`0c352edab/b82b1f422`) calcula em RAM e valida normais/OS/pausas antes de flush/SKU, com falha controlada503. [Prova](verificacoes-con005-prevalidacao-d026.json).

Fechamento+pendência (`a78c144d9`) usam uma transação INVOKER/ACL authenticated, lock pai/estado e UPDATE final+INSERT opcional. Falha da pendência reverte fechamento e retorna500 controlado; zero-row/resultado incerto não dispara integrações. Migration aplicada somente DEV como `20261210130223`, corpo/ACL/metadata conferidos e três negativas42501/rollback semDML. [Prova](verificacoes-fechamento-local-d026.json).

CAS cancelar (`974739d96`) exige statusaberto e retornolinha; finalização vencedora não é sobrescrita.208focais Root/TS/lint/build aprovados naquele incremento, agora incluído na geral ea324. [Prova](verificacoes-cancelar-cas-d026.json).

CON-005 permanece PARCIAL: snapshot7be1/78a já reúne cache/SKU/timer oficial/fecho/pendência na mesmaTX; outros writers e efeitos externos seguem fora, sem outbox/idempotência global. Ordem Sheets/VPS/Calendar preservada. Concorrência/cancelar-finalizar e resposta perdida exigem homologação nativa. Constraint DEV de duração manual diverge de PROD e foi preservada; não relaxar para aprovar teste. Reversão do app mantém RPC aditiva sem uso, sem reabrir recebimentos/restaurar dados.

## DEV: estado confirmado e D-027

Destino **lwsahhiivxewvwlctppx**, PG17.12. Dezenove migrations controladas: OS20261209210532; admin211907; criação212121; conferência212815; perfillegado220536; vínculo20261210001428; unidades005105; role/status024906; ampliações044739; AUT002045111; metadataD013051230; pathrole/status071635; fechamento130223; whitelistD027135955; núcleoOFF144441; leituraRetomada153412; locksCompartilhados171546; snapshot184811; timerAtômico192923. Dezesseis aditivas, um alinhamento autorizado, uma revisão de locks e uma revisão da ABI6 aplicada sobOFF. Não realizar reset/repair/replay/sincronização automática. Estruturas individuais DEV14colunas e PROD9legadas ainda divergem; não presumir compatibilidade.

D-027: fonte `20261210135422_alinhar_whitelist_matic_dev.sql` aplicada como `20261210135955`. Corpo operacional igual CODE=PROD; owner/config/ACL e metadata preservados. Primeira aplicação recusada e revertida integralmente, sem history: transporte Python duplicou CRLF (18CR contra9). Transporte JSON exato corrigiu, asserções inalteradas e segunda aplicação aprovada. SHAraw/GitLF e query exata preservados; não editar migration já aplicada. [Prova/reversão](proposta-alinhamento-whitelist-dev-d026.json).

Pós-check: interseção whitelist CODE×DB=2; Auth correspondente=0 e cadastro público ativo correspondente=0; AuthRows3/PublicRows4 inalterados. Portanto **positivo Matic ainda depende de identidade/cadastro DEV legítimos**, não de nova substituição de whitelist. Não criar/promover/impersonar operador por inferência. PROD confirmado sem essa migration e sem alteração de sua função.

Uma linha SA sintética herdada, semAuth/perfil/grants/reserva, permanece em quarentena protegida pelo último superadmin; não promover conta para limpar. Ensaios de role/status e perfil CAS anteriores têm provas próprias e cleanup dirigido zero; não equivalem à concorrência do Recebimento. Dependências residuais e integrações reais permanecem registradas nos relatórios, sem abrir nova auditoria.

## D-028 — continuação técnica em curso

99ee3b3ce corrige leituras inconclusivas antes do primeiroDML:24repros falharam antes (18HTTP200 indevidos/6shapeexceptions),77casos passaram após a correção, lint0. Metadados8tabelas confirmados somenteleituraMCP emDEV/PROD. Não é atomicidade global ou QA completa nova. Retomada own/SSR integrada3020622c7/0fd202d31/0fe2d8f10;400focaisadapter/página e93SQL17.5,peer0. Reader fonte20261210150938 aplicado sóDEVcomo20261210153412: duasfunções/hash/ACL corretos,baseline15 intacta,4negativas(pública+privada×anon/authsemclaims),OFFepoch1/semAuth/DML. QA0fe2 completa6.834/0/8 em409arquivos,TypeScript0/lint0erros59avisos/build0. Nenhuma flag ativa. [Native16](verificacoes-retomada-dev-d028.json). [Prova](verificacoes-finalizacao-leituras-d028.json).

Cron permanece inalterado. Não assumir que ban/unban1s revoga sessões: docs atuais/SDK/upstream contradizem o comentário legado; o ensaio DEV confirmou duas sessões mantidas; efeito em Auth PROD/execução do cron não foi ensaiado. Sem API oficial por session_id identificada, admin.signOut exige JWT. Antes de qualquer exceção, cobrir request/session/entidade e RPC/RLS diretos; outro login/rota não deve herdar liberação por existir contexto. [Contrato](verificacoes-contrato-logout-d028.json).

Guard/runner com recibo factual integrado em5d05539fc/39689121f: sete arquivos de tooling, **447 testes Node completos/zero falhas/skips**, sintaxe/lint0, peer independente sem achados. Oito módulos de cache conferidos byte a byte. Na fonte396, aplicação/SQL eram idênticos à QA0fe2; o lote de locks abaixo é posterior e tem validação própria. A bateria414 anterior permanece histórica.

Tentativa Auth DEV1 parou em LINK_A antes de sessões/ban/logout; recuperação própria GET/DELETE e MCP0 preservados. Repro Root confirmou falsa negativa por comparar created_at Auth com relógio Node. A correção exige recibo factual Root, vinculado ao preflight0→Auth1, ID/email/data exatos do provedor/MCP, baselines e fonte, antes de promover ID/hash/OTP; sem tolerância arbitrária. Reserva1 não foi reutilizada. [Histórico](verificacoes-logout-auth-dev-d028.json).

**Tentativa2 concluída em Auth real DEV:** MCP confirmou A1/B1 no início e após ban1s/unban, A0/B1 após logout localA e A0/B0 após globalB. getUser negou sessões removidas com400; getClaims permaneceu verificado e não prova sessão viva. DELETE próprio confirmado pela API; MCP independente Auth0/sessões0. Demais Auth3/sessões17, doze tabelas public/core, funções public/core e metadados Auth consultados permaneceram idênticos. Sem email/cadastro/perfil/grant/whitelist/fixture comercial, PROD, cron ou middleware. Não generalizar resultado DEV para Auth PROD. [Prova completa](verificacoes-logout-duas-sessoes-dev-d028.json).

## Concorrência nativa local e locks compartilhados

PostgreSQL17.12 real em container próprio, networknone/sem portas/sem mount do host, separado dos demais projetos. Fixture Auth/whitelist/clock simulada, não clone nem positivo Matic. Baseline3casos/9amostras de pg_blocking_pids confirmou serialização indevida entre atores/recebimentos distintos; dois deltas preservaram dois efeitos e comando duplicado reconciliou sem reaplicar. Após revisão dos dois locks comuns para FOR SHARE: cinco casos passaram, três observações mostraram transações distintas simultaneamente concluídas/abertas sem bloqueio; alterações administrativas de perfil/módulo continuaram esperando o comando (doze amostras reais de bloqueio nos casos pertinentes). Reversão SQL/restauração e caller4args sob OFF passaram em três checks separados, sem alterar dados/história da fixture.

Commit1e738a5cd: corpo do bridge igual ao anterior exceto os dois locks de perfil/módulo; locks Auth/ator/vínculo e demais validações preservados.93SQLPG17.5/0/0,TypeScript0/lint0 e peer sem achados. Migration fonte20261210170641 aplicada somenteDEVcomo20261210171546. Pós-MCP: novoMD57ad9d06e...,mesmoOID/owner/ACL/config,134outrasfunções idênticas, metadados de tabelas/policies/constraints/triggers/ACL, dados e57entradas anteriores do histórico preservados; uma entrada nova. Três negativas reais42501/42501/PT403 passaram, pós-negativas idêntico. CoreOFF/epoch1 e PROD preservados. Não elimina serialização por ator nem prova ausência global de deadlocks. [Prova](verificacoes-locks-contexto-dev-d028.json).

QA histórica6.834/447Node precede locks; QA nova dd505 inclui locks/snapshot com6.960/0/8 e502Node separados. Nenhum novo release ou ativação.

## Snapshot integrado e fronteira SQL local

Fonte8adfc89c2+d544f6f83 integrada em7be1d77d2/78a7640e8 e salva no GitHub, sem deploy. Cache/SKU/timer/fecho/pendência passam pela mesmaTX INVOKER com snapshot sob locks. NULL interno causa rollback; coleções vêm de reader JSONB escalar completo, reutilizado pelo CAS. Cauda Sheets→VPS→Calendar byteidêntica. Peer0 e Root234focais/0/0 (102SQL17.5 incluídos). Migration20261210165622 aplicada somente DEV como20261210184811 após QA completa6.960/0/8,TS/lint/build0. Pós-MCP: duas novasRPCs com body/owner/path/effectiveACL corretos,135anteriores/metadados/dados/histórico preservados, seis negativas42501 e pós-negativas idêntico. CoreOFFepoch1. [DEV](verificacoes-snapshot-dev-d028.json).

PG17.12 local: cinco cenários aprovados — baseline/rollback DEV e PROD, dois finalizadores, timer concorrente e inserção fantasma no catálogo. Nove amostras pg_blocking_pids; segundo finalizador ja_fechado e conflitos40001 sem gravação parcial. SQL LAB4b174 passou41SQL17.5/0, oito dirigidos PG17.12/0 (PT409 no COMMIT/rollback integral) e cinco concorrentes PG17.12/0 (sem perda/duplicação e alterações administrativas bloqueadas). Auth/Matic/clock simulados, nenhum fluxo comercial autenticado remoto. LAB não é migration e NÃO foi aplicado remotamente; HTTP integrado894a, flagsOFF. [Provas/reprodutores](verificacoes-fronteira-snapshot-nativo-d028.json).

Fronteira HTTP894a2159f integrada e salva no GitHub: dez arquivos, peer independente0 e Root394focais/0/0 em11arquivos (owner345 em recorte distinto). Ordinary exige janela atual; detalhe exige retomada própria da entidade; recibo é factual. Delta6 delega decisão temporal ao mutator SQL, sem afirmar horário aprovado, preservando PT410 para contexto próprio encerrado. SAMEJWT/freshAuth/módulo/capacidade/whitelist continuam válidos. Aceite depende da fronteira DB, ainda LAB; SELECT/cron/middleware/finalização após corte permanecem gates. [HTTP](verificacoes-fronteira-http-d028.json).

Lote A integrado28f/4af: delta6+atividade+pausa na mesmaTX, sem atividade SSR posterior no piloto. Envelope mutator{recibo10,pausa_criada12|null}; getter/recibo histórico/resultado4/canônica4 preservados. Owner320focais/0/0, dois peers0runtime, Root412focais em recorte próprio com positivoHTTPpausa. [Implementação](verificacoes-timer-delta-d028.json).

NativeA PG17.12:15cenários validados/nove amostras retidas; Auth/Matic/origem são fixtures. Parentstatus simulado não é fluxo Snapshot completo. Quatro checks adicionais: restaurar só função6 antiga sobOFF, caller4 emTXrollback, antiga6OFF negaPT503, reaplicarA com funções/dados/config idênticos. Não restaurar dados nem tratar revisãoABI6 como aditivo PROD genérico. [Native/recuperação](verificacoes-timer-delta-nativo-d028.json).

Migration184430 aplicada somenteDEVcomo20261210192923 após QA completa5ffd e Native/rollback aprovados. Pós-MCP: novoMD5403feb6e..., mesmoOID26301/owner/ACL/path/INVOKER;136outrasfunções e tabelas/metadados/dados/histórico anteriores preservados. Três negativas reais42501/42501/PT403 e pós-negativas idêntico. CoreOFFepoch1/flagsOFF; nenhumPROD. [DEV](verificacoes-timer-delta-dev-d028.json). Falha histórica4af de expectativa2args foi corrigida por3args/entidade exata e26focais, seguida da geral5ffd aprovada; nenhum check desabilitado. LABc28fe continua abortando sob nova6, sem integração automática.

CON005 PARCIAL: controles manuais timer/pausa em implementação isolada B. Atividade posterior4args/bulk/OS/item, polling, recálculo e efeitos externos seguem gates; sem outbox/idempotência global. Preservar manutenção fresca pós-fecho. Horário DB+HTTP/SELECT/cron/middleware/operadorMatic real ainda exigem aceite antesativação.

Prova nativa local do transporte: PostgREST16.6+PG17.12, maxRows5/tabela12; GET devolveu5/206(ContentRange0-4/12), RPCINVOKER JSONB escalar devolveu12/200(ContentRange0-0/1) sob a mesma RLS. Dois checks passaram. Dois containers e rede internal próprios removidos; nenhuma porta/mount/chave/identidade real ou PROD. Setup inicialmente sem HBA do peer falhou, logs/cleanup preservados; corrigida só a regra do peer/banco/role de fixture. O teste não homologa o novo reader/aplicativo completo. PROD observado só por agregados:346SKU,61itens/rec,6volumes/item,3pausas/rec; maxRows real não confirmado. [Prova e limites](verificacoes-limite-leituras-finalizacao-d028.json).

## Retomada segura

1. QA5ffd preservada:7.096/0/8,TS/lint/build aprovados;503Node separados. Snapshot/HTTP/timer6 integrados, Native15/rollback4 e DEV19/OFF conferidos. Ensaio real de duas sessões DEV concluído e cleanup independente0/baseline intacta; tentativa1 histórica preservada. Usar a evidência para compatibilizar horário/logout por request/sessão/entidade; nunca pular cron globalmente por haver contexto ou tratar getClaims como sessão viva.
2. Manter core DEV OFF e flags desabilitadas. SQL aplicado não deve ser editado; correção futura exige migration própria, sem replay. Não ativar piloto ou funcionários por associação.
3. Completar Auth/cadastro operacional Matic legítimo e ensaios nativos de concorrência/recuperação, sem efeitos comerciais fictícios em PROD.
4. Completar compatibilidade de cron/middleware/página/ações auxiliares antes de considerar continuidade operacional pronta; outros writers/finalização continuam gates reais.
5. Salvar commits/evidências, atualizar esta PR Draft e relatório; preparar release independente somente quando todos os gates forem atendidos. Nenhuma decisão técnica rotineira exige nova aprovação humana.

Snapshot/HTTP e provas preservados em commits distintos na branch da PR#4. DEV19controladas/OFFepoch1; nenhum novo PROD. Draft/deployment bloqueado mantidos. Atualizar corpo da PR junto ao checkpoint. [Relatório consolidado](RELATORIO-EXECUTIVO.md) / [plano](PLANO.md) / [decisões](DECISOES.md). Log legado congelado preservado.
