# Status — Permissões, confiabilidade e desempenho

Projeto: auditoria-geral-permissoes
Estado: PARCIAL_VALIDADO — D-020, candidato preparado; gates operacionais pendentes
Atualizado: 09/12/2026
PR: https://github.com/Lucas-Mastaler/lebebe-app/pull/4 — Draft
Branch/worktree: codex/auditoria-geral-permissoes — C:/Users/lebeb/.codex/worktrees/lebebe-auditoria-documentacao

## Entrega vigente

Interface visual e funcional homologada pessoalmente pelo usuário. Layout e fluxo selecionar perfil → marcar/desmarcar → salvar preservados; EditorCapacidades e ui/* intactos. D-020 substitui a parada D-019. Operação permanece legada; sem merge/deployment/escrita PROD, grants reais ou atualização de dependências.

- **F3 técnica concluída:** Auth DEV real/cookies SSR em RAM, perfil e administradores sintéticos. Persistência/revogação, dependências 422, auditoria e concorrência real 200/409 confirmadas. Correção de dependências aplicada DEV. Aceite do usuário e evidências técnicas são distintos.
- **F4A integrada em isolamento:** páginas/menu/dez handlers; aplicação sintética validou negação antes de dados, concessão/revogação na mesma sessão e RLS direto zero→uma linha sintética→zero. Edição de observação P continua legada, condicionada à consulta. DigiSac operacional não homologado.
- **F4B integrada em isolamento:** páginas/CRUD/handlers/URLs privadas. DEV preparado com três tabelas server-only, bucket privado e catálogo vinculado, sem concessões operacionais. Browser Auth real desktop/mobile confirmou consulta com CRUD ausente no perfil leitor, 1 GET compartilhado em Início/Sidebar e zero erros de console. Upload/CRUD autenticado completo pendentes.
- **F4C integrada em isolamento:** Hub/DigiSac: páginas e 22 handlers; 403 autenticado confirmado em todos, sem comandos externos. Capacidades de gestão separadas; nomes de filtros preservados, configuração exclusiva omitida sem leitura dos campos exclusivos. RPCs/RLS existentes preservados. Fluxos externos positivos pendentes.
- **F5 parcial:** AUT-004/AUT-005 corrigidos; CON-007 exclusão após HTTP confirmado, erro mantém item (browser desktop/mobile com fixture); CON-009 recuperação anônima usa serviço, resposta pública uniforme e rate limiter existente. Correção adicional do isolamento impede JWT de identidade Auth excluída de cair no legado, com regressão SQL.
- **F6 parcial:** provider/store existentes conectados; deduplicação e revalidação sem cache de autorização no servidor. Início/Sidebar: duas buscas independentes anteriores → **1 GET observado no browser**. Polling Hub visível mantém 60s, oculto sem consultas e retomada imediata/single-flight, em relógio controlado. Sem ganho de latência ou percentual alegado.
- **F7:** suíte integral **4.797 aprovados, zero falhas, 8 não executados**; lint integral zero erros/60 avisos preexistentes. A suíte final inclui os 15 testes SQL de isolamento e quatro do loader; 12 testes Node de catálogo/isolamento também aprovados. Build final sequencial aprovado, incluindo TypeScript, sem excluir verificações.
- **F8 preparada parcialmente:** código candidato 767557a15001febb6060bcfef4108258ab109224 e runbook/manifesto/reversão documentados; publicação, restore nativo e aceite operacional não executados.

Relatório/limites: [CONTINUIDADE-D020.md](CONTINUIDADE-D020.md). Visual anterior/evidências reutilizadas: INTERFACE-IMPLEMENTADA.md e D-018/D-019.

## DEV após limpeza dirigida

Alvo de escrita exclusivo: lwsahhiivxewvwlctppx. Quatro aditivos aplicados nesta rodada: dependências, reserva sintética/RLS, preparação Promoções e correção de identidade Auth excluída. **26 modos globais legados**, constraint de aplicação intacta, zero reservas/concessões/exceções/versões/auditorias funcionais, zero perfis de teste e zero identidades Auth desta rodada. Escopo local expirado. Fixtures de observação e promoção removidas. Hash SGI preservado: 752d52c6d9c43f75d87a6fd3cc7fdbc7.

**Resíduo de limpeza, sem acesso:** o DEV não tinha outro superadmin; o trigger existente impede remover/desativar o último, inclusive uma fixture. Não foi desativado/contornado. Uma linha sintética foi colocada em quarentena com email aleatório sem identidade Auth correspondente, sem perfil, grants, tokens emitidos para o novo email ou reservas. As três identidades Auth foram excluídas. O vínculo do token anterior não corresponde mais ao cadastro. Remover essa linha depende de tratar a regra de bootstrap do DEV com seu responsável; não promover conta real/técnica para resolver a limpeza.

DEV continua parcial e contém a evolução SGI por filial. Sem reset/replay/repair ou sincronização integral.

## Gates e próxima atividade

1. Candidato e regressão encerrados; oito commits funcionais por finalidade e documentação na PR Draft. Deployment automático permanece bloqueado. Ver PUBLICACAO-CONTROLADA.md e verificacoes-continuidade-d020.json.
2. Antes do aceite operacional 4A–4C: fluxos positivos em provedor/Storage de teste reservado. Não usar mensagens/conexões operacionais para suprir ausência de sandbox.
3. 4D/4E/4F: preparar contratos específicos dos consumidores SGI/Prancheta/negociações e regressões de escopo/RPC/Storage. PREP-001/002 continuam nos recortes restantes. Não remover unicidades nem promover SGI F4B para acomodar main legado. Os STATUS atuais foram conferidos em C:/le-bebe/docs/projetos/; fontes de outros projetos preservadas.
4. 4G: contratos/ensaios CON-003 a CON-006/012, atomicidade, recuperação e homologação Matic representativa. Regras de NFe/volumes/timer/OS/Sheets/Calendar intactas.
5. D-004 horários/continuidade/janelas, D-013 status Pedidos, D-007 laboratórios, whitelist, sigilo e versões de dependências continuam pendentes. Células P não viraram deny nem concessões automáticas. Fontes e dependências originais preservadas.

**Veredito:** F3 fechada tecnicamente; F4A–C e recortes F5/F6 entregues em isolamento. Projeto não concluído nem liberado operacionalmente. Fixture, Auth real, integração DEV e homologação operacional permanecem distinguidos.
