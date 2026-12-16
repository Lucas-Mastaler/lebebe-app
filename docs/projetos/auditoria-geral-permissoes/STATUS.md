# Status — Permissões, confiabilidade e desempenho

Projeto: auditoria-geral-permissoes
Estado: EM_EXECUCAO — rodada D-030 encerrada; dependências externas e homologação reservadas
Atualizado: 10/12/2026 (São Paulo)
PR: https://github.com/Lucas-Mastaler/lebebe-app/pull/4 — Draft, deployment da branch bloqueado
Branch: codex/auditoria-geral-permissoes
Worktree: C:/Users/lebeb/.codex/worktrees/lebebe-auditoria-documentacao

## Resultado vigente D-030

O escopo desta rodada foi exclusivamente R-01 a R-05. A autorização adicional DEV está em [D-030](DECISOES.md). Integração e DDL remotos tiveram responsável único; frentes independentes trabalharam em worktrees próprias. Não houve nova auditoria geral, reset, repair, clone PROD→DEV ou ativação de funcionário.

| Tarefa | Estado final da rodada | Entrega e aceite técnico | Dependência restante |
| --- | --- | --- | --- |
| R-01 — Matic DEV | Homologação técnica dos fluxos DEV disponíveis; aceite humano pendente | Auth exclusivo normal; 4 recebimentos sintéticos, conferência normal/OS/SKU/volumes, timer/pausas/revisão, corte, negações/revogação, concorrência/idempotência, resposta descartada e reconciliação, 2 finalizações e 2 cancelamentos. Cleanup conferido por MCP. | Aceite operacional humano e integração externa do app; não houve browser visual/E2E real. |
| R-02 — fronteira implantável | Concluída tecnicamente e implantada DEV | Migration própria do LAB+A e aditivos de controles, Snapshot, auxiliares, cancelamento, leituras e origem; efeitos AFTER/deferred, locks/CAS, ACL/RLS, compatibilidade e reversão OFF ensaiados. 12 migrations de produto e 2 de preparação/limpeza somente DEV. | Release funcional exige homologação operacional; nada deste conjunto foi aplicado em PROD. |
| R-03 — horários/continuidade | Integrada e homologada tecnicamente DEV | SAMEJWT por ator/sessão/entidade/epoch, middleware/SSR/HTTP/RPC/RLS, origem delta ou auxiliar real; GET read-only sem locks e SKU relacionado. Cron DEV autenticado apenas audita; sem ban/unban, skip global ou falso logout. | Ativação funcional em PROD depende de homologação/release própria. Cron PROD conserva o protocolo legado, exceto o endurecimento independente da PR14. |
| R-04 — consistência/integrações | Protocolo e writers concluídos tecnicamente; integração externa pendente | Itens/volumes/OS/bulk/reset/recalc/poll/timer/pausas, gravações tardias e cancelamento/finalização protegidos. Outbox com claim único, ACK Sheets estrito e reconciliação antes de repetir incerto. Mocks e PG17.12 aprovados; Auth DEV real confirmou os recortes integrados. | Credenciais/configurações e recursos exclusivos de homologação do app para Sheets/VPS/Calendar. Nenhum dado sintético enviado a recursos comerciais. |
| R-05 — preparação/publicação | Pacote independente publicado; rollout dos funcionários não ativado | Matriz92/460células, proposta88+4 por perfil ativo, comparação/monitoramento/reversão/checklist preservados. PR14 publicou apenas a condição de segredo obrigatório do cron e13testes. | Quatro chaves/16células P ainda exigem homologação técnica operacional de Negociações/Datas; revisão da matriz e ativação real pertencem ao responsável. |

[Evidência Auth/cleanup/migrations](verificacoes-homologacao-final-dev-d030.json) · [QA consolidada](verificacoes-integrado-final-d030.json) · [R04/runbook](FLUXOS-CRITICOS.md) · [matriz](MATRIZ-COMPATIBILIDADE.md).

## QA e limites

Consolidação: **7.830 casos validados, zero falhas residuais e oito skips conhecidos em445arquivos**. Não é uma segunda execução integral: a geral executada teve7.816aprovações/1falha de asserção/8skips em444arquivos. A asserção do leitor opcional foi alinhada exatamente ao quarto argumento undefined e a suíte afetada passou26/0. O merge da release acrescentou13casos únicos, validados junto ao cron DEV48/0. Arquivos versionados da aplicação, SQL, configuração e dependências são idênticos à fonte funcional f5b46884a; não se repetiu a integral por mudanças somente de testes/reprodutor. O relatório original com a falha permanece preservado.

Node separado:809/0/0. TypeScript0, lint0erros/59avisos preexistentes e build padrão Turbopack completo0. Os ensaios nativos PG17.12 estão nas evidências de cada recorte e não se somam às baterias. Auth/clock dos ensaios locais são fixtures; A aplicação HTTP era local isolada em127.0.0.1:3104, com Auth e bancoDEV reais; não foi um deploymentDEV hospedado. Perda de resposta foi injeção controlada após HTTP real. Não houve aceite humano, validação visual real ou integração externa completa. Duração manual pareada600s passou; segundos isolados sem período foram negados503/23514 pela constraint DEV preexistente, preservada sem relaxamento.

