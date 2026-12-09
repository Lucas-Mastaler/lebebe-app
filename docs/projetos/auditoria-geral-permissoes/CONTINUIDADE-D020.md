# Continuidade D-020 — evidências e limites

09/12/2026. Trabalho na worktree `C:/Users/lebeb/.codex/worktrees/lebebe-auditoria-documentacao`, branch `codex/auditoria-geral-permissoes`. Layout aprovado preservado; nenhuma alteração em `EditorCapacidades.tsx` ou `ui/*`. Alterações locais documentais D-019 preservadas. PR #4 OPEN/Draft, head inicial `ff6f5eed1`; `vercel.json` desativa deployment automático desta branch.

## Fase 3

Aceite visual e funcional feito pessoalmente pelo usuário (D-020), separado de validação técnica. Evidências locais anteriores de editor/matriz/store/SQL/build reutilizadas. Correção de dependências `20261209142619_validar_dependencias_permissoes_funcionais.sql` reensaiada com 40 testes de persistência/adapters e aplicada somente no DEV via MCP, registro remoto **20261209195157**. Pós-check: função presente, zero grants/exceções/auditoria funcionais operacionais, 24 modos legados.

Homologação HTTP real: `node scripts/permissoes/homologar-autenticado.mjs`. Duas identidades administrativas sintéticas e uma identidade comum, sem reutilizar/ampliar conta técnica operacional. Sessões Supabase reais por link gerado administrativamente **sem enviar email**, verificado em cookies SSR somente em RAM. Perfil reservado `teste_permissoes_*`, sem usuários vinculados. Resultados: 401 anônimo, 403 usuário comum, 422 dependência inválida, GET/PUT persistidos, duas submissões simultâneas → **200 e 409**, versão 0→1→2, dois eventos transacionais, grant adicionado e revogado. Sem emails/efeitos comerciais.

O GET administrativo agora informa edição permitida somente para alvo sintético configurado, chave de teste e zero vínculos. Perfis operacionais continuam somente leitura. Transporte DEV permanece fechado por padrão; exceção exige projeto DEV exato, escopo sintético expirável, ator/alvo explícitos, corpo RPC restrito. Tokens/cookies não são persistidos. Script de limpeza remove somente identidades Auth do escopo. Nove testes Node de isolamento aprovados.

## Fase 4A — integração técnica em isolamento

Páginas existentes e dez handlers do lote inicial usam o mesmo resolvedor/mesmo snapshot do núcleo. Autenticação confirmada é reutilizada; não há Auth duplicado no adapter. Horários de página preservados; sem nova janela de API (D-004). Capacidade é checada antes de consultas/provedores. Consulta canônica da página cobre filtros/paginação/abas/modal existentes, sem CRUD fictício. Classificação operacional de edição de observação continua P/legado, condicionada à consulta; não foi convertida em deny arbitrário.

Menu usa projeção central de `/api/me/permissoes`, sem conceder por checkbox cliente. Integração só habilitável no desenvolvimento DEV explícito; modo produção permanece legado. Comparação não muda resultado; aplicação do DEV só para identidades sintéticas com reserva SQL.

Aditivo `20261209200320_homologacao_permissoes_lote_inicial.sql` ensaiado com **14 testes SQL** e aplicado somente DEV via MCP, registro **20261209200740**. Nova tabela de reservas server-only, RLS e zero DML para navegador/serviço. Trigger exige Auth/email/usuário ativo comum/perfil sintéticos vinculados e expiração até uma hora. Snapshot revalida vínculo/ativo/expiração. Policy RESTRICTIVE soma-se às existentes em `usuarios_info`; identidade sintética só vê/escreve linhas `teste_permissoes:*`, com consulta funcional permitida. Sem substituir policies antigas. Constraint global de aplicação intacta e 24 modos globais legados. Hash SGI antes/depois **752d52c6d9c43f75d87a6fd3cc7fdbc7**.

Primeiro ensaio HTTP real: oito endpoints negaram com 403 e menu omitiu as quatro páginas; acesso SQL direto retornou zero linhas. Continuação na mesma sessão confirmada: menu reaparece com grant, API passa a validar seu payload (400 controlado), RLS retorna uma linha sintética; revogação restaura 403/zero linhas sem novo login. Chamadas externas permanecem bloqueadas; sucesso operacional DigiSac não é alegado.

## Fase 5 — correções independentes

