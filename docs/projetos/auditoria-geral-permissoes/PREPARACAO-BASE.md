# Preparação do DEV e estabilização — entrega de 09/12/2026

## Resultado executivo

DEV recuperado e configuração local DEV preparada na worktree exclusiva da PR #4. Typecheck sem erros; suíte geral final com 4.532 aprovações/zero falhas e 33 pulados. Os 25 casos SQL opcionais passaram separadamente: 4.557 aprovações únicas/8 não executados. Build completo passou; lint sem erros/60 avisos na rodada após as correções. Aprovação arquitetural registrada em D-014; nenhum mecanismo novo de autorização ativado. A preparação integral do DEV ainda tem lacunas por módulo, discriminadas abaixo. Isso não autoriza aplicar baseline ou remover a evolução SGI.

## Base e preservação

Produção Vercel: deployment `dpl_9FJTnnTuYiVQTiQve6J7hJNpZtzC`, READY, branch main, SHA `9ea091ef7b4970efdf671c96f8a062eb03083238`. `origin/main` e base da PR coincidem. Promoções (41d00c787/62fc05dcc), Upstash (e4945883c) e Recebimento OS/agenda (9ea091ef7) já estão nesse histórico; não houve merge/cherry-pick de outras branches. O auditado ae2823ba + diffs era outra base, portanto não comparar números de testes como perda de cobertura sem considerar esse delta. Candidata: base publicada + commits técnicos desta PR; não promover código local de Mère, SGI, Prancheta ou poltronas.

Worktree: `C:\Users\lebeb\.codex\worktrees\lebebe-auditoria-documentacao`, branch `codex/auditoria-geral-permissoes`, destino main. Checkout `C:\le-bebe`, seus arquivos/índice/preexistentes e as demais worktrees foram preservados. Código/lock de terceiros não copiados para a branch. Dependências físicas já existentes foram copiadas para node_modules ignorado, sem install/update.

## DEV e isolamento

IDs confirmados novamente via MCP: DEV `lwsahhiivxewvwlctppx`; PROD `phsoawbdvhurroryfnok`. SQL DEV inicialmente falhou 28P01; health informava hibernação. `restore_project` recusou porque já estava ACTIVE_HEALTHY; requisições posteriores SQL/health responderam. Não atribuir a recuperação a um restore bem-sucedido. Não houve contratação/alteração de plano; versão informada pela plataforma passou de 17.11 para 17.12 durante o restabelecimento, sem comando de upgrade nesta entrega.

Conectividade: SELECT READ ONLY on; health MCP completo; Auth health 200; REST service_role com select/limit=0 retornou 200. REST anon negou acesso a app_modulos (42501), coerente com grants restritos, não falha de chave. Local `127.0.0.1:3104`: inicializou; `/api/me/permissoes` sem sessão 401; `/acesso-negado` 200. Smoke HTTP não equivale a browser/E2E nem a login autenticado.

`.env.local` e marcador `.env.lebebe-dev-worktree` foram criados somente nesta worktree, ignorados pelo Git. Credenciais DEV legítimas reutilizadas da configuração de Mère: URL DEV exata, service JWT com ref/papel verificados; publishable existente validada com o endpoint DEV. Não copiar credenciais PROD. Principal permanece apontando ao seu destino anterior, sem sobrescrita.

`npm run dev:safe`, `build:safe`, `test:safe`, `typecheck:safe`, `lint:safe` usam `scripts/dev-safety`. Guard exige worktree/marcador/ref DEV, rejeita referência PROD nos env, remove credenciais operacionais herdadas, desliga flags de efeitos e bloqueia fetch/http/https externos antes do transporte. Runtime local permite somente GET/HEAD ao DEV; escritas e RPC POST remotos ficam bloqueados nesta preparação, inclusive Auth POST. A migration explicitamente revisada foi aplicada pelo MCP em operação separada, não por esse runner. Testes substituem as chaves reais por fixtures e bloqueiam também a rede DEV. Seis testes de política e quatro chamadas de transporte confirmaram os bloqueios; três testes validaram catálogo.

