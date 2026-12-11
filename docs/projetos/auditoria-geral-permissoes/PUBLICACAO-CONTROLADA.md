# Candidato D-020 — publicação e reversão

09/12/2026. **Registro histórico do candidato D-020.** A autorização posterior D-022 permite publicação condicionada por pacote; ver [RELEASES-CONTROLADAS.md](RELEASES-CONTROLADAS.md). Este manifesto histórico não é uma allowlist PROD. Ativação operacional de permissões permanece não autorizada.

## Candidato e limites

Código validado: `767557a15001febb6060bcfef4108258ab109224`. Commits documentais posteriores não alteram o código validado. PR #4 permanece Draft; o bloqueio `vercel.json → git.deploymentEnabled[codex/auditoria-geral-permissoes]=false` deve continuar ativo. A allowlist exata está em `git diff --name-only ff6f5eed176b1f6f72208860847a960bfa6b38ca 767557a15001febb6060bcfef4108258ab109224`: núcleo/adapters de permissões, lotes 4A–C, correções AUT-004/005 e CON-007/009, testes e isolamento DEV. Nenhum package/lock, ui/* ou EditorCapacidades foi alterado nesta rodada.

O candidato **não habilita integração funcional em produção**: `integracaoDevHabilitada` exige NODE_ENV development, ausência de VERCEL, ambiente development, referência DEV exata e flag explícita. Fora disso, preserva os guards legados. A aplicação granular só foi homologada em alvos sintéticos DEV, com reserva SQL válida. Preparar futura ativação operacional exige outra alteração revisada, matriz, autorização e aceite dos lotes; não basta alterar uma variável.

## Migrations desta rodada

| Arquivo local em supabase/migrations | Registro DEV via MCP | Finalidade |
|---|---|---|
| 20261209142619_validar_dependencias_permissoes_funcionais.sql | 20261209195157 | Correção já existente de dependências, reensaiada antes da aplicação |
| 20261209200320_homologacao_permissoes_lote_inicial.sql | 20261209200740 | Reservas sintéticas, snapshot e restrição de usuarios_info |
| 20261209201403_preparar_promocoes_permissoes_dev.sql | 20261209201702 | Estruturas ausentes de Promoções no DEV, sem seed de concessões |
| 20261209203453_validar_identidade_ativa_homologacao.sql | 20261209203752 | Impedir JWT sem identidade Auth existente de cair no legado |

Ordem ensaiada: fundação/catálogo já presentes → correção de dependências → isolamento de homologação → preparação incremental Promoções → correção de identidade. Os registros remotos foram gerados pelo MCP; nomes/versões locais não provam ausência de objeto. **Não executar db push/replay/repair para alinhar números.** Não reaplicar estas migrations no DEV: pós-check confirmou os quatro registros.

Esta tabela **não é uma allowlist PROD**. Promoções já existe no PROD e o isolamento foi projetado para DEV. Antes de propor qualquer pacote PROD, comparar objetos/ACL/contratos reais via MCP e separar somente o delta necessário, sem transportar fixtures, reserva sintética ou seed histórico. Fundação de permissões de rodadas anteriores também precisa de manifesto específico de destino. Nenhuma migration PROD está autorizada.

## Checklist antes de uma futura publicação

- [x] Build completo e TypeScript do candidato; lint sem erros; regressão geral e SQL; guards ativos.
- [x] Compatibilidade com legado: integração desligada retorna antes de novas consultas; constraint global preservada; contratos antigos de módulos/horários mantidos. Testes SQL usam a base legada com os aditivos e rollback transacional.
- [x] Persistência/concorrência/auditoria e revogação sintéticas reais; negação direta de APIs/RLS; projeção de dados de configuração; desktop/mobile nos recortes descritos em CONTINUIDADE-D020.
- [ ] Aceite operacional positivo de 4A–C em provedores/Storage reservados, inclusive upload/editar/excluir e integradores, sem dados reais.
- [ ] Resolver contratos DEV de SGI por filial/consumidores e Prancheta/Pedidos antes de 4D–4F. Não promover SGI F4B.
- [ ] Fechar contratos de atomicidade/recuperação Matic, gates CON-003–006/012 e homologação representativa antes de 4G.
- [ ] Decisões D-004/D-013/D-007, whitelist, sigilo e versões de dependências, quando afetarem o lote. Manter P em legado enquanto pendente.
- [ ] Comparar base/candidato atualizados, revisar pacote nominal por ambiente, backup recuperável e responsável de rollback. Restore nativo/full **não ensaiado** nesta tarefa.
- [ ] Escolher canário operacional, critérios quantitativos e janela com responsável; obter autorização específica para banco, app e ativação. Sem grants operacionais automáticos.

## Sequência futura, condicionada aos gates

1. Confirmar destino e ausência de drift; registrar SHA e manifesto de objetos realmente necessários. Validar compatibilidade aplicação anterior/aditivos em ambiente descartável.
2. Aplicar somente o pacote de banco aprovado para aquele destino; conferir ACL/RLS/constraints e ausência de concessões inesperadas. Interromper no primeiro desvio.
3. Publicar o app aprovado mantendo legado. Validar Auth, horários, exceções, confidencialidade e integrações sem efeito comercial.
4. Ativar comparação em módulo/canário explicitamente aprovado; revisar divergências sanitizadas e casos P. Só então propor aplicação por lote, revogação e escopos.
5. Observar 403/500 por rota/capacidade, falhas de snapshot, conflitos 409, versão/evento de auditoria, erros de provedor, operação incerta e latência. Não coletar cookies, tokens, payload comercial ou dados pessoais. Não há dashboard operacional novo nem limites numéricos arbitrados nesta rodada.

Abortar se houver acesso/dado indevido, falha de persistência/auditoria, quebra de janela/unidade/autoria/status, efeito externo duplicado/incerto ou divergência SGI. Também abortar se os sinais excederem o critério que vier a ser aprovado; este documento não inventa limiares.

## Reversão e recuperação

Primeiro interromper ativação do lote e voltar ao app/SHA aprovado anterior; manter dados e schema aditivo. Reverter concessões somente pelos alvos/versões/auditoria registrados e por procedimento aprovado, sem apagar histórico operacional. Operação externa incerta requer consulta/reconciliação dirigida; não repetir comando por suposição. Não executar DROP/reset/restore/replay global como rollback.

Ensaio executado: transações SQL descartáveis, grant/revogação na mesma sessão, retorno RLS 0→1→0 e remoção dirigida de fixtures DEV. **Não equivale a ensaiar restauração PROD nem reversão de efeitos comerciais.**

DEV após limpeza: 26 modos globais legados, zero reservas, grants/exceções funcionais, versões/auditorias e perfis de teste; três identidades Auth excluídas. Escopo local expirado. Uma linha sintética de usuarios_permitidos permanece em quarentena sem Auth/perfil/grants/reserva: o trigger bloqueia excluir/desativar o último superadmin e não foi contornado. Resolver bootstrap com o responsável DEV antes de nova provisão; não promover conta real/técnica para limpar fixture. Nenhuma sessão emitida para o novo email de quarentena.

## Próxima atividade recomendada

Reservar provedores e Storage de teste para os fluxos positivos de 4A–C e coordenar os contratos SGI/Prancheta com os projetos donos. O próximo passo não é deploy, ativação operacional ou ampliação de privilégios.
