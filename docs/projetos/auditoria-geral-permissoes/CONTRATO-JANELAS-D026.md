# D-026 — Contrato técnico de horários e continuidade

Contrato evolutivo D-026. O levantamento original abaixo era investigativo; checkpoints registram a implementação posterior. Produção permanece em modo legado.
Worktree `codex/janelas-d026`, base `f22d40b2acb7a3421a464e6a1c18e83f0cf7495f`.
A decisão humana vigente foi lida em `DECISOES.md` e `ESCOPO.md` do checkout
primário: D-026 resolve D-004. Esses registros atualizados ainda não pertencem
ao commit-base desta worktree; suas versões históricas aqui não reabrem a decisão.
Este contrato complementa o projeto existente, sem substituir seu PLANO/STATUS.

## Checkpoint vigente D-030 — integração DEV homologada tecnicamente

A decisão D-026 permanece: impedir novos inícios após o corte e permitir apenas conclusão da operação efetivamente iniciada, vinculada a ator/Auth/sessão/perfil/entidade/epoch/origem. O início pode ser delta real ou efeito auxiliar real de item/OS/bulk, comprovado AFTER e no COMMIT, com recibo próprio imutável. Não se fabrica delta para iniciar OS. GET, polling, recálculo, timer, página aberta e no-op não criam origem.

Consumidores HTTP/SSR/middleware e writers SAMEJWT foram integrados a controles, Snapshot, cancelamento e auxiliares. Leituras RLS GET usam cópias dos mesmos gates sem locks, compatíveis com READ ONLY; toda escrita revalida nos originais sob locks. Policies anteriores continuam AND das11restritivas; projeção NOLOGIN/NOBYPASSRLS fornece apenas8campos SKU relacionados à entidade. Catálogo bruto fora da janela permanece fechado. Outra sessão/entidade ou revogação não herda autorização.

Cancelamento/finalização usam pai CAS e recibo próprio. Resposta incerta é consultada antes de qualquer repetição; payload novo não substitui finalização já persistida. Gravações tardias contra terminal são negadas; manutenção de recálculo exige capacidade exata e não cria início. Metadata ordinária legítima, owner/service e contratos antigos OFF foram preservados/ensaiados.

Cron DEV tem segredo exclusivo, manifesto/TTL e auditoria da identidade sintética: invocação real401/200, sem ban/unban, lista global, falso lastlogout ou liberação global por contexto. Não foi observado disparo do scheduler19h. Produção mantém o protocolo legado; a PR14 publicou somente a recusa quando CRON_SECRET está ausente, sem o piloto DEV.

Auth real confirmou os recortes locais, inclusive OS-only após corte, SKU, delta após origem auxiliar, pausa por5min reais, dois fechamentos/cancelamentos e reconciliação. Migrações foram aplicadas sóDEV após MCP/ensaios/peer, sempreOFF duranteDDL; estado finalOFFepoch11. Identidade/sessões/fixtures removidas, perfil/cadastro inativos, whitelist original restaurada. Aceite humano e integração externa do app continuam pendentes.

[Auth/cleanup/migrations](verificacoes-homologacao-final-dev-d030.json) · [QA](verificacoes-integrado-final-d030.json) · [runbook](FLUXOS-CRITICOS.md). Checkpoints anteriores abaixo são históricos e não substituem este estado.

## Histórico D-029 — integração técnica sem ativação

B manual integrado em023edf6ba/59c4a36c1: duas RPCs INVOKER serializam timer/pausa com o pai, preservando cálculos legados e rollback de zero-row.188dirigidos/peer0 e cinco cenários PG17.12 com12amostras de bloqueio; fechamento nesses cenários é modelo, não Snapshot completo. Aditivo aplicado somenteDEVcomo20261210205345 apósQA final: duasfunções novas,137anteriores/dados/metadados/histórico preservados, seisnegativas42501/PT403 e pós-negativas idêntico. DEV20controladas/history61/coreOFFepoch1. [B](verificacoes-controles-timer-pausa-d028.json) / [DEV](verificacoes-controles-timer-pausa-dev-d029.json).

LAB+A integrado emc2dddd5e9/e90fc0e35/66d94143f: capacidade efêmera ligada à TX/comando/recibo novo; comprovação AFTER dos efeitos reais de cache, atividade e pausa; sessão/expiração no instante bruto único, sem tolerância.102SQLPG17.5/peer0 e13cenários nativos PG17.12 aprovados,12amostras reais de bloqueio. Incluem um relógio real, COMMITPT409/rollback integral, replay e concorrência de comandos/perfil/módulo. O observador inicial omitia a conexão ADMIN; corrigido somente o driver e executados os dois casos afetados em bancos novos, sem repetir os11já aprovados. Auth/Matic/clock dos demais casos são fixtures; um ator/mesma entidade/sessão, sem Snapshotjoint ou fluxo operacional remoto. **LAB não é migration e não foi aplicado em DEV/PROD.** [Prova e reprodutores](verificacoes-fronteira-timer-lab-d028.json).

HTTP894a distingue operação ordinária (janela atual), detalhe próprio (retomada factual), recibo (histórico factual) e delta_sql (decisão temporal autoritativa no SQL). O delta não afirma horário aprovado: apenas delega ao mutator exato, preservando SAMEJWT/freshAuth/capacidade/módulo/whitelist e PT410. Não é permissão genérica para gatesConsulta(false). Timer/atividade/pausa do novo delta6 pertencem à mesma transação; caminhos legados4/bulk/OS/item não recebem continuidade por arrasto.

**Fonte funcional consolidada `66d94143f9df4325d23d5e23a4054603f791e2df`: 7.199 testes aprovados, zero falhas, oito skips conhecidos em415arquivos; TypeScript0, lint0erros/59avisos da base e build0.** [QA final](verificacoes-integrado-final-d029.json). Node563/0/0 é bateria separada, inclui LAB102; não somar com a geral. A tentativa anterior da mesma fonte teve uma suite sem inicialização (37casos), sem assertion falhada; isolada37/0 e geral final aprovadas, sem alterar hooks/asserts/skips. Causa da inicialização não confirmada. Commits posteriores de fechamento mudam apenas Harness/evidências; nenhuma mudança funcional após esta QA.

Limites antes de ativação: R-01/R-02/R-03 do [relatório](RELATORIO-EXECUTIVO.md), identidade operacional legítima, migration própria do LAB, cron/middleware e ações auxiliares. Textos investigativos/históricos abaixo não substituem este checkpoint.

## D-028: consulta factual e retomada SSR

A RPC consultar_retomada_recebimento(p_recebimento uuid) tem DTO exato {recebimento_id,permitido}. Só contexto próprio da mesma sessão/perfil/entidade/etapa/epoch, ainda válido e com primeirocomando+recibo+auditoria correlacionados pode permitir retomada. Parentdeve estaraberto; origem revogada não autoriza, expiração natural conserva aceite. Authexp/not_after são revalidados no mesmo instante da decisão, após bridge. O GET não minta/renova contexto e não reserva direito para DML futuro; mutadores mantêm validação independente.

O SSR sempre chama o wrapper original primeiro; só recusa de horário em DEV fechado consulta a alternativa. Revalida módulo, sujeito e whitelist, usa o mesmo JWT verificado/fresco e só após TRUE exige capacidade com gate temporal satisfeito pela continuidade. Não fabrica janela ordinária ou dispensa capacidade. Modulo negado, flagsOFF e SA preservam o caminho original. Indisponibilidade falha fechada com erro estável; não chamar o throw SSR de HTTP503 literal sem ensaio Next.

