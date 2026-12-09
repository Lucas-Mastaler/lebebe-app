# Interface administrativa — entrega vigente D-018

09/12/2026. **Visual atual aprovado expressamente pelo usuário (D-019). Registro realizado e trabalho parado conforme solicitado.** Build completo aprovado na entrega anterior; homologação autenticada e migração operacional permanecem pendentes, sem autorização para iniciá-las agora. PR #4 em Draft, sem merge/deploy, concessões funcionais em perfis reais ou mudanças PROD.

## 0. Reformulação vigente D-018

### Refinamento vigente — hierarquia e informação em balão

**Remoção de redundância, 09/12:** InformacaoPermissao.tsx não gera mais ajuda com o próprio nome ou uma paráfrase. Retorna null quando não há informação complementar. Apenas criar/editar cliente explica o efeito compartilhado na Prancheta/Clientes, e operar a fila do Hub explica a inclusão da consulta, conforme catálogo/editor-modelo já existentes. Nenhuma regra ou permissão foi alterada. CUA confirmou ausência do “i” em Registrar pendentes e Dashboard, explicação complementar na Prancheta, abertura sem edição e mobile sem overflow. Lint do componente aprovado; ajuste de apresentação sem nova suíte/build/typecheck. Captura: [ajuda complementar](capturas/ajuda-complementar-desktop.jpg).

**Ajuste posterior de posição, 09/12:** pedido para aproximar o “i” do texto atendido somente em LinhaPermissoes.tsx. Nas páginas simples, ele ocupa o espaço à esquerda do nome sem deslocar o alinhamento dos títulos. Nas funcionalidades, a ordem é checkbox → informação → texto, com label associado por id; não há botão dentro de label. Os balões e as colunas mantêm o comportamento anterior. CUA confirmou desktop 1365×900, mobile 390×844 e largura 320 sem overflow; clicar no “i” não altera seleção e clicar no texto marca a opção. Console sem erros e lint do arquivo aprovado. Sem repetir testes/typecheck/build neste ajuste localizado de markup. Capturas atuais: [desktop](capturas/informacao-alinhamento-desktop.jpg), [mobile](capturas/informacao-alinhamento-mobile.jpg).

Pedido posterior de 09/12: reforçar os três níveis e transformar o “i” em balão com linguagem simples. Alteração exclusivamente de apresentação em EditorCapacidades.tsx, LinhaPermissoes.tsx e o componente local InformacaoPermissao.tsx. Nenhum catálogo, regra de dependência, store, transporte, autorização, RPC, schema ou dado remoto foi alterado.

- Grupo: fundo tonal e título maior/em negrito. Página: semibold com recuo de 24px. Rota e funcionalidades: menores, novo recuo de 24px e uma linha vertical discreta. Divisor separa a página seguinte, que retorna ao alinhamento da página anterior. O padding fica dentro da coluna de identificação; o template das cinco colunas permanece idêntico.
- Páginas somente de acesso, como Dashboard/Agendamentos, não expandem nem repetem o checkbox. Nas outras, a expansão lista só funcionalidades adicionais, com menor espaço vertical, sem bordas individuais. A seleção coletiva mantém o mesmo escopo anterior.
- O “i” usa Tooltip/TooltipContent do projeto, com portal/seta e contenção na viewport. Abre por hover/foco e também clique/toque; fecha por Escape/saída/clique fora. O conteúdo não ocupa espaço no fluxo da linha. A ajuda usa o nome operacional real ou uma paráfrase simples da mesma ação; não apresenta regrasPreservadas, pendências técnicas ou jargões de implementação. Exemplo de Agendamentos: “Pesquisar, paginar e ler agendamentos.”
- CUA: grupo Vendas com Chamados finalizados aberto e páginas seguintes fechadas, desktop 1365×900 e mobile 390×844. Recuos medidos: grupo x69, página x93, funcionalidade x118 (24/25px); página seguinte também x93. Checkbox Acesso de Dashboard e Chamados em x541. Informação de Agendamentos manteve altura da linha em 45px. Balões simples por hover/clique, dentro da viewport; largura 320 sem overflow. Edição e dependência automáticas mantiveram zero dialogs e um único save sintético; console sem erros.

