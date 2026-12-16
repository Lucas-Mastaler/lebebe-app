# Continuidade D-021/D-022/D-023

09/12/2026. Relatório do candidato integrado, em fechamento. PR #4 permanece Draft e com deploy automático bloqueado. A autorização de publicar é condicional, por pacote; versões e produção são registradas separadamente em RELEASES-CONTROLADAS.md.

## Permissões e contratos preservados

O mesmo resolvedor atende **75 capacidades integradas**:21 dos lotes4A–4C anteriores,12 Pedidos,14 Atendimento,13 Comercial/Datas e15 Recebimento. Entradas equivalentes são deduplicadas apenas na seleção; dependências por entrada continuam avaliadas pelo resolvedor central. Entrada ambígua/inválida nega com503 antes de consultar o banco. A projeção inclui capacidades por entrada, sem ocultar um módulo inteiro quando somente uma ação secundária é negada. Whitelist Matic acompanha a identidade Auth confiável.

4D preserva autoria/unidade/status/versão/idempotência e omissão de custo no servidor. Anexos negados não são consultados nem incluídos nos joins. D-013 mantém a transição pendente em legado.4E inclui Ficha/Registros/Clientes/Fluxo, rascunhos, crianças e negociações; comparação de crianças usa multiconjunto completo de pares id/nome, preservando reordenação e duplicatas antigas sem permitir trocar uma criança por outra repetida. Origem inválida continua negada antes de autorização/banco no Fluxo.

4F integra páginas/handlers de SGI/Datas, sem alterar motor, OSRM, ranking, frete ou metodologia comercial. Datas é Frente0/Controle. Configuração/laboratórios e células P permanecem legados.4G acrescenta capacidades após os guards atuais, sem substituir whitelist, RLS ou regras de volumes/timer/pausas/SKU/Sheets/Calendar. Um contexto por requisição atende as capacidades múltiplas do mesmo handler.