Fonte0fe2:400SDK/SSRfixtures e93SQL17.5, geral6.834/0/8/TS0/lint0erros59avisos/build0; revisões sem achados. Reader fonte20261210150938 aplicado sóDEVcomo20261210153412, coreOFFepoch1;duasfunções/ACL/4negativas e baseline15 preservados. Nenhum AuthMatic/HTTPNext positivo ou concorrência nativa demonstrados. [QA](verificacoes-integrado-retomada-finalizacao-d028.json) / [Native](verificacoes-retomada-dev-d028.json).

Cron e middleware continuam inalterados; não há exceção global por existir contexto. Ensaio real DEV em reserva própria confirmou MCP A1/B1 antes e após ban1s/unban, A0/B1 após localA e A0/B0 após globalB. getUser negou400 após remover sessão; getClaims continuou verificado. Portanto claims isoladas não provam sessão viva. DELETE próprio e MCP independente Auth0/sessões0, demais baselines preservadas. Recibo factual de criação substitui comparação entre relógios, sem tolerância/replay;447Node/zero falhas e peer sem achados. Não extrapolar para Auth PROD ou considerar cron/SSR/Matic homologados. Antes de preservar uma sessão, fechar fronteiras por request/sessão/entidade e RPC/RLS diretos; signOut exige JWT, sem API por SID demonstrada. [Ensaio atual](verificacoes-logout-duas-sessoes-dev-d028.json) / [tentativa1 e recuperação](verificacoes-logout-auth-dev-d028.json).

## Piloto consumido de delta — checkpoint histórico anterior ao timer atômico

917cab879/bf7fc7f0a/ea324b705 integram o guard de ampliações sob flag DEV, cliente/HTTP/SAMEJWT e núcleo SQL aditivo desligado. Cada intenção deliberada recebe novo commandId; operationContextId permanece estável por ator, sessão Auth, recebimento e etapa conferencia_delta_normal. IDs do cliente são referências. GET, montagem e polling não criam nem renovam contexto.

As RPCs conferir_delta_recebimento_com_continuidade e consultar_comando_delta_recebimento recebem p_contexto, p_comando, p_recebimento, p_item, p_volume e p_delta. O mutador INVOKER preserva a canônica. O trigger de efeito cria contexto, recibo e auditoria na transação; o agregado é validado no COMMIT. Configuração privada inicia OFF, com epoch monotônico. Quando ON, fechar/cancelar encerra contextos permanentemente; falha dessa auditoria reverte o fechamento. Esse comportamento adicional está desativado por padrão.

Origem: perfil OU ampliação; mesma sessão, perfil, entidade e etapa. Novos comandos do contexto aceito podem continuar após o corte. Expiração natural não revoga o aceite; revogação, encerramento e epoch inválido negam. Horário, exp e not_after são conferidos no instante de aceite após classificação e locks.

O snapshot canônico precisa estar em legado: comparação/aplicação retornam PT503 no piloto, sem duplicar o resolvedor SQL nem ignorar capacidade. O guard TS mantém whitelist e recebimento.conferir. Superadmin conserva o protocolo antigo e seu bypass de horário. Bulk e OS permanecem legados. A classificação preserva VOLUME com/sem SKU, associação OS e normalização JS.

O DTO correlaciona seis referências, fingerprint, resultado e efeito_novo. Novo efeito é true; replay/getter são false. Naquela fonte, timer best-effort após COMMIT ficava fora da transação; A28f/4af substituiu esse comportamento no delta6 por atividade/pausa atômicas. Caminhos legados continuam delimitados. Recibo comprova execução, mas não é o estado atual: após confirmá-lo, a UI consulta o agregado atual. Ausência/erro preserva IDs pendentes e bloqueio. Reload carrega metadados sem inferir commit; storage inválido não dispara envio.

Validações dos recortes: guard 127 focais Root, consumidor 324, núcleo 54 SQL PG17.5 e browser 18 desktop/mobile, com revisões sem pendências. Root inspecionou duas capturas. Geral/build da fonte ea324 aprovados:6.695/0/8 em408arquivos,TS0/lint0erros59avisos/build0. Backend/Auth do browser são simulados. Nenhuma flag foi habilitada naquele checkpoint. Depois, core corrigido055995f90 foi aplicado exclusivamenteDEV/OFF como20261210144441, sem Auth ou fixture comercial, com baseline/ACL preservadas e quatro negativas reais. Não é homologação positiva ou concorrência nativa. [Prova](verificacoes-continuidade-consumidor-d026.json).

Antes de rollout faltam Auth/cadastro Matic DEV legítimos, concorrência nativa/contenção, cron seletivo, middleware, retomada da página e auxiliares. Recuperação85130 permite limpar referência local somente no POST original PT410+HTTP410+marcador contexto_encerrado: rollback comprovado daquela tentativa própria. Nenhum tombstone adicional persiste numa transação abortada; origem/perfil podem mudar depois. Recibo histórico continua factual antes dos guards de contexto. GET ausente/410, resposta contraditória e transporte incerto não liberam pendência; quantidade400 não perde contexto válido. Novo contexto só nasce por outro clique deliberado e reavalia o horário no SQL.346focais/60SQL/browser30/peer aprovados; QA85130 6.723/0/8,TypeScript0/lint0erros59avisos/build0 aprovados. [QA final](verificacoes-integrado-recuperacao-d027.json). Não inventar TTL, desabilitar cron ou abrir prefixos de API para contornar gates. D-027 alinhou apenas a whitelist DEV; nenhuma identidade Matic foi criada.

## Decisão preservada

Fim da janela impede novas atividades; permite concluir somente uma atividade
efetivamente iniciada, em escopo e estado válidos. Página aberta, GET, cache ou
entidade antiga em status aberto não constituem início. Nenhuma continuidade
ignora autenticação, cadastro ativo, módulo, capacidade, whitelist Matic,
unidade, autoria, prazo, versão, estado ou sigilo de custos.

A ampliação individual tem vigência inicial/final, horário, autorizador,
auditoria e expiração automática. Soma-se ao horário do perfil durante a
vigência; não substitui o perfil nem concede módulos/capacidades. Não carregar
exceções para pessoas reais ou ativar linhas antigas por inferência.

## Estado real confirmado

Consultas MCP somente leitura em DEV `lwsahhiivxewvwlctppx` e PROD
`phsoawbdvhurroryfnok`: metadados, constraints, funções e agregados das janelas;
nenhuma linha pessoal/comercial, Auth ou provedor foi consultado/executado.

| Objeto | DEV e PROD | Consequência |
| --- | --- | --- |
| `app_janelas_acesso_perfil` | `perfil_id`, `tipo`, `ativo`, `hora_inicio/fim`, `timezone`, timestamps; único `(perfil_id,tipo)`; tipos `seg_sex/sabado/domingo` | Reutilizar as três faixas e intervalo com fim exclusivo. Janela ativa exige fim maior que início. |
| `app_janelas_acesso_usuario` | `usuario_id`, `dias_semana smallint[]`, horas, timezone, ativo, timestamps; **sem datas de vigência/autorizador/revogação temporal** | O schema atual não implementa a ampliação aprovada. Campos novos seriam proposta, não fatos existentes. |
| Quantidades | Perfil DEV **3 linhas/2 ativas**; PROD **15/14**. Individuais **0/0** em ambos. Timezones dos perfis: `America/Sao_Paulo` | Não inferir equivalência de dados entre ambientes; zero linhas individuais não autoriza criá-las para funcionários. |
| RLS das duas janelas e `sessoes_logout_automatico` | Ativo; nenhuma policy listada nessas tabelas | Leitura/escrita do aplicativo passa por servidor; não abrir acesso direto de cliente. |
| Funções de janela | DEV tem `operar_perfil_legado`/`estado_perfil_legado` no schema privado; PROD não tem essas funções | Não levar dependência DEV para release implicitamente. |