Capturas vigentes: [desktop com hierarquia e balão](capturas/hierarquia-perfis-desktop.jpg) e [mobile com página expandida](capturas/hierarquia-perfis-mobile.jpg). As evidências/build/suíte completa descritos abaixo pertencem à reformulação anterior; este refinamento usa checks dirigidos, sem repetir build ou SQL, pois não altera contratos ou persistência.

Checks aprovados: `npm run test:safe -- src/lib/auth/permissoes/editor.test.ts src/lib/auth/permissoes/editor-matriz.test.ts` (33/33, dois arquivos), `npm run typecheck:safe` e `npm run lint:safe --` os três componentes TSX alterados (zero erros/avisos). Logs locais ignorados: hierarquia-testes.log, hierarquia-baloes-typecheck.log e hierarquia-baloes-lint.log, no diretório de evidências já existente.

Implementação: commit `5e675f60b`. Build padrão completo aprovado também após o último ajuste de colunas (matriz-build-final.log); nenhuma alteração funcional posterior. Logs locais ignorados em `.vercel/perfis-fase3-20261209/`, com matriz-regressao-sql.log, matriz-typecheck-final.log e matriz-lint-final/layout-final.log. O aviso de convenção middleware→proxy do Next continua preexistente, sem impedir o build.

O usuário reprovou a composição em cards e o excesso de confirmações. A referência anexada orientou a densidade/hierarquia, sem copiar módulos inexistentes ou alterar o Sidebar. Esta seção prevalece sobre a descrição histórica D-017 de filtros volumosos, revisão pré-save e modais nas seções seguintes.

### Composição e interação

- Topo compacto: perfil com portal, busca local imediata, filtro de módulo e totais de páginas/permissões. Grupos e ordem derivados da navegação oficial. Extensão local aprovada em D-018; nenhum componente/token/padrão global do DS alterado.
- Matriz responsiva: cada página recolhida ocupa uma linha no desktop, com Acesso, Criar, Editar, Excluir e Outras ações. Sem Visualizar duplicado ou CRUD fictício. Cancelar/finalizar/gerenciar continuam com seus nomes e granularidade reais na expansão.
- Colunas alinhadas por grid comum. Mobile usa linha de página, controles com rótulos e expansão vertical; não reduz a tabela desktop. Traço para ausência, checkbox vazio/marcado/parcial, ponto para edição e escopo explícito de seleção coletiva. Itens fora da busca não entram na seleção; tooltip distingue operação ausente de operação filtrada.
- Detalhes por página: nomes operacionais compactos. No refinamento vigente, o ícone mostra somente ajuda simples em balão, sem expandir a linha. Permissões compartilhadas mantêm a mesma chave e são sincronizadas nas entradas relacionadas.
- Cada clique aplica o estado local imediatamente. Dependências inequívocas e revogações necessárias são automáticas, com aviso inline. Uma alternativa já válida evita habilitar outra página. Contrato de ambiguidade não escolhe o primeiro caminho arbitrariamente: apresenta escolha inline. Todos os cliques do catálogo atual são inequívocos; a escolha é coberta também por fixture sintética de contrato.
- Barra aderente ao rodapé da área de conteúdo: quantidade de alterações, descarte e Salvar alterações direto. Nenhum modal intermediário ou confirmação normal de salvamento. Navegação/troca com edição mantém confirmação inline de descarte. O estado local sobrevive a erro e 409; conflito bloqueia sobrescrita até recarregar explicitamente.

### Arquivos e arquitetura

EditorCapacidades.tsx coordena perfil, filtros locais, ações/dependências e barra. LinhaPermissoes.tsx compõe página/colunas/expansão, CheckboxCapacidade.tsx distingue mixed usando Radix sem editar ui. editor-matriz.ts projeta a classificação visual do catálogo e editor-matriz.test.ts cobre os contratos. editor-modelo.ts reaproveita ordem/grupo oficiais e alternativas já consistentes. PageClient.tsx da demonstração reduz avisos técnicos e mantém cenários de teste secundários.

Catálogo central, resolvedor, store/transporte, RPC/schema/migrations, auditoria, versão, controle de save, validações de backend, flags de ambiente e vercel.json não foram alterados nesta rodada. Perfis reais seguem somente leitura e modo aplicação bloqueado. Nenhuma chamada de escrita remota, grant real, merge ou deployment foi executado. A demonstração continua exclusivamente em memória.

