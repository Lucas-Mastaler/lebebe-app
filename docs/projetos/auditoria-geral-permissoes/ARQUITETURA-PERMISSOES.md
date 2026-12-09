# Permissões — diagnóstico e arquitetura

> D-020 (09/12/2026): F3 técnica autenticada encerrada e consumidores 4A–4C integrados **somente em isolamento DEV**, com 21 chaves, provider compartilhado e modos sintéticos por reserva. Produção permanece legada. CONTINUIDADE-D020.md/STATUS.md registram os contratos executados e limites atuais; as descrições anteriores abaixo são históricas.


> Atualização D-017 (09/12/2026): build completo aprovado e interface isolada implementada. Estado atual em INTERFACE-IMPLEMENTADA.md e STATUS.md; afirmações de pendência/proposta abaixo registram a etapa histórica anterior. Nenhuma ativação operacional autorizada.

D-016 autoriza a fundação estrutural de 09/12/2026. Implementação isolada e estado atual em FUNDACAO-IMPLEMENTADA.md. O diagnóstico histórico abaixo permanece como evidência da arquitetura existente; integrações e ativações operacionais continuam pendentes.

Atualização da preparação: consultar CONTRATOS-PERMISSOES.md e catalogo-proposto-v2.json para o delta reconciliado (41 páginas/131 capacidades/92 chaves), alias de Clientes e gates aprovados em D-014. O levantamento abaixo é a evidência histórica preservada.

Data de referência: 08/12/2026. Estado: proposta, sem implementação. Ler em conjunto com a matriz e os metadados MCP. Caminhos e linhas referem-se à worktree auditada, não a um SHA de produção.

## 1. Funcionamento atual confirmado

| Camada | Implementação e comportamento |
|---|---|
| Identidade | Supabase Auth, sessão por cookies SSR, `auth.getUser()`. Login Google em `src/app/(auth)/login/page.tsx:22`; callback em `src/app/auth/callback/route.ts`. Convites/recuperação possuem rotas próprias. Não há necessidade de substituir o provedor. |
| Usuário operacional | `usuarios_permitidos`: email único, role restrita a `user`/`superadmin`, ativo. O vínculo ao Auth é resolvido pelo email normalizado, não por igualdade entre IDs. `src/lib/auth/api-auth.ts:61`. Não confundir Auth UUID com ID operacional. |
| Perfis | `app_perfis_acesso`, chave única. PROD tem consultora, supervisora_loja, pos_venda, gestao ativos e recebimento inativo. `GET /api/superadmin/perfis` lista ativos, admite includeInactive. Não existe POST/PATCH de cadastro de perfil nesse endpoint: os perfis existentes são provisionados por SQL/migrations, não criados pelo editor. |
| Associação | `app_usuarios_perfis`: UNIQUE(usuario_id) confirma **um perfil por usuário**; FK de perfil com DELETE RESTRICT. PUT/DELETE de `/api/superadmin/usuarios/[id]/perfil` atribuem/removem e tentam auditar. Não propor múltiplos perfis implicitamente. |
| Catálogo de páginas | `src/lib/auth/modulos-app.ts` define APP_MODULES e NAVIGATION_GROUPS. `app_modulos` é o cadastro consultado em runtime; chave única e flags ativo/publico/somente_superadmin. PROD tem 26 registros ativos na captura. O catálogo de código e o registro SQL não são sincronizados durante navegação. |
| Concessões | `app_permissoes_perfil` com UNIQUE(perfil_id,modulo_id); `app_permissoes_usuario` com UNIQUE(usuario_id,modulo_id). Valor booleano. Ausência de concessão é bloqueio. PROD tinha zero exceções individuais na captura, mas o recurso existe e deve ser mantido. |
| Resolvedor | `checkModuleAccess`, `src/lib/auth/module-access.ts:77`: autentica usuário permitido/ativo; superadmin tem acesso total antes da consulta de módulo; exige módulo ativo; bloqueia somente_superadmin; permite público; consulta exceção individual e perfil em paralelo; exceção explícita prevalece; sem perfil ativo bloqueia; depois consulta concessão do perfil. Erro da consulta de exceção não interrompe a resolução e pode cair no perfil — achado AUT-004. |
| Páginas | `checkModuleAndWindowAccess`, mesmo arquivo:438, combina módulo e horário. Falha de módulo leva a `/acesso-negado`; horário a `/fora-do-horario`. `/inicio` exige usuário permitido/ativo sem exigir perfil. `/superadmin` tem wrapper específico e não usa o helper combinado. |
| Horários | `src/lib/auth/access-window.ts:128`: superadmin ignora janela; demais exigem perfil ativo e janela ativa do tipo seg_sex/sabado/domingo, horário em America/Sao_Paulo. `app_janelas_acesso_usuario` é lida no DTO, mas **não participa da decisão**; semântica pendente documentada e zero linhas em PROD. Não ativar na migração. |
| Backend | `requireModuleAccess` não verifica janela. Atendimento Presencial e Pedidos têm helpers adicionais de janela/escopo; vários handlers SGI e Procurar Datas usam somente usuário ativo; Recebimento usa whitelist. Ver matriz de APIs. |
| Sidebar | `src/components/Sidebar.tsx:44,66,99`: consome NAVIGATION_GROUPS, `usePermissoes`, acessoTotal/chavesPermitidas; itens públicos ou superadmin têm regras próprias. Menu não é autorização de backend. |
| DTO de permissões | `src/app/api/me/permissoes/route.ts:76`: lê módulos ativos, perfil, exceções e janelas, devolve capacidades de módulo e chave do perfil. Superadmin recebe acessoTotal. Hub/Vendas inclui visualização quando gestão está liberada. O endpoint não aplica explicitamente `publico` como concessão automática no loop, ao contrário de checkModuleAccess; hoje nenhum dos 26 módulos PROD está público. |
| Sessão e atualização | `src/lib/hooks/usePermissoes.ts:25`: estado por instância, uma busca no mount, sem provider, invalidação, foco ou evento administrativo. O backend consulta o banco novamente; a UI pode permanecer desatualizada até remontar/recarregar. Alterar perfil não substitui JWT nem exige login novo para as verificações de banco existentes. Não prometer revogação instantânea de URLs assinadas já emitidas. |
| Auditoria | `app_auditoria_permissoes` registra antes/depois/ator; gravações administrativas e auditoria são chamadas separadas, sem verificar o retorno do insert. `auditoria_acessos` é outro domínio, exibido na aba Auditoria. |

