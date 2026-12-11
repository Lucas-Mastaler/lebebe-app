# Inventário individual de telas e funcionalidades

Atualização da preparação: consultar CONTRATOS-PERMISSOES.md e catalogo-proposto-v2.json para o delta reconciliado (41 páginas/131 capacidades/92 chaves), alias de Clientes e gates aprovados em D-014. O levantamento abaixo é a evidência histórica preservada.

Referência: 08/12/2026. **40 páginas** do App Router, incluindo redirecionamentos, Auth e laboratórios. Não contar APIs como páginas. `inventario-estatico.json` contém grafo de imports, símbolos, consultas, controles e linhas; `inventario-funcional.json` conserva os registros estruturados completos. A análise é estática: nenhuma tela foi homologada em navegador nesta etapa.

Capacidade é uma operação de negócio ou fluxo técnico, não cada campo/botão. As ações auxiliares são descritas na interface e herdam o direito da capacidade. A matriz distingue capacidades independentes de simples visualização. Nenhum perfil recebeu concessão.

## TEL-001 — /

**Objetivo:** Redirecionamento inicial.

**Abas, seções, controles, formulários e modais:** Redireciona para /inicio; sem formulário.

**Acesso atual:** Redirect do servidor; a autenticação é do destino.

**Consultas, dados e integrações:** Sem consulta de negócio.

**Regras preservadas:** Manter fallback neutro /inicio.

**Componentes/fontes:** `src/app/page.tsx:3`. Wrapper: `src/app/page.tsx`.

**Operações identificadas:**

- **CAP-001 — Abrir início:** Encaminhar a entrada raiz para a página inicial.

**Backend relacionado:** Sem API operacional própria.

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-002 — /inicio

**Objetivo:** Início e atalhos.

**Abas, seções, controles, formulários e modais:** Boas-vindas e atalhos de módulos disponíveis; Sidebar compartilhada.

**Acesso atual:** Usuário permitido e ativo, mesmo sem perfil; atalhos usam usePermissoes.

**Consultas, dados e integrações:** GET /api/me/permissoes, catálogo de navegação; sem carregar dados operacionais dos atalhos.

**Regras preservadas:** Sem perfil não implica bloquear /inicio; não redirecionar para dashboard.

**Componentes/fontes:** `src/components/inicio/InicioBoasVindas.tsx:30`. Wrapper: `src/app/inicio/page.tsx`.

**Operações identificadas:**

- **CAP-002 — Consultar início e atalhos:** Exibir navegação e orientação conforme os acessos existentes.

**Backend relacionado:** `/api/me/permissoes`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-003 — /acesso-negado

**Objetivo:** Aviso de acesso negado.

**Abas, seções, controles, formulários e modais:** Mensagem e retorno ao início.

**Acesso atual:** Página informativa.

**Consultas, dados e integrações:** Nenhuma consulta operacional.

**Regras preservadas:** Não carregar dados da página negada.

**Componentes/fontes:** `src/app/acesso-negado/page.tsx:3`. Wrapper: `src/app/acesso-negado/page.tsx`.

**Operações identificadas:**

- **CAP-003 — Entender bloqueio e voltar:** Exibir mensagem e permitir retorno seguro.

**Backend relacionado:** Sem API operacional própria.

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-004 — /fora-do-horario

**Objetivo:** Aviso de horário.

**Abas, seções, controles, formulários e modais:** Mensagem e retorno ao início.

**Acesso atual:** Página informativa.

**Consultas, dados e integrações:** Nenhuma consulta operacional.

**Regras preservadas:** Manter motivo distinto de falta de módulo.

**Componentes/fontes:** `src/app/fora-do-horario/page.tsx:3`. Wrapper: `src/app/fora-do-horario/page.tsx`.

**Operações identificadas:**

- **CAP-004 — Entender janela e voltar:** Explicar indisponibilidade por horário.

**Backend relacionado:** Sem API operacional própria.

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-005 — /login

**Objetivo:** Login Google.

**Abas, seções, controles, formulários e modais:** Botão Google, loading, mensagens de falha/usuário não permitido/bloqueado.

**Acesso atual:** signInWithOAuth Google, consentimento e escopos Google; callback próprio.

**Consultas, dados e integrações:** Supabase Auth OAuth e /auth/callback; escopos Sheets/Drive/Calendar/Apps Script.

**Regras preservadas:** Preservar autorização operacional depois do Auth; sem permissão de perfil para entrar.

**Componentes/fontes:** `src/app/(auth)/login/page.tsx:13`, `src/app/auth/callback/route.ts:5`. Wrapper: `src/app/(auth)/login/page.tsx`.

**Operações identificadas:**

- **CAP-005 — Entrar com Google:** Iniciar OAuth e tratar retorno de autenticação.

**Backend relacionado:** Sem API operacional própria.

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-006 — /agente

**Objetivo:** Entrada técnica de agentes.

**Abas, seções, controles, formulários e modais:** Página técnica redireciona para login.

**Acesso atual:** Mecanismo de bootstrap fica em API com gates de Preview e configuração.

**Consultas, dados e integrações:** /api/auth/agente, helper agent-bootstrap; não executado.

**Regras preservadas:** Não habilitar bootstrap em PROD nem conceder via perfil.

**Componentes/fontes:** `src/app/(auth)/agente/page.tsx:5`, `src/lib/auth/agent-bootstrap.ts:19`. Wrapper: `src/app/(auth)/agente/page.tsx`.

**Operações identificadas:**

- **CAP-006 — Entrada técnica:** Preservar a separação entre teste técnico e login operacional.

**Backend relacionado:** `/api/auth/agente`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-007 — /convite/[token]

**Objetivo:** Confirmação de convite.

**Abas, seções, controles, formulários e modais:** Confirmação por clique, loading e erros; redirecionamento seguro retornado pelo backend.

**Acesso atual:** POST /api/auth/convite/[token]/confirm; token não confirmado por simples GET.

**Consultas, dados e integrações:** Auth e usuarios_permitidos, registro de convite; sem captura de usuários.

**Regras preservadas:** Não exportar tokens; preservar validação/uso único.

**Componentes/fontes:** `src/app/(auth)/convite/[token]/page.tsx:7`. Wrapper: `src/app/(auth)/convite/[token]/page.tsx`.

**Operações identificadas:**

- **CAP-007 — Confirmar convite:** Confirmar token e seguir para definição de senha.

**Backend relacionado:** `/api/auth/convite/[token]/confirm`, `/api/auth/convite/[token]`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-008 — /definir-senha

**Objetivo:** Definição inicial de senha.

**Abas, seções, controles, formulários e modais:** Validar convite, senha/confirmação, visibilidade local, reenviar convite.

**Acesso atual:** verifyOtp/getSession/getUser/updateUser; reenvio passa por APIsuperadmin.

**Consultas, dados e integrações:** Supabase Auth e /api/superadmin/reenviar-convite.

**Regras preservadas:** Preservar verificações Auth; reenvio não vira permissão pública.

**Componentes/fontes:** `src/app/(auth)/definir-senha/page.tsx:9`. Wrapper: `src/app/(auth)/definir-senha/page.tsx`.

**Operações identificadas:**

- **CAP-008 — Definir senha:** Validar convite e cadastrar senha da identidade corrente.
- **CAP-009 — Solicitar reenvio de convite:** Chamar fluxo existente sujeito ao guard administrativo; não ampliar acesso.

**Backend relacionado:** `/api/superadmin/reenviar-convite`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-009 — /recuperar-senha

**Objetivo:** Recuperação de senha.

**Abas, seções, controles, formulários e modais:** Formulário de email, validação, sucesso/erro e link de login.

**Acesso atual:** POST API de recuperação; resposta controla exposição.

**Consultas, dados e integrações:** /api/auth/recuperar-senha.

**Regras preservadas:** Não transformar recuperação de identidade em direito de perfil.

**Componentes/fontes:** `src/app/(auth)/recuperar-senha/page.tsx:8`. Wrapper: `src/app/(auth)/recuperar-senha/page.tsx`.

**Operações identificadas:**

- **CAP-010 — Solicitar recuperação:** Enviar pedido de recuperação de credencial pelo fluxo existente.

**Backend relacionado:** `/api/auth/recuperar-senha`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-010 — /resetar-senha

**Objetivo:** Redefinição de senha.

**Abas, seções, controles, formulários e modais:** Nova senha/confirmação, visibilidade local e submissão.

**Acesso atual:** Supabase Auth updateUser com contexto de recuperação.

