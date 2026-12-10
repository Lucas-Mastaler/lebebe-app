# Decisões — Evolução de permissões, desempenho e confiabilidade

## D-024 — Complementos técnicos, concorrência demonstrada e auditoria sem HTTP interno

09/12/2026. **Decisões técnicas dentro das autorizações D-021/D-022/D-023; não são novas aprovações humanas de regras de negócio.** Integrar os oito recortes confirmados restantes de Pós-venda, importação NFe e Usuários: 83 capacidades no mesmo resolvedor. Sete chaves com células P e duas chaves fora desses lotes continuam legadas. A importação Gmail é compartilhada por Recebimento e Pós-venda: enquanto os dois módulos não estiverem em aplicação, o backend conserva o legado; quando ambos estiverem, aceita uma das entradas autorizadas (OR), sem exigir concessões de ambas. O planejador puro exige preparar/homologar o grupo inteiro antes do canário. Não conectar ativação real, conceder permissões ou resolver D-004/D-007/D-013.

Vínculo de perfil e substituição de unidades receberam RPCs aditivas de serviço com mutação/auditoria na mesma transação. Aplicadas somente em DEV, registros20261210001428 e20261210005105, após ensaios isolados, MCP e revisão. Os ensaios reais descartáveis foram revertidos integralmente, sem criar Auth ou promover contas existentes; funções podem permanecer sem uso durante rollback do app. Last-write-wins desses dois recortes permanece explícito. Role/status e cadastro/convite não se tornam atômicos por essas entregas.

O ensaio de perfil CAS com duas chamadas MCP sequenciais continua registrado como inconclusivo para overlap. Novo ensaio delimitado combinou conexão SQL MCP com PostgREST HTTP real DEV: sete amostras do banco comprovaram o segundo PID bloqueado pelo primeiro; A gravou uma alteração/auditoria e B retornou HTTP500/código40001 por revisão obsoleta. O adapter da aplicação mapeia esse código para409, mas não foi sessão Auth HTTP do aplicativo. Guard de transporte com alvo/rota/payload/TTL restritos, execução única e expiração; limpeza dirigida conferida. Não demonstra ausência global de deadlocks.

Investigação dirigida identificou que o helper de auditoria enviava secret interno para URL derivada de Origin em callers de servidor. Sem extrair secret, explorar destino ou demonstrar vazamento ocorrido. Preparar writer server-only direto no sink existente, preservando ações, validação, ordem e falhas best-effort observáveis; browser mantém rota relativa e identidade da sessão. Não depender de APP_URL não confirmada nem alterar variáveis PROD. Esse transporte não resolve atomicidade entre auditoria e todas as mutações legadas. Implementação e checks finais ficam sujeitos ao relatório vigente; nenhuma publicação adicional enquanto o pós-check autenticado de B estiver pendente.

## D-023 — Atualização seletiva de dependências e ensaios

09/12/2026. **APROVADA por resposta explícita do usuário à pergunta de autorização:** autorizar atualização seletiva e ensaios de Next/eslint-config-next e cadeia de imagens. A proposta estava em DEPENDENCIAS.md; o gate de risco crítico D-022 não pôde ser atestado com Next16.1.4/sharp0.34.5. Preparar em checkout/branch exclusivos, versões exatas e lock revisado, sem npm audit fix ou atualização generalizada. Ensaiar build/SSR/Auth/rotas/imagens/fontes e regressão antes de incorporar a qualquer release. A autorização substitui a pendência de versões apenas nesse recorte; não libera dependências não relacionadas nem dispensa os critérios de publicação. Nenhum deploy ou migration resulta automaticamente desta aprovação.

