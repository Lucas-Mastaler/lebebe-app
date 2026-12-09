# Fundação central de permissões — entrega D-016

> Atualização D-017 (09/12/2026): build completo aprovado e interface isolada implementada. Estado atual em INTERFACE-IMPLEMENTADA.md e STATUS.md; afirmações de pendência/proposta abaixo registram a etapa histórica anterior. Nenhuma ativação operacional autorizada.

09/12/2026. Fase 1 implementada e componentes independentes da Fase 2 entregues. **Não houve integração operacional, concessão funcional, merge ou deploy. Build completo permanece pendente pelos bloqueios descritos abaixo.**

## 1. Arquitetura entregue

`permissoes-app.ts` exporta tipos, identificadores, catálogo e validador. `permissoes/catalogo-dados.ts` contém a fonte tipada, sem importar documentos em runtime. Permanecem 92 chaves, cobrindo 112 entradas de negócio; os outros 19 registros do inventário conservam controles técnicos próprios. Total rastreado: CAP-001 a CAP-131, sem lacunas ou IDs duplicados. Não foram criados direitos de filtro, paginação, zoom ou laboratório.

Clientes possui uma concessão canônica de consulta; as entradas da Ficha e de Clientes continuam alternativas. Dependências de uma entrada são AND; alternativas são OR, sem usar uma tela para contornar o gate da outra. Gestão Hub inclui consulta sem checkbox equivalente adicional e mantém o módulo de gestão obrigatório para ações. Superadmin preserva o acesso total, mas não remove gates operacionais/whitelist.

`resolvedor.ts` é puro e distingue capacidade inexistente, não cadastrada, não concedida e negada individualmente. Resolve sessão, usuário ativo, perfil ativo/ausente, override, módulo/contexto e dependências. Gates explícitos de unidade, autoria, estado, prazo, horário, whitelist e regra adicional devem vir dos adapters operacionais futuros; ausência de validação não concede. Não inventa a política pendente de horário/status. Custo usa a restrição fixa existente; conceder a capacidade não libera custo para consultora/supervisora. Falha técnica devolve 503, sem fallback de perfil.

## 2. Consulta e sessão, sem integração global

`contexto.ts` compartilha uma única Promise dentro de cada requisição, sem cache global por usuário. O adapter `servidor.ts` autentica com o helper SSR existente e usa o ID operacional confirmado; a RPC lê um snapshot consistente em uma instrução SQL. O snapshot não contém email/token/dados comerciais. Seu hash/versões muda com alterações relevantes. O backend relê o contexto por requisição.

DTO compacto distingue capacidades aplicadas das disponíveis para comparação. `ProviderPermissoes.tsx` e `sessao-cliente.ts` estão isolados: compartilham chamadas, tratam carregamento/erro, revalidam no foco/visibilidade, invalidam por alteração administrativa/versão e descartam respostas antigas no logout. TTL de 30s controla reaproveitamento quando consultado; não há autorização de servidor em cache persistente. Nenhum layout, hook atual, endpoint ou editor administrativo consome esses novos componentes. A integração futura deve ligar os eventos de autenticação e definir a política de atualização visual do piloto.

## 3. Banco e migrations

Estruturas novas, todas com RLS habilitada e sem privilégios anon/authenticated:

| Tabela | Finalidade |
|---|---|
| app_permissoes | Catálogo versionado, metadados e dependências por entrada |
| app_permissoes_funcionais_perfil | Concessão/negação booleana por perfil e chave |
| app_permissoes_funcionais_usuario | Exceção individual explícita |
| app_permissoes_versoes | Versão otimista por perfil ou usuário, com FKs e alvo exclusivo |
| app_permissoes_auditoria | Ator, configuração/alvo, antes/depois, diferenças, versões e data |
| app_permissoes_migracao | Modo e versão por módulo existente |

Migrations locais foram criadas pela CLI e ensaiadas em PGlite 0.5.8/PostgreSQL isolado. SQL/CLI foram obtidos do cache verificado, sem atualizar dependências do app.

| Arquivo local | Registro DEV aplicado |
|---|---|
| 20261209120740_fundacao_permissoes_funcionais.sql | 20261209130331 — fundacao_permissoes_funcionais |
| 20261209120741_catalogo_permissoes_funcionais.sql | 20261209130347 — catalogo_permissoes_funcionais |

Destino único: **Lebebe Dev, lwsahhiivxewvwlctppx**. A primeira tentativa retornou confirmação expirada; SELECT comprovou ausência de efeito antes de uma nova chamada bem-sucedida. Nenhuma migration foi executada em PROD. Nenhum replay histórico, reset, repair, grant antigo ou guard de ambiente foi alterado.

