# Status — Fundação central de permissões

Projeto: auditoria-geral-permissoes
Estado: EM_EXECUCAO — fundação entregue para revisão; gate de build completo pendente
Fase atual: F1 implementada; componentes independentes F2 implementados, sem integração operacional
Atualizado: 09/12/2026
PR: https://github.com/Lucas-Mastaler/lebebe-app/pull/4 — Draft
Branch: codex/auditoria-geral-permissoes → main

## Entrega atual — D-016

- Catálogo oficial tipado: 92 chaves; 112 entradas + 19 controles específicos cobrem CAP-001 a CAP-131. Consulta de Clientes unificada; Hub gestão inclui consulta.
- Resolvedor puro e adapters isolados: sessão/ativo/perfil/exceções/dependências/contexto/gates, custo e whitelist preservados, erros técnicos sem fallback indevido.
- Modos legado/comparação/aplicação implementados em núcleo testável. Nenhum consumidor operacional foi alterado. Provider/DTO/contexto são opt-in e não estão ligados ao layout/hook/editor atuais.
- Seis tabelas aditivas e duas migrations aplicadas somente no DEV lwsahhiivxewvwlctppx: registros 20261209130331 e 20261209130347. Catálogo92; zero concessões/exceções/versões/auditorias novas; 24 módulos legados; aplicação bloqueada por constraint.
- Auditoria e alteração funcional em uma transação, lock por alvo, versão esperada e 409 no adapter. Escrita de serviço somente pela RPC; definer privado e wrappers invoker. Fixture SQL não toca dados operacionais reais.
- Proposta de compatibilidade revisável por perfil, módulos, dependências, exceções, restrições e pendências. Captura atual dos cinco perfis sem dados de usuários; consultas básicas candidatas, demais direitos sujeitos à revisão antes de carga.
- MCP confirmou preservação das assinaturas de concessões antigas, exceções, ACL/RLS antigas e índices SGI. Módulos Promoções ausentes no DEV não foram criados; suas cinco capacidades têm referência declarada, sem vínculo ativo ao módulo ausente.
- Typecheck0; lint0erros/60avisos; suíte integral4638aprovados/0falhas/8não executados,4646casos/316arquivos, incluindo25SQL antigos e17SQL novos. Regressão final81/81.
- Build completo não aprovado nesta sessão: fontes externas inacessíveis; ensaios de cache real encontraram limitações de subprocesso isolado e validador específico do Webpack. Nenhum guard/check/rota foi alterado para ocultar o bloqueio.

Worktree original preservada: a escrita foi rejeitada fora das raízes permitidas. Implementação na cópia isolada C:/workspace/lebebe-permissoes, mesma branch/histórico e ambiente DEV ignorado, sem atualização de dependências. Base e guard de deploy da branch preservados. Commits de código: 374a1ad5c,96970fd24,79efe4c6c,a6daac9fe,88c33ddfa; documentação no fechamento.

## Próximo passo

Concluir o build padrão em ambiente com acesso permitido às fontes, revisar FUNDACAO-IMPLEMENTADA.md e a entrega da PR Draft. Depois, autorizar interface administrativa e/ou piloto incremental. Não fazer merge/deploy, conceder capacidades ou migrar telas automaticamente.

## Pendências e limites

- D-004 horários/continuidade/janelas individuais; D-013 status Pedidos; D-007 laboratórios; whitelist Matic e versões de dependências permanecem sem nova regra.
- DEV não é espelho integral. Lacunas de Prancheta/essenciais/negociações/vendas digitais, Promoções/bucket e RPCs Matic continuam em PREPARACAO-BASE. Não promover SGI Fase4B nem reaplicar migrations históricas.
- Nenhum login técnico/browser/E2E/visual, homologação operacional ou integração comercial real foi executado. Recuperação ensaiada é transacional local, sem alegar restore nativo/full.
- Oito casos não executados: seis já pulados de consulta-datas-mere e Drive/Redis opt-in. Não são integrações reais aprovadas.
- Não remover temporários/worktrees de etapas anteriores; log legado permanece congelado.

## Retomada sem repetir investigação

Entrada principal: FUNDACAO-IMPLEMENTADA.md. Evidências atuais: evidencias-fundacao-banco-20261209.json, verificacoes-fundacao-20261209.json, compatibilidade-modulos-20261209.json e compatibilidade-perfis-preliminar.json. As capturas/manifesto anteriores permanecem históricos datados. Diferença de testes explicada:4661 -98experimentaisMère +2Resend +81fundação =4646. Nenhum teste foi removido nesta rodada.

**Veredito:** fundação implementada e testes/SQL/MCP aprovados, com build completo pendente; sistema operacional continua legado e sem novas concessões.