- **AUT-004:** erro ao ler override nega com erro técnico, sem fallback para perfil; diagnóstico também nega.
- **AUT-005:** erro ao validar permissão administrativa do perfil impede atribuição por gestor limitado (503), preservando limites existentes. 14 testes de módulo/atribuição aprovados.
- **CON-007:** exclusão de observação SGI só remove da UI após HTTP 2xx; falha mantém item e mostra erro. Confirmação destrutiva e loading DS oficiais. Seis testes 200/204/403/409/500/rede aprovados.
- **CON-009:** elegibilidade para recuperação sem sessão consultada pelo serviço, mantendo RLS fechada. Resposta pública uniforme para ativo/inativo/ausente/falha, rate limiter existente antes do banco, entrada validada e auditoria sem destino vindo de Origin. Onze testes aprovados; nenhum email real enviado. Limite de infraestrutura: helper de rate limit existente ainda depende de Upstash configurado; não foi alterado globalmente.

## Fase 6 — consulta compartilhada

Provider/store já existentes conectados ao shell operacional. Hook atual usa uma sessão compartilhada, revalida em foco/visibilidade e evento administrativo; erro/logout/troca de identidade descartam concessões/respostas antigas. Sem cache persistente ou de autorização de servidor. `/api/me/permissoes` no-store. Teste determinístico com Sidebar/Início concorrentes: **1 GET compartilhado**, contra duas buscas independentes identificadas no código anterior. Quatro testes de projeção/deduplicação/revogação/erro/troca aprovados. Não há medição de latência de navegador ou percentual de melhoria.

## Recuperação e pendências

Desativar integração DEV e apagar somente reservas/fixtures sintéticas desta execução; os modos globais nunca saíram de legado. Reverter app antes de remover estruturas aditivas; sem reset/restore global. Limpeza dirigida e regressão final encerradas, com o resíduo de quarentena descrito abaixo. Próximos lotes mantêm gates do PLANO; D-004/D-013/D-007, whitelist, custos e versões de dependências não foram decididos. Build, lint, regressão geral e validação visual dos recortes desta rodada encerrados; fluxos operacionais positivos continuam pendentes.

## Fase 4B — Promoções do Mês

MCP confirmou ausência DEV de tabelas/bucket/módulos e leu somente metadados PROD para comparar contratos. Pacote incremental `20261209201403_preparar_promocoes_permissoes_dev.sql`, sem replay/grants históricos, ensaiado em quatro testes PostgreSQL e aplicado DEV como **20261209201702**. Três tabelas server-only com RLS/ACL, bucket privado 10MB/formatos originais, dois módulos novos em legado e cinco chaves de catálogo vinculadas. SGI/hash intactos. A migration antiga que concede perfis não foi reaplicada.

Páginas/CRUD/handlers exigem chaves centrais antes do formulário, banco e assinatura de URLs; acesso ativo legado das vigentes preservado, inclusive sem perfil, enquanto o módulo estiver legado. Período, limites e regras de anexos intactos. Atualização do DTO oculta ações negadas; ação em aberto continua protegida no backend. 52 testes dirigidos de integração/Promoções aprovados. Browser Edge headless com Auth DEV real/cookies em RAM: perfil leitor consulta, Adicionar/Editar/Excluir ausentes, desktop 1365×900/mobile 390×844 sem overflow após recolher o menu, zero pageerrors. Não houve upload real. Capturas d020-promocoes-*.png. Erro inicial de ensaio por seleção de link em grupo recolhido e captura durante transição de layout foi corrigido no runner, sem mudar CSS/layout do produto.

## Fase 4C — Hub/DigiSac

21 chaves totais integradas em 4A–4C. Núcleo único, mesmo snapshot por requisição e Auth confirmado reutilizado. Hub mantém gestão→consulta e gates atuais de motivo/confirmado/status; DigiSac separa consultar, configurar, executar, fechar individual/lote, sincronizar e verificar. Webhooks/crons e serviços técnicos não receberam gates de operador. MCP confirmou RPCs Hub server-only e policies DigiSac já restritas; nenhuma dessas ACL/RLS foi alterada.