Pós-validação MCP: 92 registros de catálogo; zero concessões de perfil, exceções individuais, versões e eventos novos; 24 módulos em legado; aplicação bloqueada também pela constraint `app_permissoes_fundacao_sem_aplicacao`. As cinco capacidades de Promoções mantêm `modulo_id` nulo porque os dois módulos ainda não existem no DEV. A referência declarada continua nas entradas; esta rodada não cria módulos legados nem reinterpreta os leitores ativos sem perfil.

## 4. Auditoria e concorrência

`alterar_permissoes_funcionais` é um wrapper invoker de serviço para um definer mínimo em `permissoes_privado`, com search_path vazio e EXECUTE revogado de PUBLIC/anon/authenticated. O backend autentica superadmin; o banco revalida o ator ativo/superadmin. Alvos reais são protegidos por FK, o alvo é bloqueado durante a transação e a versão esperada impede sobrescrita antiga. SQLSTATE 40001 vira 409 no adapter.

Estado anterior, diferenças e versão resultante são calculados no banco; uma falha no insert de auditoria desfaz concessões e versão. Nem service_role recebe INSERT/UPDATE/DELETE direto nas tabelas novas. As funções e tabelas antigas não foram substituídas. O novo editor administrativo não foi conectado. Configuração de catálogo/modos continua por migration revisada; aplicação futura exige autorização e retirada explícita da constraint de bloqueio, além dos gates de cada lote.

## 5. Migração e compatibilidade

- Legado: devolve exatamente o resultado recebido do guard atual, inclusive suas negações/erros.
- Comparação: calcula proposta e divergência; mantém o resultado legado. Registro técnico contém somente chave, módulo, modo, versão e booleanos.
- Aplicação: comportamento puro coberto por testes sintéticos; proibido no banco nesta etapa e sem consumidores na aplicação.

`gerar-compatibilidade.mjs` lê entrada revisável sem acesso remoto e produz proposta por perfil/módulos/exceções/dependências/restrições. Só propõe quando interface, backend e regra foram confirmados; divergências e dependências sem proposta ficam pendentes. Não grava concessões.

`compatibilidade-modulos-20261209.json` registra a configuração atual dos cinco perfis, obtida por MCP somente em leitura, sem usuários; havia zero exceções individuais. `preparar-compatibilidade-perfis.mjs` gera `compatibilidade-perfis-preliminar.json`: consultas básicas dos módulos confirmados são candidatas à revisão; operações adicionais não são concedidas indiscriminadamente. Promoções vigente, Recebimento/whitelist e status Pedidos ficam explícitos. A prévia não é uma carga final autorizada.

Comandos reproduzíveis:

- `node scripts/permissoes/gerar-catalogo-sql.mjs supabase/migrations/20261209120741_catalogo_permissoes_funcionais.sql --verificar`
- `node scripts/permissoes/gerar-compatibilidade.mjs scripts/permissoes/compatibilidade-exemplo.json <saida-temporaria.json>`
- `node scripts/permissoes/preparar-compatibilidade-perfis.mjs`

Lotes preservados: Agendamentos/Horários/Dashboard/Chamados; Promoções; Hub/DigiSac; Pedidos; Atendimento; Comercial/Datas; Matic. Cada lote ainda precisa de revisão de carga, adapters de objeto, janela aprovada quando pertinente, caminhos diretos SQL/RPC/Storage e homologação antes de aplicar. Procurar Datas permanece Frente 0 — Controle; seus dois documentos oficiais foram consultados sem alteração do motor.

## 6. Validações e limites

| Verificação | Resultado |
|---|---|
| Typecheck isolado | Zero erros na verificação integral, sem artefatos de outro bundler |
| Lint integral | Zero erros; 60 avisos preexistentes |
| Suíte integral com runtime SQL | 4.638 aprovados, zero falhas, oito não executados; 4.646 casos, 316 arquivos |
| Testes novos | 81 casos em três arquivos: 48 catálogo/resolvedor/contexto/compatibilidade, 17 SQL, 16 adapters |
| SQL anterior | Os 25 casos opcionais de negociação foram executados na suíte integral; não somar novamente |
| Regressão localizada final | 81 casos, cobrindo também evento administrativo atrasado após logout |
| Catálogo/CLI | Seed oficial consistente; prévia sintética e cinco perfis gerados sem rede |
| MCP DEV | Catálogo/ACL/RLS/RPC/zero grants/modos/constraint conferidos; assinaturas antigas preservadas |
| Diff | Somente novas fundações, scripts, migrations e documentos deste projeto; nenhum consumidor operacional alterado |
| Build completo | **Pendente**, sem desativar guards ou checks |

