# Superfície de APIs — extração AST

Gerado do estado local em 08/12/2026. Cada linha é um arquivo, não uma conclusão de segurança. Guards podem estar em helpers delegados. Ausência textual não prova acesso público. Métodos e dependências devem ser lidos com os levantamentos por módulo.

| Rota | Métodos | Guards locais | Tabelas/RPCs locais | Fonte |
|---|---|---|---|---|
| /api/agendamentos/pesquisar | POST | requireAuthenticatedUser({
            requireAllowedUser: true,
            requireActive: true,
        }) @8 |  | `src/app/api/agendamentos/pesquisar/route.ts` |
| /api/atendimento-presencial/atendimentos/[id]/concluir | POST | requireAtendimentoPresencialFichaAccess() @25 | loaded.supabase
      .from('atendimento_presencial_atendimentos') @149; loaded.supabase.from('atendimento_presencial_negociacao_retornos') @192; loaded.supabase.rpc(row.natureza === 'digital' ? 'atendimento_presencial_digital_concluir' : vinculo.data ? 'atendimento_presencial_negociacao_concluir_retorno' : 'atendimento_presencial_concluir', {
      p_atendimento_id: id,
      p_expected_version: expectedVersion,
      p_usuario_id: loaded.contexto.usuarioId,
      p_numero_lancamento: validacaoConclusao.numeroLancamento,
      p_consultora_nome: consultoraNome // null,
      p_confirmacao_telefone: confirmacao ?? null,
      ...(row.natureza !== 'digital' && vinculo.data ? { p_independente: payload.) @194; loaded.supabase
      .from('atendimento_presencial_atendimentos') @213 | `src/app/api/atendimento-presencial/atendimentos/[id]/concluir/route.ts` |
| /api/atendimento-presencial/atendimentos/[id]/rascunho | GET, PATCH | requireAtendimentoPresencialFichaAccess() @44 | loaded.supabase
    .from('atendimento_presencial_atendimentos') @68; loaded.supabase
          .from('atendimento_presencial_clientes') @168; loaded.supabase
      .from('atendimento_presencial_atendimentos') @199; loaded.supabase
        .from('atendimento_presencial_atendimentos') @214 | `src/app/api/atendimento-presencial/atendimentos/[id]/rascunho/route.ts` |
| /api/atendimento-presencial/atendimentos/[id] | GET, PATCH | requireAtendimentoPresencialHistoricoAccess() @116; requireModuleAccess('atendimento_presencial_registros') @116 | loaded.supabase
      .from('atendimento_presencial_atendimentos') @152; loaded.supabase
          .from('atendimento_presencial_clientes') @177; loaded.supabase.from('atendimento_presencial_criancas') @183; loaded.supabase.from('atendimento_presencial_departamentos') @184; loaded.supabase.from('atendimento_presencial_produtos_interesse') @185; loaded.supabase.from('atendimento_presencial_motivos') @186; loaded.supabase.from('atendimento_presencial_historico') @187; loaded.supabase.rpc('atendimento_presencial_historico_essenciais', { p_cliente: row.cliente_id, p_executor: loaded.contexto.usuarioId, p_atendimento: id, p_pagina: 0 }) @215; loaded.supabase
        .from('atendimento_presencial_essenciais_revisoes') @223; loaded.supabase
      .from('atendimento_presencial_atendimentos') @328; loaded.supabase.from('atendimento_presencial_criancas') @384; loaded.supabase.from('atendimento_presencial_essenciais_snapshots') @385; loaded.supabase.rpc(digital ? 'atendimento_presencial_digital_editar' : usarRpcComEssenciais ? 'atendimento_presencial_editar_concluido_com_essenciais' : 'atendimento_presencial_editar_concluido', {
      p_atendimento_id: id,
      p_expected_version: expectedVersion,
      p_usuario_id: loaded.contexto.usuarioId,
      p_dados: dadosEdicao,
      p_numero_lancamento: validacaoConclusao.numeroLancamento,
      p_consultora_nome: consultoraNome // null,
      ...(digital ? { p_essenciais: alteracoesEssenciais, p_metadados: payload.metadadosDigitais ?? {}, p) @410 | `src/app/api/atendimento-presencial/atendimentos/[id]/route.ts` |
| /api/atendimento-presencial/atendimentos/rascunhos | GET, POST | requireAtendimentoPresencialFichaAccess() @95; requireAtendimentoPresencialFichaAccess() @153 | Array.from(new Set(rascunhos.map((rascunho) => rascunho.clienteId).filter(Boolean))) @68; supabase.from('atendimento_presencial_clientes') @70; supabase
      .from('atendimento_presencial_atendimentos') @105; Array.from(new Set(enriquecidos.map(item => item.consultoraNome).filter((nome): nome is string => Boolean(nome)))) @124; supabase
        .from('atendimento_presencial_clientes') @197; supabase
      .from('atendimento_presencial_atendimentos') @206; supabase
      .from('atendimento_presencial_atendimentos') @236; supabase
          .from('atendimento_presencial_atendimentos') @255 | `src/app/api/atendimento-presencial/atendimentos/rascunhos/route.ts` |
| /api/atendimento-presencial/atendimentos | GET | requireModuleAccess('atendimento_presencial_registros') @108 | supabase
      .from('atendimento_presencial_atendimentos') @52; Array.from(nomes) @77; supabase
    .from('atendimento_presencial_clientes') @90; loaded.supabase
      .from('atendimento_presencial_atendimentos') @180; loaded.supabase.from('atendimento_presencial_clientes') @244; loaded.supabase.from('atendimento_presencial_departamentos') @247; loaded.supabase.from('atendimento_presencial_motivos') @248; loaded.supabase.from('atendimento_presencial_criancas') @249; loaded.supabase
          .from('atendimento_presencial_essenciais_snapshots') @266; loaded.supabase
            .from('atendimento_presencial_criancas') @279; Array.from(new Set(rows.map((row) => row.cliente_id).filter((id): id is string => Boolean(id)))) @305; Array.from(new Set(rows.map((row) => row.consultora_usuario_id))) @306; Array.from(new Set(rows.map((row) => row.unidade_id))) @307; loaded.supabase.from('atendimento_presencial_clientes') @311; loaded.supabase.from('usuarios_permitidos') @314; loaded.supabase.from('app_unidades') @317; loaded.supabase.from('atendimento_presencial_criancas') @320; loaded.supabase.from('atendimento_presencial_departamentos') @323 | `src/app/api/atendimento-presencial/atendimentos/route.ts` |
| /api/atendimento-presencial/clientes/[id]/criancas | GET, POST | requireAtendimentoPresencialFichaAccess() @10 | supabase.rpc('atendimento_presencial_confirmar_crianca', { ...args,
      p_origem: body.origemId, p_parentesco: body.parentesco, p_dados: body.dados, p_associar: body.associarId ?? null,
    }) @29; supabase.rpc('atendimento_presencial_listar_criancas', args) @35 | `src/app/api/atendimento-presencial/clientes/[id]/criancas/route.ts` |
| /api/atendimento-presencial/clientes/[id]/essenciais | GET | requireAtendimentoPresencialFichaAccess() @11; requireAtendimentoPresencialHistoricoAccess() @11 | createServiceClient().rpc(rascunho ? 'atendimento_presencial_ler_essenciais' : 'atendimento_presencial_historico_essenciais', {
      p_cliente: id, p_executor: auth.allowedUser.id, ...(rascunho ? { p_rascunho: rascunho } : { p_pagina: pagina }),
    }) @18 | `src/app/api/atendimento-presencial/clientes/[id]/essenciais/route.ts` |
| /api/atendimento-presencial/clientes/[id]/historico | GET | requireAtendimentoPresencialHistoricoAccess() @41 | supabase
      .from('atendimento_presencial_clientes') @51; supabase
      .from('atendimento_presencial_atendimentos') @68; Array.from(new Set(rows.map((row) => row.unidade_id))) @92; supabase.from('atendimento_presencial_departamentos') @96; supabase.from('atendimento_presencial_produtos_interesse') @99; supabase.from('app_unidades') @102 | `src/app/api/atendimento-presencial/clientes/[id]/historico/route.ts` |
| /api/atendimento-presencial/clientes/[id] | GET, PATCH | requireAtendimentoPresencialClientesAccess() @36; requireAtendimentoPresencialClientesAccess() @88 | supabase
      .from('atendimento_presencial_clientes') @48; supabase
        .from('atendimento_presencial_clientes') @119; supabase
      .from('atendimento_presencial_clientes') @146; supabase
        .from('atendimento_presencial_clientes') @173 | `src/app/api/atendimento-presencial/clientes/[id]/route.ts` |
| /api/atendimento-presencial/clientes | GET, POST | requireAtendimentoPresencialClientesAccess() @149; requireAtendimentoPresencialClientesAccess() @337 | supabase
        .from('atendimento_presencial_clientes_criancas') @75; supabase
        .from('atendimento_presencial_criancas_cadastro') @83; supabase
        .from('atendimento_presencial_essenciais_estado') @90; supabase
    .from('atendimento_presencial_clientes') @116; Array.from(nomes) @130; supabase
    .from('app_unidades') @138; createServiceClient()
        .from('atendimento_presencial_clientes') @156; Array.from(essenciaisPorCliente.keys()) @237; supabase
        .from('atendimento_presencial_clientes') @239; Array.from(new Set(rows.map((row) => row.origem_unidade_id).filter((id): id is string => Boolean(id)))) @301; supabase
        .from('atendimento_presencial_clientes') @362; supabase
      .from('atendimento_presencial_clientes') @400; supabase
          .from('atendimento_presencial_clientes') @408 | `src/app/api/atendimento-presencial/clientes/route.ts` |
| /api/atendimento-presencial/consultoras-recentes | GET | requireAtendimentoPresencialFichaAccess() @10 | supabase.from('atendimento_presencial_atendimentos') @25 | `src/app/api/atendimento-presencial/consultoras-recentes/route.ts` |
| /api/atendimento-presencial/fluxo-lojas/atendimentos/[id] | GET |  |  | `src/app/api/atendimento-presencial/fluxo-lojas/atendimentos/[id]/route.ts` |
| /api/atendimento-presencial/fluxo-lojas/atendimentos | GET |  |  | `src/app/api/atendimento-presencial/fluxo-lojas/atendimentos/route.ts` |
| /api/atendimento-presencial/fluxo-lojas/atualizar | POST |  |  | `src/app/api/atendimento-presencial/fluxo-lojas/atualizar/route.ts` |
| /api/atendimento-presencial/fluxo-lojas | GET |  |  | `src/app/api/atendimento-presencial/fluxo-lojas/route.ts` |
| /api/atendimento-presencial/negociacoes | GET, POST | requireAtendimentoPresencialHistoricoAccess() @16; requireAtendimentoPresencialFichaAccess() @62; requireModuleAccess(chave) @68; requireAtendimentoPresencialFichaAccess() @110 | supabase.rpc('atendimento_presencial_negociacoes_resumos', { p_executor: auth.allowedUser.id, p_origens: origens }) @27; supabase.rpc('atendimento_presencial_negociacoes_resumos', { p_executor: auth.allowedUser.id, p_origens: [id] }) @45; supabase.rpc(candidatos ? 'atendimento_presencial_negociacoes_candidatos' : 'atendimento_presencial_negociacoes_buscar', {
    p_executor: auth.allowedUser.id, p_pagina: pagina, p_filtros: Object.fromEntries(params), ...(candidatos ? { p_origem: params.get('origemId') } : {}),
  }) @51; supabase.from('atendimento_presencial_atendimentos') @93; supabase.from('atendimento_presencial_negociacoes') @94; supabase.from('atendimento_presencial_vendas_digitais') @96; supabase.from('atendimento_presencial_negociacao_eventos') @99; supabase.from('atendimento_presencial_atendimentos') @114; supabase.from('atendimento_presencial_criancas') @115; supabase.from('atendimento_presencial_departamentos') @116; supabase.from('atendimento_presencial_produtos_interesse') @117; supabase.rpc(rpc, args) @161; supabase.rpc('atendimento_presencial_negociacoes_resumos', { p_executor: auth.allowedUser.id, p_origens: [p.origemId] }) @166 | `src/app/api/atendimento-presencial/negociacoes/route.ts` |
| /api/auditoria/registrar | POST |  | supabase
      .from('auditoria_acessos') @127 | `src/app/api/auditoria/registrar/route.ts` |
| /api/auth/agente | POST |  |  | `src/app/api/auth/agente/route.ts` |
| /api/auth/convite/[token]/confirm | POST |  | supabaseAdmin
        .from('usuarios_permitidos') @34; supabaseAdmin
        .from('usuarios_permitidos') @46; supabaseAdmin
        .from('usuarios_permitidos') @79; supabaseAdmin
        .from('usuarios_permitidos') @107 | `src/app/api/auth/convite/[token]/confirm/route.ts` |
| /api/auth/convite/[token] | GET |  |  | `src/app/api/auth/convite/[token]/route.ts` |
| /api/auth/logout | POST |  |  | `src/app/api/auth/logout/route.ts` |
| /api/auth/recuperar-senha | POST |  | supabase
      .from('usuarios_permitidos') @29 | `src/app/api/auth/recuperar-senha/route.ts` |
| /api/autocomplete/departments | GET |  |  | `src/app/api/autocomplete/departments/route.ts` |
| /api/autocomplete/users | GET |  |  | `src/app/api/autocomplete/users/route.ts` |
| /api/chamados-finalizados/agendamentos | GET | requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
    }) @20 |  | `src/app/api/chamados-finalizados/agendamentos/route.ts` |
| /api/chamados-finalizados/pesquisar | POST | requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
    }) @10 | Array.from(nomeParaIds.entries()) @58 | `src/app/api/chamados-finalizados/pesquisar/route.ts` |
| /api/configuracoes/procurar-datas/[chave] | PATCH | requireModuleAccess('configuracoes_procurar_datas') @34 | db
      .from('procurar_datas_config') @67 | `src/app/api/configuracoes/procurar-datas/[chave]/route.ts` |
| /api/configuracoes/procurar-datas/auditoria | GET | requireModuleAccess('configuracoes_procurar_datas') @32 | db
      .from('procurar_datas_config_auditoria') @46 | `src/app/api/configuracoes/procurar-datas/auditoria/route.ts` |
| /api/configuracoes/procurar-datas/config-normalizada | GET | requireModuleAccess('configuracoes_procurar_datas') @24 |  | `src/app/api/configuracoes/procurar-datas/config-normalizada/route.ts` |
| /api/configuracoes/procurar-datas/importar | POST | requireModuleAccess('configuracoes_procurar_datas') @24 |  | `src/app/api/configuracoes/procurar-datas/importar/route.ts` |
| /api/configuracoes/procurar-datas | GET | requireModuleAccess('configuracoes_procurar_datas') @56 |  | `src/app/api/configuracoes/procurar-datas/route.ts` |
| /api/configuracoes/procurar-datas/snapshot | GET | requireModuleAccess('configuracoes_procurar_datas') @18 |  | `src/app/api/configuracoes/procurar-datas/snapshot/route.ts` |
| /api/cron/atendimento-presencial-limpar-rascunhos | GET |  | supabase
      .from('atendimento_presencial_atendimentos') @26 | `src/app/api/cron/atendimento-presencial-limpar-rascunhos/route.ts` |
| /api/cron/auto-logout | GET |  | supabaseAdmin
      .from('usuarios_permitidos') @44; supabaseAdmin
          .from('sessoes_logout_automatico') @124; supabaseAdmin
          .from('auditoria_acessos') @142 | `src/app/api/cron/auto-logout/route.ts` |
| /api/cron/digisac-finalizacoes-automaticas | GET |  | supabase
    .from('digisac_finalizacoes_execucoes') @77; supabase
      .from('digisac_finalizacoes_execucoes') @106; supabase
          .from('digisac_finalizacoes_execucoes') @128; supabase
          .from('digisac_fechamentos_automaticos') @200; supabase
              .from('digisac_fechamentos_automaticos') @234; supabase
        .from('digisac_finalizacoes_execucoes') @270 | `src/app/api/cron/digisac-finalizacoes-automaticas/route.ts` |
| /api/cron/hub-vendas-preparar-fila | GET |  |  | `src/app/api/cron/hub-vendas-preparar-fila/route.ts` |
| /api/cron/hub-vendas-processar-fila | GET |  |  | `src/app/api/cron/hub-vendas-processar-fila/route.ts` |
| /api/cron/hub-vendas-recuperar-filas | GET |  |  | `src/app/api/cron/hub-vendas-recuperar-filas/route.ts` |
| /api/cron/hub-vendas-resumo-diario | GET |  |  | `src/app/api/cron/hub-vendas-resumo-diario/route.ts` |
| /api/cron/hub-vendas-status | GET |  |  | `src/app/api/cron/hub-vendas-status/route.ts` |
| /api/cron/posvenda-inatividade | GET |  |  | `src/app/api/cron/posvenda-inatividade/route.ts` |
| /api/dashboard/estatisticas | POST | requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
    }) @9 |  | `src/app/api/dashboard/estatisticas/route.ts` |