Exceção de rede no build/dev: somente GET de CSS/woff2 de Geist/Geist Mono/Caveat em hosts/padrões específicos, sem headers de credenciais e sem redirects. Não é liberação geral de Google. Guard não é sandbox de SO nem protege comandos arbitrários fora dos runners; não executar scripts legados de homologação/db push. Browser direto não foi homologado e não recebe credenciais de serviços externos. Bootstrap/sessão técnica autenticada não foi ativado nem credencial de teste copiada para ampliar acesso.

## Integrações

| Integração | Estado nesta preparação |
|---|---|
| DigiSac, Calendar, Sheets, Drive, SGI/VPS | credenciais ausentes no env isolado; transporte externo bloqueado; nenhum efeito operacional |
| Resend | chave ausente; construção lazy do cliente permite build/template sem envio; provider mockado nos testes |
| Redis/Upstash | sem credenciais/namespace PROD; testes opt-in desativados; rate limit local informa fail-open existente, sem validação Redis real |
| IA / geocoding / serviços pagos | credenciais ausentes e transporte bloqueado; nenhuma chamada paga |
| Crons/webhooks | não registrados/apontados para localhost; chamadas com efeitos externos e escritas DEV bloqueadas pelo transporte; não iniciar scripts/cron reais |
| Storage | metadados inspecionados; nenhum objeto/arquivo comercial lido ou gravado; upload remoto bloqueado |

## Migrations e schema

Estado antes/depois: DEV 34 → 35 migrations; 99 tabelas public após o aditivo, 22 views e oito tabelas sgi_privado. PROD 112 tabelas public, 22 views/117 migrations, sem escrita. Capturas incluem colunas, constraints, índices, funções, triggers, policies/grants e Auth/Storage estruturais. Não foram lidas linhas de auth.users/sessions, credenciais SGI ou clientes.

149 SQL na base candidata (o levantamento antigo tinha148; release adicionou promocoes_mes_view). Manifesto compara conteúdo SQL registrado e diferenças por objeto, não só nomes. PROD: 50 aplicações equivalentes com mesma versão;50 equivalentes com outro identificador;49 sem prova integral. DEV: duas equivalências confirmadas e nove arquivos com efeitos estruturais efetivamente pendentes;138 sem prova integral de arquivo. Baseline DEV de13partes absorveu estruturas, não preservou correspondência 1:1 com os scripts históricos. “Não confirmada” não significa pendente. O manifesto contém fonte/hash, registro correspondente, objetos/missing e diff completo por categoria; não deve ser usado como lista de execução.

Migration DEV executada: arquivo CLI `environments/supabase-dev/supabase/migrations/20261209015106_dev_recebimento_categorias_decisoes.sql`; registro remoto MCP `20261209015235`, mesmo nome. Nenhum repair histórico. Cria só `recebimento_categorias_decisoes` e PK/CHECK/FK/RLS/ACL; não popula dados nem mexe em módulos/perfis. Necessidade confirmada por GET/PUT existentes e ausência da tabela no DEV. Preflight de ausência evita sobrepor criação concorrente; ensaio PGlite cobriu rollback transacional, grants, categoria/FK e sentinela SGI. Pós-validação remota: RLS true; anon sem SELECT; authenticated sem INSERT; service_role com INSERT.17 definições SGI privadas e oito tabelas preservadas; fingerprint `f2d3dbebb9110dc2f41eeb0debfa81bf` igual antes/depois. Recuperação preferida mantém schema aditivo sem uso e reverte app; nenhuma exclusão/reset remoto executado.

Não aplicar os demais SQL antigos: Promoções original altera concessões de perfis; Prancheta/negociações envolve RPCs/ACL/versões e consumidores SGI; conferência altera persistência Matic; duração manual substitui constraint. Requerem pacotes incrementais específicos com regressão e análise de colisão, não reaplicação indiscriminada.

### SGI por filial: diferença intencional confirmada