Build padrão Turbopack: bloqueio de conexão ao Google Fonts (Geist, Geist Mono e Caveat). Tentativas com as fontes reais do build anterior, verificadas byte a byte, ficaram limitadas: Webpack compilou, mas seu validador gerado rejeitou o parâmetro opcional de GET da rota de rascunhos já existente; Turbopack com respostas locais exigiu um subprocesso em diretório incompatível com o guard de worktree. Não foi alterada essa rota nem relaxado o isolamento para obter sucesso. Artefatos temporários desse ensaio foram removidos somente da cópia desta sessão. Não declarar build aprovado por compilação parcial ou pelo resultado histórico.

Diferença histórica de testes confirmada nos resultados JSON antigos: auditoria original 4.661 casos; candidata preparada 4.565 = menos 98 casos experimentais Mère de outra worktree, mais dois casos novos de Resend. Os sete arquivos Mère são estabilizacao (39), experimental (24), gate-poc (6), politica-dados (16), revisao-saida (1), rodada4 (4) e schema5 (8). Nenhum foi removido desta branch nesta rodada. A fundação adiciona 81: total atual 4.646. Oito não executados continuam seis casos já pulados de consulta-datas-mere e duas integrações opt-in (Drive/Redis), sem efeitos externos.

Advisors das estruturas novas: somente seis INFO de [RLS habilitada sem policy](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy), intencionais em tabelas server-only sem ACL de navegador; leitura service_role ignora RLS. Nenhum alerta de outro projeto foi corrigido nesta rodada.

## 7. Preservação, recuperação e pendências

`evidencias-fundacao-banco-20261209.json` contém metadados e assinaturas antes/depois. Concessões de perfil, exceções individuais, ACL/RLS antigas e índices SGI ficaram idênticos. As diferenças intencionais do SGI por filial não foram alteradas. Na aplicação, nenhum arquivo de rota/página/hook atual mudou. Package/lock e configuração Vercel permanecem iguais à base e nenhum ambiente real foi versionado.

Recuperação ensaiada: DDL inteiro em transação com rollback deixa as tabelas ausentes; falha de auditoria e versão conflitante não deixam escrita parcial. No DEV, rollback operacional consiste em manter as estruturas novas sem consumidores e em legado, sem apagar tabelas ou restaurar o banco compartilhado. Correções futuras são incrementais; nenhuma restauração nativa/full foi alegada ou executada.

DEV continua parcial em Prancheta/essenciais/negociações/vendas digitais, Promoções/bucket e RPCs Matic; não é espelho integral. Não foram feitos login técnico/browser/E2E/visual nem integrações comerciais reais. Pendentes D-004 (horários/continuidade/janelas), D-013 (status após RASCUNHO), D-007 (laboratórios), whitelist Matic e versões de dependências. Não mudar essas regras para liberar testes ou pilotos.

## 8. Arquivos e continuidade

Código: `src/lib/auth/permissoes-app.ts` e `src/lib/auth/permissoes/{catalogo-dados,resolvedor,contexto,compatibilidade,servidor,sessao-cliente,ProviderPermissoes}`; três testes `.test.ts` na mesma pasta. Scripts/fixtures: `scripts/permissoes/`. Banco: as duas migrations acima. Documentos alterados: ESCOPO, PLANO, STATUS, DECISOES, CONTRATOS-PERMISSOES, ARQUITETURA-PERMISSOES, este relatório, evidências e as duas prévias JSON; entrada do índice atualizada. Lista exata fica no diff da PR.

Commits por finalidade: 374a1ad5c catálogo; 96970fd24 banco/RPC/auditoria atômica; 79efe4c6c resolvedor/compatibilidade; a6daac9fe adapters/versão/provider; 88c33ddfa testes; documentação no commit de fechamento. A auditoria SQL pertence à mesma migration transacional para não fragmentar sua aplicação.

PR de acompanhamento: https://github.com/Lucas-Mastaler/lebebe-app/pull/4, sempre Draft. A publicação deve confirmar a branch ainda em e897895b1 antes do avanço e o bloqueio Vercel: `deploymentEnabled` false para esta branch; o último deploy observado era 6be981c66, anterior à proteção, sem deploy dos três commits seguintes.

**Veredito:** fundação estrutural implementada e validada por testes/SQL/MCP; integração funcional continua desativada. A entrega ainda tem o gate de build completo pendente. Próximo passo: executar o build padrão em ambiente com acesso permitido às fontes, concluir esse gate e revisar a fundação; depois autorizar a interface administrativa e/ou um piloto controlado, com as decisões operacionais pertinentes resolvidas.