### Validação da reformulação

| Verificação | Resultado |
|---|---|
| npm run test:safe -- src/lib/auth/permissoes src/lib/auth/modulos-app.test.ts, com PRANCHETA_PGLITE_RUNTIME local existente | 143 aprovados, zero falhas/skip, seis arquivos; inclui oito novos testes de matriz e 23 SQL descartáveis. |
| npm run typecheck:safe | Aprovado, sem erros. |
| npm run lint:safe -- arquivos TS/TSX alterados | Aprovado, sem erros/avisos. |
| npm run build:safe | Padrão completo aprovado; repetido após refinamento final de layout. |
| CUA desktop 1365×800 e mobile 390×844; larguras 320 e 768 | Visual inspecionado, sem overflow horizontal; barra acessível, textos legíveis e detalhes sem sobreposição. |
| CUA edição direta | Zero dialogs em marcação/bulk/save; dependência automática, mixed, filtro de módulo e busca conferidos. |
| CUA regressão sintética | Revogação dependente, bulk filtrado sem afetar pedido oculto, troca com edição, falha/retry, 409 com bloqueio e preservação, descarte/reload e save por Enter conferidos. Console final sem erros. |

Os testes exercitam isolamento, resposta A/B atrasada, lock de duplo clique, somente leitura, erros 403/500/503, versão, OR/AND de dependências, SQL transacional/auditoria e catálogo. A suíte geral histórica de 4681 testes não foi repetida nesta reformulação. Não se declara fluxo administrativo remoto autenticado, dispositivo físico ou operação comercial homologados.

Capturas atuais: [desktop](capturas/matriz-perfis-desktop.jpg), [mobile](capturas/matriz-perfis-mobile.jpg), [página expandida](capturas/matriz-perfis-expandida.jpg). A primeira recolhe Vendas para mostrar grupos seguintes; a expansão usa o filtro Recebimento e edição sintética. Capturas anteriores permanecem como histórico, não como UI vigente.

**Disponível para teste/aceite visual:** http://127.0.0.1:3104/demonstracao-perfis, sem login. npm run dev:perfis:safe na mesma worktree. PR #4 permanece Draft; piloto operacional depende do aceite humano e autorização própria.

## 1. Retomada e ambiente

Worktree efetiva: `C:\Users\lebeb\.codex\worktrees\lebebe-auditoria-documentacao`, branch `codex/auditoria-geral-permissoes`. Estava limpa em e897895b1; fetch e fast-forward recuperaram a entrega D-016 publicada até `3206e33a90ccaae0c168f9c19ce2c033fb2c36a2`. A cópia antiga `C:/workspace/lebebe-permissoes`, a árvore principal `C:/le-bebe`, seus diffs e outras worktrees foram preservados. Não foi criada outra branch/projeto.

O env DEV ignorado da preparação foi reutilizado, sem configuração manual exigida do usuário. Guard/marcador/ref DEV e transporte continuam iguais: sem credenciais comerciais e sem POST/RPC remoto, inclusive login técnico. O runner agora informa NODE_ENV explicitamente a cada subprocesso e oferece o comando de demonstração. Não houve mudança de política/rede/isolamento.

MCP atual: DEV `lwsahhiivxewvwlctppx` mantém catálogo 92, zero concessões/exceções/versões/auditorias funcionais e 24 modos legado. Constraint de aplicação permanece. Existe atualmente somente um perfil ativo sintético de gestão, divergindo da captura histórica de cinco perfis; nenhum dado foi restaurado/alterado. Fonte: evidencias-dev-revisao-fase3.json. Configuração dos cinco perfis operacionais foi reconfirmada em PROD por BEGIN READ ONLY/ROLLBACK, sem usuários, dados comerciais ou escrita: evidencias-perfis-fase3-20261209.json.

## 2. Build padrão — comando, commit e resultado

Ambiente: Windows/PowerShell, Node 24.13.0, Next 16.1.4, dependências físicas existentes, `.env.local` exclusivamente DEV. Comando em todas as tentativas: **`npm run build:safe`**, que executa `next build` padrão/Turbopack com o preload de isolamento. Sem Webpack, mocks de fonte, exclusão de rota, check desativado ou deployment nesta rodada.