**Consultas, dados e integrações:** Supabase Auth.

**Regras preservadas:** Não registrar senhas nem tornar perfil requisito de recuperação.

**Componentes/fontes:** `src/app/(auth)/resetar-senha/page.tsx:9`. Wrapper: `src/app/(auth)/resetar-senha/page.tsx`.

**Operações identificadas:**

- **CAP-011 — Redefinir senha:** Atualizar credencial após recuperação.

**Backend relacionado:** Sem API operacional própria.

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-011 — /agendamentos

**Objetivo:** Consulta de agendamentos.

**Abas, seções, controles, formulários e modais:** Uma aba de busca; filtros de data/departamento/conexão/consultora/cliente, tabela paginada e modal de texto completo.

**Acesso atual:** Página módulo+janela; pesquisa é consulta, não cadastra/cancela/remarca agendamento.

**Consultas, dados e integrações:** POST /api/agendamentos/pesquisar; /api/departments e filtros DigiSac.

**Regras preservadas:** Não inventar CRUD de agenda nesta tela.

**Componentes/fontes:** `src/components/AgendamentosPage.tsx:10`, `src/components/FiltrosAgendamentos.tsx:38`, `src/components/TabelaAgendamentos.tsx:21`. Wrapper: `src/app/agendamentos/page.tsx`.

**Operações identificadas:**

- **CAP-012 — Pesquisar, paginar e ler agendamentos:** Consultar resultados e mensagem completa; filtros e modal herdam a visualização.

**Backend relacionado:** `/api/agendamentos/pesquisar`, `/api/departments`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-012 — /horarios-agendamentos

**Objetivo:** Consulta de horários disponíveis.

**Abas, seções, controles, formulários e modais:** Data/hora inicial/final, lista de horários, copiar horários e recarregar última pesquisa.

**Acesso atual:** Página módulo+janela; /api/digisac/schedule valida módulo/rate limit, conexão fixa e range.

**Consultas, dados e integrações:** Schedule DigiSac, página 1 com perPage 200, cálculo local de conflitos.

**Regras preservadas:** Intervalo de 7 min e folga de 6 min 59 s preservados; tela não cria agendamento.

**Componentes/fontes:** `src/components/HorariosAgendamentosPage.tsx:17`, `src/components/FiltrosHorariosAgendamentos.tsx:16`, `src/components/ListaHorariosDisponiveis.tsx:7`. Wrapper: `src/app/horarios-agendamentos/page.tsx`.

**Operações identificadas:**

- **CAP-013 — Pesquisar e copiar horários:** Consultar conflitos e calcular lista local; cópia não precisa de direito independente.

**Backend relacionado:** `/api/digisac/schedule`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-013 — /dashboard

**Objetivo:** Indicadores DigiSac.

**Abas, seções, controles, formulários e modais:** Filtros, KPIs, gráficos, abas Filiais/Consultoras, estatísticas de mensagens e vácuo ativo.

**Acesso atual:** Página módulo+janela; pesquisa inicia três consultas por recortes relacionados.

**Consultas, dados e integrações:** /api/dashboard/pesquisar, estatisticas, vacuo-ativo; integrações DigiSac e dados agregados.

**Regras preservadas:** Não alterar definição de métricas ou períodos.

**Componentes/fontes:** `src/app/dashboard/PageClient.tsx:48`, `src/components/dashboard/FiltrosDashboard.tsx:51`. Wrapper: `src/app/dashboard/page.tsx`.

**Operações identificadas:**

- **CAP-014 — Consultar métricas e detalhamento:** Pesquisar gráficos e tabelas; abas não justificam permissões separadas.

**Backend relacionado:** `/api/dashboard/estatisticas`, `/api/dashboard/estatisticas/servicos`, `/api/dashboard/pesquisar`, `/api/dashboard/vacuo-ativo`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-014 — /chamados-finalizados

**Objetivo:** Chamados finalizados por cliente.

**Abas, seções, controles, formulários e modais:** Filtros e tabela paginada; modal de agendamentos do cliente; edição de observação.

**Acesso atual:** Página módulo+janela; usuarios-info usa apenas usuário permitido/ativo; pesquisa separa chamadas DigiSac.

**Consultas, dados e integrações:** /api/chamados-finalizados/pesquisar, /api/usuarios-info, /api/chamados-finalizados/agendamentos; contatos identificáveis.

**Regras preservadas:** Observação tem limite de 100 caracteres; não conceder operações em chamados inexistentes nesta UI.

**Componentes/fontes:** `src/app/chamados-finalizados/PageClient.tsx:13`, `src/components/chamados/TabelaChamadosFinalizados.tsx:18`, `src/components/chamados/ModalAgendamentosCliente.tsx:27`. Wrapper: `src/app/chamados-finalizados/page.tsx`.

**Operações identificadas:**

- **CAP-015 — Pesquisar chamados e agendamentos vinculados:** Consultar tickets agregados e abrir agenda de contato.
- **CAP-016 — Editar observação de contato:** Persistir observação operacional do contato; backend e RLS devem respeitar capacidade.

**Backend relacionado:** `/api/chamados-finalizados/agendamentos`, `/api/chamados-finalizados/pesquisar`, `/api/usuarios-info`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-015 — /digisac/finalizacoes-automaticas

**Objetivo:** Finalizações automáticas.

**Abas, seções, controles, formulários e modais:** Resumo, status da automação, execuções, filtros/lista paginada, seleção múltipla, conexões expansíveis e confirmações.

**Acesso atual:** Módulo controla APIs; ações fecham chamados reais e configuram conexões.

**Consultas, dados e integrações:** DigiSac e tabelas de fechamentos/execuções/conexões; reconsulta estado externo.

**Regras preservadas:** Preservar elegibilidade/status, confirmação e resultado individual do lote; cron técnico separado.

**Componentes/fontes:** `src/app/digisac/finalizacoes-automaticas/PageClient.tsx:93`. Wrapper: `src/app/digisac/finalizacoes-automaticas/page.tsx`.

**Operações identificadas:**

- **CAP-017 — Consultar histórico e execução:** Ler listagem, erros, resumo e execuções.
- **CAP-018 — Verificar situação de chamado:** Consultar status externo e atualizar diagnóstico local.
- **CAP-019 — Fechar chamado e repetir fechamento:** Fechar um chamado real, respeitando elegibilidade.
- **CAP-020 — Fechar selecionados:** Executar fechamento em lote com resultados por item.
- **CAP-021 — Registrar pendentes:** Buscar elegíveis e registrar fila local.
- **CAP-022 — Executar automação manual:** Disparar a rotina completa pela UI, separada de cron.
- **CAP-023 — Habilitar ou desabilitar conexão:** Mudar conexões atendidas pela automação.

**Backend relacionado:** `/api/digisac/finalizacoes-automaticas/conexoes`, `/api/digisac/finalizacoes-automaticas/diagnostico`, `/api/digisac/finalizacoes-automaticas/execucoes`, `/api/digisac/finalizacoes-automaticas/executar`, `/api/digisac/finalizacoes-automaticas/fechar-selecionados`, `/api/digisac/finalizacoes-automaticas/registrar-pendentes`, `/api/digisac/finalizacoes-automaticas/resumo`, `/api/digisac/finalizacoes-automaticas`, `/api/digisac/finalizacoes-automaticas/[id]/fechar`, `/api/digisac/finalizacoes-automaticas/[id]/verificar-status`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-016 — /inteligencia-comercial

**Objetivo:** Inteligência Comercial SGI.

**Abas, seções, controles, formulários e modais:** Filtros multicritério, KPIs, tabela paginada, modal de venda com documentos/produtos/pagamentos, observações, DigiSac, mensagens, análise IA e agendamentos; painel de sync em lote.

**Acesso atual:** Página módulo+janela; APIs validateComercialUser e RLS is_comercial_user aceitam usuário ativo, sem módulo granular.

**Consultas, dados e integrações:** sgi_documentos_saida/filhos, observações, vínculos/sync e jobs IA; detalhes e futuras agendas; IA pode gerar custo e não foi chamada.

**Regras preservadas:** SGI primário; ignorar bloco sem cliente; preservar ciclo/janela 90, devoluções/pagamentos/troca/frete/desconto; coordenar identidade por filial.

**Componentes/fontes:** `src/app/inteligencia-comercial/PageClient.tsx:15`, `src/components/inteligencia-comercial/ModalDetalheVenda.tsx:61`, `src/components/inteligencia-comercial/ModalObservacoes.tsx:27`, `src/hooks/useSyncLote.ts:37`. Wrapper: `src/app/inteligencia-comercial/page.tsx`.

