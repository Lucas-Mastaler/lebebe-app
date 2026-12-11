# Registro de achados

## Situação D-024 — 09/12/2026

83 capacidades integradas nos recortes confirmados, sem concessão/ativação real. Sete aditivos DEV conferidos, zero migrations PROD; vínculo de perfil e unidades agora incluem mutação/auditoria transacionais. Perfil CAS demonstrou concorrência real MCP + PostgREST HTTP: sete amostras de bloqueio, segunda escrita40001 recusada e limpeza dirigida zero. Role/status/cadastro/convites e demais writers continuam pendentes; não é prova global contra deadlocks. Provas por recorte no STATUS e JSONs D-024.

AUT-008 novo, confirmado por leitura: helper servidor usava Origin como destino HTTP e anexava token interno de auditoria. Sem extrair valor ou executar exploração/vazamento. Correção80e3b4556 usa writer server-only direto no sink existente, preservando19 calls/ordem/validação/best-effort;113 testes dirigidos e revisão independente aprovados. IP/UA passam a refletir requisição original. Geral/build atual em fechamento, candidato A2 separado ainda não publicado. Logs novos são sanitizados; logs antigos dos providers e atomicidade geral não estão resolvidos.

A/B já publicados nas PRs5/6; pós-check autenticado de B aprovado após login normal do usuário (consulta/paginação200, console0, logs15min sem linhas error/fatal). Nenhum rollback ou outro pacote publicado neste marco. Next16.5.1/sharp0.35.6/cross-spawn7.1.2 publicados em A com lint baseline; migração do linter e17 alertas altos/moderados permanecem pendentes. O texto abaixo descreve marcos anteriores.

## Situação D-021/D-022/D-023 — histórico de 09/12/2026

### AUT-008

O transporte anterior à correção80e3b4556 combinava destino escolhido por Origin com X-Internal-Token. O valor do secret não foi lido; cadastro criptografado Preview/PROD foi confirmado por metadata, sem exploração. O writer servidor agora persiste no sink existente sem HTTP interno; helper de browser mantém endpoint relativo e receiver mantém a autenticação/identidade de sessão. A correção trata destino e observabilidade, sem afirmar atomicidade entre todos os eventos/mutações ou saneamento de logs antigos dos providers. Extração A2 local sobre main tem gates próprios; ainda não publicada neste marco.

4D–4G integrados nos recortes confirmados. CON-002/003/008/010/012 e PRIV-001 implementados no candidato; CON-001/004/011 têm recortes transacionais com limites explícitos e não são considerados globalmente resolvidos. Cinco aditivos DEV aplicados/checados, sem alterar SGI ou conceder direitos reais. CON-005/006 e DES-002 permanecem com contrato/recuperação pendentes. DES-001/003/004/005/007 têm evidências locais de redução de trabalho/paridade, sem ganho de latência PROD alegado. Nova bateria encontrou e corrigiu IA antes de Histórico e o indicador do avulso legado. Detalhes em [CONTINUIDADE-D021.md](CONTINUIDADE-D021.md) e campos statusD021/evidenciasD021 no JSON.

DEP-001: ensaio seletivo autorizado em D-023; audit novo sem críticos, mas migração conjunta de linter apontou137 diagnósticos adicionais. Recorte runtime com lint baseline está em validação separada, sem desligar regras. Nenhuma publicação PROD ocorreu até este marco. Descrições originais e evidências D-020 abaixo permanecem históricas.

## Situação D-020 — 09/12/2026

AUT-004/AUT-005 corrigidos com testes; AUT-006 implementado e deduplicação confirmada em browser autenticado DEV. CON-007 corrigido/testado em componente real com transporte sintético desktop/mobile; CON-009 corrigido e coberto por 11 testes, sem envio real. DES-006 corrigido/medido em relógio controlado. QA-004 parcialmente coberto. Nenhum achado de atomicidade Matic, metodologia SGI, índices, dependências ou decisões pendentes foi declarado resolvido. Detalhes/limites atuais em CONTINUIDADE-D020.md e nos campos statusD020/evidenciasD020 do JSON. A descrição original abaixo é o diagnóstico histórico, não o estado de implementação atual.


Referência:08/12/2026. Nenhuma correção aplicada. Prioridade é proposta para revisão: P0 crítico imediato, P1 alta, P2 média, P3 baixa. **Nenhum P0 demonstrado**. Risco condicional é identificado como tal; leitura de código/metadados não equivale a reprodução em produção.