| /api/dashboard/estatisticas/servicos | GET | requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
    }) @9 |  | `src/app/api/dashboard/estatisticas/servicos/route.ts` |
| /api/dashboard/pesquisar | POST | requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
    }) @9 |  | `src/app/api/dashboard/pesquisar/route.ts` |
| /api/dashboard/vacuo-ativo | POST | requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
    }) @9 |  | `src/app/api/dashboard/vacuo-ativo/route.ts` |
| /api/departments | GET | requireAuthenticatedUser({
            requireAllowedUser: true,
            requireActive: true,
        }) @12 |  | `src/app/api/departments/route.ts` |
| /api/digisac/finalizacoes-automaticas/[id]/fechar | POST | requireModuleAccess('digisac_finalizacoes_automaticas') @17 | supabase
      .from('digisac_fechamentos_automaticos') @28 | `src/app/api/digisac/finalizacoes-automaticas/[id]/fechar/route.ts` |
| /api/digisac/finalizacoes-automaticas/[id]/verificar-status | POST | requireModuleAccess('digisac_finalizacoes_automaticas') @16 | supabase
      .from('digisac_fechamentos_automaticos') @26; supabase
        .from('digisac_fechamentos_automaticos') @93 | `src/app/api/digisac/finalizacoes-automaticas/[id]/verificar-status/route.ts` |