Decisão técnica de decomposição do ensaio: a atualização conjunta Next/eslint16.5.1 produziu137 diagnósticos lint adicionais. As regras principais já eram recomendadas como erro em react-hooks7.0.1 e7.1.1; não foram desativadas no baseline. Não há aprovação do linter novo nem liberação por esconder estes resultados. Manter o ensaio conjunto bloqueado e ensaiar separadamente o runtime Next16.5.1/sharp/cross-spawn, preservando a árvore de lint original e a configuração intacta. Peers publicados de eslint-config-next16.1.4 não exigem Next da mesma versão. Reconfirmar a árvore efetiva, diferenças de regras e lint real; se o recorte separado falhar, permanece bloqueado.137 diagnósticos ficam como pendência da migração de ferramentas, sem alterações amplas de fluxos comerciais apenas para satisfazer o novo analisador.

## D-022 — Meta autônoma e publicação controlada por pacotes

09/12/2026. **APROVADA por instrução explícita posterior do usuário, em modo goal.** Continuar até esgotar atividades autorizadas/viáveis, usando multiagentes coordenados. Amplia D-020/D-021: merges/deployments e migrations PROD aditivas estritamente necessárias podem ocorrer somente para pacotes que cumpram todos os critérios do pedido. A janela fora do horário comercial não presume ausência de crons/webhooks/automação/atividade.

Separar quando possível A confiabilidade/estabilidade, B desempenho e C estrutura de permissões mantendo comportamento legado. Não publicar toda PR #4 automaticamente nem levar fixtures, identidades, reservas, transportes/configurações temporárias ou pacotes exclusivos DEV. Confirmar base PROD, destino/team/project/SHA, ausência de conflitos, TypeScript/lint/testes/build/regressões, migrations individuais, compatibilidade app/banco antigo e novo, rollback verificável, contratos preservados e monitoramento pós-publicação. Se qualquer critério pertinente não estiver atendido, não publicar aquele pacote e continuar independentes.

Banco PROD: MCP obrigatório, ensaio isolado, aditivo sem perda/destruição, recuperação demonstrável e pós-check imediato. Sem reset/repair/replay/sincronização automática. Manter legado como padrão, sem carga da matriz ou ativação funcional em perfis reais; P preservado. Preparar ativação progressiva/comparação/monitoramento/reversão para revisão futura. PR #4 continua acompanhamento Draft enquanto houver trabalho não publicado, com bloqueio de deployment da branch preservado. Releases devem identificar exatamente alterações/SHAs/deployments; worktrees alheias intactas. Após cada publicação validar estabilidade/rotas/Auth/permissões/estruturas/integrações sem operações comerciais fictícias; regressão relevante interrompe novos pacotes e usa reversão previamente validada, nunca restore indiscriminado. Sem estabilidade verificável, não prosseguir para outro pacote.

## D-021 — Continuidade dos lotes restantes e homologação positiva

09/12/2026. **APROVADA pelo novo pedido explícito do usuário, após revisão documental da D-020.** Avançar nos recortes confirmados de 4D–4G, sem paralisar módulos inteiros por capacidades pendentes. Resolver pré-requisitos incrementalmente e ensaiar PostgreSQL isolado quando o DEV tiver diferenças intencionais. Completar fluxos positivos de 4A–4C com arquivos/identidades sintéticos e Storage DEV reservado; usar provedores simulados para sucesso/erro/timeout/concorrência quando não houver sandbox. Não confundir mock, integração DEV, Auth real, provedor real ou prontidão de publicação.

Priorizar CON-003–006/008/010–012 e reavaliar o resíduo legado CON-001/002; DES-001–005/007 conforme contratos, com contagens comparáveis e sem percentuais inventados. Migrations aditivas somente DEV após MCP, ensaio e revisão; sem reset/replay/repair. Estratégia de ativação por módulo com legado padrão, comparação/carga revisável/auditoria/revogação/reversão pode ser preparada e testada exclusivamente em isolamento, distinguindo pacote operacional de fixtures/estruturas DEV.

