# Status — Permissões, confiabilidade e desempenho

Projeto: auditoria-geral-permissoes
Estado: EM_EXECUCAO — meta delimitada R-01 a R-05 autorizada em D-030
Atualizado: 10/12/2026 (São Paulo)
PR: https://github.com/Lucas-Mastaler/lebebe-app/pull/4 — Draft
Branch: codex/auditoria-geral-permissoes
Worktree: C:/Users/lebeb/.codex/worktrees/lebebe-auditoria-documentacao

## Retomada vigente D-030

Pedido atual autoriza preparação autônoma da identidade Matic e homologação técnica exclusivamente DEV; aceite operacional humano e ativação de funcionários continuam reservados. D-029 é checkpoint encerrado, não bloqueio à meta atual. Três frentes em worktrees próprias (fronteira SQL, consumidores de continuidade, consistência/outbox), com integração e DDL remotos centralizados.

- R-01 em execução: identidade Auth exclusiva, cadastro user, perfil próprio e somente Recebimento preparados; login normal Supabase, me/lista/SSR/detalhe200, criação201 e timer/delta200 reais. Reserva privada DEV com vigência e gates Auth/sessão/ativo/perfil/módulo, migration temporária14754; whitelist PROD preservada. Fixtures e identidade permanecem ativas somente durante ensaio e têm limpeza dirigida pendente. [Evidência](verificacoes-matic-dev-r01-d030.json).
- R-02 base definitiva e extensões controles/finalização/auxiliares/cancelamento aplicadas somente DEV, sempre OFF durante DDL. Root111+26+35+37+30 dirigidos aprovados; concorrência real Auth com recibo único e finalização perdida reconciliada sem novo efeito. Origem auxiliar e bloqueio de filhos após encerramento em integração. [Base](verificacoes-fronteira-dev-r02-d030.json) / [extensões](verificacoes-leitura-auxiliares-cancelamento-dev-d030.json).
- R-03 middleware por GET/entidade e transporte SAMEJWT integrados; timer/pausas e recálculo HTTP após corte confirmados com Auth real. SELECT temporal aplicado DEV225024: policies originais preservadas e11restritivas adicionais. **Bloqueador encontrado no Auth real: GET PostgREST25006 por lock em transação de leitura; RPC POST funciona. Correção adicional em execução, não declarar leitura homologada.** Cron DEV isolado em preparação; sem skip global nem alegação de revogação por ban/unban.
- R-04 outbox DEV220119, writers222328/reset222330, finalização222623, auxiliares225030 e cancelamento225220 implantados;412dirigidos da frente aprovados,69Root consumidores/provedores, ensaios nativos separados. Auth real confirmou cancelamento após corte/getter/replayfalse, finalização1/pendência1/journal3 e zero capacidades transitórias. Integrações externas bloqueadas: Sheets/VPS incertos por configuração DEV ausente, Calendar sem evento acionável. [Provas](verificacoes-r04-consistencia-integracoes-d030.json) / [runbook](FLUXOS-CRITICOS.md).
- R-05 sem nova publicação. PROD reconfirmado READY/A3/main51b41f142; PR#4 Draft/e609 remoto no início, deployment automático bloqueado. Preparação dos92direitos permanece sem aplicação a funcionários. Regressão consolidada D030 pendente;7199é o checkpoint D029, não o total do candidato em evolução.

Próximo passo: corrigir GET read-only sem reduzir gates, concluir origem auxiliar/filhos tardios/cron, homologar os cenários restantes, limpar recursos próprios, consolidar QA/commits/PR e avaliar releases individuais elegíveis. DEV voltou OFFepoch7 após a segunda fase Auth; nenhum funcionário ou recurso PROD alterado. Não publicar recortes dependentes de aceite humano ausente.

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

