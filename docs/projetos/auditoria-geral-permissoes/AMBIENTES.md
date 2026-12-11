# DEV, PROD, migrations e integrações

Atualização 09/12 UTC — D-014: DEV respondeu SQL e Auth health 200; health MCP completo. Main/PROD confirmados em 9ea091ef7. Worktree exclusiva configurada com DEV e integrações bloqueadas. Capturas e manifesto datados de preparação complementam a auditoria histórica abaixo.

Migration incremental DEV de categorias preparada em environments/supabase-dev/supabase/migrations, fora da cadeia PROD. Necessidade: tabela ausente no DEV, presente no PROD e requerida pelo GET/PUT existente. Sem relação SGI, dados ou mudanças de regra; preserva RLS e ausência de grants anon/authenticated. Antes de aplicar: ensaio PGlite de constraints/ACL/rollback e preflight de ausência; recuperação preferida mantém tabela aditiva vazia e reverte app. Qualquer remoção posterior requer comprovação de ausência de uso e autorização dirigida. As demais lacunas não serão tratadas por replay.

Referência: 08/12/2026. Inspeção via MCP Supabase, somente catálogos/configuração funcional sem dados de clientes. Todas as consultas SQL foram envolvidas em `BEGIN READ ONLY` e `ROLLBACK`. Nenhuma migration/RPC de negócio foi executada.

## Identificação confirmada

| Aspecto | PROD | DEV |
|---|---|---|
| Projeto | lebebe.app / `phsoawbdvhurroryfnok` | Lebebe Dev / `lwsahhiivxewvwlctppx` |
| Conexão MCP | conta Supabase | conta lebebe-dev |
| Organização | nqcxoovlhizijbnsfkfw | ufabmgztrjeciliqpzpp, distinta da PROD |
| Região | us-east-2 | us-east-1 |
| Postgre SQL informado | 17.6.1.063 | 17.11.0.003 |
| Listagem | ACTIVE_HEALTHY | ACTIVE_HEALTHY |
| SQL | respondeu | três tentativas READ ONLY recusadas com ECONNREFUSED |
| Checks | security/performance/health completos no retorno do advisor | unavailable; motivo informa hibernated |
| Branches Supabase | nenhuma listada | nenhuma listada |
| Edge Functions | nenhuma listada | nenhuma listada |
| Prontidão para implementação | ambiente operacional, não alvo de testes desta etapa | **não demonstrada; não liberar escrita/migration** |

O DEV é outro projeto, não um branch listado dentro do PROD. A diferença de região/patch não é, isoladamente, defeito. O indicador ACTIVE_HEALTHY não substitui uma consulta SQL bem sucedida. Não foi solicitado restore/wake, nem alterada configuração para contornar a recusa.

## Configuração esperada e separação

- `src/lib/supabase/client.ts`, `server.ts` e `service.ts` usam NEXT_PUBLIC_SUPABASE_URL/ANON_KEY e SUPABASE_SERVICE_ROLE_KEY. `.env.example` documenta variáveis, sem seleção automática de banco DEV por nome de branch.
- A **URL** de `.env.local` foi inspecionada sem imprimir valores de chaves: aponta para PROD. Portanto, iniciar localhost com esse arquivo não cria isolamento. Nenhum servidor da aplicação foi iniciado contra esse banco.
- O checkout não apresentou `supabase/config.toml` nem `supabase/.temp/project-ref` na busca dirigida. Isso não impede o MCP; também não oferece uma configuração local de stack pronta para esta auditoria.
- A cópia de verificação não recebeu nenhum `.env*` do usuário. O build sintético usou somente destino loopback e valores fictícios, sem gerar login, email ou operação real.
- Auth usa Google/Supabase e há OAuth Google técnico separado, service account Gmail, tokens cron/Bearer e bootstrap técnico. Não copiar credenciais, refresh tokens nem usuários de PROD para DEV.
- Metadata da estrutura Auth (users/sessions/identities/refresh_tokens/mfa_factors) foi capturada, sem ler linhas. Configuração atual de providers/redirect URLs/SMTP/MFA da Management API não está disponível pelas ferramentas Supabase conectadas desta sessão; não foi presumida a partir do código. O advisor sinaliza proteção de senhas vazadas desabilitada; é alerta de configuração para revisão própria, não teste de login.

## Catálogo PROD coletado

