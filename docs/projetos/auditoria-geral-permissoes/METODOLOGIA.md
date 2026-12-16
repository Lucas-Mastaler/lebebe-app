# Método, fontes e preservação

## Base e limites

Auditoria em C:\le-bebe, branch codex/procurar-datas-encomendas-ferias, HEAD ae2823ba150d719eb8f2bb056758d0c29c32b5f2, com alterações locais anteriores. Não houve checkout, reset, stash, commit ou push. A base local não foi tratada como SHA implantado. Existe projeto equivalente; foi continuado no mesmo slug.

Lidos AGENTS, Harness, índice/status dos projetos relacionados e rules de banco, novas telas/permissões, custos, Recebimento, Inteligência Comercial, Datas e Design System. Aplicadas skills projeto-multifase, Supabase e navegação de Datas; criar-plano foi consultada para consolidar o plano e validar-entrega para checar a entrega documental. Auditar-tarefa foi lida, mas a própria skill exclui auditoria completa do sistema; por isso o pedido atual rege a revisão ampla, sem impor seu formato compacto como substituto.

## Evidências

- Código: inventário TypeScript AST de imports/reexports quando presentes, símbolos, chamadas, controles e efeitos, mais leitura dirigida de wrappers, componentes, hooks, handlers, serviços e testes. O grafo de import pode incluir código condicional não montado; não prova que toda dependência carregue em runtime.
- Banco: MCP Supabase, projetos identificados por conta/ref; SELECT em READ ONLY/ROLLBACK sobre pg_class/namespace/columns/constraint/indexes/policies/triggers/proc/grants, schema_migrations e buckets. Foram lidas apenas configurações funcionais de módulo/perfil/horário e contagens agregadas de usuários, sem registros comerciais.
- Advisors são relatórios do serviço, não testes de exploração. Estatísticas são estimativas acumuladas. EXPLAIN sem ANALYZE gera plano, não duração real.
- Verificações: cópia local própria sem env reais, mocks/fixtures e runtime PGlite já instalado. Logs finais e resultados estruturados preservados; cópias incompletas não contam como falha do aplicativo.
- Artefatos antigos evidencias-prod-config.json/schema.json já estavam nesta pasta. São auxiliares sem proveniência completa; novas capturas datadas são a referência desta entrega. Emails literais desnecessários foram omitidos das evidências documentais; nomes de tabela/coluna/argumento token/password são metadados, não valores de secret.

## Inferência e confirmação

Confirmado no código não significa incidente em produção. Consequência de interleaving, erro de banco ou timeout é descrita como caminho/risco condicional quando não reproduzida. Hipóteses de renderização/índices ficam separadas; não há ganho percentual previsto. Permissão/tabela/arquivo novo é marcado como proposta, e interface nova é somente documentada.

## Preservação

Foi criado um manifesto inicial de SHA-256 de 1458 arquivos existentes fora desta pasta (src, regras, migrations e projetos). Comparação posterior encontrou alteração somente na linha deste projeto em docs/projetos/README.md. O inventário estático conserva hashes dos 743 fontes sem testes; fixtures/testes atuais estão representados nas evidências de execução. Código, migrations, outros projetos e regras não foram alterados por esta tarefa. A verificação final está em validacao-documental.json. A exclusão do temporário próprio foi bloqueada pela revisão automática (blocked by policy, sem motivo mais específico disponibilizado); a pasta permanece, sem env reais, e não foi tentado outro mecanismo para contornar o bloqueio.

Nenhum log global foi escrito. Nenhuma sessão operacional foi aberta, evitando também efeitos indiretos de navegação/importação. Não foram criados usuários, aplicadas migrations ou chamados provedores pagos. O teste agenda-real-helper tem fronteira OAuth incompletamente mockada e usou somente credenciais sintéticas do próprio teste; isso foi registrado como limitação e não como integração Google válida.