**Fonte funcional consolidada `66d94143f9df4325d23d5e23a4054603f791e2df`: 7.199 testes aprovados, zero falhas, oito skips conhecidos em415arquivos; TypeScript0, lint0erros/59avisos da base e build0.** [QA final](verificacoes-integrado-final-d029.json). Node563/0/0 é bateria separada, inclui LAB102; não somar com a geral. A tentativa anterior da mesma fonte teve uma suite sem inicialização (37casos), sem assertion falhada; isolada37/0 e geral final aprovadas, sem alterar hooks/asserts/skips. Causa da inicialização não confirmada. Commits posteriores de fechamento mudam apenas Harness/evidências; nenhuma mudança funcional após esta QA.

B manual integrado em023edf6ba/59c4a36c1: duas RPCs INVOKER serializam timer/pausa com o pai, preservando cálculos legados e rollback de zero-row.188dirigidos/peer0 e cinco cenários PG17.12 com12amostras de bloqueio; fechamento nesses cenários é modelo, não Snapshot completo. Aditivo aplicado somenteDEVcomo20261210205345 apósQA final: duasfunções novas,137anteriores/dados/metadados/histórico preservados, seisnegativas42501/PT403 e pós-negativas idêntico. DEV20controladas/history61/coreOFFepoch1. [B](verificacoes-controles-timer-pausa-d028.json) / [DEV](verificacoes-controles-timer-pausa-dev-d029.json).

LAB+A integrado emc2dddd5e9/e90fc0e35/66d94143f: capacidade efêmera ligada à TX/comando/recibo novo; comprovação AFTER dos efeitos reais de cache, atividade e pausa; sessão/expiração no instante bruto único, sem tolerância.102SQLPG17.5/peer0 e13cenários nativos PG17.12 aprovados,12amostras reais de bloqueio. Incluem um relógio real, COMMITPT409/rollback integral, replay e concorrência de comandos/perfil/módulo. O observador inicial omitia a conexão ADMIN; corrigido somente o driver e executados os dois casos afetados em bancos novos, sem repetir os11já aprovados. Auth/Matic/clock dos demais casos são fixtures; um ator/mesma entidade/sessão, sem Snapshotjoint ou fluxo operacional remoto. **LAB não é migration e não foi aplicado em DEV/PROD.** [Prova e reprodutores](verificacoes-fronteira-timer-lab-d028.json).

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

Destino **lwsahhiivxewvwlctppx**, PG17.12. Vinte migrations controladas: OS20261209210532; admin211907; criação212121; conferência212815; perfillegado220536; vínculo20261210001428; unidades005105; role/status024906; ampliações044739; AUT002045111; metadataD013051230; pathrole/status071635; fechamento130223; whitelistD027135955; núcleoOFF144441; leituraRetomada153412; locksCompartilhados171546; snapshot184811; timerAtômico192923; controlesManuais205345. Dezessete aditivas, um alinhamento autorizado, uma revisão de locks e uma revisão da ABI6 aplicada sobOFF. Não realizar reset/repair/replay/sincronização automática. Estruturas individuais DEV14colunas e PROD9legadas ainda divergem; não presumir compatibilidade.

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

Migration184430 aplicada somenteDEVcomo20261210192923 após QA completa5ffd e Native/rollback aprovados. Pós-MCP: novoMD5403feb6e..., mesmoOID26301/owner/ACL/path/INVOKER;136outrasfunções e tabelas/metadados/dados/histórico anteriores preservados. Três negativas reais42501/42501/PT403 e pós-negativas idêntico. CoreOFFepoch1/flagsOFF; nenhumPROD. [DEV](verificacoes-timer-delta-dev-d028.json). Falha histórica4af de expectativa2args foi corrigida por3args/entidade exata e26focais, seguida da geral5ffd aprovada; nenhum check desabilitado. LABc28fe era incompatível com a nova6; integração explícita LAB+A66d foi concluída e ensaiada no checkpoint D-029 acima, sem aplicação remota.

CON005 PARCIAL: controles manuais timer/pausa B integrados e instalados somenteDEV, conforme checkpoint D-029 acima. Atividade posterior4args/bulk/OS/item, polling, recálculo e efeitos externos seguem gates; sem outbox/idempotência global. Preservar manutenção fresca pós-fecho. Horário DB+HTTP/SELECT/cron/middleware/operadorMatic real ainda exigem aceite antesativação.