Não há cruzamento de meia-noite nas constraints atuais de horário. Preservar
BRT e essa restrição no recorte inicial; não introduzir suporte a outros fusos
ou intervalos noturnos apenas porque existe coluna `timezone`.

## Controles na base investigada e pontos de integração históricos

| Fonte na base | Comportamento confirmado |
| --- | --- |
| `src/lib/auth/access-window.ts:98,122,193` | `[início,fim)`, dia/hora em BRT; superadmin ignora horário; usuário comum exige perfil ativo e faixa ativa do dia. Ignora janelas individuais. O timezone retornado é metadado; o relógio usado é BRT. |
| `src/lib/auth/module-access.ts:450–468` | Página valida módulo e depois janela; redireciona para `/fora-do-horario` antes de carregar a operação. |
| `src/lib/auth/permissoes/migracao-servidor.ts:16–21` | `gatesConsulta(true)` declara que a janela já foi validada pelo caller; não é um avaliador temporal. Não trocar por `false` para permitir continuidade. |
| `src/middleware.ts:75–101` e `src/lib/auth/auto-logout.ts:36–58` | Após 19h, não-superadmin é desconectado uma vez ao dia; cookie `auto_logout_date` evita repetição. Não consulta perfil, exceção ou operação. O matcher não cobre APIs, Prancheta ou Pedidos; não é um guard universal. |
| `vercel.json:4–5`, `src/app/api/cron/auto-logout/route.ts:46–153` | Cron `0 22 * * *`; lista ativos não-superadmin, chama ban/unban Auth e grava controle/auditoria. Não avalia janela individual nem atividade. Efeito real de revogação de sessões não foi ensaiado nesta investigação. |
| `src/lib/auth/permissoes/ProviderPermissoes.tsx:14–29`, `sessao-cliente.ts:5–38` | Cliente revalida por foco/visibilidade, mudança administrativa e Auth; cache de 30s sob demanda. Não foi encontrado temporizador próprio de logout às 19h. TTL do cache não é autorização de horário. |
| `src/app/api/me/permissoes/route.ts:138–158` | DTO lê linhas individuais sem vigência. Isso não significa que elas autorizem acesso. |
| `src/lib/atendimento-presencial/rascunhos.ts:141–168` e `api-auth.ts:8–25` | APIs de Prancheta/Clientes barram janela antes de carregar o registro. |
| `src/lib/pedidos-personalizados/server/contexto.ts:160–178` | APIs de Pedidos barram janela antes de buscar pedido/unidades. |
| `src/app/api/recebimento/route.ts:219–228` e `[id]/timer/route.ts:13–19` | Whitelist e capacidade permanecem. Não há avaliação temporal real nesses handlers; páginas usam o guard de janela. |

Não basta alterar somente `checkAccessWindowForUser`: middleware e cron
continuariam encerrando sessões necessárias para finalizar. Também não basta
liberar a página: APIs de Atendimento/Pedidos continuariam negando operações,
enquanto Recebimento manteria a lacuna de novas atividades por API.

## Evidência persistida de início e seus limites

Colunas/constraints abaixo foram conferidas via MCP nos dois ambientes. Não
houve leitura de recebimentos, clientes, pedidos, conversas ou crianças reais.

| Fluxo | Evidência existente e fonte | O que não prova |
| --- | --- | --- |
| Recebimento | `recebimentos`: `data_inicio` server default `now()`, `criado_por` referencia **`auth.users`**, status `aberto/fechado/cancelado`; `timer_rodando`, `timer_ultima_acao`, `ultima_atividade_conferencia`. Criação em `20261209210453_criar_recebimento_atomico_idempotente.sql:68–71`; atividade real em `timer-activity.ts:202–246` e item `route.ts:158`. | Criador não identifica todos os conferentes; timer/atividade não gravam ator da interação. `aberto` não demonstra que o usuário atual estava trabalhando antes do limite. Poll `check-inactivity` e simples GET não iniciam atividade. |
| Prancheta presencial | `atendimento_presencial_atendimentos`: `rascunho/concluido`, `iniciado_em`, `ultima_atividade_em`, `expira_em`, `version`, consultora/unidade/criador. Atores referenciam **`usuarios_permitidos`**. POST de rascunho grava tempo no servidor (`atendimentos/rascunhos/route.ts:239–254`); conclusão usa versão/estado/expiração e RPC (`[id]/concluir/route.ts:135–202`). | `iniciado_em` isolado não prova atividade atual nem concede acesso de outro autor/unidade. Rascunho antigo/expirado ou já concluído não vira atividade em curso. |
| Pedidos | `pedidos_personalizados_pedidos`: `RASCUNHO`, status posteriores, versão, unidade, `created_by/updated_by` em `usuarios_permitidos`, timestamps. Histórico tem ator/unidade, estado e versões anterior/nova. `repositorio.ts:442–454` busca por ID e unidades; handlers de status/Decorisi verificam transições, versão e autoria em caminhos específicos, sem demonstrar resolução global de D-013 nesta base. | `created_at`/`RASCUNHO` de semanas anteriores não autorizam continuidade. Venda fechada não mantém uma sessão de venda do rascunho válida para Gestão avançar etapas posteriores. |

Na Prancheta há auto-início condicionado a unidade, nome e tipo de atendimento
(`FichaPageClient.tsx:721–743`), com POST em `:974–1015`. O estado inicial não
seleciona tipo (`:170–180`), mas existe restauração de cache (`:925`). É necessário
ensaiar mount/reload/cache e vincular o início a comando de trabalho aceito,
sem emitir nova autorização só por abrir/restaurar a tela. Não assumir que
qualquer POST automático já satisfaz D-026.

O timer de Recebimento pausa por inatividade em cinco minutos
(`timer-activity.ts:9,44`); isso é regra de medição, não prazo novo de permissão.
Prancheta mantém expiração de rascunho em cinco dias e suas validações de versão,
autoria/unidade e prazo de edição. Em `atendimentos/[id]/route.ts:35–65`, consultora
edita somente seu atendimento por três dias desde a conclusão; Gestão não ganha
edição, e as exceções atuais de Supervisora/Superadmin permanecem. Não usar esses prazos para conceder cinco dias
de horas extras. Atendimento automático/Mère e serviços sem operador não foram
promovidos a atividades humanas por estarem em estado ativo.

## Contrato técnico proposto

### Ampliação temporária individual

Menor opção a ensaiar: extensão aditiva da tabela individual existente, sem
popular linhas ou ativar direitos. **Propostos, ainda inexistentes:** início/fim
da vigência e identificador/data do autorizador. `ativo=false` revoga; preservar
registro e auditoria. Não preencher vigência retroativa/default para fazer linha
legada passar; a avaliação exige contrato temporal completo.

Gestão pelo guard administrativo atual, superadmin autenticado, revalidado no
banco. Criação/alteração/revogação e auditoria em `app_auditoria_permissoes` devem
ser transacionais, sem texto/ator do body usado como identidade. O contrato final
de migration/ACL/concorrência depende de ensaio próprio; não reutilizar RPC DEV
ausente em PROD por arrasto.

Para um usuário comum com cadastros/permissões válidos:

