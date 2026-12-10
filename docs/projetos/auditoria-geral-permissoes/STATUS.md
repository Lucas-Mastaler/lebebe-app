# Status — Permissões, confiabilidade e desempenho

Projeto: auditoria-geral-permissoes
Estado: EM_EXECUCAO — decisões operacionais D-026 aprovadas; novas frentes técnicas
Atualizado: 10/12/2026 (São Paulo)
PR: https://github.com/Lucas-Mastaler/lebebe-app/pull/4 — Draft
Branch: codex/auditoria-geral-permissoes
Worktree: C:/Users/lebeb/.codex/worktrees/lebebe-auditoria-documentacao

## Contrato vigente

D-022 autoriza avanço autônomo e releases independentes sob todos os gates. D-026 resolveu as decisões humanas de horários/continuidade, ampliação individual com vigência/auditoria, avanço de Pedidos, laboratórios DEV/Preview, desativação/reativação e concessões iniciais editáveis. Implementação e validação desses complementos continuam necessárias. Não há pedido pendente de aprovação técnica desses contratos.

Página aberta não caracteriza operação iniciada. Exceção amplia o horário somente durante sua vigência. Após Venda fechada, avanço de Pedidos para Gestão/Pós-venda/Superadmin; criação/fechamento inicial preservados aos vendedores autorizados. Cadastros desativados não concedem acesso, com histórico e último superadmin preservados. Listas iniciais de concessões são configuração editável, não hardcode de perfis.