**Operações identificadas:**

- **CAP-024 — Consultar vendas, métricas e detalhe:** Pesquisar dados comerciais e abrir documentos/produtos/pagamentos.
- **CAP-025 — Ler conversas e mensagens:** Ler conteúdo de tickets, além de seus contadores; capacidade sensível distinta.
- **CAP-026 — Ler análises existentes:** Consultar análise salva e conclusão, sem executar modelo.
- **CAP-027 — Executar e reanalisar IA:** Criar/processar job, reanalisar, pausar/retomar loop; mesmos limites de custo e dados.
- **CAP-028 — Sincronizar DigiSac individualmente:** Criar/processar sync de venda e acompanhar status.
- **CAP-029 — Sincronizar vendas em lote:** Processar conjunto selecionado/visível com cancelamento do loop.
- **CAP-030 — Adicionar observação:** Registrar nota comercial com autoria.
- **CAP-031 — Excluir observação:** Remover nota; exigir confirmação e tratar HTTP antes de remover na UI.

**Backend relacionado:** `/api/sgi/agendamentos-futuros`, `/api/sgi/classificacao-referencia/importar`, `/api/sgi/classificar-pendentes`, `/api/sgi/classificar-vendas`, `/api/sgi/digisac/chamados-ciclo`, `/api/sgi/digisac/mensagens`, `/api/sgi/digisac/processar-fila`, `/api/sgi/digisac/sincronizar-venda`, `/api/sgi/digisac/sync-status`, `/api/sgi/filtros`, `/api/sgi/ia/analise-status`, `/api/sgi/ia/iniciar-analise`, `/api/sgi/ia/processar-proximo`, `/api/sgi/observacoes/cliente`, `/api/sgi/observacoes`, `/api/sgi/observacoes/[id]`, `/api/sgi/vendas`, `/api/sgi/vendas/[numero_lancamento]`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-017 — /hub-vendas

**Objetivo:** Gestão Hub/Vendas.

**Abas, seções, controles, formulários e modais:** KPIs, lojas, período, filas paginadas/filtros, detalhe, alertas/resumo, limite, pausa/reativação e ação manual.

**Acesso atual:** View aceita hub_vendas_recuperacao OU hub_vendas_gestao; gestão implica view, ações usam require HubVendasManageAccess.

**Consultas, dados e integrações:** Status atual a cada 60 s, filas, histórico, resumo/alertas; jobs e DigiSac.

**Regras preservadas:** Máquina de estados, motivos, confirmado=true, limites/gradualidade e cron preservados.

**Componentes/fontes:** `src/app/hub-vendas/PageClient.tsx:59`, `src/lib/auth/module-access.ts:69`. Wrapper: `src/app/hub-vendas/page.tsx`.

**Operações identificadas:**

- **CAP-032 — Consultar status, período, filas e detalhe:** Manter leitura disponível para recuperação e gestão.
- **CAP-033 — Alterar limite:** Modificar limite operacional dentro das validações atuais.
- **CAP-034 — Pausar e reativar automação:** Mudar estado operacional com justificativa e confirmação.
- **CAP-035 — Cancelar ou reprocessar fila:** Cancelar agendada, reprocessar erro e liberar análise manual conforme estado.
- **CAP-036 — Enviar alerta de teste:** Enviar mensagem real ao canal configurado; não é teste sem efeito.

**Backend relacionado:** `/api/hub-vendas/alertas`, `/api/hub-vendas/alertas/teste`, `/api/hub-vendas/filas`, `/api/hub-vendas/filas/[id]/acao`, `/api/hub-vendas/filas/[id]`, `/api/hub-vendas/limite`, `/api/hub-vendas/pausar`, `/api/hub-vendas/reativar`, `/api/hub-vendas/resumo`, `/api/hub-vendas/status`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-018 — /pedidos-personalizados/novo

**Objetivo:** Novo pedido personalizado.

**Abas, seções, controles, formulários e modais:** Identificação/unidade, fornecedor Moriah/Exclusive/Decorisi, catálogo, produtos/medidas/cores/nomes, anexos por slot, rascunho, prévia/resumo e cópia.

**Acesso atual:** Guard módulo+janela+unidades; criação idempotente; estados e fornecedor restringem operações; poltronas ainda projeto separado.

**Consultas, dados e integrações:** Opções, catálogos Exclusive/Decorisi e referências, criação de pedido e upload Storage privado; dados comerciais só do escopo.

**Regras preservadas:** Manter cálculos/preços/catálogos, limites de item/anexo, idempotência, credenciais e gates comerciais Decorisi.

**Componentes/fontes:** `src/components/pedidos-personalizados/FormularioNovoPedido.tsx:78`, `src/components/pedidos-personalizados/FormularioLebebeExclusive.tsx:53`, `src/components/pedidos-personalizados/FormularioDecorisi.tsx:37`, `src/components/pedidos-personalizados/novo-pedido-modelo.ts:145`. Wrapper: `src/app/pedidos-personalizados/novo/page.tsx`.

**Operações identificadas:**

- **CAP-037 — Consultar opções e catálogo:** Carregar fornecedor selecionado e catálogos necessários, sem direito por campo.
- **CAP-038 — Criar pedido ou rascunho:** Persistir pedido Moriah/Exclusive ou rascunho Decorisi; adicionar/remover item no formulário herda criação.
- **CAP-039 — Gerenciar anexos do pedido novo:** Enviar, substituir/remover por slot e recuperar tentativa conforme estado.
- **CAP-040 — Abrir anexos autorizados:** Emitir URL assinada depois de validar objeto/unidade e capacidade.
- **CAP-041 — Copiar resumo comercial:** Copiar somente informações já autorizadas; não criar permissão de copiar.

**Backend relacionado:** `/api/pedidos-personalizados/opcoes`, `/api/pedidos-personalizados/catalogo/lebebe-exclusive`, `/api/pedidos-personalizados/pedidos/contagem-status`, `/api/pedidos-personalizados/pedidos`, `/api/pedidos-personalizados/pedidos/[id]/administrativo`, `/api/pedidos-personalizados/pedidos/[id]/comercial`, `/api/pedidos-personalizados/pedidos/[id]/cotacao`, `/api/pedidos-personalizados/pedidos/[id]/observacoes`, `/api/pedidos-personalizados/pedidos/[id]/produto-sgi`, `/api/pedidos-personalizados/pedidos/[id]/produtos`, `/api/pedidos-personalizados/pedidos/[id]`, `/api/pedidos-personalizados/pedidos/[id]/status`, `/api/pedidos-personalizados/pedidos/[id]/tapetes/[tapeteId]/anexos`, `/api/pedidos-personalizados/decorisi/opcoes`, `/api/pedidos-personalizados/decorisi/pedidos`, `/api/pedidos-personalizados/decorisi/pedidos/[id]/fechar`, `/api/pedidos-personalizados/decorisi/pedidos/[id]/itens/[itemId]/anexos`, `/api/pedidos-personalizados/decorisi/pedidos/[id]/itens/[itemId]/anexos/[anexoId]`, `/api/pedidos-personalizados/decorisi/pedidos/[id]`, `/api/pedidos-personalizados/decorisi/referencias`, `/api/pedidos-personalizados/anexos/[anexoId]`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-019 — /pedidos-personalizados

**Objetivo:** Gestão de pedidos personalizados.

**Abas, seções, controles, formulários e modais:** Filtros, chips/status/contagens, cartões, detalhe, histórico, observações, edição comercial/produtos/administrativo, status/cancelamento, anexos, fechamento Decorisi e produto SGI.

**Acesso atual:** Helper de contexto exige um dos módulos previstos + janela/unidades; versão/estado/fornecedor delimitam escrita; custos omitidos no servidor para perfis restritos.

**Consultas, dados e integrações:** Pedidos/itens/catálogos/anexos/histórico, filas SGI, cotação; polls de pendências a cada 5 s.

**Regras preservadas:** Preservar workflow, idempotência, estados, unidade, tokens de worker, confidencialidade e gates de fornecedor; não ampliar direitos de edição por role.

**Componentes/fontes:** `src/components/pedidos-personalizados/GestaoPedidosPersonalizados.tsx:93`, `src/components/pedidos-personalizados/gestao-modelo.ts:190`, `src/lib/pedidos-personalizados/server/contexto.ts:52`, `src/lib/pedidos-personalizados/status-fluxo.ts:6`. Wrapper: `src/app/pedidos-personalizados/page.tsx`.