`podeIniciar = dentroDaJanelaDoPerfil OU dentroDeAmpliaçãoIndividualVigente`.

Datas são avaliadas no servidor, em BRT; proposta de limites: data inicial/final
inclusivas, horário `[início,fim)`, dias explicitamente autorizados. A união é de
intervalos, sem preencher lacunas: perfil 08–12 mais exceção 14–16 não libera
12–14. Perfil ativo continua obrigatório, mesmo quando não há faixa ativa
naquele dia e a exceção explicitamente autoriza esse dia. Exceção não sobrepõe
perfil; expirou ou foi revogada, sobra somente o horário normal.

Expiração é predicado de leitura/validação, sem depender de cron alterar linhas.
O histórico permanece; eventual limpeza é separada. Expiração natural impede
novos inícios, mas não equivale a revogação de atividade já iniciada: essa segue
o contrato de continuidade. Revogação administrativa explícita deve invalidar
os contextos que dependem daquela autorização, sem confundir os dois eventos.

### Continuidade de trabalho por entidade e etapa

É necessário um registro verificável de contexto de atividade, não um grant
genérico. **Proposta de estrutura nova, ainda não existente/implementada:** ator
do aplicativo, identidade Auth confirmada, tipo de fluxo, entidade/etapa,
início confirmado no servidor, origem da autorização temporal, encerramento e
revogação. O contexto não armazena snapshot de capacidades como direito permanente.

Criar o contexto junto de comando de início/mutação efetivamente aceito enquanto
`podeIniciar=true`, de preferência no mesmo commit do comando de domínio. GET,
mount, foco, refresh de DTO, polling e relógio do browser não o criam/renovam.
Se o comando falha, não nasce autorização. Repetição idempotente não muda ator,
entidade, etapa ou início; não gera um início retroativo após o limite.

Cada requisição posterior revalida Auth, usuário/perfil/módulo, capacidade,
whitelist, unidade/autoria, prazo, estado e versão aplicáveis. Contexto pertence
ao ator e à operação; seu ID no body/URL não autoriza nada sozinho. Em Recebimento,
não confundir UUID Auth do criador com UUID de `usuarios_permitidos`, nem limitar
colaboração a criador único por inferência. Cada conferente necessita da própria
evidência aceita e de todas as restrições atuais.

| Escopo inicial proposto | Continuação possível, depois de mapear comandos | Fim/invalidação |
| --- | --- | --- |
| Conferência de um recebimento | Leituras necessárias daquele recebimento; timer/conferência/divergências e finalização já autorizados | Fechado/cancelado, revogação ou perda de qualquer gate; não autoriza criar recebimento/importar outro lote ou corrigir entidade encerrada. |
| Ficha de um rascunho presencial | Ler/editar/concluir o próprio fluxo permitido, com versão, dados necessários e regras atuais | Concluído/expirado, revogação ou perda de gate; edição posterior é outro contexto e respeita prazo/autoria. |
| Venda de um pedido em RASCUNHO | Comandos necessários ao rascunho e fechamento da venda que o ator já pode executar | Saiu de RASCUNHO, revogação ou perda de gate; Gestão/Pós-venda não herdam esse contexto para iniciar a etapa seguinte. |

Não abrir um prefixo inteiro de APIs fora do horário. Cada ação e dependência de
leitura/cadastro deve ser correlacionada ao contexto e aos guards já existentes.
Se um endpoint auxiliar não aceita escopo suficiente para distinguir essa
dependência de uma atividade nova, permanece gate técnico antes de liberá-lo.
Preservar DTO de custos, whitelist e efeitos existentes de finalização; não
reordenar SKU/Sheets/Calendar ou alterar máquina Mère para implementar horário.

Não criar TTL comercial arbitrário de 30 minutos/um dia. O encerramento/revogação
e os prazos/estados do fluxo são autoridade; uma entidade antiga sem contexto
de trabalho comprovado não ganha autorização por backfill. A definição técnica
de encerramento/retomada de um contexto abandonado, inclusive entre dias, ainda
precisa de casos representativos: não tratar estado aberto sozinho como prova
de trabalho contínuo nem prometer retomada irrestrita após troca de sessão.

### Páginas, APIs, cliente e logout

Um resultado temporal comum precisa distinguir **iniciar**, **continuar o
contexto X** e **negar**. Não devolver um simples `true` global ao encontrar uma
atividade ativa. Páginas/listagens genéricas continuam fechadas; leitura de
detalhe só recebe continuidade para o contexto autorizado. Uma entrada mínima
para retomar pode usar a página existente de fora do horário, com dados mínimos
e guard real, sem dashboard novo nem redesenho do editor homologado.

Middleware e cron devem usar a mesma decisão para preservar somente uma sessão
que ainda serve a janela vigente ou continuidade válida. Cron permanece ativo;
usuário sem autorização temporal/atividade válida continua sendo desconectado,
com auditoria. Não usar cookie de logout para conceder horário. O cliente mostra
o estado temporal, revalida no limite/foco/revogação e impede novos comandos,
preservando rascunho local; backend continua autoridade em toda requisição.

O middleware atual usa cliente SSR, enquanto as janelas não têm policy de
cliente. Compartilhar o resolvedor não significa abrir RLS ou supor que uma
consulta authenticated possa ler os dados novos. Ensaiar o carregador confiável
compatível com o runtime do middleware; não reintroduzir transporte HTTP para
o próprio servidor baseado em Origin/secret para obter essa decisão.

Não confiar em cache de 30s para revogar acesso. Um novo comando cujo aceite no
servidor ocorre já fora da janela não pode alegar timestamp do browser; uma
operação aceita antes do limite pode concluir depois se o contexto é válido.

## Sequência técnica e critérios de aceite

1. **Contrato puro:** relógio BRT, união de intervalos e datas, início versus
   continuidade, revogação versus expiração. Testes em início/fim exatos,
   sábado/domingo, vigência futura/expirada, lacunas, exceção só para outro ator,
   perfil/usuário/módulo inativos e falhas de leitura.
2. **Persistência isolada:** desenhar migration própria para vigência/autorizador
   e contexto/auditoria, conferir metadados/ACL/funcionalidade/recuperação em cada
   destino e ensaiar PGlite. Nenhum backfill ou grant real. Validar dependências
   dos triggers/RPCs com configurações equivalentes a PROD, inclusive herança de
   `search_path`, sem modificar trigger/procedimento alheio por arrasto.
3. **Adapters por fluxo:** inventário fechado de início/continuação/fim e dados
   auxiliares; enrolamento idempotente ligado ao comando de domínio; fim/revogação
   e estado atual invalidam contexto, inclusive se outro writer encerrou a
   entidade. Contexto desatualizado nunca basta para manter Auth ou autorizar API.
   Instrumentar início antes de ativar o novo bloqueio; não implantar uma troca
   de guard que interrompa conferência legítima já aberta sem registro do ator.
   O rollout exige contexto confirmado por comando real durante horário válido
   ou encerramento operacional prévio, sem backfill de entidades antigas ou
   exceção a funcionário criada por inferência.
4. **Integração coordenada:** reservar fontes antes de editar `access-window`,
   guard de páginas/APIs, middleware/cron e projeção cliente. Pedidos deve
   incorporar a frente D-013 do outro agente, sem sobrescrever gates/etapas.
   Não mexer Registry/Core auth do primário nesta investigação.