| /api/digisac/finalizacoes-automaticas/conexoes | POST, GET | requireModuleAccess('digisac_finalizacoes_automaticas') @19; requireModuleAccess('digisac_finalizacoes_automaticas') @120 | supabase
        .from('digisac_conexoes_automacao') @45; supabase
          .from('digisac_conexoes_automacao') @52; supabase
          .from('digisac_conexoes_automacao') @65; supabase
          .from('digisac_conexoes_automacao') @71; supabase
        .from('digisac_conexoes_automacao') @88 | `src/app/api/digisac/finalizacoes-automaticas/conexoes/route.ts` |
| /api/digisac/finalizacoes-automaticas/diagnostico | GET | requireModuleAccess('digisac_finalizacoes_automaticas') @393 | Array.from({ length: Math.min(concorrencia, Math.max(1, itens.length)) }, async () => {
      while (true) {
        const idx = i++;
        if (idx >= itens.length) break;
        res[idx] = await fn(itens[idx]);
      }
    }) @178 | `src/app/api/digisac/finalizacoes-automaticas/diagnostico/route.ts` |
| /api/digisac/finalizacoes-automaticas/execucoes | GET | requireModuleAccess('digisac_finalizacoes_automaticas') @15 | supabase
      .from('digisac_finalizacoes_execucoes') @21 | `src/app/api/digisac/finalizacoes-automaticas/execucoes/route.ts` |
| /api/digisac/finalizacoes-automaticas/executar | POST | requireModuleAccess('digisac_finalizacoes_automaticas') @45 | supabase
    .from('digisac_finalizacoes_execucoes') @60; supabase
      .from('digisac_finalizacoes_execucoes') @88; supabase
          .from('digisac_finalizacoes_execucoes') @110; supabase
          .from('digisac_fechamentos_automaticos') @182; supabase
              .from('digisac_fechamentos_automaticos') @216; supabase
        .from('digisac_finalizacoes_execucoes') @250 | `src/app/api/digisac/finalizacoes-automaticas/executar/route.ts` |
| /api/digisac/finalizacoes-automaticas/fechar-selecionados | POST | requireModuleAccess('digisac_finalizacoes_automaticas') @38 | supabase
      .from('digisac_fechamentos_automaticos') @64 | `src/app/api/digisac/finalizacoes-automaticas/fechar-selecionados/route.ts` |
| /api/digisac/finalizacoes-automaticas/registrar-pendentes | POST | requireModuleAccess('digisac_finalizacoes_automaticas') @177 | supabase
    .from('digisac_fechamentos_automaticos') @99; supabase
      .from('digisac_fechamentos_automaticos') @146 | `src/app/api/digisac/finalizacoes-automaticas/registrar-pendentes/route.ts` |
| /api/digisac/finalizacoes-automaticas/resumo | GET | requireModuleAccess('digisac_finalizacoes_automaticas') @9 | supabase
      .from('digisac_fechamentos_automaticos') @15 | `src/app/api/digisac/finalizacoes-automaticas/resumo/route.ts` |
| /api/digisac/finalizacoes-automaticas | GET | requireModuleAccess('digisac_finalizacoes_automaticas') @11 | supabase
      .from('digisac_fechamentos_automaticos') @48; supabase
        .from('digisac_fechamentos_automaticos') @93 | `src/app/api/digisac/finalizacoes-automaticas/route.ts` |
