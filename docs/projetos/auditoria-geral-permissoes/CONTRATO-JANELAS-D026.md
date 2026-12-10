# D-026 — Contrato técnico de horários e continuidade

09/12/2026. Investigação e plano, **sem implementação de runtime ou DDL**.
Worktree `codex/janelas-d026`, base `f22d40b2acb7a3421a464e6a1c18e83f0cf7495f`.
A decisão humana vigente foi lida em `DECISOES.md` e `ESCOPO.md` do checkout
primário: D-026 resolve D-004. Esses registros atualizados ainda não pertencem
ao commit-base desta worktree; suas versões históricas aqui não reabrem a decisão.
Este contrato complementa o projeto existente, sem substituir seu PLANO/STATUS.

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

## Controles atuais e pontos de integração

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