5. **Aceite HTTP/UI:** página aberta/GET/cache não iniciam trabalho; início depois
   do limite nega; trabalho confirmado antes termina; finalizado não reabre;
   outro ator/unidade/entidade/etapa nega; grant revogado e prazo vencido negam;
   exceção não vigente não amplia; expiração não cria autorização permanente;
   falha de persistência não deixa contexto órfão autorizador. Browser local
   desktop/mobile com transportes declaradamente simulados antes de DEV real.
6. **Aceite logout/recuperação:** cron e middleware mantêm somente continuidades
   válidas, sem desativar controles; logout manual continua possível; re-login não
   transforma backlog em trabalho iniciado. Ensaiar concorrência cutoff/revogação/
   conclusão; cleanup de fixtures e contagens zero. QA local/DEV não equivale a
   Auth/comercial/produção reais. Rollout e reversão seguem D-022, sem ativar
   permissões de funcionários nesta etapa.

O ponto a fechar antes do runtime é o evento de início verificável em cada
fluxo e a distinção entre continuação e retomada de atividade abandonada. Não
há nova decisão pendente sobre a direção de horário aprovada; isso não autoriza
inferir duração, pessoas, contexto ou concessões ausentes nos dados atuais.

## Limites da investigação inicial

Na investigação inicial, somente este documento foi criado na nova worktree. Sem runtime, migration,
env/dependências, Auth, grants, fixtures remotas, providers, browser, commit ou
push nessa frente. Nenhum cron/guard foi desativado. As consultas MCP foram
somente leitura; não demonstram um operador real concluindo fora do horário.

Separadamente, CON-001 role/status foi commitado localmente em
`12ed850d1909df39071373b553f64948e85b7228`: nove arquivos, QA local consolidado
5554/0/8, TypeScript/lint/build aprovados, prova e SQL descartável ignorados.
**Não é candidato PROD liberado:** o agente principal confirmou que o trigger
PROD `validar_superadmin_ativo` usa tabela sem schema e não fixa `search_path`;
as RPCs novas com caminho vazio herdado podem falhar em downgrade/desativação
de superadmin. DEV fixa `search_path` no trigger. Fixture PGlite com referências
qualificadas não prova essa compatibilidade PROD. Nenhum SQL CON-001 foi alterado
por esta investigação; aplicação DEV e eventual correção/release são do agente
principal e não autorizam publicação por arrasto.

## Checkpoint 10/12/2026 — avaliador puro, ainda isolado

`src/lib/auth/avaliador-temporal.ts` define contratos TypeScript **propostos** e
`avaliarAcessoTemporal`; nenhum schema/guard/cron/API foi conectado ou alterado.
O relógio é obrigatório e fornecido pelo servidor futuro; não usa `Date.now()`
implícito. Reutiliza `getTipoJanelaAtual` e `getHoraLocalString` existentes, sem
chamar a factory Supabase importada pelo módulo antigo. O intervalo privado do
legado não é exportado: a mesma comparação `[início,fim)` é centralizada no novo
avaliador, sem extrair/refatorar o core operacional nesta etapa.

O resultado distingue acesso por perfil/ampliação, que permite iniciar no escopo
pedido, de continuidade, que nunca permite iniciar outra atividade. Os
requisitos atuais são decisões confiáveis já verificadas pelo caller; sigilo,
whitelist, unidade/autoria, prazo, estado e capacidades não são recalculados por
listas de perfis dentro do avaliador. O bypass de horário de superadmin continua
no guard legado: esta função isolada trata usuários sujeitos a perfil/janela.

O recibo de início requer evento/comando de domínio aceito, método de escrita,
instante UTC canônico, autorização de início e janela aceita naquele instante,
com data BRT e referência de origem coerentes. Não há emissão de recibo/contexto
nem aceitação de página aberta, GET/HEAD, polling ou apenas status aberto. Um
adapter futuro deve carregar/verificar esses fatos no servidor; **objetos do
browser com os mesmos campos não são prova**. O avaliador puro não demonstra
que o registro existe no banco ou que um operador real iniciou a atividade.

Persistência/adapters ainda necessários:

- Normalizar timestamps lidos para `Date.toISOString()` sem inventar instante;
  horas do contrato inicial são `HH:mm:ss`, inclusive fim `24:00:00`. Precisão
  não suportada não pode ser truncada/arredondada para conceder mais tempo.
- Distinguir falha de leitura de ausência; não preencher autorizador/vigência
  em linha legada. A projeção só entrega contratos completos e é validada de
  forma fechada, incluindo datas inexistentes, duplicatas e arrays esparsos.
- Vincular ator/escopo e recibo ao comando transacional aceito. Não transformar
  `fluxoAindaValido=true` vindo do body, de um GET ou do simples estado aberto
  em comprovação. Autenticação e vínculo entre UUID Auth e usuário do aplicativo
  são responsabilidades do adapter confiável.
- Persistir origem e histórico suficientes para comprovar a janela na aceitação.
  Em origem de perfil, carregar a faixa por ID mesmo se for de outro dia; perfil
  ativo não substitui origem existente/ativa. O tipo corresponde ao dia do aceite;
  data/horas aceitas vêm do snapshot confiável, sem negar por cutoff ou edição
  normal da faixa corrente. Alterar datas/horas sem revogação explícita também
  não reescreve retroativamente o aceite de uma ampliação. A faixa atual continua
  sendo autoridade para novos inícios, e o recibo precisa de prova de servidor.
  Alteração/revogação da origem não pode ser disfarçada de expiração natural.
  Contexto baseado em ampliação precisa da origem preservada e não revogada;
  faltar a origem nega. Expiração por data/hora barra novos inícios, preservando
  somente a conclusão legitimamente comprovada e ainda válida.
  O writer canônico `20261209215513_perfis_legados_transacionais.sql:90–96`
  usa upsert por perfil/tipo, preservando o ID; não troca a identidade da faixa
  em um save comum. A persistência futura precisa garantir o recibo histórico
  confiável antes de qualquer consumo; o avaliador puro não o autentica sozinho.
- Em horário normal, acesso regular continua sendo decidido por perfil/união:
  contexto antigo não é a fonte desse acesso nem remove direitos regulares.
  Fora do horário, nenhum contexto revogado/encerrado ou escopo/ator divergente
  permite continuar. Não há TTL novo nem backfill.

Os testes desta etapa são funções/fixtures locais com factory de transporte
proibida. Integração, concorrência, persistência, cron, Auth real, browser e
funcionários permanecem fora desse checkpoint; não é ativação nem release.

## Proposta local — persistência individual, sem consumidor

O novo pacote `20261210033629_ampliacoes_individuais_horario_temporarias.sql`
foi gerado por `supabase migration new`. É uma proposta aditiva local; não foi
aplicado remotamente por este agente. Não contém seed, bootstrap, grants para
funcionários, capability nova, policy, tabela ou trigger novo. O avaliador puro
e os consumidores/core/cron permanecem congelados e sem integração com o pacote.

O preflight MCP somente leitura confirmou, em DEV e PROD, zero linhas em
`app_janelas_acesso_usuario`, as nove colunas antigas e a ausência dos cinco
campos propostos. A tabela já tem RLS, sem acesso direto `anon/authenticated`;
`service_role` conserva CRUD existente. `usuario_id` referencia o UUID público
de `usuarios_permitidos`, com `ON DELETE CASCADE` já existente; nenhum UUID de
`auth.users` pode ser presumido equivalente. A auditoria existente é
`app_auditoria_permissoes`, com ator/alvo referenciando usuários públicos e
`NO ACTION`. O trigger existente de `updated_at` só atribui `NEW.updated_at` e
retorna `NEW`: ao contrário da pendência CON-001 acima, seu corpo não resolve
tabela sem schema. DEV fixa `search_path`; PROD não fixa. O ensaio deve cobrir
ambas as configurações, sem alterar o trigger real nem copiar identidades reais.