Fora do gate explícito de isolamento DEV, a integração funcional retorna ao legado. Não foi habilitada comparação/aplicação global nem concedido direito a usuário real. D-004/D-007/D-013, whitelist, custos e decisões pendentes continuam preservados. EditorCapacidades e ui/* não foram redesenhados.

## Correções e limites

| Achado | Entrega nesta continuidade | Limite real |
|---|---|---|
| CON-001 | Recorte de perfil/permissões/janelas: RPC aditiva com auditoria no mesmo commit, revisão de estado e409; editor mantém edição no conflito | Demais rotas legadas de vínculos/unidades/role/status/adicionar usuário permanecem não atômicas. Cliente antigo sem revisão ganha atomicidade, mas não proteção de lost update |
| CON-002 | Seleção com id/revisão, descarte de respostas antigas e save bloqueado até carregar o perfil correspondente | Homologação local com componente real/fixture; não é alteração administrativa real em PROD |
| CON-003 | Pendências OS pertencem à página, sobrevivem ao card desmontado; finalizar aguarda confirmação; erro exige reconciliação explícita | Não repetir gravação incerta automaticamente |
| CON-004 | RPC OS com lock pai→OS e CAS opcional de timestamp/quantidade; divergência isolada não concede conferência de quantidade | Chamadores antigos sem precondição e DML direto mantêm comportamento legado; finalização ainda precisa do contrato global CON-005 |
| CON-005/006 | Contrato proposto de finalização local consistente e registro/reconciliação de efeitos externos; falhas de integrações regredidas | Não implementado o fechamento atômico/outbox. Sheets continua best-effort; append incerto não pode ser repetido sem reconciliação |
| CON-008 | Paginação estável por id, count exato, falha explícita de agregado; paridade com2.507 documentos sintéticos | Sem snapshot transacional entre páginas sob escrita concorrente; identidade SGI por filial não foi promovida |
| CON-010 | Catálogos administrativos distinguem erro de lista vazia; retry explícito e geração por recurso descarta sucesso/erro antigo | Não substitui auditoria transacional das demais ações legadas |
| CON-011 | Sessão/bloqueio/evento/recibo de operação na mesma transação; chave de operação no cliente evita repetição concorrente/incerta | Outros writers/webhooks não ganharam automaticamente CAS ou deduplicação de entrega |
| CON-012 | Criação pai/NFs/itens/volumes/recibo atômicos e idempotentes por ator/operação; falha prévia NFe/SKU aborta | Reabrir modal gera nova operação; mudança do agrupamento após resposta incerta causa409, sem reconciliação automática |
| PRIV-001 | DTO de12 campos na listagem automática, metadata/grupos projetados, documento mascarado antes da resposta | Não altera retenção/cache da Prancheta nem afirma eliminar todo dado pessoal necessário à operação |

CON-001 tem ensaio PostgreSQL/PGlite e browser próprios; aplicação DEV/resultado final são registrados no STATUS. Não considerar o achado globalmente resolvido por esse recorte. O tratamento do último superadmin não foi contornado.

Ensaio adicional MCP DEV com dois requests disparados a300ms: PIDs distintos, uma escrita aceita/uma revisão obsoleta recusada (equivalentes SQL200/409), uma concessão e uma auditoria. Os timestamps não se sobrepuseram; portanto CAS serial real aprovado, **lock concorrente não demonstrado**. A evidência verificacoes-con001-concorrencia-d023.json conserva essa limitação. Limpeza dirigida dos dois atores sintéticos sem Auth, perfil, concessão e auditoria: todos zero, último superadmin preexistente intacto. As seis fases SQL também passaram ensaio PGlite local que exige rejeitar falsa prova de concorrência e impede setup/cleanup sem baseline seguro.

## Desempenho medido em cenários isolados

- DES-001:20 cartões fechados geravam20 GETs de detalhe derivados do fluxo antigo; fixture com componentes reais observou zero. Expandir um gera um GET. GET da lista projeta divergências normal/OS/avulso, com17 casos de paridade; avulso legado só é excluído do indicador com confirmação SKU, como no detalhe. Totais/progresso/POST preservados. Uma leitura SKU em lote só ocorre se necessária à classificação de divergências avulsas.
- DES-003: histórico comercial consulta somente telefones/tickets vinculados, deduplicados e normalizados conforme o contrato existente. Histórico e interações compartilham a etapa paralela após os vínculos. Fixture com10ms por consulta:8 requests,1.000→2 linhas de histórico,40→40ms de caminho crítico; a extração intermediária serial de50ms foi corrigida. Não é TTFB PROD.
- DES-004: resumo do detalhe abre com zero consultas opcionais. IA primeiro carrega análise+elegibilidade quando autorizado; abrir Histórico depois reutiliza status, sem GET duplicado. Somente leitura/sem conversa não busca elegibilidade de execução. Troca de venda aborta resposta antiga; não habilita IA da venda nova com status anterior. Primeira expansão arca com seu carregamento.
- DES-005: seis leituras-base de performance tornam-se três globais/quatro com filtros específicos, preservando economia global; paginação de1.501 registros regredida. Não é contagem fixa de requests para qualquer volume.
- DES-007: no cenário de60s com detalhe e pendência SGI, o fluxo anterior implica13 lista+13 detalhe; fixture observou13 lista+um detalhe inicial. Mantém5s, single-flight, atualização por versão e edição local. Endpoints continuam devolvendo respostas completas; não foi criado endpoint leve novo.

Não foram medidos ganho percentual, TTFB/latência PROD ou p95. DES-002 depende do fechamento consistente/ordem de aprendizado SKU. Índices DES-008 e hipóteses DES-009/010 não foram alterados sem medição/contrato próprio.

## Migrations e recuperação DEV

Alvo exclusivo confirmado MCP: `lwsahhiivxewvwlctppx`. Sem reset/repair/replay ou sincronização histórica.

| Arquivo | Registro DEV | Contrato e pós-check |
|---|---|---|
| 20261209205740_salvar_recebimento_os_com_versao.sql | 20261209210532 | INVOKER; authenticated somente, anon/service sem EXECUTE; CAS opcional compatível |
| 20261209210506_atendimento_automatico_controle_transacional.sql | 20261209211907 | INVOKER service-only; recibos com RLS, sem browser policies; zero recibos de teste |
| 20261209210453_criar_recebimento_atomico_idempotente.sql | 20261209212121 | INVOKER authenticated-only; schema privado não exposto, recibo por ator/operação com RLS; zero recibos de teste |
| environments/supabase-dev/.../20261209212342_dev_preparar_conferencia_recebimento.sql | 20261209212815 | Função canônica de conferência ausente no DEV; preflight impede sobreposição; nenhum replay ou dado alterado |
| 20261209215513_perfis_legados_transacionais.sql | 20261209220536 | Duas funções privadas + wrapper público, todos INVOKER/service-only/search_path vazio; ator revalidado e auditoria atômica; zero mudanças de grants/perfis |

Recuperação ensaiada: rollback transacional de escrita falhada, repetição idempotente da mesma operação, conflito de payload/versão e limpeza dirigida de fixture. Rollback do aplicativo mantém schema aditivo e dados. Não equivale a restore nativo de banco ou reversão de efeito comercial. CON-001 novo tem pacote separado, sem levar automaticamente schema privado da fundação ao PROD.

Hash das funções SGI antes/depois dos cinco aditivos: `bd49b7f44208a1081b71109702e276ba`, agregando pg_get_functiondef ordenado por namespace/nome/oid, somente prokind=f. A fórmula difere do hash histórico D-020; não comparar os dois como prova de drift.

Limitação DEV de tempo manual: a duração direta é payload consolidado em timer_segundos_totais; não existe nova coluna timer_duracao_manual_segundos. A constraint DEV exige início/fim quando tempo_correcao_manual=true, divergindo desse caminho direto. Não foi removida/relaxada para fazer homologação passar.

## Integrações e homologação

Promoções usou o repositório real e Storage DEV privado, IDs/pastas reservados por UUID. Create/upload/download assinado e hash dos bytes, negação pública, edição/substituição/exclusão passaram. Falha injetada antes da linha de arquivo compensou DB/Storage; falha de remoção gerou pendência e a reconciliação real removeu objeto e pendência. Limpeza dirigida: zero objetos/linhas reservados. Não é teste de operador autenticado: o acesso do repositório/Storage foi medido separadamente do Auth.

Ensaio posterior fechou a integração HTTP Next real com Auth DEV sintética normal e cookies SSR apenas em RAM: GET permissões200 com as quatro capacidades, POST Promoções201, GET200, PATCH título200, PATCH substituição PDF200, DELETE200, GET final404. Criado_por foi conferido contra o ator e os bytes privados/SHA verificados. Checkout exclusivo injetou somente gerador privado de três UUIDs reservados; nenhum mock de Auth, sessão ou Storage. Não é UI/produção e a fonte da fixture não integra o candidato. MCP confirmou zero Promoções/arquivos/pendências/objetos e zero Auth/perfil/usuário/grants/reservas após cleanup dirigido; escopo expirado. Evidência sanitizada verificacoes-promocoes-http-d023.json.

Auth DEV comum: identidade sintética normal, cookies SSR só em RAM, seis negações autenticadas, projeção por entrada/whitelist, duas concessões temporárias e revogação na mesma sessão. Sem comandos de provedores. Perfil/usuário/Auth/grants/janelas/vínculos/reservas removidos e escopos expirados.26 modos globais legados e constraint contra aplicação preservados. Resta somente a linha em quarentena herdada D-020, sem identidade Auth/perfil/grants/reserva; trigger de último superadmin intacto.

4A usa handlers reais com Auth/provedores simulados.4C testa seis comandos Hub, confirmação409 e timeout sem retry; DigiSac cobre fechado/aberto/incerto, falha local após efeito e respostas concorrentes invertidas de alvos distintos. Não demonstra idempotência do mesmo chamado nem entrega durável: o caminho existente não tem claim/CAS para isso. Nenhuma mensagem/conexão operacional foi usada.

Browser local: componentes reais desktop/mobile em Pedidos/Novo/Clientes/Fluxo, Recebimento lista/OS, Comercial e administração. Erros de página zero nos cenários relatados; aviso Radix preexistente no fixture Recebimento permanece identificado. Capturas d021/d022 e scripts estão neste projeto/scripts/permissoes. Mocks, browser local, Auth DEV e provedor operacional são evidências distintas.

## Preparação de ativação

`preparar-publicacao.mjs` gera proposta local das75 capacidades e quatro perfis ativos da matriz histórica, sem env/SDK/banco. C/B/R exigem evidência; R mantém restrição; P e pendências do catálogo são omitidos, nunca viram false. Matriz histórica não prova equivalência de cada usuário real.

O ensaiador puro exige ambiente isolado, SHA, versão, revisão, canário, lote e expiração; sem plano usa legado. P por perfil/canário mantém legado, snapshot é relido por operação e não há cache de autorização. Divergência registra legado original e decisão nova. Não há conexão runtime de ativação operacional e nenhum dado foi carregado no banco.

## Validação e publicação

Checks finais do candidato integrado fixados ao código `eb5dcdf8e5f5dcd2992359f2938d061bc878f538`: **5.103 aprovados/zero falhas/oito não executados**, lint zero erros/59 avisos,14 testes Node aprovados e build completo Next16.5.1 com TypeScript aprovado. Evidência sanitizada em verificacoes-continuidade-d021.json. Rodada geral intermediária teve falhas de fixture/guard transitivo/import de SDK pesado; corrigidas por causa, sem elevar timeout ou remover assertions no teste final. Guardas de negação agora mockam os provedores externos e comprovam que não foram chamados. Os contratos positivos seguem em suítes próprias.

A1 antigo:4.575 aprovados/zero falhas/oito não executados, lint zero erros/60 avisos, TypeScript e build aprovados. O recorte runtime A tem bateria própria aprovada com Next16.5.1 e linter preservado; o ensaio conjunto de linter novo permanece bloqueado por137 diagnósticos adicionais. A foi publicada pela PR5 e pós-validada; B tem pacote independente. Migrations PROD, SHAs de release e pós-publicação, quando existirem, são registrados em RELEASES-CONTROLADAS.md.

Pendências reais: partes restantes CON-001, CON-005/006/DES-002, constraint de tempo manual DEV, homologação Matic representativa e concorrência com duas conexões PostgreSQL reais; provedores operacionais/sandbox, SGI por filial, regras D-004/D-007/D-013, whitelist/custos e ativação por usuários reais. Nenhuma dessas lacunas é substituída pelo aceite pessoal da interface.