Multiagentes explicitamente solicitados: três frentes com arquivos reservados (Recebimento; Comercial/Datas; Pedidos/Atendimento). Núcleo, projeção de capacidades, banco remoto, Harness e publicação Git coordenados pelo agente principal. Nenhum agente paralelo autorizado a aplicar DDL remoto por conta própria. Interface aprovada preservada. Commits por finalidade e PR #4 Draft, deployment automático bloqueado. Sem merge/deploy/escrita PROD/ativação real, mensagens/fechamento/conexões operacionais ou atualização de dependências. D-004/D-013/D-007, whitelist, sigilo e versões continuam pendentes. Quarentena só pode ser removida respeitando proteção de último superadmin; não promover conta real/técnica para limpar fixture.

## D-020 — Continuidade autônoma F3–F8 em isolamento

09/12/2026. **APROVADA por novo pedido explícito do usuário:** retomar este projeto e avançar em todas as atividades autorizadas e viáveis, sem parar ao concluir cada fase. Substitui a parada de D-019. O usuário homologou pessoalmente a interface visual e funcional; preservar integralmente layout e fluxo selecionar perfil → marcar/desmarcar → salvar, sem confirmações intermediárias. Esse aceite não substitui validação técnica autenticada, matriz operacional ou decisões pendentes.

Autorizados: fechar lacunas técnicas F3 com identidade/perfil sintéticos reservados; integração progressiva F4 na ordem do plano; correções fundamentadas F5; otimizações medidas F6; regressões incrementais/gerais F7; preparação do candidato F8. Comparação/aplicação somente em ambientes descartáveis ou alvos sintéticos delimitados, preservando bloqueio padrão do DEV e todos os usuários/perfis operacionais. Migrations exclusivamente DEV, aditivas, necessárias, com MCP/ensaio/recuperação e sem conflito SGI. Commits pequenos e push na PR #4 Draft após conferir bloqueio de deployment automático.

Sem merge/deployment/escrita ou migration PROD/ativação operacional. D-004/D-013/D-007, whitelist Matic, sigilo de custos e versões de dependências continuam pendentes: preservar legado nesses recortes. Não ampliar privilégios de usuário real nem da conta técnica operacional. Impedimento localizado deve ser documentado e atividades independentes devem continuar. Evidências históricas válidas devem ser reutilizadas.

D-001 a D-015 conservam o contexto anterior. D-019 registra o aceite visual e a parada solicitada; D-018 rege a reformulação visual vigente; D-017 autoriza a validação/interface isolada; D-016 registra a fundação estrutural. Pendências operacionais continuam explícitas.

## D-019 — Visual aprovado e encerramento desta rodada

09/12/2026. **APROVADO expressamente pelo usuário:** “otimo aprovado esse visual, so registre isso no harness e pare.” Aceito o visual atual da demonstração: matriz compacta, hierarquia em três níveis, edição direta com salvamento único e ícones de informação próximos do texto, exibidos somente quando acrescentam informação complementar simples.

Registrar o aceite e parar. Não iniciar outra etapa, piloto, homologação autenticada, migração, concessão funcional, merge ou deployment. O aceite é visual; não aprova automaticamente a matriz operacional, decisões de negócio pendentes ou mudanças em banco/autorizações. PR #4 permanece Draft. Nova execução depende de nova orientação do usuário. Esta rodada de registro altera somente os documentos do projeto, sem commit/push ou outra ação externa.

## D-018 — Matriz compacta e edição direta, com salvamento único

**Refinamento aprovado em 09/12, após revisão da matriz:** três níveis visuais (grupo tonal/forte, página com recuo de 24px e semibold, funcionalidades com mais 24px e linha guia). O recuo afeta a identificação, nunca o alinhamento das cinco colunas. Detalhes ficam mais compactos e não repetem o checkbox de acesso. Páginas com apenas consulta deixam de ser expansíveis. A orientação posterior do usuário substitui a ajuda inline: o “i” abre o Tooltip oficial, com seta, por hover/foco/clique/toque, sem aumentar a linha. Conteúdo estritamente simples e operacional, sem regras internas, CRUD, gates, SQL ou outros textos de implementação. Nenhuma mudança de catálogo/autorizações/backend/DS global.