**Operações identificadas:**

- **CAP-042 — Pesquisar pedidos e detalhe:** Listar/paginar/filtrar, ler histórico e resumo comercial.
- **CAP-043 — Ver custo interno:** Capacidade sensível somada à restrição fixa consultora/supervisora; omitir colunas/DTO em erro ou negação.
- **CAP-044 — Editar dados comerciais:** Atualizar identificação comercial nos estados permitidos.
- **CAP-045 — Editar produtos:** Atualizar itens conforme fornecedor/estado e controle de versão.
- **CAP-046 — Editar dados administrativos:** Atualizar dados administrativos previstos no workflow.
- **CAP-047 — Avançar status:** Aplicar somente transições e campos obrigatórios existentes.
- **CAP-048 — Cancelar pedido:** Cancelar conforme status e confirmação atual.
- **CAP-049 — Fechar cotação Decorisi:** Validar cotação e fechar pedido com controle de versão/preço.
- **CAP-050 — Solicitar produto SGI:** Enfileirar criação/renomeação conforme regras existentes, sem chamada duplicada.
- **CAP-051 — Adicionar observação:** Registrar observação/histórico do pedido.
- **CAP-052 — Gerenciar anexos de gestão:** Aplicar operações de upload/substituição/remoção admitidas por status e fornecedor.
- **CAP-053 — Abrir anexos e copiar resumo:** URLs privadas limitadas ao objeto; cópia de resumo herda dados já autorizados.

**Backend relacionado:** `/api/pedidos-personalizados/anexos/[anexoId]`, `/api/pedidos-personalizados/catalogo/lebebe-exclusive`, `/api/pedidos-personalizados/decorisi/opcoes`, `/api/pedidos-personalizados/decorisi/pedidos`, `/api/pedidos-personalizados/decorisi/pedidos/[id]/fechar`, `/api/pedidos-personalizados/decorisi/pedidos/[id]/itens/[itemId]/anexos`, `/api/pedidos-personalizados/decorisi/pedidos/[id]/itens/[itemId]/anexos/[anexoId]`, `/api/pedidos-personalizados/decorisi/pedidos/[id]`, `/api/pedidos-personalizados/decorisi/referencias`, `/api/pedidos-personalizados/gestao/anexos/[anexoId]`, `/api/pedidos-personalizados/gestao/pedidos/[id]/tapetes/[tapeteId]/anexos`, `/api/pedidos-personalizados/opcoes`, `/api/pedidos-personalizados/pedidos/contagem-status`, `/api/pedidos-personalizados/pedidos`, `/api/pedidos-personalizados/pedidos/[id]/administrativo`, `/api/pedidos-personalizados/pedidos/[id]/comercial`, `/api/pedidos-personalizados/pedidos/[id]/cotacao`, `/api/pedidos-personalizados/pedidos/[id]/observacoes`, `/api/pedidos-personalizados/pedidos/[id]/produto-sgi`, `/api/pedidos-personalizados/pedidos/[id]/produtos`, `/api/pedidos-personalizados/pedidos/[id]`, `/api/pedidos-personalizados/pedidos/[id]/status`, `/api/pedidos-personalizados/pedidos/[id]/tapetes/[tapeteId]/anexos`, `/api/pedidos-personalizados/storage/limpar-pendencias`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-020 — /pos-venda

**Objetivo:** Entrada Pós-venda.

**Abas, seções, controles, formulários e modais:** Redireciona para /pos-venda/importar-nfe.

**Acesso atual:** Módulo+janela no wrapper.

**Consultas, dados e integrações:** Sem consulta além do contexto de acesso.

**Regras preservadas:** Não inventar dashboard ou operações nessa rota.

**Componentes/fontes:** `src/app/pos-venda/page.tsx:4`. Wrapper: `src/app/pos-venda/page.tsx`.

**Operações identificadas:**

- **CAP-054 — Entrar no Pós-venda:** Encaminhar para importação já existente.

**Backend relacionado:** Sem API operacional própria.

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-021 — /pos-venda/importar-nfe

**Objetivo:** Importação de NF es por email.

**Abas, seções, controles, formulários e modais:** Período, validação, importar, resumo de processadas/ignoradas/erros e detalhes.

**Acesso atual:** Wrapper módulo+janela e checagem Matic no cliente; API validate MaticUser.

**Consultas, dados e integrações:** Gmail via service account/delegação e Supabase; /api/nfe/importar.

**Regras preservadas:** Importação grava NF es/itens, Drive/controle; não executar na auditoria; preservar deduplicação e tamanho XML.

**Componentes/fontes:** `src/app/pos-venda/importar-nfe/PageClient.tsx:53`. Wrapper: `src/app/pos-venda/importar-nfe/page.tsx`.

**Operações identificadas:**

- **CAP-055 — Importar NF es de email:** Importar período e exibir resultado individual; whitelist permanece.

**Backend relacionado:** `/api/nfe/importar`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-022 — /pos-venda/importar-nfe-matic

**Objetivo:** Importação NF e Matic via Apps Script.

**Abas, seções, controles, formulários e modais:** Formulário e resultado de importação via integração Matic.

**Acesso atual:** Wrapper módulo+janela e checagem Matic, API própria de importação.

**Consultas, dados e integrações:** /api/matic/importar-via-appscript e serviço Matic.

**Regras preservadas:** Preservar contrato Apps Script e deduplicação.

**Componentes/fontes:** `src/app/pos-venda/importar-nfe-matic/PageClient.tsx:22`. Wrapper: `src/app/pos-venda/importar-nfe-matic/page.tsx`.

**Operações identificadas:**

- **CAP-056 — Importar via Apps Script:** Operar o caminho existente de importação Matic sem novo motor.

**Backend relacionado:** `/api/matic/importar-via-appscript`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-023 — /pos-venda/atendimento-automatico

**Objetivo:** Monitoramento atendimento automático.

**Abas, seções, controles, formulários e modais:** Filtros status/solicitação/telefone-ticket, tabela/cartões com estado/mensagens/metadata, atualizar e quatro ações por sessão.

**Acesso atual:** APIs exigem módulo; lista limit 100 sem paginação e select(*), máscara parcial de mensagem.

**Consultas, dados e integrações:** atendimento_automatico_sessoes/metadata e ações por ID.

**Regras preservadas:** Manter máquina de estados Mère, pausas, bloqueios e gates; não habilitar respostas/POC por esta matriz.

**Componentes/fontes:** `src/app/pos-venda/atendimento-automatico/PageClient.tsx:11`. Wrapper: `src/app/pos-venda/atendimento-automatico/page.tsx`.

**Operações identificadas:**

- **CAP-057 — Consultar sessões e diagnóstico:** Ler status, mensagens e contexto mínimo, com DTO minimizado.
- **CAP-058 — Parar atendimento:** Interromper atendimento pelo fluxo parar, mantendo estado terminal previsto.
- **CAP-059 — Bloquear por 24 horas:** Suspender temporariamente conforme prazo existente.
- **CAP-060 — Bloquear cliente permanentemente:** Aplicar bloqueio de cliente preservando a semântica atual.
- **CAP-061 — Desbloquear cliente:** Remover bloqueio conforme a operação disponível, sem inventar reativação de sessão.

**Backend relacionado:** `/api/pos-venda/atendimento-automatico/listar`, `/api/pos-venda/atendimento-automatico/[id]/bloquear-24h`, `/api/pos-venda/atendimento-automatico/[id]/bloquear-cliente`, `/api/pos-venda/atendimento-automatico/[id]/desbloquear-cliente`, `/api/pos-venda/atendimento-automatico/[id]/parar`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-024 — /procurar-datas

**Objetivo:** Pesquisa de datas de entrega.

**Abas, seções, controles, formulários e modais:** CEP/endereço, confirmação e mapa, critérios/encomenda/produtos, valor inicial, pesquisa, progresso, candidatos normais/extras, detalhes e pré-agendamento.

**Acesso atual:** Wrapper módulo+janela; APIs validarAcessoProcurarDatas usam usuário ativo; motor local/Apps Script conforme seleção existente.

**Consultas, dados e integrações:** Opções, geocache/providers com limites, valor-inicial, pesquisas v 2/legado/progresso Redis, pré-agendar Apps Script/Calendar e auditoria.

**Regras preservadas:** Frente 0 nesta tarefa; preservar equivalência, OSRM/Haversine, mínimos/encomendas/férias, ranking, preços, validade do resultado e pré-agendamento.

