# Cobertura da investigação

Referência: 08/12/2026. Todos os 40 arquivos page.tsx têm seção individual em INVENTARIO-TELAS, com filhos, ações, dados, backend, acesso e fontes. O rastreio AST processou 743 arquivos fonte e indexou 189 arquivos de API. Extração automática é apoio de rastreabilidade, não prova de execução ou leitura semântica exaustiva de cada linha.

## Critério e limites por frente

| Frente | Cobertura realizada | Limite real |
|---|---|---|
| A — Permissões | Resolução central, usuário/perfil/módulo/override/janela/menu, administração, custos, unidades/autoria e gates críticos lidos; inventário individual de telas e matriz de capacidades; schema PROD real | Comparação DEV atual impedida; drift de release Promoções permanece; nenhuma homologação dos direitos novos ou política futura aprovada. |
| B — Desempenho | Fluxos de carregamento/abas/modais/polling, seleções/paginação/agregação, loops e índices relacionados; oportunidades confirmadas e hipóteses separadas; três EXPLAIN sem ANALYZE | Sem HAR/Profiler/INP/latência autenticada antes/depois; implementação não existe, portanto ganho não pode ser declarado. |
| C — Confiabilidade | Erros/versão/concorrência/persistência parcial nos caminhos relevantes, testes convencionais, SQL isolado, advisors e dependências | Não é auditoria ofensiva nem certificação; falhas externas/cargas operacionais reais não foram reproduzidas. |
| Ambientes | PROD: catálogos, constraints, índices, funções/ACL, triggers/policies, estrutura Auth, buckets e histórico; DEV identificado e conexão verificada | SQL DEV indisponível; providers/redirects Auth e todos os objetos do Storage não foram inspecionados; nenhuma comparação estrutural DEV atual concluída. |

## Páginas, uma a uma