09/12/2026. **APROVADA pelo pedido explícito “Reformulação da interface de gerenciamento de perfis”, acompanhado da referência visual.** A apresentação D-017 não foi aprovada pelo usuário. Substituir os cards de página pela matriz compacta organizada pela navegação oficial, preservar todas as 92 chaves, expandir detalhes por página e adaptar os controles para mobile. Não copiar módulos fictícios da imagem nem alterar o menu global.

Fluxo aprovado: selecionar perfil → marcar/desmarcar → salvar. Sem modal de aplicação ao rascunho ou confirmação normal de save. Dependências inequívocas aplicadas localmente e informadas inline; caminhos genuinamente ambíguos exigem escolha inline, sem concessão arbitrária. Reaproveitar alternativas já válidas, sem abrir páginas desnecessárias. Bulk limitado aos itens visíveis, exceto consequências obrigatórias informadas. Completo/parcial/vazio/inexistente devem ser distintos.

Composição compacta de perfil, busca local imediata, módulo e contadores autorizada especificamente nesta tela, substituindo o painel de filtros volumoso anterior. Extensão local da matriz interativa com grid responsivo permite a expansão de largura completa e mantém os controles DS/Radix, tokens e semântica de checkbox mixed. Essa decisão não altera FilterPanel, ResponsiveTable, componentes ui, tokens ou o padrão global do DS. Barra de ações aderente ao rodapé da área de conteúdo, com quantidade, descarte e save direto. Informações técnicas em expansão secundária.

Manter transação, auditoria, versão, lock de save, dependências do backend e 409 com edição preservada. Confirmar somente perda de edição ao navegar/trocar perfil. Demonstração exclusivamente sintética, perfis reais continuam somente leitura. Testes locais/SQL descartável/build e avaliação visual desktop/mobile obrigatórios. Publicar os commits na PR #4 Draft, preservando deployment automático bloqueado. Sem merge, deploy, PROD, grants reais, ativação de aplicação, migração de outras telas ou início do piloto antes do aceite humano.

## D-017 — Validação da fundação e interface administrativa em DEV/local

09/12/2026. **APROVADA pelo pedido explícito anexado nesta rodada (Texto colado.txt).** Concluir build padrão e revisão localizada da D-016; implementar Fase 3 isolada com o Design System oficial, testes, demonstração sintética acessível sem configuração manual de env e matriz operacional revisável das 92 chaves. Build ambientalmente bloqueado não impede componentes/matriz, mas impede declarar homologação. A aprovação do build permite avançar a interface, sem nova confirmação.

Preservar abas, módulos/horários atuais, um perfil por usuário, catálogo oficial, dependências por entrada em OR, auditoria transacional e versão esperada. Nenhuma concessão funcional em perfis operacionais. Persistência real ensaiada somente em PostgreSQL/PGlite isolado; demonstração em memória com dados identificados e auditáveis de teste. Endpoint real continua superadmin-only, configuração de desenvolvimento explícita e perfis existentes somente leitura. Alvo sintético futuro exige allowlist de servidor, chave de teste e zero vínculos, sem relaxar o transporte que bloqueia escritas DEV.

Não ativar aplicação ou remover sua constraint, migrar telas, alterar PROD, publicar deployment, fazer merge, atualizar dependências, alterar regras comerciais ou ampliar delegação. D-004/D-007/D-013, whitelist Matic e sigilo permanecem. Commits por finalidade/publicação na PR #4 Draft autorizados, mantendo o bloqueio de deployment automático. Esta autorização substitui somente a pendência de autorização da interface existente no texto histórico da D-016.

Decisões técnicas desta execução: worktree original disponível foi atualizada por fast-forward até 3206e33a9, sem modificar C:/le-bebe nem a cópia antiga C:/workspace/lebebe-permissoes. Build padrão passou no Windows com as fontes remotas originais e a exceção de transporte já aprovada; não é necessário substituir fontes. Lacuna de dependências na RPC corrigida em migration aditiva **local, não aplicada remotamente**. DEV compartilhado atualmente tem um único perfil sintético de gestão, diferindo da captura anterior; nenhuma correção de dados foi tentada. Demonstração é um laboratório sintético de loopback, sem acesso a dados internos, sem autenticação operacional e com 404 fora do desenvolvimento explícito; não torna laboratórios disponíveis em PROD.