**Componentes/fontes:** `src/app/procurar-datas/PageClient.tsx:166`, `src/components/procurar-datas/LocalizacaoGoogleMaps.tsx:8`, `src/lib/procurar-datas/api.ts:6`. Wrapper: `src/app/procurar-datas/page.tsx`.

**Operações identificadas:**

- **CAP-062 — Consultar endereço e confirmar localização:** Resolver CEP/endereço e mapa com limites de consumo; sem capacidade para cada clique.
- **CAP-063 — Pesquisar datas e acompanhar resultados:** Executar pesquisa e progresso sem mudar regras ou promover motor.
- **CAP-064 — Pré-agendar candidato:** Gravar pré-agendamento do resultado selecionado pelo contrato existente.

**Backend relacionado:** `/api/procurar-datas/auditoria`, `/api/procurar-datas/auditoria-legado`, `/api/procurar-datas/buscar-cep`, `/api/procurar-datas/calcular-tempo`, `/api/procurar-datas/interno/deslocamentos/calcular/v1`, `/api/procurar-datas/localizacao-maps`, `/api/procurar-datas/opcoes`, `/api/procurar-datas/performance`, `/api/procurar-datas/pesquisar`, `/api/procurar-datas/pre-agendar`, `/api/procurar-datas/progresso`, `/api/procurar-datas/v2/auditar-run`, `/api/procurar-datas/v2/comparar`, `/api/procurar-datas/v2/diagnostico`, `/api/procurar-datas/v2/disponibilidade-diagnostico`, `/api/procurar-datas/v2/pesquisar`, `/api/procurar-datas/v2/pesquisar-compat`, `/api/procurar-datas/v2/pesquisar-compat-async`, `/api/procurar-datas/v2/progresso-compat`, `/api/procurar-datas/validar-endereco`, `/api/procurar-datas/valor-inicial`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-025 — /procurar-datas/auditoria

**Objetivo:** Auditoria de pesquisas.

**Abas, seções, controles, formulários e modais:** Filtros, resumo de consumo, listagem paginada, detalhe com parâmetros/resultados/pré-agendamentos/JSON.

**Acesso atual:** Módulo+janela no wrapper e API específica.

**Consultas, dados e integrações:** search_execution_audit e pesquisa/pre-agendamento; conteúdo pode conter endereços e resultados operacionais.

**Regras preservadas:** Distinguir snapshot salvo, produção à época e recálculo atual; não executar recálculo/motor nesta auditoria.

**Componentes/fontes:** `src/app/procurar-datas/auditoria/PageClient.tsx:141`. Wrapper: `src/app/procurar-datas/auditoria/page.tsx`.

**Operações identificadas:**

- **CAP-065 — Ler auditoria de pesquisas:** Pesquisar e abrir detalhe autorizado; minimização por campos.
- **CAP-066 — Consultar consumo e limites:** Ler contadores e limites técnicos já exibidos; não são custos financeiros.

**Backend relacionado:** `/api/procurar-datas/auditoria`, `/api/procurar-datas/auditoria-legado`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-026 — /procurar-datas/performance

**Objetivo:** Indicadores de performance de datas.

**Abas, seções, controles, formulários e modais:** Filtros de período/motor/status/cidade/provider/cache, resumo/faixas/evolução/cache/bairros/economia.

**Acesso atual:** Busca sob demanda POST; backend lê conjuntos não paginados e calcula indicadores em memória.

**Consultas, dados e integrações:** search_execution_audit/geocoding_audit; índices existentes capturados.

**Regras preservadas:** Não alterar motor nem definir ganho por estimativa; economia em segundos não representa custo financeiro.

**Componentes/fontes:** `src/app/procurar-datas/performance/PageClient.tsx:32`. Wrapper: `src/app/procurar-datas/performance/page.tsx`.

**Operações identificadas:**

- **CAP-067 — Consultar indicadores técnicos:** Ler performance/agregados sem executar pesquisa de entrega.
- **CAP-068 — Ver economia em tempo:** Ler estimativa de segundos economizados já calculada; não criar direito financeiro para esse indicador.

**Backend relacionado:** `/api/procurar-datas/performance`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-027 — /configuracoes/procurar-datas

**Objetivo:** Configurações de datas.

**Abas, seções, controles, formulários e modais:** Seções de parâmetros, comparação snapshot planilha/DB, editar item, salvar/cancelar, recarregar e importar configuração.

**Acesso atual:** Wrapper por módulo; APIs exigem módulo/controle próprio; importação e edição alteram parâmetros.

**Consultas, dados e integrações:** procurar_datas_config, snapshot de Apps Script/Sheets e importação.

**Regras preservadas:** Parâmetros são regras operacionais: aprovação específica para qualquer alteração; Frente 0 não autoriza ajuste.

**Componentes/fontes:** `src/app/configuracoes/procurar-datas/PageClient.tsx:71`. Wrapper: `src/app/configuracoes/procurar-datas/page.tsx`.

**Operações identificadas:**

- **CAP-069 — Consultar configuração e comparação:** Ler parâmetros e origem sem aplicar mudanças.
- **CAP-070 — Editar parâmetro:** Persistir somente valor autorizado, com validação/tipo/auditoria.
- **CAP-071 — Importar configuração da planilha:** Aplicar snapshot via fluxo explícito, com revisão de mudanças.

**Backend relacionado:** `/api/configuracoes/procurar-datas/auditoria`, `/api/configuracoes/procurar-datas/config-normalizada`, `/api/configuracoes/procurar-datas/importar`, `/api/configuracoes/procurar-datas`, `/api/configuracoes/procurar-datas/snapshot`, `/api/configuracoes/procurar-datas/[chave]`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-028 — /procurar-datas/dev-v 2

**Objetivo:** Laboratório v 2 de datas.

**Abas, seções, controles, formulários e modais:** Cenários predefinidos, payload customizado, polling compatível, diagnósticos e auditar run/copiar JSON.

**Acesso atual:** Página restringe superadmin, também passa pelo middleware; usa rotas diagnósticas com dependências reais opcionais.

**Consultas, dados e integrações:** Rotas /v 2/pesquisar-compat-async, progresso-compat, diagnostico e auditar-run podem ler integrações e gravar auditoria.

**Regras preservadas:** Não conceder por perfil; não promover equivalência por testes sintéticos; testes não foram disparados por UI.

**Componentes/fontes:** `src/app/procurar-datas/dev-v2/page.tsx:15`, `src/app/procurar-datas/dev-v2/DevV2PesquisarCompatClient.tsx:176`, `src/app/procurar-datas/dev-v2/DevV2DiagMajorHardy.tsx:254`, `src/app/procurar-datas/dev-v2/DevV2DiagHenriqueCorreia.tsx:199`. Wrapper: `src/app/procurar-datas/dev-v2/page.tsx`.

**Operações identificadas:**

- **CAP-072 — Executar cenários e auditoria técnica:** Manter laboratório administrativo separado das capacidades operacionais; exposição futura depende de decisão.

**Backend relacionado:** `/api/procurar-datas/v2/auditar-run`, `/api/procurar-datas/v2/comparar`, `/api/procurar-datas/v2/diagnostico`, `/api/procurar-datas/v2/disponibilidade-diagnostico`, `/api/procurar-datas/v2/pesquisar`, `/api/procurar-datas/v2/pesquisar-compat`, `/api/procurar-datas/v2/pesquisar-compat-async`, `/api/procurar-datas/v2/progresso-compat`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-029 — /recebimento

**Objetivo:** Recebimento Matic — listagem e operações.

**Abas, seções, controles, formulários e modais:** Abas Recebimentos, Notas Vinculadas, Divergências, Dashboard; filtros/paginação, cartões, criação por NF es/email/XML, produtos e categorias.

**Acesso atual:** Wrapper módulo+janela, cliente whitelist, APIs predominantemente whitelist/RLS is_matic_user.

**Consultas, dados e integrações:** Recebimentos, NF es/itens/OS, divergências, dados de categorias; cartão fechado consulta detalhe individual; importação aciona Gmail/Drive/SEFAZ.

**Regras preservadas:** Normais/OS/avulsos separados, regras de volumes e deduplicação, importação XML/DF-e, timer e finalização intactos.

**Componentes/fontes:** `src/app/recebimento/PageClient.tsx:70`, `src/components/recebimento/ResumoCategorias.tsx:25`, `src/lib/recebimento/novo-recebimento.ts:3`. Wrapper: `src/app/recebimento/page.tsx`.