Fontes de banco: `evidencias-prod-metadados-20261208.json` (columns, constraints, policies, grants, functions) e `evidencias-prod-config-20261208.json` (perfis, módulos, concessões e janelas). Os IDs de usuários não foram exportados.

## 2. Controles complementares que fazem parte do contrato

- **Usuários delegados:** `src/lib/auth/superadmin-users-access.ts:14` permite o módulo superadmin_usuarios sem conceder Perfis/Auditoria/role. Os handlers impedem o gestor limitado de alterar a si próprio ou superadmin; `src/lib/superadmin/usuarios.ts` filtra perfis atribuíveis e preserva usuários protegidos. Role continua superadmin-only. Não ampliar delegação pelo simples aparecimento de uma permissão.
- **Unidades e autoria:** `app_unidades`/`app_usuarios_unidades`; Pedidos e Atendimento filtram por unidades ativas. `src/lib/atendimento-presencial/rascunhos.ts:228`: consultora acessa o próprio rascunho, outros perfis por unidade, superadmin ignora esse recorte. Cadastro, histórico e edição têm regras adicionais. Capacidade nova deve ser uma condição adicional às condições de objeto.
- **Edição de atendimento concluído:** `src/app/api/atendimento-presencial/atendimentos/[id]/route.ts:36`: superadmin permitido, gestao não edita, supervisora permite, consultora somente própria e até três dias da conclusão; demais casos bloqueiam. Preservar a regra, não converter gestao em editor por conveniência.
- **Recebimento:** whitelist TypeScript `matic-emails.ts`/`matic-auth.ts:4` e função SQL `is_matic_user()`. RLS de recebimentos/itens/volumes/OS usa essa função, sem consultar o perfil ou ativo operacional. Wrapper de página usa módulo+janela; APIs antigas usam whitelist. Novas APIs XML/DF-e têm guard por módulo. Superadmin não implica passar na whitelist. Essa divergência exige compatibilidade explícita, não remoção unilateral da whitelist.
- **Comercial:** `sgi-auth.ts:3` e SQL `is_comercial_user()` autorizam qualquer usuário operacional ativo, independentemente do módulo. O SGI continua fonte primária; registros sem cliente são excluídos conforme regra do módulo. A migração deve proteger os consumidores sem reinterpretar indicadores.
- **Custos:** `custo-interno.ts` e `pedidos-personalizados/server/contexto.ts:86` omitem custos para consultora/supervisora_loja; perfil ausente/inativo/erro omite; superadmin permite. Preço de venda, desconto, frete cobrado e total comercial permanecem. Não substituir essa regra por um checkbox genérico que permita violá-la sem decisão humana.
- **Hub/Vendas:** gestão implica visualização (`module-access.ts:462` em diante; catálogo). APIs de consulta e gestão já separadas, motivos/confirmado e transições de fila são preservados. Não duplicar as concessões antigas com semântica diferente.
- **Promoções:** código local exige promocoes_mes para CRUD e atendimento_presencial_ficha para vigentes (`promocoes-mes/handlers.ts:43`). PROD tem módulo adicional promocoes_mes_view e migration remota de 02/12 que não aparece neste checkout. É drift material; não alterar nem conceder antes de comparar com o release correspondente.
- **Técnicos:** tokens de cron/webhook, Bearer SGI, Google OAuth e bootstrap de agentes têm finalidade própria. Não devem virar direitos de operador. Bootstrap é condicionado a Preview e configuração específica, não deve ser habilitado em produção.