Prova nativa local do transporte: PostgREST16.6+PG17.12, maxRows5/tabela12; GET devolveu5/206(ContentRange0-4/12), RPCINVOKER JSONB escalar devolveu12/200(ContentRange0-0/1) sob a mesma RLS. Dois checks passaram. Dois containers e rede internal próprios removidos; nenhuma porta/mount/chave/identidade real ou PROD. Setup inicialmente sem HBA do peer falhou, logs/cleanup preservados; corrigida só a regra do peer/banco/role de fixture. O teste não homologa o novo reader/aplicativo completo. PROD observado só por agregados:346SKU,61itens/rec,6volumes/item,3pausas/rec; maxRows real não confirmado. [Prova e limites](verificacoes-limite-leituras-finalizacao-d028.json).

## Retomada segura

| Tarefa posterior | O que falta e critério de retomada | Dependência |
| --- | --- | --- |
| R-01 — homologação operacional Matic DEV | Disponibilizar titular/cadastro DEV operacional legítimos e autenticação normal; ensaiar HTTP→RPC/RLS/SAMEJWT, corte de horário, sessão diferente/revogação e resposta perdida, com cleanup dirigido. Whitelist DEV alinhada já concluída; não promover conta técnica/sintética. | Responsável precisa viabilizar identidade/acesso legítimos e homologação; execução técnica depois. |
| R-02 — fronteira DB implantável | Extrair o LAB+A para migration própria revisada, ensaiar compatibilidade/reversão e pré/pós-MCP no destino. Validar a integração com Snapshot e controles manuais no ambiente de homologação. Não aplicar o SQL LAB diretamente nem ativar por associação. | Técnica, com aceite operacional R-01; não pede nova regra de negócio. |
| R-03 — continuidade operacional completa | Compatibilizar cron19h, middleware, página e somente as leituras/ações auxiliares necessárias por request/sessão/entidade. Não fazer skip global. TimerB/finalizar/OS/bulk/item/recalc/polling não herdam autorização do contexto delta. Ban/unban DEV não demonstrou revogação; não inventar API por session_id. | Técnica e homologação do responsável antes de ativar; ambiente/identidade de R-01. |
| R-04 — consistência global e integrações | Coordenar demais writers tardios, recuperação/outbox/idempotência e ensaios representativos Sheets/VPS/Calendar sem operações comerciais fictícias em PROD. Preservar manutenção fresca pós-fecho. CON005 global permanece parcial. | Outra tarefa delimitada; disponibilidade dos provedores e homologação operacional. |
| R-05 — rollout/release funcional | Preparar pacote independente somente após gates pertinentes, migrations individuais, rollback e monitoramento. Revisar ativação progressiva da matriz e consumidores; não publicar a PR#4 inteira. | Ativação dos funcionários reservada expressamente ao usuário. |

Nenhuma nova decisão de regra de negócio é solicitada: D-026 permanece resolvida. Dependências residuais e melhorias independentes já registradas ficam em suas tarefas, sem abrir auditoria nesta rodada. Recuperação A3 já publicada; envio/recebimento real de email não foi ensaiado. Nenhum teste simulado/nativo local equivale à homologação humana ou à validação completa de produção.

A rodada encerra os recortes viáveis como implementação técnica integrada e ensaiada, sem declarar continuidade operacional homologada ou CON005 global. Fonte funcional66d; evidências/Harness30cfedbb1 enviados ao GitHub, corpo PR#4 conferido integralmente/Draft/deploymentbloqueado, revisão final independente0achados materiais. Não retomar automaticamente R-01–R-05 como expansão desta rodada; são tarefas posteriores. Container PG17.12 próprio encerrado/removido após zero outros backends; demais containers preservados. [Cleanup](verificacoes-cleanup-nativo-d029.json).

Snapshot/HTTP e provas preservados em commits distintos na branch da PR#4. DEV20controladas/OFFepoch1; nenhum novo PROD. Draft/deployment bloqueado mantidos. Atualizar corpo da PR junto ao checkpoint. [Relatório consolidado](RELATORIO-EXECUTIVO.md) / [plano](PLANO.md) / [decisões](DECISOES.md). Log legado congelado preservado.