| /api/digisac/schedule | GET | requireModuleAccess('horarios_agendamentos') @45 |  | `src/app/api/digisac/schedule/route.ts` |
| /api/digisac/webhook/posvenda | POST |  |  | `src/app/api/digisac/webhook/posvenda/route.ts` |
| /api/digisac/webhook | POST |  |  | `src/app/api/digisac/webhook/route.ts` |
| /api/google/apps-script/executar | POST |  |  | `src/app/api/google/apps-script/executar/route.ts` |
| /api/google/calendar/reagendar-cliente | POST |  |  | `src/app/api/google/calendar/reagendar-cliente/route.ts` |
| /api/hub-vendas/alertas | GET | requireHubVendasViewAccess() @13 |  | `src/app/api/hub-vendas/alertas/route.ts` |
| /api/hub-vendas/alertas/teste | POST | requireHubVendasManageAccess() @17 |  | `src/app/api/hub-vendas/alertas/teste/route.ts` |
| /api/hub-vendas/filas/[id]/acao | POST | requireHubVendasManageAccess() @28 |  | `src/app/api/hub-vendas/filas/[id]/acao/route.ts` |
| /api/hub-vendas/filas/[id] | GET | requireHubVendasViewAccess() @16 |  | `src/app/api/hub-vendas/filas/[id]/route.ts` |
| /api/hub-vendas/filas | GET | requireHubVendasViewAccess() @17 |  | `src/app/api/hub-vendas/filas/route.ts` |
| /api/hub-vendas/limite | PATCH, GET | requireHubVendasManageAccess() @13; requireHubVendasViewAccess() @49 |  | `src/app/api/hub-vendas/limite/route.ts` |
| /api/hub-vendas/pausar | POST | requireHubVendasManageAccess() @13 |  | `src/app/api/hub-vendas/pausar/route.ts` |
| /api/hub-vendas/reativar | POST | requireHubVendasManageAccess() @13 |  | `src/app/api/hub-vendas/reativar/route.ts` |
| /api/hub-vendas/resumo | GET | requireHubVendasViewAccess() @13 |  | `src/app/api/hub-vendas/resumo/route.ts` |
| /api/hub-vendas/status | GET | requireHubVendasViewAccess() @14 |  | `src/app/api/hub-vendas/status/route.ts` |
| /api/interno/pedidos-personalizados/produto-sgi/checkpoint | POST |  |  | `src/app/api/interno/pedidos-personalizados/produto-sgi/checkpoint/route.ts` |
| /api/interno/pedidos-personalizados/produto-sgi/proximo | POST |  |  | `src/app/api/interno/pedidos-personalizados/produto-sgi/proximo/route.ts` |
| /api/matic/importar-nfe | POST |  |  | `src/app/api/matic/importar-nfe/route.ts` |
| /api/matic/importar-via-appscript | POST |  | supabase
        .from('nfe') @94; supabase
        .from('nfe') @103; supabase
          .from('matic_sku') @136; supabase
          .from('nfe_itens') @150; supabase
            .from('nfe_assistencias') @177 | `src/app/api/matic/importar-via-appscript/route.ts` |
| /api/matic/sku/[codigo] | PATCH |  | supabase
      .from('matic_sku') @100; supabase
    .from('matic_sku') @126 | `src/app/api/matic/sku/[codigo]/route.ts` |
| /api/matic/sku | GET, POST |  | supabase
    .from('matic_sku') @20; supabase
    .from('matic_sku') @89; supabase
    .from('matic_sku') @127 | `src/app/api/matic/sku/route.ts` |
| /api/me/permissoes | GET | requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
    }) @75 | supabaseAdmin
      .from('app_modulos') @87; supabaseAdmin
        .from('app_usuarios_perfis') @142; supabaseAdmin
        .from('app_permissoes_usuario') @148; supabaseAdmin
        .from('app_janelas_acesso_usuario') @153; supabaseAdmin
          .from('app_permissoes_perfil') @212; supabaseAdmin
          .from('app_janelas_acesso_perfil') @217 | `src/app/api/me/permissoes/route.ts` |
| /api/nfe/importar | POST |  | Buffer.from(base64, "base64") @133; supabase.from('nfe_email_anexos') @227; supabase.rpc('importar_anexo_email_recebimento', { p_origem_sha256: origem, p_nota: nota, p_sha256: sha256Xml(bytes) }) @238 | `src/app/api/nfe/importar/route.ts` |
| /api/pedidos-personalizados/anexos/[anexoId] | GET, PUT, DELETE |  |  | `src/app/api/pedidos-personalizados/anexos/[anexoId]/route.ts` |
| /api/pedidos-personalizados/catalogo/lebebe-exclusive | GET |  |  | `src/app/api/pedidos-personalizados/catalogo/lebebe-exclusive/route.ts` |
| /api/pedidos-personalizados/decorisi/opcoes | GET |  |  | `src/app/api/pedidos-personalizados/decorisi/opcoes/route.ts` |
| /api/pedidos-personalizados/decorisi/pedidos/[id]/fechar | POST |  |  | `src/app/api/pedidos-personalizados/decorisi/pedidos/[id]/fechar/route.ts` |
| /api/pedidos-personalizados/decorisi/pedidos/[id]/itens/[itemId]/anexos/[anexoId] | GET, PUT, DELETE |  |  | `src/app/api/pedidos-personalizados/decorisi/pedidos/[id]/itens/[itemId]/anexos/[anexoId]/route.ts` |
| /api/pedidos-personalizados/decorisi/pedidos/[id]/itens/[itemId]/anexos | POST |  |  | `src/app/api/pedidos-personalizados/decorisi/pedidos/[id]/itens/[itemId]/anexos/route.ts` |
| /api/pedidos-personalizados/decorisi/pedidos/[id] | GET, PATCH |  |  | `src/app/api/pedidos-personalizados/decorisi/pedidos/[id]/route.ts` |
| /api/pedidos-personalizados/decorisi/pedidos | POST |  |  | `src/app/api/pedidos-personalizados/decorisi/pedidos/route.ts` |
| /api/pedidos-personalizados/decorisi/referencias | GET |  |  | `src/app/api/pedidos-personalizados/decorisi/referencias/route.ts` |
| /api/pedidos-personalizados/gestao/anexos/[anexoId] | PUT, DELETE |  |  | `src/app/api/pedidos-personalizados/gestao/anexos/[anexoId]/route.ts` |
| /api/pedidos-personalizados/gestao/pedidos/[id]/tapetes/[tapeteId]/anexos | POST |  |  | `src/app/api/pedidos-personalizados/gestao/pedidos/[id]/tapetes/[tapeteId]/anexos/route.ts` |
| /api/pedidos-personalizados/opcoes | GET |  |  | `src/app/api/pedidos-personalizados/opcoes/route.ts` |
| /api/pedidos-personalizados/pedidos/[id]/administrativo | PATCH |  |  | `src/app/api/pedidos-personalizados/pedidos/[id]/administrativo/route.ts` |
| /api/pedidos-personalizados/pedidos/[id]/comercial | PATCH |  |  | `src/app/api/pedidos-personalizados/pedidos/[id]/comercial/route.ts` |
| /api/pedidos-personalizados/pedidos/[id]/cotacao | GET |  |  | `src/app/api/pedidos-personalizados/pedidos/[id]/cotacao/route.ts` |
| /api/pedidos-personalizados/pedidos/[id]/observacoes | POST |  |  | `src/app/api/pedidos-personalizados/pedidos/[id]/observacoes/route.ts` |
| /api/pedidos-personalizados/pedidos/[id]/produto-sgi | POST |  |  | `src/app/api/pedidos-personalizados/pedidos/[id]/produto-sgi/route.ts` |
| /api/pedidos-personalizados/pedidos/[id]/produtos | PATCH |  |  | `src/app/api/pedidos-personalizados/pedidos/[id]/produtos/route.ts` |
| /api/pedidos-personalizados/pedidos/[id] | GET |  |  | `src/app/api/pedidos-personalizados/pedidos/[id]/route.ts` |
| /api/pedidos-personalizados/pedidos/[id]/status | POST |  |  | `src/app/api/pedidos-personalizados/pedidos/[id]/status/route.ts` |
| /api/pedidos-personalizados/pedidos/[id]/tapetes/[tapeteId]/anexos | POST |  |  | `src/app/api/pedidos-personalizados/pedidos/[id]/tapetes/[tapeteId]/anexos/route.ts` |
| /api/pedidos-personalizados/pedidos/contagem-status | GET |  |  | `src/app/api/pedidos-personalizados/pedidos/contagem-status/route.ts` |
| /api/pedidos-personalizados/pedidos | GET, POST |  |  | `src/app/api/pedidos-personalizados/pedidos/route.ts` |
| /api/pedidos-personalizados/storage/limpar-pendencias | POST |  |  | `src/app/api/pedidos-personalizados/storage/limpar-pendencias/route.ts` |
| /api/pos-venda/atendimento-automatico/[id]/bloquear-24h | POST | requireModuleAccess('pos_venda_atendimento_automatico') @9 | supabase
      .from('atendimento_automatico_sessoes') @18; supabase.from('atendimento_automatico_bloqueios') @28; supabase
      .from('atendimento_automatico_sessoes') @38; supabase.from('atendimento_automatico_eventos') @53 | `src/app/api/pos-venda/atendimento-automatico/[id]/bloquear-24h/route.ts` |