## D-016 — Implementação da fundação autorizada, sem ativação

09/12/2026. **APROVADA por pedido explícito no anexo Texto colado(20261209-114742).txt.** A preparação foi aprovada como base técnica. Autorizadas Fase 1 e partes independentes da Fase 2: catálogo oficial tipado, modelo aditivo, resolvedor puro/adapters isolados, modos de migração, proposta de compatibilidade, auditoria transacional/versionamento e contratos/provider isolados; testes SQL sintéticos, typecheck, lint, suíte e build. As 92 chaves são referência, preservando a unificação de Clientes. Migrations DEV aditivas somente após confirmação do alvo, ensaio aprovado, ausência de conflito e recuperação documentada.

Nenhum grant funcional para usuários existentes; nenhuma tela/hook/provider/guard operacional substituído; aplicação desativada em todos os módulos. Proibidos migration/escrita PROD, merge/deploy, atualização de dependências e mudanças em decisões pendentes (D-004, D-007, D-013 e whitelist Matic). PR #4 permanece Draft. Commits por finalidade e publicação da branch autorizados após verificar bloqueio de deploy.

Limitação do executor: escrita na worktree original foi rejeitada por estar fora das raízes permitidas. Implementação continua em `C:/workspace/lebebe-permissoes`, cópia da mesma branch/histórico `e897895b1`, com ambiente DEV ignorado e dependências existentes; a worktree original não foi modificada. Nenhum mecanismo de isolamento foi relaxado. Ferramentas SQL/CLI foram recuperadas do cache local com verificação de integridade, sem alteração do package/lock do app.

Decisão técnica: manter 92 chaves e mapear as 131 capacidades em 112 entradas de negócio + 19 controles técnicos próprios. Catálogo não cria permissões de laboratório ou para interações de apresentação. Os módulos de Promoções ausentes no DEV não são criados por esta rodada: catálogo registra a referência em suas entradas, com `modulo_id` nulo quando ainda ausente; novo resolvedor comum continua exigindo o módulo. Superadmin preserva o bypass de concessões/módulo do legado e continua sujeito a gates operacionais, inclusive whitelist.

Escrita funcional fica restrita a RPC de serviço, com ator superadmin confirmado pelo backend e revalidado no banco; DML direto em grants/versões/auditoria não é concedido ao serviço. Definer mínimo em schema privado, wrapper público invoker sem EXECUTE para anon/authenticated. Modos de aplicação são testados somente em fixtures puras; constraint SQL bloqueia aplicação nesta fundação. Uma ativação futura exige nova aprovação e migration explícita.

## D-014 — Aprovação arquitetural e autorização da preparação/estabilização

Data: 08/12/2026. **APROVADA por pedido explícito do usuário.** Supersede os limites documentais D-001/D-012 exclusivamente neste recorte. A direção D-003/D-010/D-011 foi aprovada: um perfil por usuário; exceções individuais; catálogo central de capacidades; autenticação e acessos legítimos preservados; capacidades novas bloqueadas até liberação; atualização sem novo login dentro dos limites técnicos; auditoria administrativa; migração progressiva; sigilo de custos e whitelist inicial do Recebimento preservados. A quantidade proposta é razoável, com eliminação de duplicidade entre direitos equivalentes de visualizar página/consultar.

Autorizados: recuperar DEV sem custo/plano novo; configuração DEV ignorada e isolada; manifesto real de migrations; ensaios locais; correções técnicas confirmadas, localizadas e de baixo risco; triagem sem atualizar dependências/lock; contratos/testes puros de permissões, sem ativação estrutural. Migration DEV somente aditiva, necessária, sem conflito, ensaiada e com recuperação documentada. Commits por finalidade e atualização da PR #4 em Draft autorizados.

