# Catálogo consolidado e contrato do futuro resolvedor

## Contrato vigente D-026 — decisão aprovada, ativação posterior

09/12/2026. [D-026](DECISOES.md) resolve D-004/D-007/D-013 e as seis concessões iniciais abaixo. As descrições anteriores de pendência são históricas. Esta atualização documental não aplica grants, modos ou migrations, nem declara a implementação ou homologação desses complementos concluída.

- **Horário e continuidade:** impedir novas atividades após o limite; permitir concluir somente operação efetivamente iniciada, com evidência confiável do fluxo, escopo e estado válidos. Página aberta não caracteriza início. Fim da operação ou revogação invalida a continuidade; ela não ignora sessão, usuário/perfil/módulo inativo, whitelist, unidade, autoria, prazo, estado ou sigilo.
- **Exceção individual:** amplia o horário do perfil somente durante a vigência, com data inicial/final, horário permitido, autorizador, auditoria e expiração automática. Não substitui permanentemente o perfil nem ativa indiscriminadamente janelas individuais legadas.
- **Pedidos:** vendedores autorizados preservam criação e RASCUNHO → VENDA FECHADA. Após Venda fechada, avanço somente por Gestão, Pós-venda ou Superadmin, com os demais gates. A chave `pedidos_personalizados.status_alterar` é condicional por etapa: não negar a chave inteira a consultora/supervisora nem liberar a elas etapas posteriores.
- **Laboratórios:** somente DEV e Preview controlados; entradas indisponíveis em Production. Bibliotecas, componentes e recursos compartilhados por funcionalidades operacionais reais permanecem disponíveis.
- **Cadastros:** desativar usuários, perfis e módulos preservando vínculos, histórico e auditoria; desativados não concedem acesso operacional. Reativação exige autorização administrativa e validações. Preservar o último superadmin válido; exclusão definitiva excepcional exige procedimento próprio, inclusive limpeza sintética DEV sem contornar trigger.
- **Concessões iniciais editáveis:** `chamados_finalizados.observacoes_editar` para Gestão e Supervisora; `configuracoes_procurar_datas.editar`/`importar` e `pos_venda_atendimento_automatico.bloqueio_cliente`/`bloqueio_temporario`/`parar` para Gestão e Pós-venda. São dados iniciais alteráveis pelo administrador, não condicionais fixas de perfil no runtime; dependências e gates permanecem. A chave `bloqueio_cliente` cobre bloquear e desbloquear cliente (CAP-060/CAP-061): preservar ambas as entradas existentes, sem criar capacidade nova, estreitar o legado por inferência ou alterar a máquina de estados Mère.

**Aceite:** distinguir página aberta de início efetivo, invalidar continuidade após fim/revogação, rejeitar exceção futura/expirada/inválida, testar transições por etapa/perfil e concessões editáveis sem hardcode, negar laboratórios em Production preservando recursos operacionais, regredir desativação/reativação/último superadmin. Sigilo de custos internos e whitelist Matic permanecem independentes das concessões. Lacunas técnicas de negociação e de pesquisar/pré-agendar Datas exigem homologação, não nova decisão humana nem deny presumido. Ativação em usuários reais permanece reservada à revisão posterior.

> D-020 (09/12/2026): F3 técnica autenticada encerrada e consumidores 4A–4C integrados **somente em isolamento DEV**, com 21 chaves, provider compartilhado e modos sintéticos por reserva. Produção permanece legada. CONTINUIDADE-D020.md/STATUS.md registram os contratos executados e limites atuais; as descrições anteriores abaixo são históricas.


> Atualização D-017 (09/12/2026): build completo aprovado e interface isolada implementada. Estado atual em INTERFACE-IMPLEMENTADA.md e STATUS.md; afirmações de pendência/proposta abaixo registram a etapa histórica anterior. Nenhuma ativação operacional autorizada.

09/12/2026. D-016 aprovou a fundação estrutural, implementada isoladamente. Fonte oficial: `src/lib/auth/permissoes-app.ts` e seu catálogo tipado; `catalogo-proposto-v2.json` é a referência documental anterior, mantida para rastreabilidade. Nenhum consumidor operacional de autorização foi substituído. Estado, contratos executáveis, schema e evidências atuais estão em FUNDACAO-IMPLEMENTADA.md. As seções abaixo preservam a preparação que fundamentou a implementação.

## Granularidade sem duplicidade

92 chaves continuam propostas: unificação de `atendimento_presencial_clientes.visualizar` em `atendimento_presencial.clientes_visualizar` (-1) e adição da consulta de vigentes do release reconciliado (+1). A matriz histórica tem 130 capacidades/40 páginas; o delta é CAP-131/TEL-041. O catálogo consolidado cobre 131 capacidades/41 páginas. A contagem de chaves não mede quantidade de botões.

CAP-108 e CAP-109 passam a usar o mesmo direito de consulta; pesquisar/paginar/abrir cadastro não exige outro checkbox equivalente. CAP-094 usa a capacidade reutilizada na Ficha. Dependências são por entrada/contexto; Clientes não passa a exigir Ficha. Retirar dependência da própria chave elimina um ciclo artificial. Gates antigos são compatibilidade interna e não um segundo controle administrativo equivalente. Selecionar acesso à página é a concessão canônica de sua consulta básica; criar/editar/excluir/dado sensível continuam separados quando representam capacidade distinta.