| /api/pos-venda/atendimento-automatico/[id]/bloquear-cliente | POST | requireModuleAccess('pos_venda_atendimento_automatico') @9 | supabase
      .from('atendimento_automatico_sessoes') @17; supabase.from('atendimento_automatico_bloqueios') @27; supabase
      .from('atendimento_automatico_sessoes') @36; supabase.from('atendimento_automatico_eventos') @51 | `src/app/api/pos-venda/atendimento-automatico/[id]/bloquear-cliente/route.ts` |
| /api/pos-venda/atendimento-automatico/[id]/desbloquear-cliente | POST | requireModuleAccess('pos_venda_atendimento_automatico') @9 | supabase
      .from('atendimento_automatico_sessoes') @17; supabase
        .from('atendimento_automatico_bloqueios') @28; supabase
      .from('atendimento_automatico_sessoes') @40; supabase.from('atendimento_automatico_eventos') @56 | `src/app/api/pos-venda/atendimento-automatico/[id]/desbloquear-cliente/route.ts` |
| /api/pos-venda/atendimento-automatico/[id]/parar | POST | requireModuleAccess('pos_venda_atendimento_automatico') @9 | supabase
      .from('atendimento_automatico_sessoes') @17; supabase
      .from('atendimento_automatico_sessoes') @31; supabase.from('atendimento_automatico_eventos') @45 | `src/app/api/pos-venda/atendimento-automatico/[id]/parar/route.ts` |
| /api/pos-venda/atendimento-automatico/listar | GET | requireModuleAccess('pos_venda_atendimento_automatico') @15 | supabase
      .from('atendimento_automatico_sessoes') @25 | `src/app/api/pos-venda/atendimento-automatico/listar/route.ts` |
| /api/procurar-datas/auditoria-legado | POST |  | supabase.from(prepared.table) @200 | `src/app/api/procurar-datas/auditoria-legado/route.ts` |
| /api/procurar-datas/auditoria | GET | requireModuleAccess('procurar_datas_auditoria') @165 | supabase
    .from('procurar_datas_pre_agendamentos_auditoria') @119; supabase
        .from('procurar_datas_pesquisas_auditoria') @143; Array.from(new Set([...idsComVinculoDireto, ...idsPorFallback])) @161; supabase
    .from('procurar_datas_pesquisas_auditoria') @229; supabase
      .from('procurar_datas_pre_agendamentos_auditoria') @261; supabase
      .from('procurar_datas_pesquisas_auditoria') @277; Array.from(clientTokensMap.keys()) @291; Array.from(runIdsMap.keys()) @292; supabase
          .from('procurar_datas_pre_agendamentos_auditoria') @295; supabase
    .from('procurar_datas_pesquisas_auditoria') @339; supabase
    .from('procurar_datas_pre_agendamentos_auditoria') @347 | `src/app/api/procurar-datas/auditoria/route.ts` |
| /api/procurar-datas/buscar-cep | POST |  |  | `src/app/api/procurar-datas/buscar-cep/route.ts` |
| /api/procurar-datas/calcular-tempo | POST |  |  | `src/app/api/procurar-datas/calcular-tempo/route.ts` |
| /api/procurar-datas/interno/deslocamentos/calcular/v1 | POST |  |  | `src/app/api/procurar-datas/interno/deslocamentos/calcular/v1/route.ts` |
| /api/procurar-datas/localizacao-maps | POST |  |  | `src/app/api/procurar-datas/localizacao-maps/route.ts` |
| /api/procurar-datas/opcoes | GET |  |  | `src/app/api/procurar-datas/opcoes/route.ts` |
| /api/procurar-datas/performance | POST | requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
    }) @31; requireModuleAccess('procurar_datas_performance') @37 | supabase
      .from('search_execution_audit') @59; Array.from(resumoMap.entries()) @83; supabase
      .from('search_execution_audit') @117; Array.from(evolucaoMap.entries()) @140; supabase
      .from('geocoding_audit') @157; Array.from(providerMap.entries()) @182; supabase
      .from('geo_cache') @202; supabase
      .from('search_execution_audit') @225; Array.from(cepMap.values()) @249; supabase
        .from('geocoding_audit') @277 | `src/app/api/procurar-datas/performance/route.ts` |
| /api/procurar-datas/pesquisar | POST |  |  | `src/app/api/procurar-datas/pesquisar/route.ts` |
| /api/procurar-datas/pre-agendar | POST |  |  | `src/app/api/procurar-datas/pre-agendar/route.ts` |
| /api/procurar-datas/progresso | GET |  |  | `src/app/api/procurar-datas/progresso/route.ts` |
| /api/procurar-datas/v2/auditar-run | POST | requireModuleAccess('procurar_datas_auditoria') @1080 | supabase
      .from('procurar_datas_pesquisas_auditoria') @506; supabase
    .from('procurar_datas_pesquisas_auditoria') @515; supabase
    .from('procurar_datas_pesquisas_auditoria') @525; Array.from(slotsAlvoMap.values()) @755 | `src/app/api/procurar-datas/v2/auditar-run/route.ts` |