Permanecem proibidos: escrita/migration/configuração PROD, deploy, merge, reset, promoção de projetos alheios, alteração de regras operacionais, atualização generalizada de dependências, ativar novas permissões ou migrar telas. D-004 (horários/continuidade), D-007 (laboratórios) e D-013 (status Pedidos) continuam pendentes; não resolver unilateralmente.

Ordem aprovada: F0 preparação/reconciliação → F0B estabilização/triagem → arquitetura → interface → migração por módulo → confiabilidade → desempenho → homologação → publicação controlada. Preparação não equivale à autorização de implementar o novo sistema de permissões.

## D-001 — Somente investigação, documentação e checks seguros

Data: 08/12/2026. **APROVADA pelo pedido atual.**

Sem código funcional, permissões, dados, migrations, configuração, integrações, infraestrutura, atualização de dependência/lockfile, commit, push ou deploy. Consultas remotas somente de leitura; persistência somente nos documentos deste projeto e sua entrada necessária no índice. Preservar diffs anteriores e remover temporários próprios.

## D-002 — Continuar o projeto equivalente

**APLICADA conforme Harness.** Já existiam este slug, quatro esqueletos, duas capturas PROD e linha no índice. Continuar aqui evita duplicidade. Capturas novas datadas prevalecem sobre os auxiliares anteriores. Nenhum projeto paralelo foi criado.

## D-003 — Catálogo, granularidade e compatibilidade

**PROPOSTA aguardando aprovação.** Revisar 130 capacidades/fluxos e 92 chaves. São 85 linhas de operações independentes, correspondentes a 70 chaves independentes reutilizadas entre telas; filtros/paginação/zoom/cópia herdam consulta. Algumas capacidades têm entradas alternativas por páginas em OR, não exigência de acesso a todas elas.

Recomendação: manter um perfil por usuário, overrides explícitos e módulo antigo como gate. No modo aplicado, exigir capacidade adicional; ausência nega. Validar dependências e oferecer modo legado/comparação por módulo. A carga preserva capacidades atualmente efetivas, sem liberar indiscriminadamente novas ações. Aprovar a matriz não aplica concessão nem autoriza migration.

## D-004 — Exceções operacionais e janela de API

**PENDENTE; comportamento atual preservado.** Matic usa whitelist JS/SQL e módulo na página; APIs antigas não consultam ativo/módulo. Superadmin fora da whitelist não passa. Recomenda-se acrescentar os guards sem remover whitelist na primeira onda.

Definir se a janela bloqueia somente início ou também continuidade/finalização. Não interromper operação legítima por uniformização. Janelas individuais permanecem sem efeito até decidir se complementam, restringem ou substituem o perfil. Manter delegação de Usuários, escopos de unidade/autoria e consultora com prazo de três dias; gestao não ganha edição na Prancheta.

## D-005 — Preparação DEV

**PENDENTE de autorização própria para preparação.** DEV não respondeu SQL; prontidão não demonstrada. Cumprir AMBIENTES após disponibilidade e coordenação com SGI, sem reset, replay de baseline, cópia de PROD ou integração comercial em testes. Catálogo/testes puros podem começar depois de aprovados, em paralelo à preparação; integração remota espera o gate DEV.

## D-006 — Ordem e recortes de confiabilidade

**PROPOSTA.** AUT-004/005, CON-002/007/009 e mocks/tipagens são candidatos a entregas pequenas. CON-001/003 a CON-006/011/012 são pacotes de persistência, transação e recuperação. Otimização da criação/finalização vem depois de estabilizar consistência. Não mudar regra para ajustar teste. Nenhum P0 foi demonstrado; prioridade P1 não autoriza correção automática sob D-001.

## D-007 — Exposição de laboratórios