Os campos propostos são `vigencia_inicio date`, `vigencia_fim date`,
`autorizado_por uuid`, `autorizado_em timestamptz` e `revogado_em timestamptz`.
Todos são nullable para manter linhas legadas intactas. A constraint admite
vigência/autorização inteiramente NULL ou inteiramente preenchida e ordenada;
um subconjunto preenchido é inválido. NULL completo nunca é concessão. Revogar
legado apenas o retira: não fabrica período nem autorizador. A nova FK do
autorizador usa `RESTRICT`, conforme D-026; a FK antiga do usuário não é alterada.
Toda mutação nova gera auditoria cujo alvo/ator também impede DELETE comum
referenciado. A aplicação continua usando desativação; purga legal controlada
não é implementada ou homologada neste pacote.

Assinaturas propostas, ambas `SECURITY INVOKER`, `search_path=''` e EXECUTE
somente `service_role`. `TimeZone='UTC'` estabiliza timestamps/revisão entre
conexões; o cálculo de vigência continua usando BRT explicitamente:

- `consultar_ampliacoes_horario_usuario(p_ator uuid, p_usuario uuid)` retorna
  snapshot/revisão. Revalida ator ativo no banco; permite próprio usuário ou
  superadmin ativo lendo outro usuário. Só o leitor SA pode examinar alvo
  inativo. O snapshot inclui as linhas legadas/inativas para diagnóstico/origem,
  marcando `contrato_temporal_completo` e `vigente`. Expiração é calculada com
  relógio do banco em BRT, data inclusiva, hora `[início,fim)`, dias e estado
  atual de usuário/perfil. Ler não modifica linhas nem produz auditoria.
- `operar_ampliacao_horario_usuario(p_ator uuid, p_usuario uuid,
  p_operacao text, p_janela uuid, p_dados jsonb, p_revisao_esperada text)` aceita
  `criar`, `alterar` ou `revogar`. Revalida superadmin ativo no banco e exige
  usuário/perfil ativo para conceder/editar. Revogar continua possível se alvo
  ou perfil estiver inativo/ausente. A revisão SHA-256 é obrigatória; relógio e
  flags calculadas não entram no hash. Lock ordenado de usuários, vínculo,
  perfil e linhas por ID serializa writers deste contrato. Revisão antiga
  gera SQLSTATE `40001`, inclusive após resposta perdida, sem segundo evento.

O JSON de criar/editar aceita somente `diasSemana`, `horaInicio`, `horaFim`,
`vigenciaInicio` e `vigenciaFim`; rejeita campos de identidade, autorizador,
estado, relógio ou timezone enviados no body. UUID de janela é definido pelo
caller confiável, sem tomar posse de ID de outro alvo. O servidor futuro deverá
validar Auth e mapear email/usuário público antes da chamada: **`p_ator` nunca
vem de body/query/claim não verificado**. EXECUTE serviço não transforma esta
RPC em autenticação de sessão. Não há endpoint individual existente que possa
ser simplesmente substituído: o inventário encontrou apenas leitura antiga em
`/api/me/permissoes`; a administração de janelas de **perfil** usa guard SA ativo
em `/api/superadmin/perfis/[id]/janelas`. Este pacote não cria endpoint nem
alarga delegação com base no guard de usuários de outro fluxo.

Criar/editar obtém autorizador e instante no banco, mantém ID na edição e
audita antes/depois na mesma transação. A edição normal de datas/horas não
equivale a revogação retroativa; o futuro recibo de comando aceito deverá
preservar o período/snapshot histórico como descrito acima. Revogar marca
`ativo=false` e `revogado_em` e não permite reativar o mesmo ID por edição.
Nova concessão após revogação exige novo ID, para não ressuscitar origens de
continuidade antigas. Repetição de revogação já concluída com revisão atual é
sem efeito/sem segunda auditoria; revisão antiga segue conflito explícito.
Falha de escrita ou INSERT da auditoria reverte integralmente a operação.
Essas garantias abrangem as duas RPCs; não tornam DML direto de serviço/admin
em outro protocolo auditado ou submetido à revisão. O CRUD de serviço existente
é preservado e nenhum writer individual antigo foi localizado neste recorte.

O snapshot ainda não é decisão de módulo/domínio e não substitui whitelist,
sigilo, unidades, autoria, prazo, estado ou capacidades. O adapter futuro deve
validar e normalizar tipos do banco para o contrato puro, diferenciar falha de
leitura/ausência e carregar origens históricas sem filtrar apenas vigentes.
Não há contexto/recibo persistido, TTL, backfill, consumo em middleware/cron,
horas extras atribuídas ou ativação de permissões reais.

Ensaio executado em `src/lib/auth/ampliacoes-horario-persistencia.test.ts`:
PostgreSQL descartável, fixtures locais sem Auth, ACL/RLS/table/trigger mínimos
comparáveis ao preflight; falha injetada em escrita e auditoria; controle de
revisão serializado; leitura própria/SA; NULL legado; revogação/expiração;
rollback final com zero linhas próprias/auditoria. PGlite em uma sessão não
prova disputa real entre duas conexões, integridade de SSR/Auth ou operação
comercial. A versão efetiva do engine deve constar da prova; não se pode
inferir PostgreSQL 17 pelo nome do caminho do runtime. Aplicação DEV, ensaio
multi-sessão e pós-check ACL/dados reais continuam sob coordenação central.

Checkpoint local: 61 casos passaram, zero falhas/skips, em PostgreSQL
18.3 / PGlite 0.5.8 (`server_version_num=180003`), e os mesmos 61 casos passaram
novamente em PostgreSQL 17.5 / PGlite 0.3.16 (`server_version_num=170005`). O
runtime 17 foi extraído de pacote npm oficial isolado, com integridade
SHA-512/SHA-256 verificada pelo outro agente, sem mudar dependências do app.
Isso aproxima a versão principal, mas não equivale a DEV 17.12 ou PROD 17.6.
TypeScript escopado e lint do teste passaram. Não chamar o runtime inicial 18
de PostgreSQL 17 nem somar as duas execuções como 122 casos distintos.
Um teste dirigido reproduziu conflito CAS falso ao trocar somente o timezone
da conexão; fixar UTC na serialização das duas RPCs corrigiu a causa, mantendo
BRT explícito na vigência. A falha inicial e a repetição completa aprovada foram
preservadas em provas locais ignoradas. Nenhuma suíte geral/build deste pacote,
sessão Auth real ou operação após cutoff foi validada por essa bateria.

Reversão: sem consumidor, interromper a integração futura é suficiente para
manter o aplicativo antigo. Não apagar colunas/linhas/auditoria para simular
rollback; se houver concessões futuras, preservar os registros e controlar
revogação auditada. Eventual retirada de funções exige checar dependências e
EXECUTE; DROP de campos com histórico não integra esta proposta. Antes de PROD,
revalidar metadados/FKs/ACL/trigger na fonte de destino, revisar migration e
ensaiar o engine compatível. Não há aplicação remota ou publicação autorizada
ao agente desta frente.

## Próximo recorte — contexto ligado a comando e sessão confiável