## 3. Arquitetura recomendada

### 3.1 Reaproveitamento

Manter Auth, usuarios_permitidos, um perfil ativo por usuário, app_modulos, NAVIGATION_GROUPS, janelas de perfil, unidades e histórico. Manter permissões de módulo como porta de entrada durante toda a migração. Não colocar a lista de direitos no user_metadata ou confiar no payload enviado pelo navegador.

Adicionar, sob aprovação, um catálogo de capacidades de negócio em código (`src/lib/auth/permissoes-app.ts`, **arquivo proposto, ainda inexistente**) e registro SQL aditivo. Identificador estável `modulo.acao`, nomes em português para gestores, descrição, módulo/página, dependências, sensibilidade, ordem, modo de migração e referência ao guard. IDs SQL ficam internos; a chave é o contrato público. Não criar direito para abrir accordion, filtrar, paginar, zoom, copiar texto já autorizado ou alternar aba com os mesmos dados.

Estrutura **proposta**, não existente: `app_permissoes` (chave única, modulo_id, descrição, ativo), `app_permissoes_funcionais_perfil` (perfil_id, permissao_id, permitido), `app_permissoes_funcionais_usuario` (usuario_id, permissao_id, permitido), dependências controladas pelo catálogo e versão de política por perfil/usuário. Reutilizar a tabela de auditoria ou ampliar seu contrato mediante migration compatível. Evitar sobrecarregar app_modulos com cada botão: ela hoje modela páginas/menu, não capacidades.

### 3.2 Decisão central

1. Validar sessão real, usuário operacional e ativo.
2. Preservar exceção superadmin, distinguindo gates operacionais que hoje não são abrangidos por ela.
3. Validar módulo ativo e gate existente; resolver exceção individual de módulo e perfil ativo conforme o legado.
4. Resolver capacidade explícita (exceção de usuário > perfil > negar) e dependências. Qualquer erro de banco é erro/negação, nunca concessão por fallback de erro.
5. Aplicar janela quando prevista, unidade, autoria, status, prazo, regra de custo e guard operacional. Uma capacidade não remove nenhuma dessas condições.
6. Consultar dados somente depois de aprovar ação e escopo; serializar DTO por campos autorizados antes do JSON.