| /api/procurar-datas/v2/comparar | GET, POST |  |  | `src/app/api/procurar-datas/v2/comparar/route.ts` |
| /api/procurar-datas/v2/diagnostico | POST |  |  | `src/app/api/procurar-datas/v2/diagnostico/route.ts` |
| /api/procurar-datas/v2/disponibilidade-diagnostico | GET |  |  | `src/app/api/procurar-datas/v2/disponibilidade-diagnostico/route.ts` |
| /api/procurar-datas/v2/pesquisar-compat-async | POST |  |  | `src/app/api/procurar-datas/v2/pesquisar-compat-async/route.ts` |
| /api/procurar-datas/v2/pesquisar-compat | POST |  |  | `src/app/api/procurar-datas/v2/pesquisar-compat/route.ts` |
| /api/procurar-datas/v2/pesquisar | POST |  |  | `src/app/api/procurar-datas/v2/pesquisar/route.ts` |
| /api/procurar-datas/v2/progresso-compat | GET |  |  | `src/app/api/procurar-datas/v2/progresso-compat/route.ts` |
| /api/procurar-datas/validar-endereco | POST |  |  | `src/app/api/procurar-datas/validar-endereco/route.ts` |
| /api/procurar-datas/valor-inicial | POST |  |  | `src/app/api/procurar-datas/valor-inicial/route.ts` |
| /api/promocoes-mes/[id] | GET, PATCH, DELETE |  |  | `src/app/api/promocoes-mes/[id]/route.ts` |
| /api/promocoes-mes/reconciliar | GET, POST |  |  | `src/app/api/promocoes-mes/reconciliar/route.ts` |
| /api/promocoes-mes | GET, POST |  |  | `src/app/api/promocoes-mes/route.ts` |
| /api/promocoes-mes/vigentes | GET |  |  | `src/app/api/promocoes-mes/vigentes/route.ts` |
| /api/recebimento/[id]/agenda | POST |  |  | `src/app/api/recebimento/[id]/agenda/route.ts` |
| /api/recebimento/[id]/cancelar | POST |  | supabase
    .from('recebimentos') @19; supabase
    .from('recebimentos') @34 | `src/app/api/recebimento/[id]/cancelar/route.ts` |
| /api/recebimento/[id]/check-inactivity | POST |  |  | `src/app/api/recebimento/[id]/check-inactivity/route.ts` |
| /api/recebimento/[id]/finalizar | POST |  | supabase
    .from('recebimentos') @38; supabase
    .from('recebimento_nfes') @53; supabase
    .from('recebimento_itens') @65; supabase
      .from('nfe_itens') @75; supabase
      .from('recebimento_item_volumes') @96; supabase
        .from('recebimento_itens') @105; supabase
    .from('recebimento_os') @133; supabase
        .from('nfe_itens') @182; supabase
        .from('matic_sku') @187; Array.from(osRegistros.values()) @200; supabase
    .from('recebimento_itens') @211; supabase
      .from('matic_sku') @232; supabase
      .from('matic_sku') @260; supabase
    .from('recebimento_itens') @268; supabase
      .from('nfe_itens') @279; supabase
    .from('recebimento_nfes') @325; supabase
    .from('recebimento_itens') @344; supabase
    .from('recebimentos') @414; supabase
      .from('recebimento_problemas_pendentes') @435 | `src/app/api/recebimento/[id]/finalizar/route.ts` |
| /api/recebimento/[id]/item/[itemId]/conferir-todos | POST |  |  | `src/app/api/recebimento/[id]/item/[itemId]/conferir-todos/route.ts` |
| /api/recebimento/[id]/item/[itemId] | PATCH |  | supabase
    .from('recebimentos') @23; supabase
      .from('recebimento_itens') @50; serviceClient
        .from('recebimento_item_volumes') @76; serviceClient
          .from('recebimento_item_volumes') @102; supabase
    .from('recebimento_itens') @128 | `src/app/api/recebimento/[id]/item/[itemId]/route.ts` |
| /api/recebimento/[id]/item/[itemId]/volume/[volumeNumero] | POST |  |  | `src/app/api/recebimento/[id]/item/[itemId]/volume/[volumeNumero]/route.ts` |
| /api/recebimento/[id]/os/[osNumero] | PATCH, POST |  | supabase
    .from('recebimentos') @27; supabase
    .from('recebimento_os') @42 | `src/app/api/recebimento/[id]/os/[osNumero]/route.ts` |
| /api/recebimento/[id]/pausas/[pausaId] | PATCH |  | supabase
    .from('recebimentos') @26 | `src/app/api/recebimento/[id]/pausas/[pausaId]/route.ts` |
| /api/recebimento/[id]/recalcular | POST |  | supabase
    .from('recebimento_itens') @19; supabase
      .from('recebimento_item_volumes') @34; supabase
      .from('recebimento_itens') @43 | `src/app/api/recebimento/[id]/recalcular/route.ts` |
| /api/recebimento/[id] | GET |  | supabase
    .from('recebimentos') @72; supabase
    .from('recebimento_nfes') @83; supabase
    .from('recebimento_itens') @100; supabase
    .from('matic_sku') @137; supabase
    .from('nfe_itens') @174; supabase
    .from('nfe_itens') @200; supabase
    .from('recebimento_os') @300 | `src/app/api/recebimento/[id]/route.ts` |
| /api/recebimento/[id]/timer | PATCH |  | supabase
    .from('recebimentos') @21 | `src/app/api/recebimento/[id]/timer/route.ts` |
| /api/recebimento/categorias/historico | GET |  | db.from('recebimento_itens') @13 | `src/app/api/recebimento/categorias/historico/route.ts` |
| /api/recebimento/categorias | GET, PUT |  | db.from('recebimento_categorias_decisoes') @13; db.from('recebimento_categorias_decisoes') @28 | `src/app/api/recebimento/categorias/route.ts` |
| /api/recebimento/consultar-chave | POST | requireModuleAccess('recebimento') @22 | supabase.from('nfe') @49 | `src/app/api/recebimento/consultar-chave/route.ts` |
| /api/recebimento/importar-xml | POST | requireModuleAccess('recebimento') @12 |  | `src/app/api/recebimento/importar-xml/route.ts` |
| /api/recebimento/notas-vinculadas | GET |  | supabase
    .from('nfe') @25 | `src/app/api/recebimento/notas-vinculadas/route.ts` |
| /api/recebimento/problemas-pendentes/resolver | POST |  | supabase
    .from('recebimento_problemas_pendentes') @21 | `src/app/api/recebimento/problemas-pendentes/resolver/route.ts` |
| /api/recebimento/problemas-pendentes | GET, POST |  | supabase
      .from('recebimento_problemas_pendentes') @34; supabase
    .from('recebimento_problemas_pendentes') @69; supabase
    .from('recebimento_problemas_pendentes') @111 | `src/app/api/recebimento/problemas-pendentes/route.ts` |
| /api/recebimento | GET, POST |  | supabase
    .from('recebimentos') @29; supabase
      .from('nfe') @215; supabase
    .from('nfe_itens') @234; supabase
    .from('nfe') @254; supabase
    .from('matic_sku') @307; supabase
    .from('recebimentos') @334; supabase
    .from('recebimento_nfes') @361; Array.from(nfesDoItem) @447; Array.from(group.refs_usadas) @462; supabase
      .from('recebimento_itens') @466; supabase
        .from('recebimento_item_volumes') @501 | `src/app/api/recebimento/route.ts` |
| /api/sgi/agendamentos-futuros | GET |  | supabase
    .from('sgi_documentos_saida') @34; supabase
    .from('sgi_documentos_saida_contatos') @54; Array.from(new Set(telefones.filter(Boolean))) @76 | `src/app/api/sgi/agendamentos-futuros/route.ts` |
| /api/sgi/classificacao-referencia/importar | POST |  | supabase
      .from('sgi_produtos_classificacao_referencia') @115 | `src/app/api/sgi/classificacao-referencia/importar/route.ts` |
| /api/sgi/classificar-pendentes | POST |  |  | `src/app/api/sgi/classificar-pendentes/route.ts` |
| /api/sgi/classificar-vendas | POST |  |  | `src/app/api/sgi/classificar-vendas/route.ts` |
| /api/sgi/digisac/chamados-ciclo | GET |  | supabase
    .from('venda_conversa_vinculos') @22; supabase
      .from('digisac_conversas_resumo') @36 | `src/app/api/sgi/digisac/chamados-ciclo/route.ts` |