| Evidência | Quantidade/resultado |
|---|---|
| Relações consultadas | 172: public 134 (112 tabelas +22 views), auth 27, storage 10, supabase_migrations 1 |
| RLS em tabelas public | 112/112 habilitadas; isso não prova granularidade correta |
| Colunas | 1850 nos schemas coletados |
| Constraints / índices / triggers | 692 /571 /67 |
| Funções public |126, com assinatura, definição, ACL, search_path e definer |
| Policies |142 entre os schemas coletados |
| Grants relevantes |1559 entradas para anon/authenticated/service_role |
| Migrations registradas |117 |
| Módulos / perfis |26 módulos ativos;4 perfis ativos e 1 inativo |
| Configuração de exceções |0 overrides individuais e 0 janelas individuais na captura |
| Resumo de usuários |16 permitidos,15 ativos,2 superadmins; somente contagem agregada |

Os metadados inteiros estão nos JSON datados. Nenhuma tabela/coluna/RPC literal encontrada no inventário AST ficou ausente do catálogo PROD (`compatibilidade-estatica-schema.json`). Esse check só cobre **nomes literais**, não garante todas as colunas de selects dinâmicos, contratos de tipos, escala numérica ou comportamento das RPCs. As áreas sensíveis de autorização, Recebimento e Prancheta foram lidas adicionalmente, com particularidades em ARQUITETURA/ACHADOS.

### Storage

| Bucket | Público | Limites confirmados |
|---|---|---|
| logo |sim |sem file_size_limit declarado |
| planejador-3 d |sim |GLB/PNG/WebP/JSON; sem limite declarado |
| pedidos-personalizados-anexos |não |10MB, JPEG/PNG/WebP/PDF |
| promocoes-mes |não |10MB, JPEG/PNG/WebP/PDF |

Policies de storage estão na captura. Objetos, nomes de arquivos comerciais e URLs assinadas reais não foram extraídos. A inspeção de bucket não valida entrega de arquivo ou expiração de URL no cliente. Planejador-3 d não é uma página deste checkout; preservar o bucket, sem migração por associação de nome.

### Planos e estatísticas

Estatísticas de pg_stat_user_tables/indexes são estimativas acumuladas, não contagem comercial ou benchmark. Ex.: geocoding_audit estimava 35783 linhas; recebimentos 51, recebimento_itens 1061, volumes 2537 e OS131. Fontes: `evidencias-prod-estatisticas-20261208.json`.

Três EXPLAIN FORMAT JSON, **sem ANALYZE**, confirmaram seleção de índices já existentes: idx_search_execution_audit_created_at (recorte 08/11–09/12), idx_geocoding_audit_created_at (>=08/11 e duração não nula) e idx_recebimento_itens_rec (UUID sintético inexistente). Os custos/linhas são estimados; não comprovam tempo de resposta, nem dispensam medição autenticada/representativa no DEV preparado. Não recomendar índice novo para esses recortes apenas por volume.

Advisors:3 pares de índices duplicados,38 FKs sem índice sugerido,89 índices sem uso observado,21 ocorrências de policies permissivas múltiplas,3 initplan,12 search_path mutáveis,7 funções definer chamáveis por anon e 7 por authenticated;62 tabelas RLS sempolicy. Essas 62 incluem intenção server-only: não criar policies para “corrigir” o alerta. Cada achado exige contexto. Nenhuma exploração foi executada.

## Migrations: divergência real e limites

O repositório tem 148 arquivos SQL, PROD117 registros. Comparando **nome exato**,45 nomes aparecem apenas no checkout,14 apenas no registro PROD e 50 nomes coincidentes têm versão distinta. `reconciliacao-migrations.json` lista cada arquivo/versão.

Não são 45 migrations comprovadamente pendentes. Há baseline numérica antiga, execuções com outra versão/nome e equivalências publicadas. Exemplo material: PROD tem `20261202185125_promocoes_mes_view`, ausente do checkout; a tabela app_modulos confirma essa evolução. O projeto SGI registra DEV com estrutura especializada que ainda não foi promovida a PROD.

Não executar `db push`, reset, repair, replay de baseline ou copiar PROD sobre DEV com base nessa diferença. O plano exige manifesto de equivalência: arquivo local → registro remoto → objetos/assinatura/ACL → decisão (equivalente, substituir por incremental, ausente confirmado ou exclusivo DEV). Nesta etapa o registro foi comparado; não foi produzida equivalência de conteúdo de todos os 148 arquivos, porque o DEV não respondeu e isso seria indevido como declaração de sincronização completa.

## Atividades que usam DEV ou compartilham contratos