Dados exclusivos de configuração de conexões não são carregados para leitor sem configurar: somente IDs/nomes necessários ao filtro (incluindo nomes históricos) são consultados/projetados, sem my_number/default_department_id/configuracao/habilitada. 22 testes de negação antes de efeito + dois de projeção aprovados. HTTP com Auth DEV real confirmou **403 em todos os 22 handlers**, sem mensagens, fechamento ou alteração operacional. HMR manteve uma versão antiga do factory durante um primeiro ensaio (500 em conexões); reinício do servidor confirmou o contrato atual e todos os 403. Não equivale a homologar comandos externos positivos.

## Correção e limpeza final do isolamento

Teste negativo reproduziu token de identidade Auth excluída caindo em legado na policy sintética. Migration corretiva `20261209203453_validar_identidade_ativa_homologacao.sql` exige existência da identidade antes de preservar legado. Falhou antes e passou depois; suíte SQL **15/15**. Aplicada somente DEV via MCP, versão **20261209203752**. Nenhuma estrutura PROD alterada.

Após limpeza dirigida MCP: zero reservas, concessões/exceções/versões/auditorias funcionais, perfis e identidades Auth da rodada. Removidas observação/promoção sintéticas, janelas e grants de módulo da fixture. Escopo local expirado. Global: 26 módulos em legado, constraint intacta, hash SGI igual.

Limite real de limpeza: DEV tinha zero outros superadmins e o trigger existente proíbe remover/desativar o último. Não foi desativado ou contornado. Restou **uma linha sintética em quarentena**, com email aleatório diferente dos tokens emitidos, sem Auth correspondente, perfil, grants ou reservas. As três identidades Auth foram excluídas. Remover essa linha depende da regra de bootstrap/responsável DEV; nenhuma conta real ou técnica foi promovida. Não declarar retorno byte a byte ao baseline de usuarios_permitidos.

## Validação geral e fronteira de avanço

Suíte integral com dois workers: **4.797 pass / 0 fail / 8 não executados**. Primeira execução irrestrita falhou em testes sob concorrência de recursos; casos isolados e repetição com dois workers passaram, sem alterar timeouts/assertions ou desabilitar testes. Regressão final do candidato aprovada, incluindo os 15 SQL da correção de identidade e quatro do loader final; 4.805 casos totais, 4.797 aprovados e oito não executados. Node catálogo/isolamento: 12/12. Os oito não executados permanecem seis testes Datas já pulados e integrações opt-in Drive/Redis, sem simular sucesso.

Lint integral: zero erros / 60 avisos preexistentes. Build padrão compilou em 96s, mas TypeScript encontrou arquivo gerado .next/dev/types/routes.d.ts corrompido durante execução simultânea do dev. Remoção foi recusada pela revisão automática; o próprio Next regenerou os tipos ao reiniciar, sem edição manual/exclusão de checks. Servidor parado e build sequencial final aprovado (exit 0), incluindo TypeScript; compilação em 59s não equivale à duração total. Avisos existentes de rate limit sem Upstash e descoberta de rotas dinâmicas continuam registrados. Visual CON-007: componente real/fixture local em browser desktop/mobile confirmou 403 preservando item/erro e 200 removendo, zero pageerrors; aviso preexistente do Dialog sem descrição continua observado.

4D–4F ainda exigem pacote próprio compatível com identidade SGI por filial/consumidores e estruturas novas de Prancheta/negociações, sem promover o projeto SGI F4B. STATUS atuais SGI, Prancheta e Poltronas conferidos na raiz C:/le-bebe; nenhuma implementação de Poltronas autorizada foi inferida. 4G mantém gates operacionais/atomicidade/recuperação CON-003 a CON-006/012. Ausência de provedor/Storage sandbox e decisões D-004/D-013/D-007 não foram supridas usando produção ou reinterpretando regras. Preparação de publicação em PUBLICACAO-CONTROLADA.md; PR continua Draft.

## Candidato e commits desta continuidade

Código final validado: `767557a15001febb6060bcfef4108258ab109224`. Commits funcionais: `c84042fc5` AUT-004/005; `be1983aec` isolamento/homologação; `427c26f0b` lote 4A; `1ce7054dd` provider/deduplicação; `f2227c9cc` Promoções; `7c083b3ac` Hub/DigiSac e polling; `a1618e422` recuperação; `767557a15` observações. Pacote documental posterior preserva o código validado. Manifesto, gates, monitoramento e reversão em PUBLICACAO-CONTROLADA.md; resultados sanitizados em verificacoes-continuidade-d020.json. Nenhum merge, deploy, escrita PROD, concessão real ou atualização de dependências.