**Ativação em usuários reais continua reservada à revisão posterior.** Nenhuma matriz/grant/modo funcional foi aplicado a funcionários. Custos internos, whitelist Matic, unidade, autoria, prazo, estado e demais regras aprovadas preservados. Interface administrativa homologada; layout/EditorCapacidades/ui/* preservados.

## Produção: quatro pacotes independentes

| Pacote | PR / merge | Deployment |
| --- | --- | --- |
| A confiabilidade/runtime | #5 / b1a8dafc9e522513639d644bf4550bfab8079a2e | dpl_2zfQG8rVszd3bNZGza8TGawmcbMr |
| B1 histórico comercial | #6 / ad7ea5442574cb9f450aa64b9a6202e059e4637e | dpl_A61C7KRPYj23b9m2tYq5rSNUpDKF |
| A2 transporte de auditoria | #7 / c7466f4a232f6e336cbcc9f135a707f312e08c09 | dpl_Enx4r1sCPYBZVRvLYMPTd9DJH6z5 |
| B2–B5 desempenho | #8 / c5acb6e9b01f47f5fbb011c24c5d7a116577061d | dpl_3gUm5ESi6V2v5D31oeXfmGsGARXp |

**Atual: main c5acb6e9b, READY/production e aliases lebebe.cloud confirmados via MCP. Zero migrations PROD; nenhum rollback executado.** Árvores de candidatos/merges conferidas. Crons, webhooks, env e integrações mantidos. A PR #4 não foi publicada integralmente.

Pós-checks amostrais: A sessão/rotas/HTTP/imagens/logs; B consulta/paginação autenticada200; A2 Auth/adminAPIs200/console0; B2–B5 quatro rotas de leitura aprovadas. Métricas: POST de consulta200, Resumo principal/faixas/provedores renderizados. Recebimento: lista200, resumo numérico/indicador booleano e zero GETs de detalhe no mount fechado. Pedidos: opções/contagem/lista200. Comercial: consulta200/20 linhas e detalhe aberto sem erro, somente GETs estruturais, sem comandos de IA/sync. Logs error/fatal filtrados por deployment, janela15min, sem linhas retornadas. Não é validação de todos funcionários/integrações ou benchmark de TTFB. Provas e rollback em [RELEASES-CONTROLADAS](RELEASES-CONTROLADAS.md) e JSONs de pós-publicação.

## Integrado da PR #4

92 capacidades integradas dos92 registros atuais, ainda somente candidatas DEV: lotes4A–4G, complementos, sete chavesD-026, consulta ConfigDatas e custos. D-013/cba6cfce4 formaliza avanço por etapa; seiscontroles/fda0e5d87 e consulta910377662 usam mesmo adapter UI/API. Custos59c4f5b0a: sigilo fixo AND capacidade, omissão no servidor sem bloquear o pedido; preços/totalVenda preservados. Registro/projeção5403754e2. Integração não equivale a homologação de todos fluxos/fornecedores ou ativação real.

Proposta local92, sem transporte/escrita no banco: quatro perfis históricos ativos,88 valores definidos e quatro células técnicas pendentes por perfil; false não é concessão positiva. Verificador45c1cc49c: zero dependências inválidas após consulta ConfigDatas. Nenhuma aplicação a funcionários. Geradorf2983b165 preserva matriz revisada inteira e decisões/textos aprovados:460células e metadata, sem recalcular captura histórica/hashes;41testesNode e --check semdrift.

QA local do código24519f7b5: **5.456 aprovações únicas/zero falhas/oito não executados**,27 Node, TypeScript0, lint0erros/59avisos e build completo Next16.5.1. Geral inicial5.261/0/203 seguida dos195 casos SQL antes omitidos, todos aprovados. Oito restantes: seis skips preexistentes de geocache e dois opt-in reais Drive/Redis. Reconciliadas mainA2 em40ccd5e94 e mainB2–B5 em f22d40b2a; conflitos restritos aos recortes já integrados foram resolvidos preservando CON-009/gates DEV/testes. Árvore funcional permaneceu byteidêntica à verificada; sem repetição inútil de QA por metadados Git.

D-026 novo:44 testes de laboratórios/servidor/middleware,70 catálogo/ativação,282 Pedidos,205 capacidades/ConfigDatas e91 custos passaram nos próprios recortes; esses totais se sobrepõem e não substituem geral/build conjunto, ainda pendentes. Labsfdd558a74/12aa3e23d limitam quatro entradasDEV/Preview, preservando componentes e rotas operacionais. Pacote A4 isolado em preparação, não publicado.

A2 isolado:4.658/0/8,73dirigidos,TS/build/lint0/60,24smokes locais e Preview aprovado. B2–B5 composto:4.694/0/8,163dirigidos,TS/lint0/60/build; delta exato12arquivos sobreA2. Componentes reais em browser desktop/mobile com transporte simulado cobriram lazy load, resposta lenta, detalhe500/lista válida, edição, recuperação, callback e conflitos409. Promoções teve Auth/HTTP Next/Storage DEV real concluído/limpo. NFe28cenários são mocks, não importação operacional real.

## Banco DEV e recortes pendentes

Destino exclusivo de escrita da continuidade: **lwsahhiivxewvwlctppx**. Oito migrations aditivas D-021–D-025 aplicadas via MCP: OS CAS20261209210532; controle administrativo20261209211907; criação atômica20261209212121; conferência DEV20261209212815; perfil legado20261209220536; vínculo20261210001428; unidades20261210005105; role/status20261210024906. Registros UTC, data operacional09/12. Sem reset/repair/replay ou promoção SGI por filial.

26 modos globais legados, zero reservas/grants funcionais. A prova histórica de hash SGI bd49b7f44208a1081b71109702e276ba mantém sua fórmula; nova baseline explícita com delimitador E'\n' para o recorte D-025 é45cc5a14dbd425556c63236556f3e8f7. Fórmulas diferentes não provam drift; comparar antes/depois pela mesma fórmula. Uma linha sintética herdada D-020 semAuth/perfil/grants/reserva segue em quarentena protegida pelo último superadmin, sem contornar trigger ou promover conta operacional para limpar.

CON-001 perfil CAS demonstrou concorrência real SQL MCP + PostgREST HTTP: doisPIDs, sete amostras de bloqueio, uma alteração/auditoria e B recusadoHTTP500/código40001. Adapter409 não exercido com Auth real. Limpeza dirigida zero. Vínculo e unidades têm mutação/auditoria atômicos, com ensaios reais revertidos; falhas injetadas somente PGlite. Não é ausência global de deadlocks ou correção de todos writers.

D-025 role/status: nove arquivos congelados em checkout exclusivo, duas RPCs públicas INVOKER/service-only propostas, sem dependência C. Peer sem regressão concreta;177dirigidos,TS/build/lint aprovados. Geral5553/1/8 teve um falso negativo CRLF preexistente de conferência; normalização de uma linha e reteste4/4 consolidam **5.554 casos únicos/zero falhas/oito skips**, sem apagar a primeira execução ou chamar isso de nova geral. Migration aditiva aplicada somenteDEV20261210024906. Ensaio service_role: duasoperações/duasauditorias, rollback subtransação/total e resíduoszero; ACLservice-only/invoker/search_path vazio e SGIhash preservados. [Prova](verificacoes-role-status-dev-d025.json). TriggerPROD semproconfig usa usuarios_permitidos semschema, incompatível com herança vazia nas transições protegidas; recorte não publicável assim, nenhumtriggerPROD alterado. Atomicidade muda falha de auditoria para rollback+500; convites/DML direto permanecem fora do mutex.

A3 recuperação: checkout separado sobreA2, três arquivos,84dirigidos/TS/lint aprovados; sem geral/build/publicação. URL efetiva/site_url/allowlist ainda não confirmados; interpretação de resposta Vercel foi inconclusiva, não prova variável ausente/inválida. Não enviar email de teste, alterar URL por inferência ou expor secrets.

DEV continua parcial. Constraint de início/fim diverge da duração manual consolidada; não relaxar para forçar homologação. CON-005/006/DES-002, finalização/outbox, Matic representativo, demais writers e provedores reais continuam técnicos. C tem contrato humano de desativação resolvido emD-026, mas exige compatibilidade/ensaio/recuperação/extração próprios antes de DDL PROD.

## Próximos passos

1. Regressão geral/TypeScript/lint/build do conjunto92+D-026 e avaliador puro, seguida de browser isolado dos controles. Pedidos/permissões/laboratórios implementados, ainda sem publicação desses complementos. Horários requerem persistência/adapters e integração coordenada de cron/guards, sem ativação real.
2. Integrar/revisar D-025 e ensaiar/aplicar suas duas RPCs somente DEV se os gates individuais forem atendidos; conferir ACL/recuperação/limpeza/SGI imediatamente. Root coordena todo DDL.
3. Consolidar manifestos/pós-checks A2/B2–B5 e decisões D-026 na PR #4 Draft. Bloqueio automático da branch permanece ativo, trabalho alheio preservado e log legado congelado intacto.
4. Continuar pacotes independentes viáveis. Regressão relevante interrompe novas publicações e usa rollback previamente identificado do app; nunca restore/replay indiscriminado do banco.