| Projeto/trabalho | Evidência no Harness | Dependência/conflito a preservar |
|---|---|---|
| SGI identidade por filial | STATUS de 30/10; D-022/023/026, fase 4 a/dev-catalogo.json | DEV compartilhado contém evolução SGI específica; contrato de identidade por filial, FKs/uniqueness de consumidores e gateway. Fase 4B não autorizada nesse projeto. Não resetar nem substituir catálogo por PROD. |
| Prancheta Virtual | STATUS/DECISÕES vigentes, implementação publicada e homologações pendentes | Rascunhos/crianças/essenciais/negociações e SQL de autorização; mudanças locais/operacionais em curso. Preservar versões, unidades, snapshot e prazo de edição. |
| Promoções | worktree promocoes-zoom-release e módulo PROD de 02/12 | Checkout principal não representa integralmente a separação view/gestão publicada. |
| Recebimento OS/agenda | worktree recebimento-os-agenda-release; diffs locais listados no Git | Finalização, Calendar, categorias/duração manual e helpers já alterados. Não sobrepor. |
| Confidencialidade de custos | projeto em execução, fase 2 publicada | Regra fixa por perfil continua obrigatória em DTO/query. |
| Mère IA | STATUS atual com POC/revisão humana | Não executar nova POC/pedido pago nem ativar respostas; apenas mapear capabilities do que existe. |
| Decorisi / poltronas | STATUS próprios; ativação/gates e design em andamento | Direitos por fornecedor e workflow precisam considerar a base que for integrada depois; esta proposta não autoriza implantar poltronas. |
| Upstash | worktree upstash-security | Redis, rate limit e consumo: coordenar alterações e namespace de teste, sem compartilhar token/dados PROD. |
| Design System | projeto ativo, validação manual de telas pendente | Reutilizar componentes e filtros v 2, sem reabrir decisões aprovadas. |

As entradas de Harness provam dependência e estado documentado, não exclusividade de uso atual do DEV. Não foi possível observar schema/atividade DEV; “ninguém está usando” não foi confirmado. Nenhuma mensagem foi enviada a outras pessoas/agentes.

## Plano específico de preparação e sincronização (futuro, exige aprovação)

1. **Disponibilidade e reserva:** responsável do DEV confirma janela/coordenação com SGI, preserva estado; restabelecer disponibilidade somente sob autorização própria. Rodar SELECT e catálogo READ ONLY para comprovar alvo. Não reutilizar PROD como substituto.
2. **Captura comparável:** repetir a mesma seleção de pg_class/columns/constraints/indexes/policies/functions/triggers/grants/migrations/buckets no DEV; incluir schemas privados SGI. Comparar com as evidências PROD e contratos DEV preservados, sem ler clientes/credenciais.
3. **Base de código:** reconciliar somente os releases conflitantes identificados (Promoções, Recebimento, SGI/Prancheta) em checkout isolado, preservar diffs. Definir SHA candidato; atualizar manifesto de objetos, não reinvestigar os 40 inventários se os arquivos não mudaram.
4. **Manifesto aditivo:** resolver os 45/14/50 casos por objeto; separar diferenças intencionais SGI de faltas efetivas do app. Preparar migrations incrementais idempotentes e revisão de grants/RLS/search_path. Nenhuma remoção/destruição automática. Guard de destino exige ref DEV exato.
5. **Ensaio local:** Postgre SQL efêmero com fixtures e roles representativas; aplicar o pacote incremental e testar regressão/rollback lógico. Esse ensaio é diferente das 25 verificações SQL já executadas de negociação.
6. **Configuração de testes:** env ignorado/seguro com DEV, chaves próprias, redirect OAuth de DEV, conta técnica já prevista; Storage privado com fixtures não comerciais; Google/Drive/Sheets/Calendar/DigiSac/SGI/VPS/Resend/providers apontam para mocks/sandboxes ou ficam explicitamente desabilitados. Redis com namespace e orçamento próprios. Não copiar secrets nem registrar seus valores no Harness.
7. **Aplicação autorizada no DEV:** backup/restauração do estado específico, migrations revisadas, schema diff e testes convencionais. Registrar SHA, migrations, objetos/ACL e validações. Sem escrita PROD.
8. **Gate de prontidão:** SQLsaudável, schema compatível com base escolhida, intenção SGI preservada, nenhum segredo/integração PROD nos testes, Auth/Storage/filiais/perfis técnicos testados, matriz de autorização e recuperação aprovadas. Só então iniciar integração do novo modelo de permissões no DEV.

**Reversão:** preferir reverter aplicação/flag do módulo e manter schema aditivo; nunca resetar o DEV compartilhado ou restaurar globalmente dados por conta própria. Eventual restauração é dirigida e coordenada com os donos das outras atividades.