| ID | Prioridade | Classe | Módulo | Achado |
|---|---|---|---|---|
| AUT-001 | P1 | Problema confirmado de consistência de autorização | Comercial / Procurar Datas | [Backend e RLS não acompanham o bloqueio de módulo da página](#aut-001) |
| AUT-002 | P1 | Problema confirmado de consistência de autorização | Recebimento | [Whitelist e policies Matic não consultam ativo operacional/módulo](#aut-002) |
| AUT-003 | P2 | Diferença confirmada; decisão de política pendente | Global | [Janela é aplicada em páginas e em alguns helpers, mas não no guard genérico de API](#aut-003) |
| AUT-004 | P1 | Problema confirmado | Resolvedor de módulo | [Erro ao ler exceção individual cai na concessão do perfil](#aut-004) |
| AUT-005 | P1 | Problema confirmado | Administração delegada | [Validação de perfil atribuível ignora erro ao conferir permissão administrativa](#aut-005) |
| AUT-006 | P2 | Oportunidade confirmada | Sessão / Frontend | [Permissões são consultadas por instância e ficam congeladas durante o mount](#aut-006) |
| AUT-007 | P1 | Divergência confirmada | Promoções / Release | [PROD tem módulo/migration de visualização ausentes no checkout](#aut-007) |
| AUT-008 | P1 | Destino não confiável confirmado no código; exploração não executada | Auditoria / Auth / Usuários | [Token interno enviado a destino derivado de Origin](#aut-008) |
| CON-001 | P1 | Problema confirmado | Administração de permissões | [Mudança administrativa e auditoria não são atômicas](#con-001) |
| CON-002 | P1 | Problema confirmado de fluxo assíncrono | Editor de Perfis | [Troca de perfil não invalida respostas antigas](#con-002) |
| CON-003 | P1 | Problema confirmado de persistência | Recebimento OS | [Desmontar o cartão cancela o save adiado de OS](#con-003) |
| CON-004 | P1 | Risco estrutural confirmado; incidente não reproduzido | Recebimento OS | [OS salva valor absoluto sem versão, fora da transação de volumes normais](#con-004) |
| CON-005 | P1 | Problema confirmado de atomicidade | Finalização Matic | [Finalização faz efeitos locais antes de concluir todas as validações](#con-005) |
| CON-006 | P1 | Oportunidade confirmada de recuperação | Finalização / Integrações | [Resultado Sheets retornado ao cliente sem estado durável próprio de reenvio](#con-006) |
| CON-007 | P2 | Problema confirmado | Inteligência Comercial | [Exclusão de observação remove item da UI mesmo com HTTP de falha](#con-007) |
| CON-008 | P1 | Problema confirmado | Indicadores SGI | [Agregados usam retorno não paginado e ignoram erro da query de cards](#con-008) |
| CON-009 | P1 | Incompatibilidade confirmada entre código e política | Recuperação de senha | [Consulta de permitido usa cliente anônimo antes do caminho administrativo](#con-009) |
| CON-010 | P2 | Oportunidade confirmada | Erros administrativos | [Falhas de catálogo/perfis/unidades são convertidas em lista vazia silenciosa](#con-010) |
| CON-011 | P2 | Problema confirmado de operações parciais | Atendimento automático Pós-venda | [Bloqueio e estado da sessão são gravações separadas](#con-011) |
| DES-001 | P2 | Oportunidade confirmada | Listagem Recebimento | [Cada cartão fechado busca o detalhe completo para calcular divergências](#des-001) |
| DES-002 | P2 | Oportunidade confirmada | Finalização Recebimento | [Leituras repetidas de volumes e de todo o catálogo SKU dentro de loops](#des-002) |
| DES-003 | P2 | Oportunidade confirmada | Consulta SGI | [Enriquecimento lê histórico de todos os telefones a cada página](#des-003) |
| DES-004 | P2 | Oportunidade confirmada | Modal de venda SGI | [Abrir venda carrega status IA, sync e agendamentos antes de expandir seções](#des-004) |
| DES-005 | P2 | Oportunidade confirmada | Performance Procurar Datas | [Consultas de auditoria repetidas, sequenciais e sem paginação para agregar em memória](#des-005) |
| DES-006 | P3 | Oportunidade confirmada | Hub/Vendas | [Polling de status mantém cadência60s mesmo com aba do browser oculta](#des-006) |
| DES-007 | P2 | Oportunidade confirmada | Gestão Pedidos | [Lista e detalhe podem fazer polling simultâneo de pendência SGI](#des-007) |
| DES-008 | P2 | Oportunidade confirmada por metadados | Banco SGI | [Três pares de índices idênticos na referência de classificação](#des-008) |
| DES-009 | P3 | Hipótese; medição pendente | Dashboard / Recebimento | [Renderizações e processamento de componentes grandes podem pesar na interação](#des-009) |
| DES-010 | P3 | Hipótese; medição pendente | Índices e queries | [Advisors apontam38 FKs sem índice e89 índices sem uso observado](#des-010) |
| PRIV-001 | P2 | Oportunidade confirmada de minimização; exposição real não verificada | Pós-venda automático | [API retorna sessão inteira e metadata livre](#priv-001) |
| AMB-001 | P1 | Limitação confirmada | Supabase DEV | [Prontidão do DEV não demonstrada: SQL indisponível](#amb-001) |
| AMB-002 | P1 | Divergência confirmada | Migrations / Release | [Histórico local e remoto não é uma sequência reaplicável automaticamente](#amb-002) |
| QA-001 | P1 | Falhas confirmadas nas verificações locais | Qualidade / Testes | [Baseline TypeScript/lint/testes está vermelho](#qa-001) |
| QA-002 | P2 | Problema confirmado na infraestrutura de testes | MóduloDatas | [Teste unitário de agenda usa refreshOAuth real com credenciais sintéticas](#qa-002) |
| QA-003 | P2 | Limitação confirmada | Build / Configuração | [Build depende de Resend no import e de download de fontes](#qa-003) |
| QA-004 | P1 | Lacuna confirmada de cobertura | Autorização / UI / SQL | [Não há testes dedicados dos resolvedores módulo/janela nem cobertura de linhas configurada](#qa-004) |
| DEP-001 | P1 | Advisories confirmados no inventário; explorabilidade não avaliada | Dependências | [npm audit de produção retornou23 entradas, incluindo2 críticas](#dep-001) |
| DB-001 | P2 | Alertas de metadados confirmados; impacto contextual | RLS / Funções | [Advisors reportam7 funções definer chamáveis por anon e12 search_path mutável](#db-001) |
| CON-012 | P1 | Problema confirmado de conclusão parcial | Criação de Recebimento | [Falha na criação de itens ou volumes ainda termina em201 sucesso](#con-012) |

## AUT-001

**P1 — Backend e RLS não acompanham o bloqueio de módulo da página**

**Categoria/estado:** Problema confirmado de consistência de autorização. Módulo: Comercial / Procurar Datas.

**Evidências:** `src/lib/auth/sgi-auth.ts:3`; `src/lib/procurar-datas/api.ts:6`; `src/app/api/sgi/vendas/route.ts:22`; MCP: is_comercial_user e policies de sgi_documentos_saida.

**Atual:** Página exige módulo+janela; validateComercialUser e is_comercial_user verificam usuário ativo, sem consultar concessão do módulo.

**Consequência prática:** Revogar página no perfil não revoga por si só os caminhos de dados correspondentes. Constatação de código/metadados; nenhuma chamada de contorno foi executada.

**Recomendação:** Introduzir decisão por capacidade no backend e nos caminhos diretos RLS/RPC pertinentes, em rollout compatível e com revisão dos acessos atualmente efetivos.

**Complexidade:** Grande/crítica. **Dependências:** Arquitetura, matriz, contratos SGI e Frente0 de datas.

**Efeitos colaterais:** Pode reduzir acessos historicamente aceitos pelas APIs; revisar diferenças antes de aplicar.

**Testes necessários:** Tabela de verdade por perfil/override; API direta autorizada/negada; grants/RLS e scopes de dados em PostgreSQL isolado.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## AUT-002

**P1 — Whitelist e policies Matic não consultam ativo operacional/módulo**

**Categoria/estado:** Problema confirmado de consistência de autorização. Módulo: Recebimento.

**Evidências:** `src/lib/auth/matic-auth.ts:4`; `src/app/api/recebimento/route.ts:15`; MCP: função is_matic_user e policies recebimentos/itens/volumes/OS.

**Atual:** Helper valida identidade Auth e email na whitelist; SQL compara email do JWT. APIs não passam pelo middleware de páginas.

**Consequência prática:** Bloquear usuario_permitido ou retirar módulo não é condição de negação nesses caminhos antigos; superadmin fora da whitelist também não recebe acesso automático. Não houve teste ofensivo.

**Recomendação:** Acrescentar usuário ativo/módulo/capacidade sem remover whitelist até decisão explícita e ajustar SQL com compatibilidade.

**Complexidade:** Grande/crítica. **Dependências:** D-004; regressão operacional Matic e banco isolado.

**Efeitos colaterais:** Remover whitelist ou presumir bypass superadmin mudaria contrato atual; preservar ambos até decisão.

**Testes necessários:** JWT válido com usuário operacional bloqueado; whitelist sim/não; módulo sim/não; role e RPC, sem dados reais.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## AUT-003

**P2 — Janela é aplicada em páginas e em alguns helpers, mas não no guard genérico de API**

**Categoria/estado:** Diferença confirmada; decisão de política pendente. Módulo: Global.

**Evidências:** `src/lib/auth/module-access.ts:215`; `src/lib/auth/module-access.ts:438`; `src/lib/atendimento-presencial/api-auth.ts:5`; `src/lib/pedidos-personalizados/server/contexto.ts:173`.

**Atual:** requireModuleAccess não chama checkAccessWindowForUser; páginas combinam ambos, Pedidos e Atendimento acrescentam janela nas APIs.

**Consequência prática:** Sem decisão uniforme, nova capacidade pode ter semânticas diferentes entre navegação e execução. Não classificar automaticamente todas as APIs existentes como bug de horário.

**Recomendação:** Definir explicitamente política por ação: iniciar operação, continuar trabalho ou concluir; centralizar execução do contrato aprovado e testar bordas.

**Complexidade:** Média/crítica. **Dependências:** D-004; regras de operação em curso.

**Efeitos colaterais:** Aplicar horário indistintamente pode interromper conferência/finalização legítima.

**Testes necessários:** Horários de limite, seg-sex/sábado/domingo, operação iniciada antes da janela fechar, superadmin.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## AUT-004

**P1 — Erro ao ler exceção individual cai na concessão do perfil**

**Categoria/estado:** Problema confirmado. Módulo: Resolvedor de módulo.

**Evidências:** `src/lib/auth/module-access.ts:151`; mesmo ramo diagnóstico em :344.

**Atual:** A exceção só prevalece se não houver error; uma falha no select permite continuar pelo perfil.

**Consequência prática:** Um deny individual pode deixar de ser respeitado durante falha de leitura. Não foi provocada falha no banco real.

**Recomendação:** Retornar erro/negação quando a leitura de exceções falha; não confundir ausência de linha com erro.

**Complexidade:** Pequena, risco de autorização. **Dependências:** Teste de resolvedor e revisão de resposta500/403.

**Efeitos colaterais:** Falha de infraestrutura passa a bloquear temporariamente, com mensagem apropriada.

**Testes necessários:** Perfil allow + override deny + erro na consulta; ausência de override; comparabilidade com /me/permissoes.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## AUT-005

**P1 — Validação de perfil atribuível ignora erro ao conferir permissão administrativa**

**Categoria/estado:** Problema confirmado. Módulo: Administração delegada.

**Evidências:** `src/lib/superadmin/usuarios.ts:43`; `src/app/api/superadmin/usuarios/[id]/perfil/route.ts:84`.

**Atual:** Busca permissão superadmin_usuarios destructura apenas data; se a consulta falha, data pode ser nulo e o perfil é tratado como atribuível.

**Consequência prática:** Condição de impedimento do gestor limitado pode falhar aberta em erro de leitura.

**Recomendação:** Verificar error e negar/retornar erro; preservar restrição de alvo e não permitir atribuir perfil administrativo.

**Complexidade:** Pequena/crítica. **Dependências:** Matriz de delegação atual.

**Efeitos colaterais:** Pode evidenciar erro antes silencioso; sem mudança na lista de perfis autorizados.

**Testes necessários:** Erro de módulo/perfil/permissão; perfil que gerencia usuários; autoalteração e alvo superadmin.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## AUT-006

**P2 — Permissões são consultadas por instância e ficam congeladas durante o mount**

**Categoria/estado:** Oportunidade confirmada. Módulo: Sessão / Frontend.

**Evidências:** `src/lib/hooks/usePermissoes.ts:25`; `src/components/Sidebar.tsx:66`; `src/components/inicio/InicioBoasVindas.tsx:31`; `src/components/pedidos-personalizados/GestaoPedidosPersonalizados.tsx:314`.

**Atual:** Cada hook faz GET /api/me/permissoes em useEffect vazio; não há provider/invalidação/foco. Sidebar e Início usam instâncias simultâneas.

**Consequência prática:** Requisições repetidas e UI antiga depois da alteração de perfil; backend tem resolução independente.

**Recomendação:** Contexto cliente compartilhado por sessão, versão/invalidação e revalidação; contexto por requisição no servidor, sem cache irrestrito de autorização.

**Complexidade:** Média. **Dependências:** Arquitetura e testes de atualização.

**Efeitos colaterais:** Cache inadequado pode prolongar concessões; janela e revogação continuam no servidor.

**Testes necessários:** Duas instâncias compartilham uma busca; falha bloqueia; mudar perfil e voltar ao foco; logout limpa cache.

**Medição/validação:** Contar GETs em mount/navegação e consultas de autorização por requisição; sem estimar ganho percentual.

## AUT-007

**P1 — PROD tem módulo/migration de visualização ausentes no checkout**

**Categoria/estado:** Divergência confirmada. Módulo: Promoções / Release.

**Evidências:** MCP app_modulos: promocoes_mes_view; migration remota 20261202185125_promocoes_mes_view; `src/lib/promocoes-mes/handlers.ts:43`; `src/lib/auth/modulos-app.ts`.

**Atual:** Código local usa promocoes_mes no admin e ficha nas vigentes; PROD registra novo módulo de view.

**Consequência prática:** Plano baseado só no checkout pode reverter ou perder a separação publicada em outro trabalho.

**Recomendação:** Comparar o release do worktree promocoes-zoom-release e SHA implantado; incorporar catálogo/gates aceitos antes de gerar concessões finais.

**Complexidade:** Média. **Dependências:** Projeto/worktree de Promoções; base de release.

**Efeitos colaterais:** Mesclar cegamente a worktree preserva drift; não mudar concessões atuais nesta etapa.

**Testes necessários:** Teste de catálogo DB/código, visão sem gestão, CRUD negado a view, sem regressão na Prancheta.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## CON-001

**P1 — Mudança administrativa e auditoria não são atômicas**

**Categoria/estado:** Problema confirmado. Módulo: Administração de permissões.

**Evidências:** `src/app/api/superadmin/perfis/[id]/permissoes/route.ts:268`; `src/app/api/superadmin/usuarios/[id]/perfil/route.ts:111`.

**Atual:** Upsert seguido de insert em app_auditoria_permissoes; retorno do insert não é verificado. Sem versão esperada no salvamento de permissões.

**Consequência prática:** Pode retornar sucesso com trilha ausente; dois administradores podem sobrescrever conjuntos sem conflito explícito.

**Recomendação:** Transação autorizada com versão otimista e auditoria no mesmo commit.

**Complexidade:** Média/crítica. **Dependências:** Schema aditivo e UI de revisão.

**Efeitos colaterais:** Auditoria indisponível deve abortar alteração; UX precisa manter edição para retentar de modo consciente.

**Testes necessários:** Falha do audit insert, duas versões concorrentes, rollback e conteúdo antes/depois.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## CON-002

**P1 — Troca de perfil não invalida respostas antigas**

**Categoria/estado:** Problema confirmado de fluxo assíncrono. Módulo: Editor de Perfis.

**Evidências:** `src/app/superadmin/_components/PerfilEditor.tsx:79`; loadPermissoes :95 e loadJanelas :114.

**Atual:** Dispara as duas buscas a cada troca; respostas atualizam o estado sem AbortController nem verificação do ID atual.

**Consequência prática:** Sequência A→B com resposta tardia de A pode mostrar dados de A enquanto o perfil selecionado é B; salvar usa perfilId atual. Cenário deduzido do fluxo, sem salvar no banco.

**Recomendação:** Associar estado/resposta ao perfil e à revisão de seleção, cancelar resposta obsoleta e bloquear salvar enquanto o conjunto não corresponde ao perfil.

**Complexidade:** Pequena/média. **Dependências:** UI administrativa; manter mudanças não salvas.

**Efeitos colaterais:** Descartar respostas antigas não deve descartar edição atual.

**Testes necessários:** A lento/B rápido, permissão e janela respondendo em ordens distintas, troca durante save, falha de fetch.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## CON-003

**P1 — Desmontar o cartão cancela o save adiado de OS**

**Categoria/estado:** Problema confirmado de persistência. Módulo: Recebimento OS.

**Evidências:** `src/app/recebimento/[id]/OSItemCard.tsx:77`; cleanup :97.

**Atual:** Clique muda estado local; persistência é agendada em1,5s; cleanup apenas clearTimeout, sem flush/pendência compartilhada.

**Consequência prática:** Trocar aba/fechar antes do prazo pode descartar alteração local não persistida; não houve reprodução com dado operacional.

**Recomendação:** Fila de persistência com confirmação/reconciliação e barreira antes de finalizar/navegar; não apenas aumentar delay ou retry.

**Complexidade:** Média/crítica. **Dependências:** Regra OS e coordenação com trabalho ativo de Recebimento.

**Efeitos colaterais:** Flush no unmount isolado não garante finalização aguardar; considerar UI de pendência e erro.

**Testes necessários:** Fake timers/clique→troca de aba→reabertura; falha HTTP, encerramento e incerteza de resposta.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## CON-004

**P1 — OS salva valor absoluto sem versão, fora da transação de volumes normais**

**Categoria/estado:** Risco estrutural confirmado; incidente não reproduzido. Módulo: Recebimento OS.

**Evidências:** `src/app/api/recebimento/[id]/os/[osNumero]/route.ts:44`; `src/lib/recebimento/conferencia-volumes.ts:25`; MCP constraints recebimento_os.

**Atual:** PATCH valida apenas typeof number para recebido, aplica Math.max e upsert com previsto do cliente; verifica status em leitura separada. Constraint de OS cobre divergência e chave, não integralidade/teto de quantidade.

**Consequência prática:** Duas sessões podem sobrescrever contagem; requisição atrasada pode concorrer com fechamento. Não atribuir perda real sem evidência operacional.

**Recomendação:** Operação de conferência OS com validação/lock/transação alinhada à regra existente, versão/delta conforme decisão técnica e validação explícita de número inteiro/limites.

**Complexidade:** Média/crítica. **Dependências:** Inventário de chaves OS/avulsos, finalização e D-004.

**Efeitos colaterais:** Deltas não podem ser reexecutados automaticamente após resposta incerta; preservar sobras quando a regra permitir.

**Testes necessários:** Concorrência entre sessões, finalização concorrente, NaN/decimal/negativo/excedente conforme contrato, OS avulsa e divergência.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## CON-005

**P1 — Finalização faz efeitos locais antes de concluir todas as validações**

**Categoria/estado:** Problema confirmado de atomicidade. Módulo: Finalização Matic.

**Evidências:** `src/app/api/recebimento/[id]/finalizar/route.ts:110`; aprendizado SKU :232; revisão de pausas :350; fechamento :403.

**Atual:** Recálculo por item e upserts SKU precedem revisão de pausas/tempo e fechamento; vários retornos de banco não são tratados. SELECT aberto e UPDATE final não compartilham lock nem predicado de status.

**Consequência prática:** Uma tentativa recusada ou parcialmente falha pode deixar efeitos persistidos; risco de duas finalizações concorrentes. Não foi executada finalização real.

**Recomendação:** Transação para validações/escritas locais com locks e resultado idempotente, preservando cálculos e integração best-effort fora do commit.

**Complexidade:** Grande/crítica. **Dependências:** Regressões completas Recebimento; auditoria do SQL atual; aprovação específica.

**Efeitos colaterais:** Pode alterar ordem de efeitos; comprovar equivalência e evitar reprocessar SKU/Sheets em duplicidade.

**Testes necessários:** Falhar cada etapa de banco; pausa pendente; manual inválido; volume concorre; duas finalizações; reenvio após timeout.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## CON-006

**P1 — Resultado Sheets retornado ao cliente sem estado durável próprio de reenvio**

**Categoria/estado:** Oportunidade confirmada de recuperação. Módulo: Finalização / Integrações.

**Evidências:** `src/app/api/recebimento/[id]/finalizar/route.ts:442`; `src/lib/google/sheets-service.ts:95`.

**Atual:** Fecha recebimento, tenta append Sheets, retorna sheets_status/error e chama VPS/Calendar; erro Sheets não bloqueia fechamento. Não foi encontrado registro próprio do resultado Sheets nesse handler.

**Consequência prática:** Após fechar ou perder resposta, não há nesse fluxo uma trilha durável por recebimento para distinguir envio confirmado, falha ou resultado incerto.

**Recomendação:** Registrar entrega externa idempotente por recebimento e recuperação dirigida/outbox, mantendo fechamento independente da falha Sheets. Não repetir append por retry cego.

**Complexidade:** Média/grande. **Dependências:** CON-005; contrato Sheets/VPS/Calendar e mapeamento de chave externa.

**Efeitos colaterais:** Não transformar falha externa em rollback do fechamento, nem duplicar linha de planilha.

**Testes necessários:** Timeout antes/depois do append, resposta perdida, reenvio dirigido, indisponibilidade e recuperação; fixtures isoladas.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## CON-007

**P2 — Exclusão de observação remove item da UI mesmo com HTTP de falha**

**Categoria/estado:** Problema confirmado. Módulo: Inteligência Comercial.

**Evidências:** `src/components/inteligencia-comercial/ModalObservacoes.tsx:45`.

**Atual:** await fetch DELETE seguido de onDelete sem verificar res.ok; finally só remove loading.

**Consequência prática:** 403/500 é apresentado como exclusão local bem sucedida; item reaparece no reload.

**Recomendação:** Checar resposta, exibir erro e manter item; confirmação de exclusão conforme DS.

**Complexidade:** Pequena. **Dependências:** API de observações e direito específico.

**Efeitos colaterais:** Tratar rede e HTTP separadamente; preservar autoria/escopo.

**Testes necessários:** DELETE200/403/409/500 e erro de rede, UI só remove após confirmação.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## CON-008

**P1 — Agregados usam retorno não paginado e ignoram erro da query de cards**

**Categoria/estado:** Problema confirmado. Módulo: Indicadores SGI.

**Evidências:** `src/app/api/sgi/vendas/route.ts:104`; execução :157; allRows :165.

**Atual:** Lista usa range/count; cardsQ lê todas as linhas em uma resposta e cálculo em memória; só listResult.error é impeditivo.

**Consequência prática:** Falha da query dos cards vira indicadores zerados; truncamento por limite REST pode gerar total diferente da lista. Não foi medido truncamento real, limite de Data API não foi obtido.

**Recomendação:** Separar estado de falha de vazio; agregação SQL equivalente ao contrato SGI, ou paginação explícita segura até migração; validar sem cliente e todos os indicadores.

**Complexidade:** Média/crítica. **Dependências:** Projeto identidade por filial; regra comercial e fonte SGI.

**Efeitos colaterais:** Mudança de agregação pode alterar metodologia; comparar datasets sintéticos e evidência SGI autorizada antes.

**Testes necessários:** Mais de1000 registros/limite configurado, erro só em cards, filtro telefone/filial/devolução/crédito e registro sem cliente.

**Medição/validação:** Contar linhas/resultados e bytes de cards; medir consulta/agregação e paridade exata, sem prometer percentual.

## CON-009

**P1 — Consulta de permitido usa cliente anônimo antes do caminho administrativo**

**Categoria/estado:** Incompatibilidade confirmada entre código e política. Módulo: Recuperação de senha.

**Evidências:** `src/app/api/auth/recuperar-senha/route.ts:28`; MCP usuarios_permitidos_select, authenticated + is_superadmin/own.

**Atual:** Endpoint de recuperação obtém usuarioExistente pelo cliente de cookies; ausência/erro de leitura retorna mensagem genérica antes de createServiceClient.

**Consequência prática:** Sem sessão, a política SELECT não autoriza essa leitura: um usuário legítimo pode receber sucesso genérico sem disparar recuperação. Não foi enviado email real.

**Recomendação:** Teste de recuperação anônima em ambiente isolado; lookup estritamente server-side com resposta pública uniforme e limites, preservando política da tabela.

**Complexidade:** Pequena, risco Auth. **Dependências:** Validar contrato com mecanismo atual de convite e revisão de rate limit.

**Efeitos colaterais:** Não abrir SELECT anônimo nem revelar existência de email; não testar com conta operacional.

**Testes necessários:** Anon com email autorizado/inativo/ausente, erro SQL, envio que falha, rate limit, resposta externa indistinguível.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## CON-010

**P2 — Falhas de catálogo/perfis/unidades são convertidas em lista vazia silenciosa**

**Categoria/estado:** Oportunidade confirmada. Módulo: Erros administrativos.

**Evidências:** `src/app/superadmin/_components/PerfilEditor.tsx:69`; `src/app/superadmin/PageClient.tsx:141`.

**Atual:** catch vazio e respostas não-ok sem estado de erro em alguns carregamentos; lista vazia conflui com indisponibilidade.

**Consequência prática:** Administrador não distingue ausência de opções de falha técnica; fica difícil depurar e pode trabalhar com contexto incompleto.

**Recomendação:** Estado de erro explícito com retry manual e contexto mínimo de log; bloquear salvar com dependências indisponíveis.

**Complexidade:** Pequena. **Dependências:** Interface DS e CON-002.

**Efeitos colaterais:** Não adicionar retries automáticos em mutações.

**Testes necessários:** Falha de rede/403/500, catálogo vazio legítimo, recuperação manual sem perder edição.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## CON-011

**P2 — Bloqueio e estado da sessão são gravações separadas**

**Categoria/estado:** Problema confirmado de operações parciais. Módulo: Atendimento automático Pós-venda.

**Evidências:** `src/app/api/pos-venda/atendimento-automatico/[id]/bloquear-24h/route.ts:28`; desbloquear-cliente :28.

**Atual:** Inserção de bloqueio não tem retorno verificado antes do update de sessão; desbloqueio e sessão também são atualizados em chamadas separadas.

**Consequência prática:** Pode haver divergência entre lista de bloqueios e estado operacional apresentado. Não foi provocado erro real.

**Recomendação:** Transação de bloqueio/sessão/histórico com versão e autoria; preservar prazo24h e bloqueio permanente.

**Complexidade:** Média/crítica. **Dependências:** Mère e definição vigente dos estados.

**Efeitos colaterais:** Repetição não pode criar bloqueios duplicados nem reabrir sessão indevidamente.

**Testes necessários:** Falha em cada escrita, requisição repetida, concorrência com webhook e desbloqueio, histórico atômico.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## DES-001

**P2 — Cada cartão fechado busca o detalhe completo para calcular divergências**

**Categoria/estado:** Oportunidade confirmada. Módulo: Listagem Recebimento.

**Evidências:** `src/app/recebimento/PageClient.tsx:401`; lista paginada :178.

**Atual:** useEffect por RecebimentoCard fechado chama GET detalhe, filtra itens e agrupa por NF.

**Consequência prática:** Uma página com N fechados adiciona N chamadas de detalhe, além da listagem; quantidade depende do resultado.

**Recomendação:** Retornar resumo agregado de divergências na listagem ou consulta agrupada; carregar detalhes de divergência ao expandir.

**Complexidade:** Média. **Dependências:** CON-005 e regra normal/OS/avulsos.

**Efeitos colaterais:** Resumo não pode mudar indicador de divergência; manter detalhe acessível.

**Testes necessários:** Página com0/1/20 fechados, divergências normais/OS e erro parcial.

**Medição/validação:** HAR: requests/bytes, TTFB e tempo até cartões úteis; comparar mesmas fixtures e20 registros.

## DES-002

**P2 — Leituras repetidas de volumes e de todo o catálogo SKU dentro de loops**

**Categoria/estado:** Oportunidade confirmada. Módulo: Finalização Recebimento.

**Evidências:** `src/app/api/recebimento/[id]/finalizar/route.ts:110`; loop itensCompletos :250.

**Atual:** Uma consulta de volumes por item; consulta de ref_meia de todos os SKUs em cada item de aprendizado.

**Consequência prática:** Custo de rede cresce com número de itens e leitura repetida do mesmo catálogo.

**Recomendação:** Buscar volumes em lote e índice de refs uma vez, preferencialmente dentro da transação planejada; preservar normalização e prioridade de SKU.

**Complexidade:** Média/crítica. **Dependências:** CON-005, contrato de aprendizado e schema real.

**Efeitos colaterais:** Tratar referências que colidem, item OS e leitura truncada; não remover aprendizado.

**Testes necessários:** Paridade de totais/SKU em fixtures1/50/200itens e falha em lote.

**Medição/validação:** Contar queries por item, bytes e duração por etapa; comparação antes/depois com mesmo dataset.

## DES-003

**P2 — Enriquecimento lê histórico de todos os telefones a cada página**

**Categoria/estado:** Oportunidade confirmada. Módulo: Consulta SGI.

**Evidências:** `src/app/api/sgi/vendas/route.ts:207`.

**Atual:** digisac_cliente_historico_resumo é consultada sem filtro de telefone; depois monta mapa para vendas da página.

**Consequência prática:** Transfere histórico que não pertence aos resultados e pode truncar dado útil em base maior.

**Recomendação:** Resolver telefones necessários e filtrar em lote; manter deduplicação e semântica dos ciclos.

**Complexidade:** Pequena/média. **Dependências:** Identidade SGI por filial e joins existentes.

**Efeitos colaterais:** Filtragem incorreta de DDI pode omitir vínculo; não usar lançamento global após migração de identidade.

**Testes necessários:** Telefone normalizado/DDI, vários contatos/vendas e lista vazia.

**Medição/validação:** Linhas/bytes retornados e chamadas por página com mesmos filtros.

## DES-004

**P2 — Abrir venda carrega status IA, sync e agendamentos antes de expandir seções**

**Categoria/estado:** Oportunidade confirmada. Módulo: Modal de venda SGI.

**Evidências:** `src/components/inteligencia-comercial/ModalDetalheVenda.tsx:406`; :428; :622; :642.

**Atual:** Efeitos dependem open/venda; detalhes, sync status, IA status e agendamentos futuros iniciam ao abrir; observações têm componentes próprios.

**Consequência prática:** Usuário que só consulta documento inicia leituras de seções opcionais; futuras permissões precisam impedir essas cargas.

**Recomendação:** Separar o necessário ao resumo do conteúdo expansível; lazy por seção/capacidade com cache por venda e invalidação explícita.

**Complexidade:** Média. **Dependências:** Matriz IA/conversas/agenda e tratamento de erros.

**Efeitos colaterais:** Não ocultar resumo já esperado nem atrasar informação crítica sem placeholder; evitar reprocessar IA.

**Testes necessários:** Abrir/fechar/trocar venda rápido, seção nunca aberta, permissão negada e reabertura.

**Medição/validação:** Chamadas/bytes e tempo até resumo útil; medir abertura e primeira expansão separadamente.

## DES-005

**P2 — Consultas de auditoria repetidas, sequenciais e sem paginação para agregar em memória**

**Categoria/estado:** Oportunidade confirmada. Módulo: Performance Procurar Datas.

**Evidências:** `src/app/api/procurar-datas/performance/route.ts:60`; :118; :158; :203; :226; :278.

**Atual:** search_execution_audit lida em3 recortes, geocoding_audit em2 e geo_cache em1; períodos percorrem conjuntos sem range.

**Consequência prática:** Repetição e risco de agregados limitados pela resposta REST; economia é de tempo, não custo financeiro.

**Recomendação:** Compartilhar recortes quando filtros forem equivalentes ou RPC agregada com mesmo contrato; paralelizar só independentes. Nenhuma mudança no motor.

**Complexidade:** Média. **Dependências:** Frente0; equivalência dos filtros e escopo por página.

**Efeitos colaterais:** Filtros não são todos equivalentes: não fundir recortes que perderiam status/provider/cache.

**Testes necessários:** Períodos amplos, limite REST, filtros combinados e resultados vazios/erro.

**Medição/validação:** Requests/bytes/linhas por bloco e paridade de resumo/evolução/CEPs; EXPLAIN sem ANALYZE não mede duração real.

## DES-006

**P3 — Polling de status mantém cadência60s mesmo com aba do browser oculta**

**Categoria/estado:** Oportunidade confirmada. Módulo: Hub/Vendas.

**Evidências:** `src/app/hub-vendas/PageClient.tsx:289`; constante :34.

**Atual:** Abre status/filas/alertas/resumo e cria setInterval60s sem visibilitychange; outros módulos já têm estratégia de visibilidade.

**Consequência prática:** Leitura continua sem usuário observando; frequência não foi demonstrada excessiva para operação.

**Recomendação:** Após medir necessidade, pausar polling oculto e atualizar ao foco com single-flight e freshness explícita.

**Complexidade:** Pequena. **Dependências:** Contrato de atualização do monitor operacional.

**Efeitos colaterais:** Exibir dado antigo ao retornar seria regressão; não atrasar alarmes externos.

**Testes necessários:** Visibilidade, foco, resposta lenta, desmontagem e mudança de período.

**Medição/validação:** Requisições em10min visível/oculto; idade do status ao retornar.

## DES-007

**P2 — Lista e detalhe podem fazer polling simultâneo de pendência SGI**

**Categoria/estado:** Oportunidade confirmada. Módulo: Gestão Pedidos.

**Evidências:** `src/components/pedidos-personalizados/GestaoPedidosPersonalizados.tsx:421`; :440.

**Atual:** Lista e detalhe usam intervalos5s quando produtoSGI/renomeação está pendente; detalhe trata falha com catch sem feedback.

**Consequência prática:** Mesma pendência pode gerar dois fluxos de consulta; atualização de detalhe pode interferir com edição.

**Recomendação:** Compartilhar status leve por pedido e suspender carga integral durante edição; reconciliação por versão, single-flight e erro visível após limiar.

**Complexidade:** Média. **Dependências:** Workflow SGI/Exclusive; CON de edição e versão.

**Efeitos colaterais:** Não perder confirmação de produto concluído nem atrasar transição operacional.

**Testes necessários:** Pendente com/sem modal, resposta>5s, erro, edição em andamento e conclusão.

**Medição/validação:** GETs/bytes por60s e tempo para refletir conclusão, preservando UX.

## DES-008

**P2 — Três pares de índices idênticos na referência de classificação**

**Categoria/estado:** Oportunidade confirmada por metadados. Módulo: Banco SGI.

**Evidências:** MCP advisors duplicate_index e pg_indexes: sgi_produtos_classificacao_referencia, pares idx_sgi_produtos_classificacao_{ativo,departamento,subgrupo} e idx_sgi_ref_{ativo,departamento,subgrupo}.

**Atual:** Definições equivalentes existem simultaneamente; advisor reporta3 ocorrências.

**Consequência prática:** Manutenção/espaço duplicados nas escritas; ganho no uso do app não foi medido.

**Recomendação:** Após aprovação e verificar dependências/DDL histórico, manter um índice de cada par; rollback com definição original.

**Complexidade:** Pequena, risco DDL. **Dependências:** Reconciliação migrations e projeto SGI.

**Efeitos colaterais:** Não apagar índice por nome semelhante; confirmar definição/constraint antes.

**Testes necessários:** Comparar planos com definições preservadas; carga local e rollback.

**Medição/validação:** Tamanho e manutenção dos índices; não inferir benefício de tempo com idx_scan=0.

## DES-009

**P3 — Renderizações e processamento de componentes grandes podem pesar na interação**

**Categoria/estado:** Hipótese; medição pendente. Módulo: Dashboard / Recebimento.

**Evidências:** `src/app/dashboard/PageClient.tsx:61`; `src/app/recebimento/[id]/PageClient.tsx:264`; arquivo de ficha com2767linhas.

**Atual:** Dashboard faz3requests com filtros; timer muda estado por segundo na conferência; componentes têm estados e listas extensos.

**Consequência prática:** Tamanho de arquivo e número de estados não provam lentidão; não há profile de React nem medição de INP nesta auditoria.

**Recomendação:** Medir commits/long tasks e interação com fixtures; só então isolar ticker/partes caras ou memoizar onde houver evidência.

**Complexidade:** A definir após perfil. **Dependências:** QA local sintética e protocolo de medição.

**Efeitos colaterais:** Memoização/estado duplicado pode causar dado antigo e bugs; evitar refactor estético.

**Testes necessários:** Interação com1/100/500itens, timer, busca, modal e teclado/mobile.

**Medição/validação:** React Profiler, Performance e INP local em cenários controlados; não comparar DEV/PROD com datasets diferentes.

## DES-010

**P3 — Advisors apontam38 FKs sem índice e89 índices sem uso observado**

**Categoria/estado:** Hipótese; medição pendente. Módulo: Índices e queries.

**Evidências:** evidencias-advisors-20261208.json: unindexed_foreign_keys/unused_index; pg_stat_user_indexes capturado.

**Atual:** São sugestões do catálogo/estatísticas, não medição de gargalo por query.

**Consequência prática:** Criar/remover todos indiscriminadamente aumentaria risco/custo sem benefício comprovado.

**Recomendação:** Priorizar somente join/ordenação de achado concreto, obter EXPLAIN e volume; manter estatísticas e dependências antes de DDL.

**Complexidade:** Variável. **Dependências:** AmbienteDEV e query selecionada.

**Efeitos colaterais:** Seq Scan pode ser correto em tabelas pequenas; uso pode ter sido resetado.

**Testes necessários:** Paridade e plano de query representativa antes/depois em dados sintéticos.

**Medição/validação:** EXPLAIN e medições reais em DEV preparado; sem ANALYZE de carga de produção nesta etapa.

## PRIV-001

**P2 — API retorna sessão inteira e metadata livre**

**Categoria/estado:** Oportunidade confirmada de minimização; exposição real não verificada. Módulo: Pós-venda automático.

**Evidências:** `src/app/api/pos-venda/atendimento-automatico/listar/route.ts:27`; mapper :43.

**Atual:** select(*) e spread da linha; só ultima_mensagem_cliente passa por máscara de documento; metadata e outros campos seguem integrais.

**Consequência prática:** Contrato permite dados além dos campos necessários à tela; conteúdo sensível real não foi consultado.

**Recomendação:** DTO de campos explícitos, máscara consistente e separação de diagnóstico sensível, com mapeamento de produtores de metadata.

**Complexidade:** Média. **Dependências:** Mère e matriz de diagnóstico.

**Efeitos colaterais:** Omitir metadata usada na UI pode quebrar diagnóstico; enumerar campos antes, sem ler dados pessoais reais.

**Testes necessários:** Fixtures com CPF+telefone/texto, arrays/metadata, erro de permissão; garantir ausência de campos no JSON.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## AMB-001

**P1 — Prontidão do DEV não demonstrada: SQL indisponível**

**Categoria/estado:** Limitação confirmada. Módulo: Supabase DEV.

**Evidências:** MCP list_projects ACTIVE_HEALTHY para lwsahhiivxewvwlctppx;3 execute_sql ECONNREFUSED; get_issues checks unavailable/hibernated.

**Atual:** ProjetoDEV separado existe; branches/Edge vazios; não foi possível obter catálogo atual.

**Consequência prática:** Não é seguro iniciar futura migration/fixture assumindo paridade; ausência de issues não significa ambiente aprovado.

**Recomendação:** Plano de preparação no documento AMBIENTES; obter disponibilidade sob autorização própria e comparar sem reset, preservando trabalhoSGI.

**Complexidade:** Média/crítica. **Dependências:** Responsável do DEV e projeto SGI.

**Efeitos colaterais:** Acordar/restaurar ou sincronizar altera ambiente e está fora desta autorização.

**Testes necessários:** CatálogosREADONLY, diff estrutural, Auth/Storage/integrações de teste e ensaio isolado.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## AMB-002

**P1 — Histórico local e remoto não é uma sequência reaplicável automaticamente**

**Categoria/estado:** Divergência confirmada. Módulo: Migrations / Release.

**Evidências:** 148 arquivos locais;117 registrosPROD;45 nomes só locais,14 só remotos e50 versões diferentes entre nomes coincidentes; evidencias-prod-metadados-20261208.json.

**Atual:** Há migrations antigas numéricas, nomes remotos distintos e mudanças publicadas fora deste checkout.

**Consequência prática:** Um push automático pode reaplicarSQL, colidir ou omitir dependência; diferença de versão não é prova de falta de objeto.

**Recomendação:** Manifesto de equivalência por conteúdo/objeto e baselines; migrations incrementais aprovadas só para diferenças confirmadas; sem repair/reset automático.

**Complexidade:** Grande/crítica. **Dependências:** DEV, SGI, Promoções e base de release.

**Efeitos colaterais:** Tentar imporPROD aoDEV pode apagar evoluçãoSGI; não copiar dados/credenciais.

**Testes necessários:** Schema diff e assinatura/hash/ACL de funções; aplicação em clone local vazio e restauração.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## QA-001

**P1 — Baseline TypeScript/lint/testes está vermelho**

**Categoria/estado:** Falhas confirmadas nas verificações locais. Módulo: Qualidade / Testes.

**Evidências:** evidencias-typecheck.txt; evidencias-lint.txt; evidencias-testes.json.

**Atual:** tsc17 erros em testes; lint13 erros/56 avisos; Vitest4609passam,19falham,33pulados em319arquivos; nenhum código foi alterado nesta etapa.

**Consequência prática:** Pipeline não é um gate confiável sem distinguir falhas conhecidas e novas; aprovação futura deve exigir regressão zero e saneamento acordado.

**Recomendação:** Corrigir falhas por causa/contrato em entregas independentes aprovadas, sem mudar regra operacional para fazer fixture passar.

**Complexidade:** Média. **Dependências:** Owners Mère/Prancheta/Datas/Hub/Auth.

**Efeitos colaterais:** Atualizar expectativas sem validar regra mascara regressão; separar mocks incompletos de lógica incorreta.

**Testes necessários:** Reexecutar suites afetadas e full suite após correção; casos descritos em VERIFICACOES.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## QA-002

**P2 — Teste unitário de agenda usa refreshOAuth real com credenciais sintéticas**

**Categoria/estado:** Problema confirmado na infraestrutura de testes. Módulo: MóduloDatas.

**Evidências:** `src/lib/procurar-datas/motor/agenda-real-helper.test.ts:15`; `src/lib/procurar-datas/motor/agenda-real-helper.ts:99`.

**Atual:** Mock de googleapis não cobre OAuth2Client.refreshAccessToken; oito casos falham antes de atingir planilha mockada.

**Consequência prática:** Suite marcada unitária depende de fronteira externa e credenciais não reais; não fornece evidência de integração Google.

**Recomendação:** Injetar/mockar autenticação/transporte no teste; bloquear rede inesperada em unitários e separar integração opt-in.

**Complexidade:** Pequena/média. **Dependências:** Preservar procedimento Google do repositório.

**Efeitos colaterais:** Não fornecer credencial real para fazer unitário passar; não chamar rede nas suites comuns.

**Testes necessários:** Credenciais ausentes, refresh falha/sucesso simulado, gid e erroSheets, rede inesperada bloqueada.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## QA-003

**P2 — Build depende de Resend no import e de download de fontes**

**Categoria/estado:** Limitação confirmada. Módulo: Build / Configuração.

**Evidências:** `src/lib/email/resend.ts:3`; `src/app/layout.tsx:2`; evidencias-build.txt.

**Atual:** Build com dependências físicas compilou em69s e passou à coleta de páginas, então falhou sem RESEND_API_KEY; tentativa com valores sintéticos parou em fonte remota Caveat.

**Consequência prática:** Build completo não foi validado nesta etapa; erro de ambiente não comprova defeito no deploy atual.

**Recomendação:** Inicialização tardia/validação explícita do serviço de email onde usado, e build reprodutível com política de fontes aprovada; nenhuma alteração aplicada.

**Complexidade:** Pequena/média. **Dependências:** CI/ambiente isolado; não copiar secretsPROD.

**Efeitos colaterais:** Não alterar aparência/fontes ou comportamento de envio por conveniência do build.

**Testes necessários:** Build isolado, import semsecret, chamada de email semconfig com erro controlado e fontes disponíveis.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## QA-004

**P1 — Não há testes dedicados dos resolvedores módulo/janela nem cobertura de linhas configurada**

**Categoria/estado:** Lacuna confirmada de cobertura. Módulo: Autorização / UI / SQL.

**Evidências:** vitest.config.ts inclui src/**/*.test.ts, environment node; `src/lib/auth/module-access.ts`; `src/lib/auth/access-window.ts`; inventário de arquivos de teste.

**Atual:** Há testes de catálogo/Hub/custos/bootstrap e muitas suites de handlers/helpers, mas não module-access.test.ts/access-window.test.ts; sem provider de coverage ou runnerE2E no package.

**Consequência prática:** Mudar autorização central sem tabela de verdade e integraçãoSQL deixa grande risco de regressão; número de testes não equivale a cobertura.

**Recomendação:** Criar testes de decisão, erro/overrides/janelas, contratosUI/API/SQL e E2E sintético de capacidades antes de migrar módulos.

**Complexidade:** Média/grande. **Dependências:** Arquitetura e ambiente isolado.

**Efeitos colaterais:** Não inferir cobertura0% nem instalar ferramentas/atualizarlock nesta etapa.

**Testes necessários:** Casos descritos em ARQUITETURA e regressão de cada capacidade; E2E por perfil/unidade.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## DEP-001

**P1 — npm audit de produção retornou23 entradas, incluindo2 críticas**

**Categoria/estado:** Advisories confirmados no inventário; explorabilidade não avaliada. Módulo: Dependências.

**Evidências:** evidencias-npm-audit.json; package-lock.json; npm audit --omit=dev --json,08/12/2026.

**Atual:** Registry reporta2critical/11high/10moderate; diretas incluem next, node-forge, google-auth-library e resend.

**Consequência prática:** Exige triagem defensiva por caminho realmente utilizado; advisory não prova exploração nem incidente na aplicação.

**Recomendação:** Revisar advisories e alcançabilidade, escolher upgrade compatível com testes e autorização separada; sem npm audit fix.

**Complexidade:** Média/grande. **Dependências:** Gate de dependências, regressão Auth/Next/XML/email e publicação.

**Efeitos colaterais:** AtualizaçãoNext/SSR/SDK pode alterar contrato; não adotar versão apenas por recomendação automática.

**Testes necessários:** Build/testes/fluxos críticos e comparação de lock emPR próprio, avaliação especializada se necessário.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## DB-001

**P2 — Advisors reportam7 funções definer chamáveis por anon e12 search_path mutável**

**Categoria/estado:** Alertas de metadados confirmados; impacto contextual. Módulo: RLS / Funções.

**Evidências:** evidencias-advisors-20261208.json; definições/ACL em evidencias-prod-metadados-20261208.json.

**Atual:** Funções incluem helpers deAuth; algumas só retornam booleano e validam JWT, outras recebememail. RLS sempolicy em62tabelas inclui tabelas intencionalmente server-only.

**Consequência prática:** Não tratar todos os alertas como vulnerabilidade nem todos os62como falha; contratos precisam de avaliação individual.

**Recomendação:** Revisar função por função/grant/search_path e chamadores; manter server-only fechado; atividade especializada separada para dúvidas que excedam revisão defensiva.

**Complexidade:** Média/crítica. **Dependências:** Auth e schema real; aprovar endurecimento com regressão.

**Efeitos colaterais:** Revogar helpers sem olhar policies pode quebrar login/RLS; não habilitarpolicy genérica para silenciaradvisor.

**Testes necessários:** Testes convencionaisSQL isolados por role/NULLJWT, grants e paridade das policies; sem testes ofensivos.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.

## CON-012

**P1 — Falha na criação de itens ou volumes ainda termina em201 sucesso**

**Categoria/estado:** Problema confirmado de conclusão parcial. Módulo: Criação de Recebimento.

**Evidências:** `src/app/api/recebimento/route.ts:466`; ramos riError/volError e retorno final do POST.

**Atual:** Após criar recebimento e vínculos, o loop de itens continua em riError e somente registra volError; contadores são enviados ao log, mas o endpoint devolve201 com id e sucesso.

**Consequência prática:** Uma falha parcial de banco deixa recebimento criado com item/volume faltante enquanto a UI navega como criação concluída. Não foi provocada falha em dado real.

**Recomendação:** Criar recebimento/vínculos/itens/volumes numa transação idempotente com validação completa; falha aborta o conjunto ou retorna estado parcial explícito recuperável, conforme decisão operacional aprovada.

**Complexidade:** Grande/crítica. **Dependências:** CON-005 e regras de agrupamento SKU/NF normal/OS/avulso; aprovação específica e SQL isolado.

**Efeitos colaterais:** Não alterar agrupamento/ref/volumes nem duplicar recebimento em nova tentativa após resposta incerta.

**Testes necessários:** Falhar criação de item e lote de volumes, criar apenasOS, agrupar múltiplasNFes, repetir pedido depois de timeout; garantir conjunto íntegro ou estado parcial explícito e sem duplicação.

**Medição/validação:** Não aplicável a latência; medir conformidade do comportamento.