O checkpoint D-029 continua válido como histórico:7.199/0/8 em415arquivos, Node563, fonte66d. [QA anterior](verificacoes-integrado-final-d029.json). LAB original não foi aplicado remotamente; foi extraído para migration própria revisada.

## DEV e identidade de homologação

DEV lwsahhiivxewvwlctppx: core **OFF epoch11**,34migrations controladas (20anteriores+14D030),75entradas no histórico. As14incluem12de produto e2temporárias de preparação/limpeza. Nenhuma migration já aplicada foi alterada.

Auth e sessões próprios removidos pela API administrativa suportada; MCP confirmou Auth0/sessões0. Os4recebimentos,2NFe,SKU,journal e auditoria sintética de cron foram removidos após ensaio ROLLBACK e COMMIT dirigido. Cadastro/perfil/janelas próprios permanecem **inativos**, módulo false; cinco contextos imutáveis preservados, encerrados e revogados. Outros3Auth e4cadastros operacionais preservados. Não se apagou histórico nem se desabilitou guard.

Whitelist original restaurada byte a byte (hash c9f4a3918604b6c7fb76fa7592b8973c), owner/ACL/path preservados; schema temporário removido. A sessão real ainda aberta confirmou is_matic_user=false após a restauração e foi encerrada. Quatro linhas env temporárias, segredo de cron, manifesto e backup próprio removidos; credenciais DEV originais preservadas. Servidor e containers próprios encerrados; worktrees mantidas.

## Produção e publicações

PROD permanece em legado para permissões e piloto de continuidade. São **dez pacotes independentes publicados**:

| Pacote | PR / merge | Deployment |
| --- | --- | --- |
| A confiabilidade/runtime | #5 / b1a8dafc9 | dpl_2zfQG8rVszd3bNZGza8TGawmcbMr |
| B1 histórico comercial | #6 / ad7ea5442 | dpl_A61C7KRPYj23b9m2tYq5rSNUpDKF |
| A2 transporte de auditoria | #7 / c7466f4a2 | dpl_Enx4r1sCPYBZVRvLYMPTd9DJH6z5 |
| B2–B5 desempenho | #8 / c5acb6e9b | dpl_3gUm5ESi6V2v5D31oeXfmGsGARXp |
| A4 laboratórios | #9 / f564724aa | dpl_FmWPsa6zyUY9p7ra8Q89PKEFjFkj |
| A5 observações | #10 / bfeb7b1f4 | dpl_CqCiPt4UDuaDdyapxwaHautf5yRi |
| C fundação sem ativação | #11 / a0c904edc | dpl_7gNp2gWwFXuz3ZLqEvntMJJi2g5S |
| A7 role/status | #12 / 52039856e | dpl_3Rai1JMgpD8b37eKUPimi5VQHE7o |
| A3 recuperação | #13 / 51b41f142 | dpl_3Y8zitYQiJPRXGJGgEgjTfUjRZBv |
| Segredo obrigatório do cron | #14 / b51e62626 | dpl_2x7xoC4jqtLBYibqgevaPa3Bnfxy |

Atual: main b51e62626a68152d6685e382219aaeebf0ba596f, READY/production/lebebe.cloud. A PR14 contém somente2arquivos, árvore f8194a3c idêntica ao candidato validado, sem DDL/config/flags/recursos DEV. QA própria4848/0/8, TS/lint/build aprovados. Pós-check público:login200,me anônimo401,cron anônimo e token inválido401,recuperação200. Logs iniciais:6erros esperados dos dois probes401 no cron; nenhum outro grupo retornado. Amostra não é monitoramento contínuo nem login comercial positivo.

PROD:16usuários,0grants funcionais,0modos não legados, whitelist original e última migration20261210093507 preservados. D-030 teve **zero migrations PROD**, nenhuma ativação de funcionário e nenhum rollback executado. Recuperação identificável para A3, sem restauração de dados. [Release](manifesto-release-cron-d030.json) · [publicações](RELEASES-CONTROLADAS.md).

## Retomada delimitada

1. Homologar operação Matic com o responsável; aprovação técnica não substitui esse aceite.
2. Disponibilizar sandbox e credenciais legítimas de integração do app; ensaiar reconciliação Sheets/VPS/Calendar sem recursos comerciais.
3. Homologar as4chaves técnicas da matriz: RPCs de Negociações não estão no DEV compartilhado e Datas depende do Apps Script operacional sem sandbox. Guards e110testes dirigidos já conferidos. [Evidência](verificacoes-quatro-capacidades-r05-d030.json).
4. Apresentar o diff final ao responsável e registrar sua revisão antes de qualquer concessão real; avançar por módulo em comparação, com canários, auditoria, monitoramento e reversão.
5. Preparar releases funcionais independentes somente após os gates; nunca publicar integralmente a PR4 ou ativar flags por testes locais.

D-026 permanece resolvida; não há nova decisão de negócio solicitada nesta rodada. O log legado congelado não foi alterado.

## Retomada D-031 — preparação da homologação (16/12/2026)