**Operações identificadas:**

- **CAP-073 — Consultar recebimentos e progresso:** Listar/paginar e abrir detalhe, preservando totais normais/OS.
- **CAP-074 — Criar recebimento:** Selecionar NF es do período ou XML e criar vínculo com motorista conforme regras.
- **CAP-075 — Importar XML ou consultar chave DF-e:** Importar/consultar NF e respeitando limites, certificados, idempotência e vínculo; leitura externa pode gravar controle local.
- **CAP-076 — Consultar notas e itens:** Ler notas vinculadas e expandir itens sem importar.
- **CAP-077 — Registrar e resolver divergência pendente:** Criar problema para próximos carregamentos e marcar resolvido com observação.
- **CAP-078 — Consultar métricas/categorias:** Ler dashboard, histórico por categoria e duração oficial.
- **CAP-079 — Configurar classificação por categoria:** Alterar decisão de categoria por produto preservando histórico.
- **CAP-080 — Cancelar recebimento na listagem:** Cancelar conforme estado/confirmação; não excluir NF es.

**Backend relacionado:** `/api/recebimento/categorias/historico`, `/api/recebimento/categorias`, `/api/recebimento/consultar-chave`, `/api/recebimento/importar-xml`, `/api/recebimento/notas-vinculadas`, `/api/recebimento/problemas-pendentes/resolver`, `/api/recebimento/problemas-pendentes`, `/api/recebimento`, `/api/recebimento/[id]/agenda`, `/api/recebimento/[id]/cancelar`, `/api/recebimento/[id]/check-inactivity`, `/api/recebimento/[id]/finalizar`, `/api/recebimento/[id]/item/[itemId]/conferir-todos`, `/api/recebimento/[id]/item/[itemId]`, `/api/recebimento/[id]/item/[itemId]/volume/[volumeNumero]`, `/api/recebimento/[id]/os/[osNumero]`, `/api/recebimento/[id]/pausas/[pausaId]`, `/api/recebimento/[id]/recalcular`, `/api/recebimento/[id]`, `/api/recebimento/[id]/timer`, `/api/nfe/importar`, `/api/matic/sku`, `/api/matic/sku/[codigo]`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-030 — /recebimento/[id]

**Objetivo:** Conferência de recebimento.

**Abas, seções, controles, formulários e modais:** Itens/OS/divergências; busca/corredor/status, volumes +/-/conferir todos, local/ref SKU, timer/pausas, resumo NF es/categorias, modal de finalizar/cancelar.

**Acesso atual:** Cliente whitelist e módulo+janela wrapper; RPC normal com lock; OS PATCH valor absoluto e debounce; finalização multietapa.

**Consultas, dados e integrações:** Detalhe completo/volumes, polling 30 s e inatividade POST 60 s, pausas, SKU, problemas, finalização com Sheets/VPS/Calendar.

**Regras preservadas:** Incompleto exige divergência válida; OS/avulso têm chaves próprias; pausas pendentes/manual seguem regra; Sheets não bloqueia fechamento; não alterar cálculos.

**Componentes/fontes:** `src/app/recebimento/[id]/PageClient.tsx:117`, `src/app/recebimento/[id]/OSItemCard.tsx:18`, `src/lib/recebimento/conferencia-volumes.ts:16`, `src/lib/recebimento/timer-activity.ts:9`, `src/lib/recebimento/pausas-revisao.ts:10`. Wrapper: `src/app/recebimento/[id]/page.tsx`.

**Operações identificadas:**

- **CAP-081 — Ler detalhe, NF es e categorias:** Consultar itens/OS/volumes e resumos, filtrando localmente.
- **CAP-082 — Conferir volumes normais:** Incrementar/decrementar e conferir todos na RPC existente.
- **CAP-083 — Conferir volumes OS e avulsos:** Persistir OS; mesma capacidade de conferência, com implementação e testes próprios.
- **CAP-084 — Corrigir local e referências SKU:** Atualizar corredor/nível/prateleira/ref e criar SKUse admitido; confirmação de mudança sensível.
- **CAP-085 — Registrar ou limpar divergência:** Avaria/falta/sobra/observação em item ou OS, respeitando finalização.
- **CAP-086 — Pausar e retomar timer:** Controlar timer e atividade sem permitir alterar regra de cálculo.
- **CAP-087 — Revisar pausas e informar duração excepcional:** Decidir períodos e informar tempo manual válido, com trilha.
- **CAP-088 — Finalizar recebimento:** Validar todos os itens/OS/pausas, aprender SKU e fechar; integrações preservam contrato de erro parcial.
- **CAP-089 — Cancelar recebimento:** Cancelar recebimento aberto segundo regra atual.
- **CAP-090 — Reprocessar agenda de OS:** Capacidade de backend existente, sem botão independente confirmado nesta página; permitir apenas se exposta em operação aprovada.

**Backend relacionado:** `/api/recebimento/categorias/historico`, `/api/recebimento/categorias`, `/api/recebimento/consultar-chave`, `/api/recebimento/importar-xml`, `/api/recebimento/notas-vinculadas`, `/api/recebimento/problemas-pendentes/resolver`, `/api/recebimento/problemas-pendentes`, `/api/recebimento`, `/api/recebimento/[id]/agenda`, `/api/recebimento/[id]/cancelar`, `/api/recebimento/[id]/check-inactivity`, `/api/recebimento/[id]/finalizar`, `/api/recebimento/[id]/item/[itemId]/conferir-todos`, `/api/recebimento/[id]/item/[itemId]`, `/api/recebimento/[id]/item/[itemId]/volume/[volumeNumero]`, `/api/recebimento/[id]/os/[osNumero]`, `/api/recebimento/[id]/pausas/[pausaId]`, `/api/recebimento/[id]/recalcular`, `/api/recebimento/[id]`, `/api/recebimento/[id]/timer`, `/api/matic/sku`, `/api/matic/sku/[codigo]`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-031 — /recebimento/produtos

**Objetivo:** Cadastro de produtos Matic.

**Abas, seções, controles, formulários e modais:** Busca com debounce, paginação, edição por linha de volumes/local/ref, modal de confirmação sensível.

**Acesso atual:** Wrapper módulo+janela e whitelist; APIs SKU usam whitelist; alterações sensíveis validadas.

**Consultas, dados e integrações:** matic_sku, select paginado, PATCH por codigo.

**Regras preservadas:** Não renormalizar códigos/ref ou reinterpretar volumes; preservar confirmação de efeito no recebimento.

**Componentes/fontes:** `src/app/recebimento/produtos/PageClient.tsx:35`. Wrapper: `src/app/recebimento/produtos/page.tsx`.

**Operações identificadas:**

- **CAP-091 — Pesquisar produtos e localização:** Ler cadastro e suas referências.
- **CAP-092 — Editar produto e referências:** Salvar somente mudanças válidas com confirmação de campos sensíveis.

**Backend relacionado:** `/api/matic/sku`, `/api/matic/sku/[codigo]`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-032 — /atendimento-presencial/prancheta

**Objetivo:** Prancheta Virtual.

**Abas, seções, controles, formulários e modais:** Jornada guiada identificação/unidade/consultora/cliente/crianças/produtos/essenciais/resultado; rascunho/autosave/cache/conflito; histórico/negociação/enxoval/promoções, edição de telefone e conclusão.

**Acesso atual:** Módulo+janela+perfil/unidades; consultora própria, demais escopados; RPCs de crianças/essenciais/negociação com executor e versão.

**Consultas, dados e integrações:** Clientes/histórico, rascunhos, configuração de produtos, crianças/essenciais, negociação e promoções vigentes; cache local de rascunho requer política de retenção.

**Regras preservadas:** Expiração rascunho 5 d, versões, validação de conclusão e recusa telefone; dados de crianças só no contexto; essenciais atuais vs snapshot histórico; negociação e SGI não redefinidos.

**Componentes/fontes:** `src/app/atendimento-presencial/prancheta/FichaPageClient.tsx:178`, `src/app/atendimento-presencial/prancheta/CriancasCadastradas.tsx:19`, `src/components/atendimento-presencial/ProdutosEssenciais.tsx:20`, `src/components/atendimento-presencial/NegociacoesPanel.tsx:23`, `src/components/atendimento-presencial/HistoricoClienteModal.tsx:47`, `src/lib/atendimento-presencial/rascunhos.ts:31`. Wrapper: `src/app/atendimento-presencial/prancheta/page.tsx`.