Helpers propostos `requirePermission`/`checkPermission` devem compartilhar um resolvedor puro, receber autenticação/contexto já confirmado dentro da mesma requisição e devolver motivo estável (401,403,409/422,503/500). Guardar o contexto por requisição evita repetir Auth/perfil/unidades sem aceitar contexto fornecido pelo cliente. Não fazer cache persistente de decisões por email sem versão/invalidação.

Operações que ainda aceitam acesso direto authenticated via RLS/RPC precisam das mesmas condições no banco ou de um caminho restrito ao backend. Não basta acrescentar requirePermission ao handler usando service_role; essa role ignora RLS. RPC invoker não pode ser tornada definer para resolver falhas de permissão. Manter os caminhos já restritos a service_role restritos e validar executor, objeto e unidade na transação.

### 3.3 Migração progressiva

| Modo por módulo | Resultado |
|---|---|
| Legado | Comportamento atual, sem ler capacidades novas para decidir. |
| Comparação | Calcula decisão nova e compara com decisão antiga, sem alterar resultado entregue. Logs sem payload comercial; diferenças classificadas e revisadas. |
| Compatibilidade preenchida | Gera proposta de concessões baseada nas capacidades **atualmente efetivas**, por perfil/usuário e gates existentes. Revisão humana de diferenças antes da carga autorizada. Não conceder indiscriminadamente todas as ações do catálogo. |
| Aplicação | Requer módulo antigo e capacidade nova em UI/API/SQL pertinente. Backend é autoridade. Habilitação após testes por módulo e aprovação da matriz. |

Novos módulos continuam bloqueados para perfis existentes até liberação manual. A ausência de uma capacidade em módulo já migrado bloqueia. Em módulo não migrado, somente o modo legado explícito mantém comportamento anterior; não há fallback indefinido para novas capacidades. Exceções individuais de módulo não devem materializar automaticamente exceções funcionais irrestritas. Validar a proposta de herança em D-003.

### 3.4 Sessões, desempenho e auditoria

Provider cliente único recebe DTO compacto sem nomes/emails desnecessários; invalida depois de salvar perfil/associação, ao voltar ao foco e por versão. Revalidar no backend em cada operação sensível. Polling de versão só se medido necessário; não consultar o catálogo inteiro por botão. Estado loading/error bloqueia capacidades sensíveis.

Salvar alterações administrativas com versão esperada e auditoria **na mesma transação**: validar ator/role/delegação, direitos controláveis, dependências/ciclos, snapshot anterior, mudança e auditoria; conflito retorna 409. Incrementar versão somente após commit. Não registrar tokens, conteúdo integral de mensagens, anexos ou dados de crianças no log de permissões.

## 4. Testes de arquitetura necessários

Tabela de verdade do resolvedor: sem sessão, usuário bloqueado/ausente, superadmin, perfil ausente/inativo, exceções allow/deny, erro em cada leitura, módulo inativo/superadmin-only, capacidade sem linha, dependência ausente/cíclica, janela por dia/limite, unidade/autoria/status/prazo e sigilo de custo. Comparar resolvedor da UI/API/SQL contra as mesmas fixtures.

Testes de integração em Postgre SQL isolado: grants/RLS/RPC por anon/authenticated/service_role, executor incorreto, UUID de outro objeto/unidade, role não delegável, concorrência administrativa, auditoria que falha e rollback atômico. Chamadas por URL direta precisam devolver 401/403 mesmo que o botão esteja oculto. Provar que consultas/anexos/integrações não são iniciados sem capacidade.

E2E posterior em DEV isolado: abrir página e aba, alterar direito em outra sessão, voltar ao foco, validar UI atualizada e rejeição de requisição antiga pelo backend; preservação de formulários; superadmin, consultora, supervisora, pos_venda, gestao e usuário sem perfil. Não executado nesta etapa.

## Diferença intencional de UX em Pedidos

`src/lib/pedidos-personalizados/status-fluxo.ts:84` distingue a visibilidade do avanço pós-venda da autorização de API. Após RASCUNHO, a UI mostra o botão apenas para gestao/pos_venda/superadmin, mas o backend mantém módulo/escopo/estado/versão sem impor essa lista. A carga da nova capacidade deve ser decidida em D-013; não tratar essa diferença intencional como concessão funcional já revogada.