A main `95ed06e4afc160c7efa38397f71945a801d2d2ea` foi integrada sem conflitos no merge `657a1ac88`; TypeScript passou. A disponibilização de Preview externo permanece pendente: o projeto Vercel existente contém variáveis Preview compartilhadas de integrações, e os gates dos fluxos críticos exigem ambiente local. O bloqueio efetivo de rede do ensaio anterior depende de preload local, ainda não comprovado no runtime hospedado. Nenhum gate foi relaxado, deploy criado, identidade ou fixture DEV alterada nesta retomada. A VPS identificada é de produção e a inspeção SSH retornou timeout; túnel local identificado não comprovou proteção ou persistência.

Negociações/Datas: 32 testes passaram em três arquivos com PGlite descartável, migrations apenas em memória e Auth/provedores simulados; não equivale a funções no DEV nem Apps Script real. Integrações Sheets/VPS/Calendar: 18 testes com mocks passaram; credenciais e destinos isolados do app não estavam configurados no DEV local. Permanecem necessários sandbox e validação externa. Sem alterações de banco ou produção. O roteiro humano e as contas devem ser preparados após existir ambiente realmente isolado, persistente e acessível.

## Retomada D-032 — Preview da PR no projeto existente

Deployment manual `dpl_4xpnmEfM3NLG7GfMV9NRhqQ3Cfet`, commit `ad7878ee9889f8d3b2e545332e71f0cd2b1849c7`, READY/Preview no projeto Vercel existente. Proteção Vercel confirmou redirecionamento a SSO; `/login/homologacao` respondeu 200 por acesso oficial e cron respondeu 503. Conta limitada autenticou via navegador automatizado no endereço externo com acesso oficial Vercel e navegou para /inicio; ações e isolamento integral não foram validados.

Foram criadas 62 configurações específicas para a branch de Preview, incluindo overrides vazios das variáveis de integração identificadas e URL/chaves Supabase DEV; produção e demais branches não foram intencionalmente alteradas. Valor efetivo em runtime e cobertura total da barreira de rede ainda não comprovados. Transporte candidato restringe fetch e http/https, mas chamadas diretas net/tls/undici não são cobertas. Integrações de Recebimento bloqueadas retornam erro, não simulam sucesso.

Auth DEV possui contas exclusivas Matic e limitada, com credenciais em arquivos locais ignorados e ACL restrita. Cadastro administrativo foi rebaixado e desativado após identificar escopo excessivo. Whitelist Matic DEV foi delimitada à identidade sintética e expira 15/01/2027 00:00 UTC (migration `20261216192038`); owner e ACL preservados. O DEV tinha zero recebimentos na inspeção, mas RLS global, NFe, catálogo e operações service_role/SECURITY DEFINER ainda não provaram isolamento por entidade. Não entregar credenciais Matic como ambiente seguro até resolução e teste externo.

Build local completo e TypeScript passaram; 12 testes dirigidos integrados passaram; demais testes e limitações por frente preservados nos commits. A validação de ações no Preview, perfis pertinentes, isolamento de dados e checklist humano continuam pendentes. Não houve alteração de produção ou publicação dos fluxos críticos em produção.

## D-033 — entrega progressiva da demonstração e Matic pendente

Preview `dpl_HdSWmmkDciMK1NPuXapGxqGEjz7A`, fonte `f6045d885539f544d3757b677a1c173fe3a92514`, READY no projeto Vercel existente: `https://lebebe-fu5qk9eqr-lebebes-projects.vercel.app/demonstracao-perfis`. SSO preservado. Pelo endereço externo, visitante anônimo foi redirecionado para login; conta limitada com Auth DEV real abriu demo, selecionou Consultora, alterou permissão e salvou na sessão. Captura de rede durante edição e salvamento: zero requisições de escrita. Fixtures em memória; nenhuma concessão real aplicada. Credenciais em arquivo local ignorado, com ACL restrita; sem registro de valores.

Implementados bloqueios de categorias globais e fallback privilegiado para identidade de teste, simulação da finalização com retorno explícito e sem outbox externa, além do gate fail-closed que exige fronteira e escrita atômica. Simulação passou 108 testes da frente; integração central 95 testes e TypeScript passaram. Ela ainda não foi validada no Preview com Matic e não autoriza concluir a homologação.

Isolamento Matic continua pendente: LAB `6822616d4ac486cdfc9c8bbbd7a09a026fcd6e7a` em worktree própria ensaiou oito casos PGlite, incluindo importação, colisão e rollback; schema sintético não substitui DEV completo. Faltam isolamento reverso, service_role/SECURITY DEFINER e continuidade após horário com Auth real. Nenhuma migration LAB aplicada ao DEV. Não entregar conta Matic ainda.

Bloqueio de saída independente do transporte ainda não está comprovado: firewall de egress Vercel para Functions é beta privado, e o guard JS não cobre net/tls/undici direto. Variáveis e consumidores conhecidos foram neutralizados, mas há destinos fallback no código. Não afirmar garantia integral de rede nem acionar provedores. Sem alterações PROD, acessos reais ou publicação crítica.