**Operações identificadas:**

- **CAP-093 — Criar, salvar e retomar rascunho:** Autosave/recuperação/cache/conflito da própria operação; retomar de Registros herda esta capacidade.
- **CAP-094 — Consultar e selecionar cliente:** Buscar cadastro limitado ao escopo e usar no atendimento.
- **CAP-095 — Cadastrar cliente:** Criar cliente com validação/deduplicação e telefone/recusa.
- **CAP-096 — Editar cliente e telefone:** Editar cadastro persistente, independente da edição de campos locais da ficha.
- **CAP-097 — Consultar histórico e essenciais:** Ler atendimentos, SGI e respostas anteriores no escopo autorizado; dado sensível.
- **CAP-098 — Cadastrar ou vincular criança:** Criar/vincular identidade permanente à cliente dentro de rascunho válido; não direito por campo.
- **CAP-099 — Registrar interesses e respostas essenciais:** Editar produtos/crianças locais/respostas e confirmações durante o atendimento.
- **CAP-100 — Concluir atendimento:** Flush autosave, validar campos/essenciais/resultado e gravar atomicamente.
- **CAP-101 — Operar negociação e retorno:** Registrar retorno, perda e venda digital conforme versões/unidade e regras existentes.
- **CAP-102 — Corrigir vínculo ou anular venda digital:** Correção comercial sensível com motivo e regras atuais de perfil; não ampliar gestão.
- **CAP-103 — Consultar enxoval e materiais vigentes:** Consulta de apoio herda visualização da ficha; download/zoom/páginas não exigem direitos individuais.

**Backend relacionado:** `/api/atendimento-presencial/atendimentos/rascunhos`, `/api/atendimento-presencial/atendimentos`, `/api/atendimento-presencial/atendimentos/[id]/concluir`, `/api/atendimento-presencial/atendimentos/[id]/rascunho`, `/api/atendimento-presencial/atendimentos/[id]`, `/api/atendimento-presencial/clientes`, `/api/atendimento-presencial/clientes/[id]/criancas`, `/api/atendimento-presencial/clientes/[id]/essenciais`, `/api/atendimento-presencial/clientes/[id]/historico`, `/api/atendimento-presencial/clientes/[id]`, `/api/atendimento-presencial/consultoras-recentes`, `/api/atendimento-presencial/fluxo-lojas/atendimentos`, `/api/atendimento-presencial/fluxo-lojas/atendimentos/[id]`, `/api/atendimento-presencial/fluxo-lojas/atualizar`, `/api/atendimento-presencial/fluxo-lojas`, `/api/atendimento-presencial/negociacoes`, `/api/promocoes-mes/vigentes`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-033 — /atendimento-presencial/registros

**Objetivo:** Registros e rascunhos de atendimento.

**Abas, seções, controles, formulários e modais:** Abas Salvos/Rascunhos autorizadas separadamente; filtros completos/essenciais, paginação, detalhe, histórico, edição e correção comercial, continuidade de rascunho.

**Acesso atual:** Wrapper admite módulo registros OU ficha com janela; salvos e rascunhos usam gates distintos. Consultora edita própria até 3 d; supervisora edita; gestao não edita; superadmin pode.

**Consultas, dados e integrações:** API atendimentos paginada, rascunhos, detalhe/versão, histórico/essenciais e vendas SGI.

**Regras preservadas:** Preservar janela temporal e autoria/unidade, snapshots essenciais/estado atual e negociação, formulário inválido não se torna válido por permissão.

**Componentes/fontes:** `src/app/atendimento-presencial/registros/RegistrosPageClient.tsx:165`, `src/components/atendimento-presencial/DetalhesAtendimentoDialog.tsx:33`. Wrapper: `src/app/atendimento-presencial/registros/page.tsx`.

**Operações identificadas:**

- **CAP-104 — Consultar salvos e detalhe:** Filtros/paginação/detalhe/histórico permanecem escopados.
- **CAP-105 — Consultar e retomar rascunhos:** Exige acesso à ficha, não concede acesso aos salvos automaticamente.
- **CAP-106 — Editar atendimento salvo:** Capacidade adicional à regra consultora 3 d/supervisora/superadmin; gestao continua sem edição.
- **CAP-107 — Corrigir resultado e vínculo de venda:** Operar correções permitidas com histórico e validação transacional.

**Backend relacionado:** `/api/atendimento-presencial/atendimentos/rascunhos`, `/api/atendimento-presencial/atendimentos`, `/api/atendimento-presencial/atendimentos/[id]/concluir`, `/api/atendimento-presencial/atendimentos/[id]/rascunho`, `/api/atendimento-presencial/atendimentos/[id]`, `/api/atendimento-presencial/negociacoes`, `/api/atendimento-presencial/clientes`, `/api/atendimento-presencial/clientes/[id]/criancas`, `/api/atendimento-presencial/clientes/[id]/essenciais`, `/api/atendimento-presencial/clientes/[id]/historico`, `/api/atendimento-presencial/clientes/[id]`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-034 — /atendimento-presencial/clientes

**Objetivo:** Cadastro e histórico de clientes.

**Abas, seções, controles, formulários e modais:** Busca/filtros inclusive essenciais, listagem paginada, cadastro, editar cliente, histórico com anteriores/SGI/crianças.

**Acesso atual:** Módulo+janela; APIs permitem alternativa ficha para cadastro/consulta contextual quando previsto; autoria/unidades no histórico.

**Consultas, dados e integrações:** clientes, rascunhos/atendimentos/histórico, essenciais e SGI.

**Regras preservadas:** Normalização de telefone/unicidade/versionamento, dados de crianças minimizados; nenhuma exclusão de cliente confirmada na UI.

**Componentes/fontes:** `src/app/atendimento-presencial/clientes/PageClient.tsx:62`, `src/components/atendimento-presencial/EditarClienteDialog.tsx:24`, `src/components/atendimento-presencial/HistoricoClienteModal.tsx:47`. Wrapper: `src/app/atendimento-presencial/clientes/page.tsx`.

**Operações identificadas:**

- **CAP-108 — Abrir cadastro de clientes:** Acesso geral à página, sem carregar cadastro/histórico se a capacidade correspondente estiver negada.
- **CAP-109 — Pesquisar e paginar clientes:** Ler cadastro mínimo conforme escopo e filtros.
- **CAP-110 — Cadastrar cliente:** Persistir cadastro sem permissão de excluir inexistente na UI.
- **CAP-111 — Editar cliente:** Atualização otimista por versão com tratamento de duplicidade.
- **CAP-112 — Consultar histórico completo:** Ler histórico/SGI/essenciais autorizados e carregar anteriores sob demanda.

**Backend relacionado:** `/api/atendimento-presencial/clientes`, `/api/atendimento-presencial/clientes/[id]/criancas`, `/api/atendimento-presencial/clientes/[id]/essenciais`, `/api/atendimento-presencial/clientes/[id]/historico`, `/api/atendimento-presencial/clientes/[id]`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-035 — /atendimento-presencial/fluxo-lojas

**Objetivo:** Fluxo das lojas.

**Abas, seções, controles, formulários e modais:** Comparação AlterVision/Prancheta, KPIs/gráficos, unidade/dia/horário, auditoria paginada e detalhe de atendimento; atualizar agora.

**Acesso atual:** Página módulo+janela; serviço usa cache/limites/timeouts e filtro de unidade; refresh respeita visibilidade/inflight.

**Consultas, dados e integrações:** AlterVision externo, cache/resumo local, atendimentos e detalhe; leitura forçada pode atualizar cache.

**Regras preservadas:** Contagem ajustada e metodologia AlterVision/SGI/Prancheta preservadas; não igualar visitas e atendimentos.

**Componentes/fontes:** `src/app/atendimento-presencial/fluxo-lojas/PageClient.tsx:24`, `src/app/atendimento-presencial/fluxo-lojas/FlowOverview.tsx:11`, `src/app/atendimento-presencial/fluxo-lojas/FlowAudit.tsx:9`, `src/lib/altervision/service.ts:7`. Wrapper: `src/app/atendimento-presencial/fluxo-lojas/page.tsx`.

**Operações identificadas:**

- **CAP-113 — Consultar comparação e auditoria:** Filtrar/paginar e abrir atendimento quando autorizado no escopo.
- **CAP-114 — Forçar atualização externa:** Solicitar refresh de integração/cache, preservando limite e erro parcial.