DEV tem `sgi_filiais`, oito tabelas privadas (incluindo credenciais: somente metadados), filial_id/revisao_publicada, revisão nos consumidores e wrappers `sgi_v2_*` restritos a service_role. Índice único `sgi_documento_identidade_comercial` usa `(filial_id,numero_lancamento)`; não há índice único global somente por lançamento nessa tabela. Consumidores ainda conservam algumas unicidades por lançamento: limitação já registrada em SGI Fase4A, não remover nesta tarefa. Fonte: captura DEV e `C:\le-bebe\docs\projetos\sgi-identidade-por-filial\STATUS.md`/IMPLANTACAO-PRODUCAO.md de30/10. A síntese antiga dizia manter UNIQUE global em etapas anteriores; catálogo atual/M6 prevalece para o estado observado. Não regredir o DEV para acomodar main legado. Fase4B e integração SGI em produção continuam não autorizadas.

### Prontidão por recorte e bloqueios

| ID / prioridade | Confirmado / consequência / próximo passo |
|---|---|
| PREP-001 P1 | DEV SGI2 e main consumidores legados divergem; manter escritas runtime bloqueadas. Integrar somente pacote SGI aprovado em candidato dedicado, sem promover Fase4B. |
| PREP-002 P1 | DEV ainda não tem estruturas novas de essenciais/negociações/vendas digitais e Promoções/bucket; testes integrados desses módulos não liberados. Preparar pacotes por módulo preservando RPCs/SGI e concessões. |
| PREP-003 P1 |23 alertas de dependência contextualizados; atualizar somente versões/pacotes aprovados e ensaiados (DEPENDENCIAS). Não incidente comprovado. |
| PREP-004 P2 | Equivalência de49 SQL PROD/138 DEV não integralmente comprovada; comparar efeito/objeto antes de cada pacote. Nunca repair/replay para coincidir listas. |
| PREP-005 P2 | Login técnico/redirects/providers SMTP/MFA e Storage real não homologados; Management config atual não disponível via ferramentas usadas. Não inventar configuração nem copiar usuários. |

Cada recorte tem evidências nos JSON/código citados; complexidade P1 é estrutural, dependências SGI/Prancheta/Storage/perfis. Efeito colateral a evitar: perda de integridade por filial, reabertura de acesso, alteração de timer/volumes e integração real. Testes necessários: contrato SQL/RPC/ACL, concorrência/rollback, acesso permitido/negado e fixtures não comerciais. Base técnica local estável permite revisão do catálogo e arquitetura; DEV não é declarado espelho integral nem homologado para todos os módulos.

## Mudanças técnicas efetivas

- TypeScript: stubs NODE_ENV tipados e restaurados, ProcessEnv de fixture, mock NextResponse/User/AllowedUser completo e fixture de insert com campos opcionais corretos.
- Testes: OAuth refresh e GID atual mockados; motivoVisitaOutro obrigatório preservado; texto operacional atual preservado; DTO de diagnóstico desativado validado com motivo exato; options reais do orquestrador mantidas.
- Lint: const em contadores invariantes; tipos de comparação reais; aviso de limite de cores limpo antes do commit da renderização quando props removem cor, sem mudar limite/seleção.
- Build: cliente Resend criado ao enviar, não ao importar; dois testes verificam ausência de efeito no import, payload e propagação de erro. Não inserir chave fictícia para encobrir configuração.
- Preparação: guards/entrypoints, env ignorado, migration DEV específica, catálogo documental/testes e supressão de auto deployment só nesta branch em vercel.json. Não altera crons/proteção/variáveis ou configuração PROD.

## Pendências de aprovação

D-004 horários/janelas/continuidade; D-013 status Pedidos; D-007 laboratórios. Revisão do catálogo canônico/contratos/modelo SQL e autorização específica da implementação estrutural. Versões seletivas de dependências. Nenhum desses pontos foi decidido por esta entrega. Retomar pelo STATUS; não reiniciar auditoria nem avançar implementação de permissões automaticamente.

## Versionamento desta entrega

`ce0dea7ec`: isolamento/guard/DEV e aditivo. `98d905484`: correções técnicas e regressões. A consolidação documental/manifesto/contratos é o commit seguinte desta PR. Destino main, Draft; não fazer merge.