| /api/sgi/digisac/mensagens | GET |  |  | `src/app/api/sgi/digisac/mensagens/route.ts` |
| /api/sgi/digisac/processar-fila | POST |  | supabase
    .from('digisac_sync_fila') @43; supabaseAdmin
    .from('digisac_sync_fila') @64; supabase
      .from('sgi_documentos_saida') @73; supabase
      .from('digisac_cliente_historico_resumo') @84; supabaseAdmin
          .from('digisac_conversas_resumo') @176; supabaseAdmin
      .from('digisac_cliente_historico_resumo') @222; supabaseAdmin
      .from('digisac_sync_fila') @264; supabaseAdmin
      .from('digisac_sync_fila') @279 | `src/app/api/sgi/digisac/processar-fila/route.ts` |
| /api/sgi/digisac/sincronizar-venda | POST |  | supabase
    .from('sgi_documentos_saida') @33; supabase
    .from('sgi_documentos_saida_contatos') @44; supabase
    .from('digisac_sync_fila') @60; supabase
    .from('digisac_cliente_historico_resumo') @82; supabase
      .from('venda_conversa_vinculos') @102; supabaseAdmin
      .from('digisac_sync_fila') @126; supabaseAdmin
    .from('digisac_sync_fila') @168 | `src/app/api/sgi/digisac/sincronizar-venda/route.ts` |
| /api/sgi/digisac/sync-status | GET |  | supabase
    .from('digisac_sync_fila') @26; supabase
            .from('sgi_documentos_saida_contatos') @74; supabase
        .from('digisac_cliente_historico_resumo') @83; supabase
      .from('venda_conversa_vinculos') @104; supabase
          .from('digisac_conversas_resumo') @117 | `src/app/api/sgi/digisac/sync-status/route.ts` |
| /api/sgi/filtros | GET |  | supabase
      .from('sgi_documentos_saida') @27; Array.from(set) @42 | `src/app/api/sgi/filtros/route.ts` |
| /api/sgi/ia/analise-status | GET |  | supabase
    .from('ia_analise_comercial_fila') @23; supabase
    .from('digisac_chamados_analise_ia') @41; supabase
      .from('digisac_conversas_resumo') @75; supabase
      .from('venda_conversa_vinculos') @89; supabase
    .from('venda_analise_comercial_ia') @126 | `src/app/api/sgi/ia/analise-status/route.ts` |
| /api/sgi/ia/iniciar-analise | POST |  | supabase
    .from('sgi_documentos_saida') @31; supabase
    .from('venda_conversa_vinculos') @42; supabase
    .from('ia_analise_comercial_fila') @61; supabaseAdmin
      .from('ia_analise_comercial_fila') @80; supabaseAdmin
    .from('ia_analise_comercial_fila') @88; supabaseAdmin
    .from('digisac_chamados_analise_ia') @120; supabaseAdmin
    .from('digisac_chamados_analise_ia') @135 | `src/app/api/sgi/ia/iniciar-analise/route.ts` |
| /api/sgi/ia/processar-proximo | POST |  | supabase
    .from('ia_analise_comercial_fila') @46; supabaseAdmin
    .from('ia_analise_comercial_fila') @65; supabase
    .from('digisac_chamados_analise_ia') @71; supabaseAdmin
    .from('digisac_chamados_analise_ia') @92; supabase
      .from('digisac_conversas_resumo') @99; supabase
      .from('venda_conversa_vinculos') @105; supabase
      .from('sgi_documentos_saida') @112; supabase
      .from('sgi_documentos_saida_produtos') @119; supabase
        .from('inteligencia_comercial_clientes') @183; supabaseAdmin
      .from('digisac_chamados_analise_ia') @222; supabaseAdmin
      .from('ia_analise_comercial_fila') @280; supabaseAdmin
      .from('digisac_chamados_analise_ia') @314; supabaseAdmin
      .from('ia_analise_comercial_fila') @329; supabase
    .from('digisac_chamados_analise_ia') @366; supabase
      .from('digisac_conversas_resumo') @402; supabase
      .from('venda_conversa_vinculos') @412; supabase
    .from('sgi_documentos_saida') @425; supabase
    .from('sgi_documentos_saida_produtos') @462; supabase
      .from('sgi_documentos_saida') @524; supabaseAdmin
      .from('venda_analise_comercial_ia') @530; supabaseAdmin
    .from('ia_analise_comercial_fila') @566; p.supabaseAdmin
      .from('inteligencia_comercial_observacoes') @828; p.supabaseAdmin
        .from('inteligencia_comercial_observacoes') @893; p.supabaseAdmin
        .from('inteligencia_comercial_observacoes') @916; p.supabaseAdmin
      .from('inteligencia_comercial_clientes') @949; p.supabaseAdmin
        .from('inteligencia_comercial_clientes') @959; p.supabaseAdmin
        .from('inteligencia_comercial_clientes') @1008 | `src/app/api/sgi/ia/processar-proximo/route.ts` |
| /api/sgi/observacoes/[id] | PUT, DELETE |  | supabase
    .from('inteligencia_comercial_observacoes') @19; supabase
    .from('inteligencia_comercial_observacoes') @38 | `src/app/api/sgi/observacoes/[id]/route.ts` |
| /api/sgi/observacoes/cliente | GET |  | supabase
    .from('sgi_documentos_saida_contatos') @19; supabase
    .from('sgi_documentos_saida_contatos') @32; supabase
    .from('inteligencia_comercial_observacoes') @45 | `src/app/api/sgi/observacoes/cliente/route.ts` |
| /api/sgi/observacoes | GET, POST |  | supabase
    .from('inteligencia_comercial_observacoes') @17; supabase
    .from('sgi_documentos_saida') @44; supabase
    .from('sgi_documentos_saida_contatos') @51; supabaseAdmin
    .from('inteligencia_comercial_observacoes') @57 | `src/app/api/sgi/observacoes/route.ts` |
| /api/sgi/vendas/[numero_lancamento] | GET |  | supabase
      .from('sgi_documentos_saida_contatos') @34; Array.from(todasVariacoes) @50; supabase
            .from('sgi_documentos_saida_contatos') @57; supabase
            .from('sgi_documentos_saida_contatos') @61; supabase
            .from('sgi_documentos_saida') @90; supabase
    .from('sgi_documentos_saida') @134; supabase
      .from('sgi_documentos_saida_contatos') @146; supabase
      .from('sgi_documentos_saida_produtos') @151; supabase
      .from('sgi_documentos_saida_pagamentos') @155; Array.from(vendasClienteMap.values()) @211 | `src/app/api/sgi/vendas/[numero_lancamento]/route.ts` |
| /api/sgi/vendas | POST |  | supabase
        .from('sgi_documentos_saida_contatos') @64; supabase
    .from('sgi_documentos_saida') @94; supabase
    .from('sgi_documentos_saida') @105; supabase
          .from('venda_conversa_vinculos') @201; supabase
          .from('digisac_sync_fila') @205; supabase
          .from('digisac_cliente_historico_resumo') @211; supabase
          .from('digisac_conversas_resumo') @230; supabase
          .from('venda_analise_comercial_ia') @326; supabase
          .from('digisac_chamados_analise_ia') @331; supabase
          .from('digisac_chamados_analise_ia') @364 | `src/app/api/sgi/vendas/route.ts` |
