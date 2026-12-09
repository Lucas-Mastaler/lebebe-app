# Contratos operacionais a preservar

## Continuidade D-021 — contratos técnicos e limites

OS CAS e criação atômica, controle administrativo automático e perfil/permissões/janelas com auditoria transacional foram ensaiados e aplicados incrementalmente em DEV. Whitelist, cálculos, metodologia SGI, sigilo, status, horários e semântica de clientes antigos foram preservados. Cinco aditivos não alteraram o hash das funções SGI nem habilitaram modos/concessões operacionais. API, RLS legado, mocks, Auth DEV, Storage real e homologação operacional são camadas distintas; nenhuma entrega parcial é uma mudança automática de todas elas.

CON-005/006/DES-002: finalizar deve obter estado consistente de itens normais/OS/pausas/tempo, fazer aprendizado SKU e fechamento local com registro de efeitos em transação e só depois integrar externamente. Manter Sheets não bloqueante; append incerto exige reconciliação antes de retry. A ordem atual de aprendizado entre itens não pode ser perdida por um batch. Este é o contrato proposto do próximo recorte, não implementação concluída. DEV exige revisão do caminho de tempo manual sem remover constraint por conveniência.

CON-001: revisão é SHA-256 do estado por recurso, com lock comum do perfil e auditoria na mesma transação; não é contador monotônico. Clientes antigos sem revisão e escritores diretos externos não recebem CAS automaticamente. Outras seis escritas administrativas, inclusive convite/e-mail, ainda exigem recortes próprios. Ver CONTINUIDADE-D021.md.

Levantamento estático do estado local e comparação de metadados PROD em 08/12/2026. Este documento registra os pontos que a implementação futura não deve redescobrir nem reinterpretar. Não é autorização para mudar as regras.

## Recebimento Matic

| Etapa | Caminho confirmado | Invariante / risco associado |
|---|---|---|
| Seleção de NFes | `PageClient.tsx` de listagem, CreateRecebimentoModal; `novo-recebimento.ts:8` | Exibir notas cadastradas antes de aguardar email, reconciliar seleção e preservar notas já disponíveis se a importação falhar. NFes selecionadas podem ser usadas na criação; importação é capacidade distinta. |
| XML e importações | `/api/nfe/importar`, `/api/recebimento/importar-xml`, `/consultar-chave`, helpers xml-upload/nfe-parser/email/DF-e/drive-xml | Preservar validação/tamanho, deduplicação/hash, resultado individual e limites de DF-e/Redis/certificado. Não disparar importação para validar interface nesta auditoria. |
| Agrupamento | `src/app/api/recebimento/route.ts:197` em diante | Normais agrupam por SKU interno quando identificado, senão código normalizado; referências meia/inteira e zeros à esquerda têm regra existente. Volume avulso que bate referência não vira produto completo; segue caminho OS. Agrupar várias NFes não autoriza perder quantidade ou rastreabilidade. |
| Criação | Mesmo POST, loop de itens/volumes a partir de :466 | Cria recebimento/vínculos e depois itens/volumes. Falha parcial hoje pode retornar 201 (CON-012). A solução deve preservar o agrupamento e ser atômica/idempotente, sem criar outra regra de quantidade. |
| Conferência normal | `conferencia-volumes.ts:18` → RPC `conferir_recebimento_item` | Incrementos e conferir-todos compartilham transação/row lock. Retorno contém volumes e totais persistidos. Se atividade falha depois do commit de quantidade, não devolver falha que incentive repetir delta. Preservar essa proteção já existente. |
| OS/avulsos | `OSItemCard.tsx:51`, PATCH `/os/[osNumero]` | Chaves de OS, OS por NF sem assistência e `os-vol-<id>` para avulsos são reconstruídas no detalhe/finalização. Valor absoluto com debounce tem riscos CON-003/004; não converter para retry cego de delta. |
| Divergências | `finalizacao.ts:1`, item/OS PATCH e problemas-pendentes | Faltou/sobrou/avaria são tipos válidos. Item incompleto só pode finalizar com divergência válida. Problemas para próximos carregamentos e marcação de resolução são outro registro; não confundir com volume conferido. |
| Timer | `timer-activity.ts:8,45,116` | Pausa automática em **>= 5 min** sem atividade; fechar segmento em última atividade+5min, nunca no instante tardio do polling. Guarda otimista impede sobrescrever atividade concorrente; reload/aba oculta não contam horas extras. |
| Pausa revisável | `pausas-revisao.ts:38` | Só cria revisão quando lacuna é **> 15 min**, não nos 15 min exatos. Início da pausa é última atividade+5min; primeiros 5min pertencem ao timer. Pausas pendentes bloqueiam finalização automática conforme handler atual. |
| Tempo manual | `correcao-manual-tempo.ts:14,40,78`; `metricas-tempo.ts` | Automático efetivo acima de 12h exige correção válida; início/fim manual precisam gerar duração positiva e até 12h. Entrada direta de duração manual também exige inteiro positivo até 12h; quando informada validamente, tem prioridade no fluxo atual. Não alterar a precedência. |
| Finalização | `/api/recebimento/[id]/finalizar` | Reconstrói normais/OS/avulsos, recalcula volumes reais, valida divergências, aprende SKU/local, revisa pausas/tempo e fecha; a ordem e atomicidade têm riscos CON-005. A alteração de persistência deve manter os resultados e requisitos, com testes de cada falha. |
| Integrações finais | sheets-service, automacao-vps, sincronizar-agenda | Sheets faz append e sua falha **não bloqueia** fechamento. VPS/Calendar possuem resultados/recuperação próprios; não transformar erro externo em rollback da conferência. Registrar entrega durável e tratar resultado incerto sem duplicar (CON-006). |
| Cancelamento | `/api/recebimento/[id]/cancelar:6` | Exige aberto e atualiza status/data_fim, sem excluir NFes. O handler não recebe justificativa obrigatória; não inventar esse requisito. Concorrência com finalização deve entrar no ensaio transacional. |
| Autorização | wrapper + whitelist JS + função SQL/policies | Guard de módulo na página não substitui a whitelist das APIs/RLS. Atualização deve tratar usuário ativo e capacidade sem remover exceções operacionais por inferência. |

