# Desempenho e carregamento sob demanda

## Entrega D-021 — isolamento, sem medição PROD

| Recorte | Evidência antes/depois | Limite |
|---|---|---|
| DES-001 |20 cartões fechados:20 GETs de detalhe derivados do código anterior→zero observados; expandir um→um GET |17 testes de GET incluem normal/OS/avulsos e legado33; SKU em lote somente quando a divergência exige classificar avulso |
| DES-003 |Histórico integral→somente telefones/tickets vinculados e deduplicados |Mesma informação pertinente; ganho de TTFB não medido |
| DES-004 |Resumo fazia três carregamentos opcionais→zero; IA primeiro faz análise+elegibilidade; Histórico posterior reutiliza status |Oito cenários desktop/mobile, abort de venda anterior e escopos negados; primeira expansão paga seu custo |
| DES-005 |Seis leituras-base→três globais/quatro com filtro, economia global preservada |Paginação completa agrega chamadas por volume; fixture1501/paridade |
| DES-007 |60s com detalhe:13 lista+13 detalhe derivados do fluxo antigo→13+um observados |Mantém5s, single-flight, versão e edição; não é endpoint de status leve |

Metodologia/limites e scripts em [CONTINUIDADE-D021.md](CONTINUIDADE-D021.md). Nenhum percentual, p95 ou melhora de latência foi inferido dessas contagens. DES-002 aguarda fechamento consistente e ordem de aprendizado SKU; índices e hipóteses permanecem sem alteração.

## Entrega D-020

- AUT-006: duas instâncias anteriores (Sidebar e Início) disparavam buscas independentes. Provider/store existentes agora compartilham a consulta; browser autenticado real no DEV observou **1 GET inicial**. Erro/logout/troca de identidade descartam a projeção; foco/evento administrativo revalidam. Backend relê por requisição, sem cache persistente de autorização.
- DES-006: Hub mantém 60s visível. Teste de relógio controlado: 11 chamadas em 10min visíveis incluindo a inicial, **zero chamadas adicionais** nos 10min ocultos, uma imediata ao retornar. Consulta lenta não se sobrepõe a outro tick/foco. Não mede TTFB, latência real ou notificações externas.
- Loader global usa validação estrutural do DTO sem importar o catálogo administrativo completo em cada página. Nenhuma biblioteca nova ou fonte foi substituída.

Demais oportunidades abaixo continuam pendentes; não se alegam percentuais ou melhoria de tempo de carregamento.


Nenhuma otimização aplicada e nenhum percentual de ganho inventado. Evidência estática confirma consultas/cadências/volumes transferidos potencialmente; latência real de abertura, render e interação ainda não foi medida em ambiente autenticado isolado. IDs completos, risco, complexidade e testes estão em ACHADOS.

## Oportunidades fundamentadas

| ID | Página/fluxo | Desperdício confirmado | Mudança recomendada | Impacto esperado e risco | Como comparar |
|---|---|---|---|---|---|
| AUT-006 | Global, Início e Pedidos | GET de permissões por instância; não há deduplicação/atualização no hook | Provider com versão e contexto por requisição | Menos leituras repetidas; cache não pode manter concessão revogada | Contagem de requests/queries; revogação em sessão aberta |
| DES-001 | /recebimento | Cada cartão fechado busca detalhe completo no mount | Resumo de divergência em lote; detalhe ao expandir | Reduz N requests por página; preservar OS/normal | 0/1/20 fechados, requests/bytes/tempo até cartões úteis |
| DES-002 | Finalização | Volumes por item e catálogo SKU completo por item | Leitura agrupada e mapa de referências uma vez, junto de CON-005 | Reduz rede proporcional a itens; exige equivalência de volumes/SKU | Queries/duração por etapa com 1/50/200 itens sintéticos |
| DES-003 | SGI vendas | Histórico de todos os telefones em cada página | Filtrar telefones necessários em lote | Menos linhas/bytes; DDI/identidade devem permanecer corretos | Mesmas vendas/contatos, bytes e vínculo igual |
| DES-004 | Modal SGI | Status IA/sync/agenda iniciados ao abrir, mesmo sem explorar seções | Lazy por seção/capacidade, preservar resumo | Menos cargas opcionais; primeira expansão pode ficar mais lenta | Medir abrir resumo e expandir cada seção separadamente |
| DES-005 | Performance Datas | 3 leituras search audit,2 geocoding,1 geocache; agregação em memória sem range | Reaproveitar recortes equivalentes ou RPC agregada | Menos rede e evita agregados truncados; filtros divergem entre blocos | Paridade exata com limite REST e dados grandes; requests/bytes |
| DES-006 | Hub/Vendas | Poll 60 s continua oculto | Visibilidade/foco e single-flight após validar frescor exigido | Menos leituras ocultas; manter retomada imediata | 10 min visível/oculto e idade ao foco |
| DES-007 | Gestão Pedidos | Poll de lista e detalhe 5 s simultâneos com pendência SGI | Estado leve compartilhado por pedido e proteger edição | Menos respostas completas, sem perder confirmação |60 s pendente com/sem detalhe e resposta lenta |
| DES-008 | Classificação SGI |3 pares de índices idênticos | Consolidar só após revisão de dependência e autorização DDL | Menos espaço/manutenção; ganho de tela não medido | Definições/planos/tamanho e workload local |
| CON-008 | SGI cards | Agregados repetem leitura não paginada e falha vira vazio | Agregação equivalente e estado explícito de erro | Eficiência e confiabilidade; preservar metodologia SGI | Erro isolado/limite REST e amostras operacionais autorizadas |