## Delta TEL-041 / CAP-131

`/promocoes-mes/view`, `src/app/promocoes-mes/view/page.tsx:6` e `PageClient.tsx:9`: lista título, vigência e quantidade de arquivos; botão Ver abre somente a promoção escolhida em Dialog. Carrossel/Visualizador permitem navegação de arquivos, zoom e download já autorizado. Sem abas, criação, edição, exclusão ou lote. Estados: loading, vazio, erro/tentar novamente, 401 para login; atualiza no foco/visibilidade e a cada 60s somente visível. Filhos são `CarrosselArquivos` e `VisualizadorArquivo`; consulta `GET /api/promocoes-mes/vigentes`, handlers/repositório, filtro de vigência em data operacional e URLs privadas do Storage. Backend exige usuário permitido ativo, não módulo/horário/perfil. Sidebar usa o cadastro view; não confundir isso com autorização da rota. Gestão conserva seu guard próprio. Chave proposta: `promocoes_mes.vigentes_visualizar`; não exige gestão. Compatibilidade deve preservar usuários ativos que já conseguem consultar, inclusive sem perfil; nenhuma concessão foi aplicada.

## Tabela de verdade aprovada em princípio

| Precondição (ordem) | Resultado futuro / evidência necessária |
|---|---|
| Sem sessão / usuário não permitido / inativo | negar antes de consultar dados comerciais |
| Erro de leitura de autorização ou de override | negar com erro técnico rastreável; nunca cair em concessão de perfil |
| Gate operacional atual nega (unidade/autoria/prazo/estado/whitelist/sigilo) | negar; capacidade não remove esse gate |
| Capacidade nova sem liberação explícita | negar, sem herança automática de um módulo legado |
| Módulo no modo legado | resultado legado permanece; comparação só registra divergência sem PII |
| Modo aplicado + override false | negar, mesmo com perfil permitindo |
| Modo aplicado + override true | permitir somente com dependências da entrada e gates existentes satisfeitos |
| Sem override + perfil ativo concedendo | permitir com dependências/gates satisfeitos |
| Sem override + perfil ausente/inativo/sem concessão | negar; exceção de compatibilidade do Início e leitores ativos existentes precisa ficar explícita |
| Gestão Hub autorizada | inclui consulta Hub conforme contrato atual, sem segundo checkbox equivalente |
| Consultora/supervisora + custo | omitir campo no backend, ainda que haja concessão financeira genérica |
| Perfil alterado / revogação | backend relê versão/contexto; UI invalida após save e foco; sessão Auth permanece |
| Janela de API/continuidade/janela individual | D-026: novos inícios bloqueados fora da janela; continuidade de operação efetivamente iniciada e válida; exceção amplia somente na vigência auditada |
| Avanço Pedidos | D-026: RASCUNHO → VENDA FECHADA preservado aos vendedores autorizados; avanço posterior somente Gestão/Pós-venda/Superadmin, sem remover outros gates |

Casos futuros devem combinar override allow/deny/ausente/erro, perfil ativo/inativo/ausente, modo legado/comparação/aplicado, dependências OR, contexto válido/inválido, falha de auditoria e versão concorrente. Os testes executados nesta entrega validam integridade do catálogo, não o futuro resolvedor ainda inexistente.

## Modelo aditivo detalhado para revisão

Reutilizar `app_modulos`, `app_perfis_acesso`, `app_usuarios_perfis` (um perfil), associações de módulos, janelas e unidades. Proposta: catálogo `app_permissoes` com `chave` UNIQUE estável, vínculo de módulo, descrição, tipo consulta/ação/sensível e liberação; associações funcionais de perfil/usuário com UNIQUE do par e booleano explícito. Ausência não equivale a false de override, mas ambas negam sem outra concessão. FKs preservam integridade; exclusão do catálogo deve ser restrita enquanto houver vínculos. Dependências por entrada ficam no catálogo versionado, com validação de existência e ciclos, evitando tabela que una todas as páginas em AND.

Versão de configuração por alvo permite DTO compacto e conflito 409. Uma RPC administrativa futura deve validar delegação/role, expected_version, gravar alterações e auditoria na mesma transação e incrementar a versão. RLS/grants server-only e assinaturas precisam de ensaio anon/authenticated/service_role; nunca confiar em user_metadata, chave do cliente ou UI. Logs só IDs técnicos e diff de permissões, sem payload comercial. Modo por módulo começa legado; comparação não muda resultado; ativação exige carga de compatibilidade revisada e gate individual. Nenhuma tabela/migration deste novo sistema foi criada/aplicada nesta etapa.

## Lotes e paralelismo

Piloto Agendamentos/Horários/Dashboard/Chamados → Promoções view/gestão → Hub/DigiSac → Pedidos → Atendimento → Comercial/Datas → Matic. Clientes pode compartilhar a capacidade canônica com Ficha, sem exigir as duas telas. Catálogo/testes puros e plano de dependências são independentes do DEV; evolução SQL/RPC de Prancheta e SGI exige reserva e ensaio dedicado. Núcleo/auditoria/provider são compartilhados: não editar em paralelo sem coordenação. D-026 define os contratos operacionais; integração/homologação, whitelist e sigilo continuam gates, sem ativação presumida.