Schema de recebimentos, itens/volumes/OS/NFes/SKU/pausas e suas constraints/índices/policies/RPCs estão no JSON MCP. As regras acima foram lidas no código atual; nenhum cálculo foi revalidado com carga real da empresa nesta etapa.

## Pedidos Personalizados

- `status-fluxo.ts:7` define transições e diferenças de fornecedor; Decorisi fecha rascunho pela cotação autoritativa, não pelo avanço genérico (`server/status-handlers.ts:56`). Campos de compra/comprador/previsão/recebimento, layout, produto SGI e justificativa de cancelamento têm validação própria. Não usar uma permissão para remover esses requisitos.
- **Diferença intencional entre UX e backend:** `status-fluxo.ts:84` explica que, após RASCUNHO, o avanço aparece só para gestao/pos_venda/superadmin; fora desses perfis a API continua admitindo quem passa módulo/escopo/estado/versão. RASCUNHO permite avanço na UI a todos que já acessam. Não tratar essa lista de UX como proibição de backend já existente. A nova política de avanço e sua carga dependem de D-013.
- Criação usa chave de idempotência; alterações e transições usam versão esperada, escopo de unidade e RPCs existentes. Preservar essa base em vez de substituir por writes soltos.
- Anexos de gestão: CANCELADO só abre; RECEBIDO permite adicionar e abrir, sem substituir/remover; EM PRODUÇÃO permite adicionar/abrir/contabilizar, sem substituir/remover; demais estados seguem o mapa atual (`status-fluxo.ts:106`). Permissão de gerenciar anexo é adicional a essa matriz de estado.
- Custo já é omitido no servidor para consultora/supervisora; layout/medidas/preço cobrado não podem ser confundidos com custo interno. Moriah, Exclusive e Decorisi possuem formulários/handlers próprios; projetos de poltronas/ativação comercial não são autorizados por este estudo.

## Prancheta e Atendimento Presencial

- Rascunho tem expiração de 5 dias e versão; consultora própria, demais perfis por unidade e superadmin seguem `rascunhos.ts`. Edição de salvo: consultora própria até 3 dias, supervisora no escopo, superadmin, gestao sem edição. Capacidade nova não amplia esse recorte.
- `autosave-fila.ts:33` serializa payload ordenado incluindo entradasFormulario, essenciais, produtos, resultado, motivos e virada do cartão. A fila é serial, usa expectedVersion e reconcilia conflito; não propor “adicionar essenciais ao hash” com base em um relato histórico, porque o código atual já os inclui.
- Cache usa prefixo por usuarioId/draftClientId/editorId, valida estrutura e recupera versão; não afirmar que ele mistura usuários sem evidência. Retenção de conteúdo de cliente/criança merece política contextual futura. Não apagar cache pendente como solução de conflito.
- Antes de concluir, a ficha espera persistência/flush, valida essenciais/resultado/telefone e chama o backend. A fixture nao_cliente/outros sem complemento é inválida (QA-001), não autorização para flexibilizar conclusão.
- RPC atual `atendimento_presencial_criancas_contexto` foi lida no PROD: valida rascunho, cliente/unidade ativos, expiração, executor/perfil, autoria quando consultora e módulo/unidade para não-superadmin; ACL só postgres/service_role. Um relato antigo de bloqueio de superadmin não descreve a definição atual.
- Essenciais atuais da criança e snapshot histórico de atendimento têm funções distintas; edição de salvo não pode substituir a resposta histórica pelo estado atual. Negociação tem versões, autoria, retorno/perda/venda digital/correção/anulação e operações idempotentes.25 testes SQL locais existentes passaram; não equivalem à homologação comercial do DEV.

## SGI e Procurar Datas

SGI é a fonte operacional primária. Preservar exclusão de bloco sem cliente, filtros/status/devoluções/pagamentos/crédito/frete/desconto e ciclo de conversas; separar identidade por filial conforme o projeto próprio. A auditoria atual não recalculou documentos comerciais nem resolveu divergência operacional de indicador. A oportunidade de agregação CON-008 deve provar paridade antes de aplicar.

Em Datas esta atividade é **Frente 0/Controle**. Foram consultadas as seções iniciais dos dois dossiês obrigatórios, regras e APIs de entrada/saída/diagnóstico. Permanecem o contrato de equivalência, OSRM como oficial nos pontos do legado, Haversine só nos usos previstos, barreiras de agenda incompleta, diferença entre snapshot salvo e recálculo atual, e os gates de avanço da Frente 2. Nenhuma pesquisa/pré-agendamento/recálculo externo foi executado. Alterar autorização não autoriza migrar motor, reclassificar candidato, mudar frete ou parâmetros operacionais.