Não foi observada ausência genérica de índices: índices de data/foreign keys relevantes já existem e três planos estimados selecionaram índices existentes. FKs sem índice e índices sem uso no advisor são hipóteses de oportunidade, não ordens de DDL.

## Carregamentos que já seguem demanda e devem ser preservados

- Agendamentos, Chamados, Inteligência Comercial e Performance Datas pesquisam a partir da ação do filtro; não carregar histórico integral no mount por uniformização.
- Recebimento usa TabsContent/Radix sem forceMount; as outras três abas não devem ser descritas como quatro cargas simultâneas. A lista principal ainda é buscada ao autorizar, inclusive se a navegação inicial usa hash de outra aba. O problema confirmado é o detalhe por cartão, não todas as abas antecipadas.
- Registros carrega somente a aba permitida/ativa e restaura filtros/página, sem disparar pesquisa ao digitar (`RegistrosPageClient.tsx:774`).
- Promoções vigentes consulta quando o diálogo abre, revalida com foco/visibilidade e 5 min, mantém URLs/assinatura quando frescas (`PromocoesMesDialog.tsx:37`). Esse comportamento evita recriar visualizadores sem necessidade.
- Pedidos abre detalhes sob demanda, usa paginação, AbortController e versão em vários fluxos. Não trocar tudo por um cache global sem escopo.
- Fluxo Lojas já tem abort, single-flight, refresh 5 min e verificação de visibilidade (`PageClient.tsx:115`); não aplicar a recomendação de Hub como se faltasse ali.
- Campos de custo em Pedidos já são omitidos da resposta para os perfis restritos. Otimização deve preservar seleção/DTO seguro, não carregar custo e esconder depois.

## Protocolo de medição antes/depois

Após preparar DEV, usar a mesma base de código/fixtures, perfil, filial, navegador, rede e estado de cache. Registrar cenários frios e quentes separadamente; repetir amostras suficientes para dispersão e relatar mediana/p 95 com tamanho de amostra, sem chamar uma execução de percentil.

Medir: navegação até resumo útil, requests/bytes, TTFB por endpoint, queries/linhas no servidor, duração de integração, primeira expansão de aba/modal, clique até confirmação persistida, long tasks e commits React. Registrar falha/timeout e versão, não payload pessoal. Comparar filtros que retornam 0/20/100/500 itens, telas ocultas/foco e duas sessões quando houver concorrência. O p 95 não pode misturar ambientes/datasets diferentes.

As otimizações devem manter resultados, escopo e feedback. Medir lazy load inclui o custo que migrou para a primeira expansão; não declarar melhoria somente porque a página fez menos trabalho antes de o usuário abrir a seção. Não colocar a decisão de autorização em cache por tempo arbitrário para melhorar TTFB.

Hipóteses DES-009/010 só entram em implementação se o profiler/plano ou medição mostrar impacto. Não dividir componente grande, memoizar tudo, adicionar índice ou remover biblioteca apenas por tamanho/nome.