| Árvore | Resultado observado |
|---|---|
| `3206e33a9` (D-016, antes das alterações) | Exit 0; compilação, TypeScript, coleta e geração de páginas/otimização completos. O gate pendente da fundação foi concluído neste ambiente. |
| `1d67ed580` (interface + correções) — primeira tentativa | Exit 1: Caveat retornou URLs Google `/l/font?kit=...&skey=...`; Turbopack falhou em `next/font/google queries have exactly one entry`. Sem alteração de fontes/flags para ocultar a falha. |
| Mesma árvore de código `1d67ed580` — repetição controlada | **Exit 0**: compilação 46s, TypeScript, coleta com 11 workers, geração 130/130 e otimização concluídos. Durante a execução foi criado apenas o commit documental `229a31cba`; fontes do aplicativo não mudaram. |

A falta de rede da sessão anterior foi ambiental. A resposta extensionless é uma falha real do parser da dependência/build chain quando o provedor retorna aquele formato; coincide com [Next issue #99114](https://github.com/vercel/next.js/issues/99114). Não é um defeito demonstrado do editor. O sucesso final não elimina essa sensibilidade externa. A falha e o sucesso estão preservados nos logs/evidências; não usar apenas compilação parcial como aceite. Não havia workflow CI apropriado no checkout, e nenhum CI/deployment foi criado para este teste.

Os avisos de middleware legado e ausência intencional de credenciais Upstash no ambiente isolado continuam. Não houve mudança de dependências, package-lock, fontes ou configuração global do DS. As rotas dinâmicas usam cookies; as mensagens de detecção de renderização dinâmica no build não impediram sua conclusão.

### Alternativa avaliada: fontes locais idênticas

Não foi implementada nesta rodada. Para eliminar a dependência de rede sem trocar tipografia, a proposta é empacotar os **WOFF2 originais do build aprovado**, com manifesto de origem e SHA-256, sem converter, recomprimir, trocar versão ou criar novos subsets. Preservar Geist e Geist Mono normais/variáveis 100–900; Caveat normal nos pesos 500 e 600; unicode-ranges e demais subsets efetivamente servidos, preload de latin, font-display swap, variáveis CSS e as métricas/fallbacks exatos do CSS atual. Esses parâmetros foram conferidos no layout, InicioBoasVindas e metadados da versão instalada de next/font.

Cada família exige seu copyright e arquivo de licença junto dos ativos. Fontes oficiais consultadas: [Geist OFL](https://raw.githubusercontent.com/google/fonts/main/ofl/geist/OFL.txt), [Geist Mono OFL](https://raw.githubusercontent.com/google/fonts/main/ofl/geistmono/OFL.txt), [Caveat OFL](https://raw.githubusercontent.com/google/fonts/main/ofl/caveat/OFL.txt), todas identificadas pelo upstream como SIL OFL 1.1. Isso não substitui conferir a correspondência da licença com a versão binária a empacotar. A identidade final deve ser comprovada por hashes, metadados de fonte, CSS/fallbacks e comparação visual nos textos existentes; não basta dizer que a família tem o mesmo nome. A solução pode usar next/font/local apenas se preservar também métricas e fallback; copiar o CSS atual com URLs locais é a alternativa quando a geração automática divergir. Manter o bloqueio de rede no teste final comprova independência. Nenhum ativo/licença/configuração tipográfica foi alterado antecipadamente.

## 3. Revisão localizada da fundação

| Contrato | Evidência / conclusão |
|---|---|
| Catálogo e cobertura | 92 chaves únicas; 112 entradas + 19 controles = 131 capacidades. Seed oficial verificado. Clientes continua canônico; nenhum direito inventado de laboratório/filtro/zoom. |
| Dependências/contexto | Resolvedor mantém AND por entrada e OR entre alternativas, escolhendo mesmo módulo/rota quando aplicável. Modelo do editor e SQL foram confrontados para todas as 112 entradas. |
| Resolvedor/adapters | Testes antigos de allow/deny/erro, whitelist/custos, modo legado/comparação/aplicação preservados; nenhum guard ou consumidor operacional foi substituído. |
| DTO/contexto/provider | Snapshot por requisição, invalidação/versão/logout preservados. Corrigida projeção de campos extras aninhados de módulo; provider continua opt-in, fora do layout operacional. |
| RPC/versão/auditoria | Lock do alvo e versão esperada permanecem; 40001 → 409. Auditoria/antes/depois/diff na mesma transação, com falha desfazendo concessões e versão. |
| ACL/RLS/compatibilidade | MCP confirmou estruturas server-only; testes SQL cobrem anon/authenticated/service_role, concessões antigas e sentinela SGI por filial. Sem substituição de estruturas antigas. |
| Modo aplicação | Constraint preservada no MCP e ensaio SQL; nenhum modo foi ativado. |

Lacuna confirmada: a RPC anterior aceitava capacidades válidas com dependências ausentes. A migration aditiva `20261209142619_validar_dependencias_permissoes_funcionais.sql` acrescenta validador por contexto e validação do conjunto efetivo antes da escrita. Overrides consideram o perfil sem duplicar grants. Consulta do Hub permanece incluída pela gestão. **Migration criada pela CLI e ensaiada apenas no PostgreSQL local; não aplicada no DEV compartilhado nem em PROD.** O endpoint de edição também valida dependências e não libera gravação remota nesta rodada. A aplicação futura dessa correção deve revalidar o drift do DEV.

Outra correção localizada: o verificador do seed comparava CRLF e LF como se fossem diferenças de catálogo no Windows. Agora normaliza somente finais de linha; os 92 registros e o conteúdo SQL permanecem iguais.

Não há impedimento crítico demonstrado para a interface isolada. Não declarar a fundação/novo acesso homologados em um fluxo operacional real.

## 4. Interface entregue

`EditorCapacidades` deriva grupos/módulos/páginas e ações do catálogo oficial e da navegação existente. Não tem lista paralela de permissões. Usa componentes/tokens oficiais do Design System e o primitivo Checkbox sem alterar ui/* ou o DS global.

- Seletor local dos perfis, descrição, seleção explícita, loading/erro/repetição e resumo de páginas/capacidades/versão. Não cria perfis.
- Páginas expansíveis, consulta canônica como acesso geral, contadores e capacidades com descrição/restrições. Consulta de cliente/anexo não é confundida com acesso geral da página.
- Dependências compostas passam por revisão antes do rascunho; alternativas compartilhadas não viram uma exigência de duas páginas. Gestão Hub inclui consulta sem exigir outro checkbox equivalente.
- Seleção coletiva apenas da página/itens visíveis, com aria-checked mixed e texto de seleção parcial. Consequências em dependências ocultas/outras páginas são listadas antes da aplicação; não há botão global para conceder todas as ações administrativas.
- Busca por página/módulo/ação/descrição e filtros Todas/Habilitadas/Bloqueadas/Alteradas. Padrão DS manual: clicar Filtrar; tudo ocorre em memória, sem query por caractere.
- Revisão de adicionadas/removidas, perfil afetado, dependências e restrições preservadas. Lock síncrono no store impede duplo save antes do render; useAsyncAction fornece loading. Respostas antigas não mudam outro perfil.
- Falha preserva edição; 409 bloqueia nova gravação até revisão explícita. Troca de perfil e links/abas pedem descarte inline, conforme UNS=B; fechamento/recarregamento do documento usa beforeunload. Não há teste físico de botão Voltar/gesto do navegador; essa navegação precisa ser homologada antes do uso operacional.
- Confirmação de save, histórico funcional por versão/diferenças/data e feedback inline. Auditoria real continua no SQL com ator; a demonstração indica administrador sintético.
- Mobile com ação principal fixa, modal contido e navegação por teclado; capturas em capturas/. Nenhuma informação pessoal nas imagens.

Na rota administrativa já existente, o editor aparece somente com configuração DEV e superadmin autenticado. Acessos por módulo/horários continuam no editor antigo logo abaixo, com seletores e salvamentos próprios explicitamente identificados; Usuários/Perfis/Auditoria e navegação atual foram preservados. O novo endpoint GET /api/superadmin/perfis/[id]/capacidades lê apenas configuração/histórico funcional, sem PII, e usa leitura de versão antes/depois para recusar snapshot concorrente. PUT integra o adapter transacional, mas exige configuração local, superadmin ativo, allowlist de alvo sintético, chave teste_permissoes_ e zero vínculos. O runner deixa essa allowlist vazia e mantém POST remoto bloqueado. Perfis existentes são somente leitura; nenhuma concessão funcional foi aplicada.

## 5. Abrir e testar agora

URL: **http://127.0.0.1:3104/demonstracao-perfis**. O servidor de desenvolvimento é iniciado nesta worktree. Se precisar reiniciar:

```powershell
Set-Location 'C:\Users\lebeb\.codex\worktrees\lebebe-auditoria-documentacao'
npm run dev:perfis:safe
```

Não editar arquivos de ambiente. O comando usa o env DEV preparado e liga as duas flags locais. A demonstração não requer login porque não oferece dados ou autorização operacional: é o mesmo componente com transporte exclusivamente sintético, sem chamadas Supabase e sem credenciais no cliente. Dados e auditoria de teste ficam somente na sessão da página; recarregar reinicia. Isso é diferente de persistência PostgreSQL, validada pela suíte isolada.

Roteiro: escolher Consultora · demonstração → buscar cliente/concluir/pedido → Filtrar → expandir página → alterar capacidade ou seleção coletiva → revisar consequências → aplicar ao rascunho → Revisar alterações → confirmar. Em Cenários de teste de salvamento, simular falha ou concorrência antes da confirmação. Trocar de perfil com edição deve manter o perfil antigo até descartar explicitamente.

O demonstrador exige NODE_ENV development, flags explícitas, ref DEV, ausência de Vercel e Host de loopback na porta 3104; servidor ligado apenas em 127.0.0.1. Em next start local com NODE_ENV production, mesmo fornecendo flags true: demonstração 404; endpoint novo 404; /superadmin?tab=perfis sem sessão 307 para /login. Não é deploy/validação PROD.

Login técnico investigado: Harness prevê agente.teste@lebebe.cloud com role user/perfil gestão e bootstrap fora de Production. Não fornece administração de perfis. O transporte atual também bloqueia Auth POST. Não foram copiados usuários/sessões/credenciais PROD, criados superadmins ou desligados guards. Homologação autenticada real precisa de um contexto de teste autorizado apropriado, sem ampliação automática de acesso.

## 6. Matriz e decisões

MATRIZ-COMPATIBILIDADE.md: 92 × cinco perfis existentes (quatro ativos), estados C/B/R/P. JSON detalha restrições por célula, entradas alternativas, fontes do inventário e hashes de fontes conferidas. A prévia antiga de consultas básicas foi preservada com indicação explícita de que não serve como carga final.

Consultora mantém no levantamento cadastro/edição de cliente, criação de pedido e conclusão de atendimento próprio válido; supervisora mantém edição por unidade; gestão não ganha edição de atendimento concluído; custos de consultora/supervisora continuam bloqueados. D-013 distingue fechamento em RASCUNHO já confirmado da pendência das etapas posteriores. Negociações e comandos operacionais ainda não confirmados ficam P, sem inferir direito por aceitação técnica da API. Nenhuma matriz foi aplicada ao banco.

DECISOES-PARA-REVISAO.md explica exemplos, alternativas e recomendações para D-004, D-013, D-007, whitelist, custos e dependências. Recomendações não são decisões aplicadas.

## 7. Validações e limites

| Check | Resultado |
|---|---|
| Typecheck integral | Exit 0; zero erros. Refeito também pelo build completo do candidato. |
| Lint integral | Exit 0; zero erros e 60 avisos preexistentes. Lint final dos arquivos tocados: zero erros, um aviso preexistente de img no LayoutWrapper. |
| Vitest geral | 4.681 aprovados; zero falhas; oito não executados, 4.689 casos. 43 casos novos nesta rodada. |
| Fundação + modelo/store do editor | 113/113, incluindo 23 SQL. |
| SQL anterior | 25 testes opcionais executados na suíte geral por PRANCHETA_PGLITE_RUNTIME; não somar novamente. |
| Guard/catálogo Node | 9/9; seed SQL consistente em 92 chaves. |
| Componentes/DOM | Interações reais via CUA com fixtures: seleção, busca manual, expansão, mixed, coletivo, dependências, troca com edição, erro sintético, conflito e save. Lógica comportamental extraída é automatizada no Vitest node; não foi instalada infraestrutura jsdom/testing-library. |
| Visual | Desktop 1440×1000 e mobile 390×844 em emulação; conteúdo medido sem overflow horizontal; Space no checkbox abre revisão; modal contém ações; console sem erros. Três JPEGs sintéticos registrados. Não equivale a teste físico ou autenticação real. |
| Build | Baseline e candidato completo aprovados; falha intermediária next/font registrada. |
| Smoke de produção local | Demonstração/endpoint 404 mesmo com flags, Superadmin sem sessão redireciona para login. Sem deployment. |

Testes SQL usam PGlite 0.5.8 já disponível em `C:\workspace\pglite-runtime\package\dist\index.js`, sem instalar dependências no app. Aditivos aplicados a base sintética descartável em memória; rollback de DDL, falha de auditoria, papéis/ACL, versão conflitante, preservação legada e dependências testados. As duas submissões SQL são seriadas como fila de lock; não se alega ensaio multissessão remoto. Os oito não executados continuam os seis de consulta-datas-mere e integrações Drive/Redis opt-in. Nenhuma integração comercial ou paga foi executada.

Limites reais: DEV parcial/alterado por outros recortes; login administrativo real não homologado; correção SQL ainda local; fontes externas ainda podem afetar builds; navegação de retorno/gestos, leitores de tela e dispositivo físico não homologados; aceite humano de UX/matriz e decisões operacionais pendentes. Não declarar Fase 3 homologada por causa de fixtures ou build.

## 8. Arquivos e commits

### Correção do seletor após revisão do usuário — 09/12/2026

Reproduzidos: a seta do Combobox era somente um SVG sem ação; a busca inicial podia guardar resultados vazios antes da lista assíncrona de perfis; o dropdown absoluto ficava recortado pelo overflow-hidden do Card. O teste anterior digitava no campo, cobrindo apenas a busca e deixando o clique direto sem validação suficiente.

Correção localizada em EditorCapacidades.tsx: usar o Select controlado já existente no projeto, com opções da lista carregada, trigger de largura completa e conteúdo em portal/poppers. Não foram alterados componentes globais do DS ou ui/*. O controle continua respeitando loading/erro/save e descarte explícito antes de trocar o perfil. Cabeçalhos deste editor receberam quebra de linha local para título/descrição no mobile.

Validação desta correção: clique na extremidade da seta a partir da tela vazia lista todas as quatro fixtures; menu fora do cartão e dentro da viewport em desktop 1365×800/mobile 390×844; seleção por ArrowDown/Enter e troca entre os quatro perfis; edição preservada até confirmação de descarte; seleção, edição, revisão e salvamento sintético no mobile; nenhum overflow horizontal/erro de console observado. Typecheck integral e lint do arquivo aprovados; 25/25 testes do modelo/store do editor. Não foi repetido o build/suíte geral nesta correção de UI localizada; os resultados completos acima pertencem à entrega anterior. Novas capturas: capturas/seletor-perfil-desktop.jpg e capturas/seletor-perfil-mobile.jpg.

- Fundação: editor-modelo.ts, servidor.ts e testes; migration aditiva; normalização CRLF do verificador do seed. Commit `acfd4f761`.
- Interface/isolamento: EditorCapacidades.tsx, editor-store/editor-http/editor-ambiente/editor-fixtures e testes; endpoint capacidades e testes; demonstracao-perfis; integração condicional em superadmin/page/PageClient; shell exclusivo da demonstração no LayoutWrapper; comando dev:perfis:safe/NODE_ENV explícito. Commit `1d67ed580`.
- Matriz: gerador offline, matriz Markdown/JSON, captura MCP atual de perfis e indicação na prévia antiga. Commit `229a31cba`.
- Harness/evidências/capturas: STATUS/PLANO/ESCOPO/DECISOES, este relatório, explicações de decisões, evidências de revisão/build/testes e três JPEGs. Commit documental de fechamento.

Lista exata no diff da PR #4: https://github.com/Lucas-Mastaler/lebebe-app/pull/4. Bloqueio git.deploymentEnabled=false desta branch mantido; nenhum merge/deploy. Próxima etapa: revisão humana da interface/matriz e definição das pendências, seguida de homologação administrativa em alvo sintético PostgreSQL/DEV reservado. Migração dos módulos exige autorização própria, carga aprovada e gates por lote.

**Veredito:** entrega técnica local disponível para visualizar e revisar, com build completo aprovado. Fase 3 aguarda aceite e homologação autenticada; o aplicativo operacional permanece legado e sem novas concessões.