| /api/superadmin/adicionar-usuario | POST | requireSuperadminUsersAccess() @88 | supabaseAdmin
      .from('app_usuarios_perfis') @26; supabaseAdmin
    .from('app_usuarios_unidades') @42; supabaseAdmin
      .from('app_usuarios_unidades') @52; supabaseAdmin
    .from('app_auditoria_permissoes') @65; Array.from(new Set(unidadeIds)) @125; supabaseAdmin
        .from('app_unidades') @161; supabaseAdmin
      .from('usuarios_permitidos') @184; supabaseAdmin
          .from('usuarios_permitidos') @245; supabaseAdmin
            .from('usuarios_permitidos') @254; supabaseAdmin
          .from('usuarios_permitidos') @312; supabaseAdmin
      .from('usuarios_permitidos') @348; supabaseAdmin
          .from('usuarios_permitidos') @360; supabaseAdmin
        .from('usuarios_permitidos') @369; supabaseAdmin
        .from('usuarios_permitidos') @427 | `src/app/api/superadmin/adicionar-usuario/route.ts` |
| /api/superadmin/diagnostico/access-window | GET | requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
      requiredRole: 'superadmin',
    }) @10 | supabaseAdmin
      .from('usuarios_permitidos') @46 | `src/app/api/superadmin/diagnostico/access-window/route.ts` |
| /api/superadmin/diagnostico/module-access | GET | requireAuthenticatedUser({
    requireAllowedUser: true,
    requireActive: true,
    requiredRole: 'superadmin',
  }) @21 |  | `src/app/api/superadmin/diagnostico/module-access/route.ts` |
| /api/superadmin/modulos | GET | requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
      requiredRole: 'superadmin',
    }) @10 | supabaseAdmin
      .from('app_modulos') @22 | `src/app/api/superadmin/modulos/route.ts` |
| /api/superadmin/perfis/[id]/janelas | GET, PUT | requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
      requiredRole: 'superadmin',
    }) @37; requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
      requiredRole: 'superadmin',
    }) @119 | supabaseAdmin
      .from('app_perfis_acesso') @58; supabaseAdmin
      .from('app_janelas_acesso_perfil') @71; supabaseAdmin
      .from('app_perfis_acesso') @222; supabaseAdmin
      .from('app_janelas_acesso_perfil') @243; supabaseAdmin
      .from('app_janelas_acesso_perfil') @266; supabaseAdmin
      .from('app_auditoria_permissoes') @278 | `src/app/api/superadmin/perfis/[id]/janelas/route.ts` |
| /api/superadmin/perfis/[id]/permissoes | GET, PUT | requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
      requiredRole: 'superadmin',
    }) @17; requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
      requiredRole: 'superadmin',
    }) @128 | supabaseAdmin
      .from('app_perfis_acesso') @38; supabaseAdmin
        .from('app_modulos') @52; supabaseAdmin
        .from('app_permissoes_perfil') @61; supabaseAdmin
      .from('app_perfis_acesso') @188; supabaseAdmin
      .from('app_modulos') @211; supabaseAdmin
      .from('app_permissoes_perfil') @238; supabaseAdmin
      .from('app_permissoes_perfil') @252; supabaseAdmin
      .from('app_auditoria_permissoes') @264 | `src/app/api/superadmin/perfis/[id]/permissoes/route.ts` |
| /api/superadmin/perfis | GET | requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
      requiredRole: 'superadmin',
    }) @9 | supabaseAdmin
      .from('app_perfis_acesso') @24 | `src/app/api/superadmin/perfis/route.ts` |
| /api/superadmin/reenviar-convite | POST | requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
      requiredRole: 'superadmin',
    }) @10 | supabaseAdmin
      .from('usuarios_permitidos') @40; supabaseAdmin
        .from('usuarios_permitidos') @96; supabaseAdmin
          .from('usuarios_permitidos') @105; supabaseAdmin
        .from('usuarios_permitidos') @145 | `src/app/api/superadmin/reenviar-convite/route.ts` |
| /api/superadmin/unidades | GET | requireSuperadminUsersAccess() @9 | supabaseAdmin
      .from('app_unidades') @17 | `src/app/api/superadmin/unidades/route.ts` |
| /api/superadmin/usuarios/[id]/perfil | PUT, DELETE | requireSuperadminUsersAccess() @13; requireSuperadminUsersAccess() @149 | supabaseAdmin
      .from('usuarios_permitidos') @56; supabaseAdmin
      .from('app_usuarios_perfis') @93; supabaseAdmin
      .from('app_usuarios_perfis') @99; supabaseAdmin
      .from('app_auditoria_permissoes') @118; supabaseAdmin
      .from('usuarios_permitidos') @166; supabaseAdmin
      .from('app_usuarios_perfis') @188; supabaseAdmin
      .from('app_usuarios_perfis') @201; supabaseAdmin
      .from('app_auditoria_permissoes') @214 | `src/app/api/superadmin/usuarios/[id]/perfil/route.ts` |
| /api/superadmin/usuarios/[id]/role | PATCH | requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
      requiredRole: 'superadmin',
    }) @13 | supabaseAdmin
      .from('usuarios_permitidos') @60; supabaseAdmin
        .from('usuarios_permitidos') @74; supabaseAdmin
      .from('usuarios_permitidos') @98 | `src/app/api/superadmin/usuarios/[id]/role/route.ts` |
| /api/superadmin/usuarios/[id]/status | PATCH | requireSuperadminUsersAccess() @13 | supabaseAdmin
      .from('usuarios_permitidos') @56; supabaseAdmin
        .from('usuarios_permitidos') @79; supabaseAdmin
      .from('usuarios_permitidos') @103 | `src/app/api/superadmin/usuarios/[id]/status/route.ts` |
| /api/superadmin/usuarios/[id]/unidades | PUT | requireSuperadminUsersAccess() @12 | Array.from(new Set(unidadeIds as string[])) @51; supabaseAdmin
      .from('usuarios_permitidos') @54; supabaseAdmin
        .from('app_unidades') @77; supabaseAdmin
      .from('app_usuarios_unidades') @100; supabaseAdmin
      .from('app_usuarios_unidades') @105; supabaseAdmin
        .from('app_usuarios_unidades') @119; supabaseAdmin
      .from('app_auditoria_permissoes') @136 | `src/app/api/superadmin/usuarios/[id]/unidades/route.ts` |
| /api/superadmin/usuarios/perfis-disponiveis | GET | requireSuperadminUsersAccess() @9 | supabaseAdmin
      .from('app_perfis_acesso') @17; supabaseAdmin
      .from('app_modulos') @36; supabaseAdmin
      .from('app_permissoes_perfil') @46 | `src/app/api/superadmin/usuarios/perfis-disponiveis/route.ts` |
| /api/superadmin/usuarios | GET | requireSuperadminUsersAccess() @9 | supabaseAdmin
        .from('usuarios_permitidos') @18; supabaseAdmin
        .from('app_usuarios_perfis') @23; supabaseAdmin
        .from('app_usuarios_unidades') @27 | `src/app/api/superadmin/usuarios/route.ts` |
| /api/users | GET | requireAuthenticatedUser({
            requireAllowedUser: true,
            requireActive: true,
        }) @13 |  | `src/app/api/users/route.ts` |
| /api/usuarios-info | GET, POST | requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
    }) @10; requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
    }) @53 | supabase
      .from('usuarios_info') @27; supabase
      .from('usuarios_info') @77 | `src/app/api/usuarios-info/route.ts` |