**PENDENTE, sem alteração atual.** /design-system e teste de essenciais têm role administrativa; /preview-pv-batido é demonstração sem gate próprio. Definir se previews/laboratórios entram no futuro release. Não criar direito por demonstração nem declarar vazamento comercial por uma demo sem persistência.

## D-008 — Dependências

**PROPOSTA de triagem separada.** npm audit retornou 23 entradas, duas críticas. Avaliar alcançabilidade e compatibilidade antes de escolher upgrade. Sem audit fix, install ou lockfile agora. Aprovação exige pacote específico e regressão.

## D-009 — Base de release e atividades concorrentes

**PENDENTE de definição do candidato.** Reconciliar Promoções (view no PROD em 02/12), Recebimento OS/agenda e contratos SGI/Prancheta antes de assumir o checkout como produção. Preservar diffs/worktrees e revalidar somente arquivos/contratos que mudaram. Este projeto não promove SGI Fase4B, poltronas ou nova POC Mère implicitamente.

## D-010 — Informação sensível

**PROPOSTA, preservando restrições obrigatórias.** Custo interno continua omitido para consultora/supervisora_loja e em erro/sem perfil; preço de venda, frete cobrado e total comercial permanecem. Visualização de conversas e análises IA é separada de execução IA pelo conteúdo/efeito/custo. Enumerar DTO de sessão pós-venda e revisar retenção de cache local sem extrair dados reais. Direito financeiro não sobrepõe a restrição fixa por perfil sem decisão específica.

## D-011 — Modelo SQL aditivo

**PROPOSTA, nomes novos ainda inexistentes.** Manter app_modulos/perfis/associações/janelas/unidades e adicionar app_permissoes/associações funcionais, versão e auditoria transacional. Não transformar app_modulos em lista de botões nem introduzir multiperfil. Schema/grants/RLS/RPC precisam de validação no DEV antes de aplicação. Direitos não ficam em user_metadata ou em concessão enviada pelo cliente.

## D-012 — Aprovação do diagnóstico não autoriza publicação

**LIMITE APROVADO pelo pedido atual.** STATUS permanece PLANEJAMENTO, diagnóstico aguardando revisão/aprovação. A próxima autorização deve definir o recorte de implementação. Commit, push, migration remota, integração com efeitos reais e deploy dependem de autorização apropriada; nenhum é inferido deste estudo.

## D-013 — Avanço de status em Pedidos: UX e autorização atual diferem

**PENDENTE.** status-fluxo.ts:84 documenta restrição intencional somente de UX: após RASCUNHO, o botão aparece para gestao/pos_venda/superadmin, mas a API admite os outros perfis que passam módulo/escopo/estado/versão. Em RASCUNHO o avanço é mostrado a todos que já acessam.

Definir se a nova capacidade pós-venda reproduz o acesso de backend ou formaliza a lista operacional da UI. Essa decisão altera a carga de compatibilidade e precisa de aprovação explícita; não converter comentário de UX em proibição já existente.

## D-015 — Base, proteção e aditivo DEV executados

09/12/2026. **DECISÃO TÉCNICA APLICADA dentro de D-014**, não aprovação de nova regra. Candidata usa main/PROD9ea091ef7 + entregas desta PR; sem integrar SGI/Mère/Prancheta locais. Ambiente isolado usa somente credenciais DEV existentes; runners bloqueiam efeitos externos e escritas remotas durante preparação. Uma migration nova e aditiva de categorias foi ensaiada/aplicada somente DEV, registro20261209015235; fingerprints SGI preservados. Histórico não reparado. Supressão `git.deploymentEnabled` em vercel.json é restrita a codex/auditoria-geral-permissoes para cumprir push sem deployment automático; main/outras branches/crons/variáveis Vercel não alterados.

Catálogo consolidado unifica a consulta de Clientes e acrescenta a tela de vigentes já publicada:41 páginas/131 capacidades/92 chaves. É proposta/teste documental, sem novo grant. Detalhes em CONTRATOS-PERMISSOES/PREPARACAO-BASE. DEV integralmente equivalente e login/fluxo operacional não são declarados validados.