**Backend relacionado:** `/api/atendimento-presencial/fluxo-lojas/atendimentos`, `/api/atendimento-presencial/fluxo-lojas/atendimentos/[id]`, `/api/atendimento-presencial/fluxo-lojas/atualizar`, `/api/atendimento-presencial/fluxo-lojas`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-036 — /promocoes-do-mes

**Objetivo:** Administração de promoções.

**Abas, seções, controles, formulários e modais:** Filtros de título/período/situação, lista/cartões paginados, visualizar em detalhe fechável, adicionar/editar/excluir, anexos PDF/imagens e carrossel/zoom.

**Acesso atual:** Código local exige promocoes_mes; leitura vigentes depende ficha. PROD tem promocoes_mes_view adicional não representado neste checkout.

**Consultas, dados e integrações:** Promoções/arquivos, URLs assinadas e fila de remoção Storage; lista e detalhe são chamadas distintas.

**Regras preservadas:** Storage privado, limites 10MB/formatos/quantidade, vigência BRT; confirmar drift do release de 02/12 antes de migrar.

**Componentes/fontes:** `src/app/promocoes-do-mes/PageClient.tsx:65`, `src/components/promocoes-mes/CarrosselArquivos.tsx:11`, `src/components/promocoes-mes/VisualizadorArquivo.tsx:16`, `src/lib/promocoes-mes/handlers.ts:23`. Wrapper: `src/app/promocoes-do-mes/page.tsx`.

**Operações identificadas:**

- **CAP-115 — Consultar promoções e arquivos:** Listar/filtrar, abrir detalhe, navegar PDF/carrossel/zoom e download autorizado.
- **CAP-116 — Criar promoção:** Cadastrar vigência e anexos válidos.
- **CAP-117 — Editar promoção e anexos:** Atualizar campos/arquivos com versão e consistência Storage.
- **CAP-118 — Excluir promoção:** Excluir registro e encaminhar remoção de objetos; aviso se limpeza parcial.

**Backend relacionado:** `/api/promocoes-mes/reconciliar`, `/api/promocoes-mes`, `/api/promocoes-mes/vigentes`, `/api/promocoes-mes/[id]`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-037 — /superadmin

**Objetivo:** Administração de usuários, perfis e auditoria.

**Abas, seções, controles, formulários e modais:** Query tabs usuarios/perfis/auditoria; criar usuário, bloquear/desbloquear, role/perfil/unidades, perfis e janelas; auditoria de acesso com filtros.

**Acesso atual:** Usuários: módulo delegável e restrições de alvo; Perfis/Auditoria/role: superadmin-only. Perfis lista ativos e edita direitos/horários; não cria perfil.

**Consultas, dados e integrações:** usuarios_permitidos/Auth/Resend, perfis/concessões/janelas/unidades e auditoria_acessos; chamadas por aba já condicionadas.

**Regras preservadas:** Protegidos, autoalteração, superadmin-alvo, perfil atribuível e unidades válidas preservados. Não habilitar cadastro de perfil inexistente por esta proposta.

**Componentes/fontes:** `src/app/superadmin/page.tsx:11`, `src/app/superadmin/PageClient.tsx:61`, `src/app/superadmin/_components/PerfilEditor.tsx:48`, `src/lib/superadmin/usuarios.ts:8`. Wrapper: `src/app/superadmin/page.tsx`.

**Operações identificadas:**

- **CAP-119 — Consultar usuários e seus vínculos:** Listar usuários admitidos pela delegação atual.
- **CAP-120 — Adicionar usuário e convite:** Cadastrar permitido e iniciar convite conforme guard de alvo e perfil.
- **CAP-121 — Bloquear ou desbloquear usuário:** Alterar ativo sem autoalteração/alvo protegido por operador limitado.
- **CAP-122 — Atribuir ou remover perfil:** Respeitar perfis atribuíveis e alvo; não editar definição do perfil.
- **CAP-123 — Definir unidades de usuário:** Salvar vínculos operacionais válidos.
- **CAP-124 — Alterar role administrativa:** Continua superadmin-only; não oferecer delegação funcional sem aprovação específica.
- **CAP-125 — Ler e editar permissões de perfil:** Superadmin-only; futura implementação ganha transação, versão e auditoria, não delegação.
- **CAP-126 — Editar janela do perfil:** Superadmin-only, três faixas existentes; janela individual segue inativa semanticamente.
- **CAP-127 — Consultar auditoria de acessos:** Superadmin-only, filtro e limite 100 atuais; auditoria de permissões é outra tabela.

**Backend relacionado:** `/api/superadmin/adicionar-usuario`, `/api/superadmin/diagnostico/access-window`, `/api/superadmin/diagnostico/module-access`, `/api/superadmin/modulos`, `/api/superadmin/perfis`, `/api/superadmin/perfis/[id]/janelas`, `/api/superadmin/perfis/[id]/permissoes`, `/api/superadmin/reenviar-convite`, `/api/superadmin/unidades`, `/api/superadmin/usuarios/perfis-disponiveis`, `/api/superadmin/usuarios`, `/api/superadmin/usuarios/[id]/perfil`, `/api/superadmin/usuarios/[id]/role`, `/api/superadmin/usuarios/[id]/status`, `/api/superadmin/usuarios/[id]/unidades`

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-038 — /design-system

**Objetivo:** Laboratório Design System.

**Abas, seções, controles, formulários e modais:** Comparações e demonstrações de foundations/componentes/padrões/interações, sem operação comercial.

**Acesso atual:** require Auth enticatedUser ativo e role superadmin; rota dinâmica.

**Consultas, dados e integrações:** Estado local, fixtures de laboratório e tokens; sem edição comercial.

**Regras preservadas:** Manter superadmin e decisões DS; não criar permissão por demonstração.

**Componentes/fontes:** `src/app/design-system/page.tsx:5`, `src/app/design-system/DesignSystemLabClient.tsx:33`. Wrapper: `src/app/design-system/page.tsx`.

**Operações identificadas:**

- **CAP-128 — Consultar e experimentar componentes:** Preservar laboratório administrativo e dados demonstrativos.

**Backend relacionado:** Sem API operacional própria.

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-039 — /preview-pv-batido

**Objetivo:** Prévia de comemoração PV.

**Abas, seções, controles, formulários e modais:** Selecionar 5/6/7 peças, iniciar som/comemoração, continuar/fechamento automático.

**Acesso atual:** Cliente demonstrativo sem gate de página; não corresponde a operação de venda nem persiste atendimento.

**Consultas, dados e integrações:** Estado local e áudio/imagens; sem consulta de negócio.

**Regras preservadas:** Não confundir demo com venda validada; decidir exposição em release separadamente.

**Componentes/fontes:** `src/app/preview-pv-batido/page.tsx:8`, `src/components/atendimento-presencial/ComemoracaoPv.tsx:10`. Wrapper: `src/app/preview-pv-batido/page.tsx`.

**Operações identificadas:**

- **CAP-129 — Demonstrar comemoração e som:** Executar demonstração local sem gravar atendimento.

**Backend relacionado:** Sem API operacional própria.

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## TEL-040 — /atendimento-presencial/prancheta/teste-produtos-essenciais

**Objetivo:** Teste de produtos essenciais.

**Abas, seções, controles, formulários e modais:** Cenários sintéticos, ficha demonstrativa e simulador de respostas; interações de teste.

**Acesso atual:** Wrapper consulta role superadmin; comportamento usa simulador local.

**Consultas, dados e integrações:** Fixtures/simulador de essenciais; não dados comerciais.

**Regras preservadas:** Não usar demonstração para provar integração/SQL real.

**Componentes/fontes:** `src/app/atendimento-presencial/prancheta/teste-produtos-essenciais/page.tsx:5`, `src/app/atendimento-presencial/prancheta/teste-produtos-essenciais/PageClient.tsx:15`. Wrapper: `src/app/atendimento-presencial/prancheta/teste-produtos-essenciais/page.tsx`.

**Operações identificadas:**

- **CAP-130 — Experimentar cenários essenciais:** Simular estado local com exemplos controlados.

**Backend relacionado:** Sem API operacional própria.

**Cobertura:** Estática funcional; sem homologação em navegador. A rastreabilidade de filhos está no JSON; engines externos e fluxos reais de escrita não foram executados.

## Precisão de contrato — Pedidos

O avanço após RASCUNHO tem restrição intencional de UX (gestao/pos_venda/superadmin), não lista equivalente imposta pelo backend. Ver FLUXOS-CRITICOS e D-013; a carga de capacidades depende dessa decisão.
