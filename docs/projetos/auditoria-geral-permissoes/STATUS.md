# Status — Permissões: matriz compacta DEV para revisão

Projeto: auditoria-geral-permissoes
Estado: EM_EXECUCAO — entrega local disponível; homologação autenticada pendente
Fase atual: F3 DEV/local; operação permanece legada
Atualizado: 09/12/2026
PR: https://github.com/Lucas-Mastaler/lebebe-app/pull/4 — Draft
Branch: codex/auditoria-geral-permissoes → main

## Entrega vigente — D-018

- Ajuda redundante removida: o “i” não é mais exibido por padrão nem com paráfrases do nome. Ficou somente em informações complementares confirmadas: compartilhamento da permissão de criar/editar cliente entre Prancheta e Clientes, e inclusão da consulta pelo gerenciamento da fila do Hub. Registrar pendentes e Dashboard sem ícone repetitivo. CUA desktop/mobile e lint aprovados; seleção preservada. Captura ajuda-complementar-desktop.jpg.

- Ajuste simples posterior: o “i” fica à esquerda do texto, junto ao próprio item, em vez da extremidade direita da coluna. Nas funcionalidades, ordem checkbox → informação → texto; label explícito mantém clique no nome. CUA desktop/mobile, largura 320 sem overflow, informação não marca a opção e nome marca; lint do arquivo aprovado. Capturas atuais: informacao-alinhamento-desktop/mobile.jpg.

- Refinamento visual após nova revisão: grupo tonal em negrito, páginas semibold com recuo de 24px, funcionalidades menores com mais 24px e linha guia. Próxima página retorna ao mesmo alinhamento. Colunas da matriz preservadas; detalhes compactados e consulta não repetida. Dashboard/Agendamentos só têm o checkbox de acesso e informação, sem expansão redundante.
- Informação agora em balão oficial com seta, por hover/clique/foco, sem aumentar a linha (Agendamentos mediu 45px antes/depois no desktop). Conteúdo simples, por exemplo “Pesquisar, paginar e ler agendamentos.”; regras técnicas não são renderizadas. CUA conferiu desktop 1365×900, mobile 390×844 e largura 320, mixed de páginas abertas/fechadas e save direto. Capturas atuais: hierarquia-perfis-desktop/mobile.jpg.
- Checks deste refinamento: 33/33 testes de editor/matriz, typecheck e lint dos três componentes aprovados. Build/SQL/suíte ampliada abaixo são evidências da etapa anterior, sem repetição neste ajuste de apresentação.

- Reformulação visual solicitada pelo usuário: matriz compacta por grupo/página real, acesso/CRUD/outras ações e detalhes expansíveis. As 92 chaves permanecem acessíveis; operações inexistentes exibem traço, seleção parcial possui símbolo próprio. Busca/módulo/perfil/contadores em uma composição compacta. Sem alteração de menu global ou DS.
- Fluxo direto: clique atualiza estado local; dependências válidas são automáticas e informadas inline, alternativa existente é reutilizada e ambiguidade exige escolha inline. Sem modal de aplicar/revisar/confirmar save. Barra inferior mantém descarte, quantidade e salvamento único. Confirmação inline somente para perda de edição ao navegar/trocar perfil.
- CUA da reformulação anterior validou seleção coletiva filtrada sem tocar operações ocultas não obrigatórias, capacidade compartilhada, revogação de dependente, falha com edição preservada, conflito 409/recarregamento e save por teclado. As capturas matriz-perfis-desktop/mobile/expandida.jpg registram essa etapa; os balões atuais substituem a descrição técnica inline anterior.
- Regressão relacionada: 143/143 testes em seis arquivos, incluindo oito novos testes de matriz e 23 SQL locais em PGlite; zero skip nessa execução. Typecheck e lint dos arquivos alterados aprovados. Build padrão completo aprovado; evidência e limites em INTERFACE-IMPLEMENTADA.md.
- Build padrão completo aprovado no baseline 3206e33a9 e no código 1d67ed580 (130/130 páginas). Falha intermediária Next/Turbopack com URL extensionless Caveat registrada; repetição passou sem mudar fontes/checks/dependências. Sensibilidade ao provedor documentada.
- Revisão localizada: 92 chaves / 131 capacidades, resolvedor/adapters/DTO/provider/versões/auditoria e bloqueio de aplicação. Corrigidos dependências da RPC (migration apenas local), projeção aninhada do DTO e falso conflito CRLF do verificador do seed.
- Editor usa catálogo/DS oficiais. Rota real superadmin-only; perfis existentes somente leitura funcional. Módulos/horários e abas atuais preservados. Transação, auditoria, versão, lock e validação do backend não foram modificados pela reformulação.
- Demonstração: http://127.0.0.1:3104/demonstracao-perfis. Worktree C:/Users/lebeb/.codex/worktrees/lebebe-auditoria-documentacao; npm run dev:perfis:safe, sem editar env. Dados sintéticos na sessão da página; sem autorização operacional.
- Matriz revisada: 92 × cinco perfis, quatro ativos, estados C/B/R/P com fontes/restrições. Consultora mantém cadastro de cliente, criação de pedido e conclusão própria válida no levantamento. Nenhuma carga aplicada.
- Suíte geral anterior em 229a31cba: 4681 aprovados/0 falhas/8 não executados; não foi reexecutada integralmente na D-018. A rodada atual usa regressão dirigida de UI/modelo/store/resolvedor/SQL/catálogo e build completo. Console sem erros na revisão final.
- Produção local: demo/endpoint 404 mesmo com flags; Superadmin sem sessão → login. DEV final: demo200, APIs protegidas401. Sem deployment, merge, escrita PROD, concessão funcional real ou alteração do DS global.

## Pendências / próximo passo

Revisar INTERFACE-IMPLEMENTADA.md, MATRIZ-COMPATIBILIDADE.md e DECISOES-PARA-REVISAO.md. Obter aceite de UX/matriz e homologar administração autenticada em alvo sintético reservado antes da migração operacional.

- D-004 horários/continuidade/janelas individuais; D-013 etapas posteriores a RASCUNHO; D-007 laboratórios; whitelist/custos/versões preservados. Células P não são deny nem carga automática.
- DEV atual tem somente um perfil sintético de gestão; não é espelho operacional. Correção SQL desta rodada foi ensaiada localmente, sem aplicação remota. Revalidar drift antes de aplicar.
- Conta técnica prevista possui gestão, sem autorização de Perfis; Auth POST permanece bloqueado. Sem login administrativo real, dispositivo físico, integração comercial/paga ou ensaio multissessão remoto. Retorno/gestos/leitor de tela pendentes de homologação.
- Constraint de aplicação e 24 modos legado preservados; MCP confirmou catálogo92 e zero concessões/exceções/versões/auditorias funcionais. Ativação, migração de telas, dependências e publicação continuam fora deste recorte.

## Retomada

Comandos e limites: INTERFACE-IMPLEMENTADA.md e verificacoes-interface-fase3.json. Configuração atual MCP: evidencias-dev-revisao-fase3.json e evidencias-perfis-fase3-20261209.json. Revalidar somente drift/lacunas. Worktree principal e cópia antiga preservadas; log legado congelado intacto. PR Draft mantém bloqueio de deployment automático.

**Veredito:** interface local disponível para visualizar/testar/aprovar, com build completo. F3 ainda não homologada; operação permanece legada.