| Tela | Rota | Levantamento funcional | Profundidade/limite |
|---|---|---|
| TEL-001 | `/` | 1 capacidades/fluxos | Página, filhos, consultas e ações/guards mapeados; validação estática e testes disponíveis, sem fluxo autenticado em navegador. |
| TEL-002 | `/inicio` | 1 capacidades/fluxos | Página, filhos, consultas e ações/guards mapeados; validação estática e testes disponíveis, sem fluxo autenticado em navegador. |
| TEL-003 | `/acesso-negado` | 1 capacidades/fluxos | Página, filhos, consultas e ações/guards mapeados; validação estática e testes disponíveis, sem fluxo autenticado em navegador. |
| TEL-004 | `/fora-do-horario` | 1 capacidades/fluxos | Página, filhos, consultas e ações/guards mapeados; validação estática e testes disponíveis, sem fluxo autenticado em navegador. |
| TEL-005 | `/login` | 1 capacidades/fluxos | UI, callback/convite/recuperação e APIs de entrada lidos; sem sessão real, email ou alteração de credencial. |
| TEL-006 | `/agente` | 1 capacidades/fluxos | UI, callback/convite/recuperação e APIs de entrada lidos; sem sessão real, email ou alteração de credencial. |
| TEL-007 | `/convite/[token]` | 1 capacidades/fluxos | UI, callback/convite/recuperação e APIs de entrada lidos; sem sessão real, email ou alteração de credencial. |
| TEL-008 | `/definir-senha` | 2 capacidades/fluxos | UI, callback/convite/recuperação e APIs de entrada lidos; sem sessão real, email ou alteração de credencial. |
| TEL-009 | `/recuperar-senha` | 1 capacidades/fluxos | UI, callback/convite/recuperação e APIs de entrada lidos; sem sessão real, email ou alteração de credencial. |
| TEL-010 | `/resetar-senha` | 1 capacidades/fluxos | UI, callback/convite/recuperação e APIs de entrada lidos; sem sessão real, email ou alteração de credencial. |
| TEL-011 | `/agendamentos` | 1 capacidades/fluxos | Página, filhos, consultas e ações/guards mapeados; validação estática e testes disponíveis, sem fluxo autenticado em navegador. |
| TEL-012 | `/horarios-agendamentos` | 1 capacidades/fluxos | Página, filhos, consultas e ações/guards mapeados; validação estática e testes disponíveis, sem fluxo autenticado em navegador. |
| TEL-013 | `/dashboard` | 1 capacidades/fluxos | Página, filhos, consultas e ações/guards mapeados; validação estática e testes disponíveis, sem fluxo autenticado em navegador. |
| TEL-014 | `/chamados-finalizados` | 2 capacidades/fluxos | Página, filhos, consultas e ações/guards mapeados; validação estática e testes disponíveis, sem fluxo autenticado em navegador. |
| TEL-015 | `/digisac/finalizacoes-automaticas` | 7 capacidades/fluxos | Página, filhos, consultas e ações/guards mapeados; validação estática e testes disponíveis, sem fluxo autenticado em navegador. |
| TEL-016 | `/inteligencia-comercial` | 8 capacidades/fluxos | Lista/indicadores/detalhe/observações/sync/IA/agenda e queries/policies lidos; SGI primário e integrações não foram recalculados com dados reais. |
| TEL-017 | `/hub-vendas` | 5 capacidades/fluxos | Página, filhos, consultas e ações/guards mapeados; validação estática e testes disponíveis, sem fluxo autenticado em navegador. |
| TEL-018 | `/pedidos-personalizados/novo` | 5 capacidades/fluxos | Formulários por fornecedor, gestão, status/anexos/versão/unidades/custo e RPCs mapeados; integração SGI/Storage sem efeitos reais. |
| TEL-019 | `/pedidos-personalizados` | 12 capacidades/fluxos | Formulários por fornecedor, gestão, status/anexos/versão/unidades/custo e RPCs mapeados; integração SGI/Storage sem efeitos reais. |
| TEL-020 | `/pos-venda` | 1 capacidades/fluxos | Página, filhos, consultas e ações/guards mapeados; validação estática e testes disponíveis, sem fluxo autenticado em navegador. |
| TEL-021 | `/pos-venda/importar-nfe` | 1 capacidades/fluxos | Página, filhos, consultas e ações/guards mapeados; validação estática e testes disponíveis, sem fluxo autenticado em navegador. |
| TEL-022 | `/pos-venda/importar-nfe-matic` | 1 capacidades/fluxos | Página, filhos, consultas e ações/guards mapeados; validação estática e testes disponíveis, sem fluxo autenticado em navegador. |
| TEL-023 | `/pos-venda/atendimento-automatico` | 5 capacidades/fluxos | Página, filhos, consultas e ações/guards mapeados; validação estática e testes disponíveis, sem fluxo autenticado em navegador. |
| TEL-024 | `/procurar-datas` | 3 capacidades/fluxos | Frente 0: UI/entradas/saídas, pesquisa/pré-agendamento/diagnóstico/config e contratos dos dossiês; equivalência do motor não reaberta. |
| TEL-025 | `/procurar-datas/auditoria` | 2 capacidades/fluxos | Frente 0: UI/entradas/saídas, pesquisa/pré-agendamento/diagnóstico/config e contratos dos dossiês; equivalência do motor não reaberta. |
| TEL-026 | `/procurar-datas/performance` | 2 capacidades/fluxos | Frente 0: UI/entradas/saídas, pesquisa/pré-agendamento/diagnóstico/config e contratos dos dossiês; equivalência do motor não reaberta. |
| TEL-027 | `/configuracoes/procurar-datas` | 3 capacidades/fluxos | Frente 0: UI/entradas/saídas, pesquisa/pré-agendamento/diagnóstico/config e contratos dos dossiês; equivalência do motor não reaberta. |
| TEL-028 | `/procurar-datas/dev-v2` | 1 capacidades/fluxos | Frente 0: UI/entradas/saídas, pesquisa/pré-agendamento/diagnóstico/config e contratos dos dossiês; equivalência do motor não reaberta. |
| TEL-029 | `/recebimento` | 8 capacidades/fluxos | Conferência normal/OS, criação/finalização, timer/pausas/manual e políticas aprofundados; parser/integrações externas sem execução real. |
| TEL-030 | `/recebimento/[id]` | 10 capacidades/fluxos | Conferência normal/OS, criação/finalização, timer/pausas/manual e políticas aprofundados; parser/integrações externas sem execução real. |
| TEL-031 | `/recebimento/produtos` | 2 capacidades/fluxos | Conferência normal/OS, criação/finalização, timer/pausas/manual e políticas aprofundados; parser/integrações externas sem execução real. |
| TEL-032 | `/atendimento-presencial/prancheta` | 11 capacidades/fluxos | Filhos, autosave/cache/versão, cliente/criança/essenciais/negociação, APIs e guards; SQL de negociação isolado. Sem homologação comercial/visual. |
| TEL-033 | `/atendimento-presencial/registros` | 4 capacidades/fluxos | Filhos, autosave/cache/versão, cliente/criança/essenciais/negociação, APIs e guards; SQL de negociação isolado. Sem homologação comercial/visual. |
| TEL-034 | `/atendimento-presencial/clientes` | 5 capacidades/fluxos | Filhos, autosave/cache/versão, cliente/criança/essenciais/negociação, APIs e guards; SQL de negociação isolado. Sem homologação comercial/visual. |
| TEL-035 | `/atendimento-presencial/fluxo-lojas` | 2 capacidades/fluxos | Filhos, autosave/cache/versão, cliente/criança/essenciais/negociação, APIs e guards; SQL de negociação isolado. Sem homologação comercial/visual. |
| TEL-036 | `/promocoes-do-mes` | 4 capacidades/fluxos | CRUD/arquivos/visualização/limpeza e acesso local analisados; release PROD de view difere do checkout, explicitamente pendente. |
| TEL-037 | `/superadmin` | 9 capacidades/fluxos | Cadastro/vínculos/delegação/perfis/janelas/role/auditoria aprofundados em código e metadados PROD; sem envio de convite ou mudança de usuário. |
| TEL-038 | `/design-system` | 1 capacidades/fluxos | Propósito, gates e operações demonstrativas classificados; não inventariar cada controle de laboratório como direito de negócio. |
| TEL-039 | `/preview-pv-batido` | 1 capacidades/fluxos | Propósito, gates e operações demonstrativas classificados; não inventariar cada controle de laboratório como direito de negócio. |
| TEL-040 | `/atendimento-presencial/prancheta/teste-produtos-essenciais` | 1 capacidades/fluxos | Propósito, gates e operações demonstrativas classificados; não inventariar cada controle de laboratório como direito de negócio. |

## O que não repetir na retomada

Usar INVENTARIO-TELAS/MATRIZ/inventario-funcional para cada lote; ARQUITETURA para o resolvedor; FLUXOS-CRITICOS para contratos operacionais; ACHADOS para causa, fontes e testes; JSON datados para metadados. Reabrir apenas arquivos alterados, divergência concreta ou lacuna listada. As áreas não executadas não devem receber selo de produção validada.

## Investigação que permanece impedida ou fora desta etapa

- Catálogo DEV atual, comparação estrutural completa e avaliação de uso simultâneo: impedidos por conexão SQL recusada. Plano específico em AMBIENTES.
- Equivalência de conteúdo de todas as migrations históricas e comparação com release de 02/12: pendência delimitada, não lista de SQL pronta para aplicar.
- Medição autenticada de render/rede e validação operacional de integração: dependem do ambiente isolado e dos próximos gates; hipóteses não são problemas confirmados.
- Configuração atual de providers/redirect URLs Auth, entrega/expiração de objetos e integração Google/DigiSac/SGI/VPS: não inferidas de metadados de schema.
- Nenhuma frente é declarada implementada, homologada ou validada em produção. O diagnóstico está entregue para revisão com essas limitações visíveis.