**Somente especificação; nenhum schema, adapter ou consumidor criado.** A leitura
dirigida dos callers abaixo foi feita no primário `7e2452e731b133548b7997ac7994b485d55cfc20`.
Referências de linhas/mtime retratam esse SHA, sem provar o estado de revisões
posteriores. AUT-002 posterior altera o helper Matic; sua nova versão deverá
ser relida antes de integrar o contexto, preservando a restrição adicional.
Qualquer migration posterior aguardará integração/revisão central do pacote
individual. Os nomes/campos de contexto nesta seção são contratos propostos,
não colunas existentes confirmadas no banco.

### Identidade e sessão

`requireAuthenticatedUser` (`src/lib/auth/api-auth.ts:79–143`) usa `getUser()` e
consulta o usuário público por email; retorna UUID Auth em `user.id` e UUID do
aplicativo em `allowedUser.id`, mas não retorna identificador de sessão.
Recebimento (`matic-auth.ts:4–22`) retorna UUID Auth após whitelist, sem trocar
essa identidade pelo UUID público. Uma implementação futura deve manter os
dois IDs distintos e obter ambos da mesma autenticação confirmada. Perfil,
unidade, autor e permissões atuais continuam sendo revalidados; nenhum desses
dados pode ser aceito do body para autorizar continuidade.

O SDK instalado possui `getClaims()` com verificação; decode isolado de JWT,
`getSession()` sem verificação e `user_metadata` não bastam. O futuro adapter
deverá vincular `session_id` e `sub` verificados ao **mesmo token** cuja identidade
foi autenticada, sem fazer duas leituras de sessão que possam trocar de usuário
durante refresh. Um UUID aleatório do cliente/cookie não prova essa ligação.
Access/refresh token, cookie e assinatura não serão persistidos nem logados.

O [contrato de sessões do Supabase](https://supabase.com/docs/guides/auth/sessions)
relaciona `session_id` à sessão Auth. Logout remove essa sessão, mas um JWT pode
continuar utilizável até expirar; presença da linha também não prova validade
temporal completa. Assinatura válida, expiração do token e sessão ainda válida
são verificações distintas. Portanto não se promete revogação imediata apenas
com claims locais; tampouco se inventa TTL de contexto ou se altera configuração
Auth para simular essa garantia.

O [guia SSR atual](https://supabase.com/docs/guides/auth/server-side/advanced-guide)
recomenda `getUser()` quando importa detectar sessão encerrada. Isso orienta o
adapter mínimo, mas não homologa a revogação no projeto por inferência. Logout,
refresh, inactivity/single-session e binding do mesmo JWT ainda precisam de
ensaio Auth contido antes de consumidor ou ponte SQL; nenhum foi feito aqui.

MCP somente metadados, DEV e PROD: `auth.sessions.id/user_id` são UUID não NULL;
`not_after` é timestamptz nullable; a FK de usuário aponta para `auth.users` com
CASCADE. `service_role` **não possui SELECT** nessa tabela em ambos os destinos.
Nenhuma linha de sessão/usuário foi lida. Não criar FK RESTRICT do contexto para
a sessão efêmera, pois impediria o lifecycle de logout/limpeza. O histórico pode
reter sua referência restrita sem reter credenciais. Antes do SQL, fechar uma
ponte mínima de validade que não exponha `auth.sessions`: autenticação confiável
do mesmo request e, se necessária a checagem de revogação no banco, função
privada estreita que só responde sobre o par sessão/UUID Auth autenticado.
Não abrir SELECT da tabela inteira nem usar presença/not_after isolados como
substitutos da validade Auth. Ownership/ACL e concorrência com logout/refresh
precisam de ensaio próprio; esta especificação não concede acesso a Auth.

### Comandos reais e limites de atomicidade existentes

| Fluxo e evidência atual | Ponto proposto para emissão/fim, sem ativar agora |
|---|---|
| Recebimento: `conferencia-volumes.ts:20–66` chama `conferir_recebimento_item` e só depois registra atividade. O SQL canônico `20261103125021_recebimento_conferir_todos.sql:19–43` mantém Matic/RLS e locks pai→item→volumes. Timer/atividade posterior não identifica o conferente nem é transação do delta. | Um delta/conferência **aceito** pode gerar o recibo do ator e recebimento na mesma transação do comando. Não inserir recibo autorizador depois do commit, nem devolver erro para induzir repetição de delta já salvo. Fechar/cancelar invalida a etapa. Preservar `authenticated`, whitelist/RLS e os locks existentes; não trocar o caller por serviço só para acomodar contexto. |
| Prancheta: `FichaPageClient.tsx:720–743` possui auto-início; POST `atendimentos/rascunhos/route.ts:152–275` insere rascunho ou devolve existente por `draftClientId`. PATCH `[id]/rascunho/route.ts:197–214` grava dados/atividade com versão; conclusão `[id]/concluir/route.ts:200–210` chama RPC. | Auto-início por mount/cache, replay do rascunho existente e simples renovação de timestamp não são comprovação suficiente de trabalho iniciado. Instrumentar comando deliberado de domínio, confirmado com efeito/versão no servidor, antes de habilitar continuidade. Encerrar no commit da conclusão e negar ao prazo real expirado, respeitando autor/unidade/prazo atuais. Não substituir cinco dias por um TTL novo. |
| Pedidos: `server/contexto.ts:162–177` aplica janela antes do pedido; `repositorio.ts:330–436` usa RPCs por fornecedor e versão. `decorisi-handlers.ts:68–100` valida escopo/autoria, cria com idempotency key e fecha pela cotação; `status-handlers.ts:93–123` valida estado/versão/perfil antes da transição. | Criar/editar um RASCUNHO comercial com efeito aceito é candidato ao recibo da **etapa de venda**. Replay de chave antiga não cria novo ator/sessão. Fechamento da venda encerra esse contexto no mesmo commit; etapa de Gestão/Pós-venda exige autorização/início próprios. Não herdar o recibo comercial para avançar status posterior. |

São pontos candidatos, não equivalência já demonstrada. Nenhum histórico antigo
contém automaticamente sessão e snapshot temporal suficientes; não haverá
backfill pelo status/created_at/última atividade. Antes de cada adapter, conferir
SQL efetivo, relações e writers concorrentes no destino via MCP, preservando
as regras e respostas já aprovadas. Nos caminhos com múltiplas escritas HTTP,
uma chamada posterior `registrar_contexto` não torna o conjunto atômico.

### Registro e protocolo propostos

Cada recibo futuro precisa de: identificador imutável do comando/evento;
UUID público do ator e sujeito Auth correspondente; referência verificada da
sessão; módulo/atividade/entidade/etapa e unidade aplicável; instante de aceite
do servidor; origem por ID e snapshot da data BRT/intervalo que autorizou o
início; versão/efeito de domínio confirmado; encerramento/revogação explícitos.
O ID recebido no body apenas identifica uma tentativa, nunca autoriza nada.
Fatos atuais de domínio e gates não viram um snapshot permanente de permissões.
FKs de atores/origens e lifecycle da entidade precisam de prova de compatibilidade
antes do schema; não reproduzir o bloqueio de operações legadas discutido em C.

Protocolo mínimo a ensaiar antes do consumidor:

1. Autenticar o request e confirmar mesma identidade/sessão; carregar gates
   atuais e escopo autorizado, mantendo whitelist/sigilo/unidade/autoria/prazo.
2. No comando transacional, sob locks coerentes com o domínio e a origem,
   revalidar início permitido no instante de aceite. Um preflight HTTP anterior
   ao cutoff não autoriza commit de novo início aceito depois do limite.
3. Efetivar domínio + recibo + auditoria juntos. Falha antes do commit reverte
   todos; se o domínio já foi salvo pelo contrato antigo, não inventar recibo
   retroativo. Rollout não pode prometer continuidade nesse caminho ainda não
   instrumentado nem ativar cutoff novo que interrompa trabalhos legítimos.
4. Repetição da mesma operação deve reconciliar o recibo/resultado original,
   sem trocar ator/sessão/etapa, renovar início ou repetir delta. Fingerprint
   conflitante é conflito explícito. CAS de revisão sozinho não é idempotência:
   após resposta perdida, ler/reconciliar antes de novo comando, sem apenas
   renovar a revisão e reenviar cegamente.
5. Ao continuar fora da faixa, exigir o recibo do mesmo ator/sessão/escopo e
   estado atual ainda válido. GET/polling podem consultar contexto existente,
   mas não criam/renovam início. Outra sessão não herda automaticamente o
   contexto; retomada/abandono entre sessões/dias permanece gate operacional
   descrito acima, sem inferir regra nova de transferência ou duração.
6. Conclusão/revogação/saída da etapa e perda dos gates invalidam a continuidade;
   edição normal de horário e expiração natural preservam aceite histórico
   confiável, conforme o avaliador puro. Logout/remoção de sessão precisa da
   verificação adequada, sem converter histórico apagado em autorização.

Aceite futuro inclui rollback em cada escrita; cutoff durante espera por lock;
revogação/edição da origem concorrentes; comando repetido/resposta perdida;
mesmo usuário em sessão diferente; sessão revogada/ausente; contexto de outro
ator/unidade/entidade/etapa; mount/cache/GET/no-op sem recibo; conclusão por
outro writer; falha Auth/leitura sem grant; referências/histórico preservados
na limpeza. Primeiro local PG17 e depois DEV real com cleanup verificável;
nenhum ensaio desses foi executado nesta etapa documental. Sem consumidor,
cron/middleware/guards permanecem como estão. Nenhuma migration nova foi gerada.
O avaliador puro atual não recebe/verifica sessão; o futuro adapter deve provar
esse vínculo antes de entregar um contexto à função. Esta seção não altera os
tipos congelados nem afirma que a verificação já está implementada.

### Checkpoint posterior: sessão e API preparadas, sem consumidor

A investigação acima retrata o SHA indicado. Posteriormente, um ensaio Auth
contido em DEV confirmou, com o mesmo JWT sintético ES256, getUser e getClaims
válidos antes do logout local; depois, getUser recusou a sessão enquanto
getClaims ainda aceitou o token. A sessão foi removida e o usuário Auth próprio
do ensaio foi eliminado, com ausência conferida por MCP independente. Nenhum
cadastro público, perfil ou grant foi criado para esse ator. Ver
[prova de sessão](verificacoes-sessao-dev-d026.json). Isso demonstra a diferença
nessa sessão, sem prometer atomicidade entre logout e todo comando de domínio.

O leitor isolado src/lib/auth/sessao-confiavel.ts foi integrado em2c233c064,
com53testes: uma promessa por request, getClaims e getUser ligados ao mesmo
token, checagem de identidade/expiração e DTO sem credenciais. Não tem consumer
operacional e não concede SELECT sobre auth.sessions. Uma promessa não equivale
a uma única requisição HTTP: refresh/fallbacks do SDK têm comportamento próprio.
Falhas de transporte são negadas, sem converter getClaims isolado em sessão
ativa. A ponte de validade SQL e os recibos transacionais continuam pendentes.

A API de ampliações foi integrada em4c67b2606/602907e4b, com114casos dirigidos,
exclusivamente DEV local, superadmin ativo e alvos sintéticos do manifesto
validado. Usa as RPCs auditadas/CAS já ensaiadas em DEV; não altera guards,
middleware, cron ou usuários reais. Naquele marco, a tela administrativa ainda
estava em preparação separada. Estes avanços não implementam o protocolo de
continuidade operacional especificado acima.

### Checkpoint posterior: UI preparatória validada, consumidores pendentes

A UI individual6fce5d146 foi integrada em941c340f5. Reutiliza lista/diálogo de
usuários e componentes DS existentes, sem editar Perfis, ui/* ou o catálogo. O
servidor projeta somente operationalIds do mesmo parser de manifesto; a API
revalida alvo/identidade e continua autoridade. Recurso indisponível fora de
DEV local/superadmin ativo/alvos sintéticos, sem concessões ou Auth novos.
Datas inicial/final, dias e horas preservam24:00 e segundos; autor/data/estado
vêm do servidor. O DTO não expõe uma timeline de auditoria.409 preserva draft
e bloqueia replay;503 ou resposta perdida exige GET de reconciliação, sem
renovar revisão e repetir comando automaticamente. CAS não é recibo idempotente.

QA própria:152focais em7suítes, TS/lint0 e58cenários headless(29desktop/29mobile),
com Auth/SA/manifesto/permissões/HTTP declaradamente simulados,0chamadas reais.
Root inspecionou duas capturas sintéticas sem achado. A geral integrada941
posterior passou6.316/0/8 em397arquivosPG17.5,TS0/lint0erros59avisos/build0.
Não somar dirigidos/browsers à geral nem equiparar fixtures a sessão/RPC reais.
Ver [prova UI](verificacoes-horarios-ui-d026.json) e
[consolidação](verificacoes-implementacoes-d026.json) e
[QA941](verificacoes-integrado-horarios-recuperacao-d026.json).

Não há consumidor operacional de horário ou continuidade, alteração de cron/
middleware/guards, ativação em funcionários ou backfill. A próxima entrega
continua sendo o contexto/recibo confiável ligado ao comando real e ao estado
atual, com homologação por fluxo antes de bloquear novos inícios.

Separadamente,609c2f671 adicionou somente SQL/teste de compatibilidade role/status
após a QA941:37casosPG17.5/TSescopado/lint0/peer, trigger legado intacto. A12ª
migration DEV20261210071635 fixou path pg_catalog/public/pg_temp nas duas RPCs
INVOKER/service-only, preservando corpos e estado; ensaio nativo rollback
aprovado com duas escritas/duas auditorias próprias, negativas de ator/ACL e
limpeza independente zero. Auth HTTP do candidato A7 continua em preparação;
não é aplicação/publicação A7 em PROD nem consumidor deste contrato.
[Pós-DDL DEV da compatibilidade](verificacoes-role-status-path-dev-d026.json).

### Checkpoint posterior: protótipo SQL de recibo, sem consumidor

O commit87f53b9e2 integra somente três arquivos de laboratório descartável.
Root executou53casos no PostgreSQL17.5/PGlite; peerRO não encontrou bloqueios.
A ponte deriva o par Auth/sessão do próprio JWT simulado e recusa GUCs
ambíguas; não concede SELECT de Auth ao cliente/serviço. O wrapper INVOKER
reutiliza a RPC canônica de conferência sem alterar corpo/ACL/config.
Um trigger exclusivamente LAB deriva o recibo de efeito real OLD/NEW ±1,
com agregado validado no commit, auditoria atômica e replay sem novo delta
ou início. GUC de comando não prova que o DML passou pelo wrapper.

Esses53casos são separados da geral3fb/6.395. Auth, relógio e whitelist são
fixtures; somente uma conexão foi usada. Assinatura/issuer/gateway, getUser
fresco, transporte do mesmo JWT, gates HTTP e concorrência nativa continuam
sem homologação neste protótipo. A origem inicial contempla apenas janela
de perfil; não integra ampliações, consumidores ou retomada entre sessões.
Nenhuma migration, trigger remoto, grant real, cron ou guard operacional foi
alterado. [Prova do protótipo](verificacoes-recibo-conferencia-prototipo-d026.json).
