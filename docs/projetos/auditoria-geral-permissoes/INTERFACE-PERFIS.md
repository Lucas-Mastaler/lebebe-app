# Proposta documentada — gerenciamento de perfis

> Atualização D-017 (09/12/2026): build completo aprovado e interface isolada implementada. Estado atual em INTERFACE-IMPLEMENTADA.md e STATUS.md; afirmações de pendência/proposta abaixo registram a etapa histórica anterior. Nenhuma ativação operacional autorizada.

Somente proposta. Nenhum protótipo, componente ou alteração do Design System foi produzido.

## Estado atual e composição

`superadmin/PageClient.tsx:438` separa Usuários, Perfis e Auditoria. `PerfilEditor.tsx:46` seleciona um perfil, carrega permissões de módulos e três janelas; agrupa por `grupo` do catálogo, salva permissões e horários separadamente. Não há criação de perfil por essa interface. Carregamento inicial de perfis tem catch vazio; trocas rápidas não cancelam respostas antigas. Esses problemas são parte do plano, não devem ser reproduzidos na interface ampliada.

Preservar as três abas e a delegação atual: a interface de Perfis é superadmin-only. Aumentar granularidade não autoriza permitir que gestão/consultora administre perfis.

## Fluxo proposto

1. Selecionar perfil ativo em Combobox; mostrar nome, descrição e resumo “X páginas / Y capacidades habilitadas”. Explicar quando existe restrição operacional adicional.
2. Busca por módulo, página, função e descrição. Filtros “Todos / Habilitados / Bloqueados / Alterados”. Busca filtra a exibição sem mudar concessões.
3. Cards por grupo do NAVIGATION_GROUPS, expansíveis por página, contador `3 de 5`. Cabeçalho da página tem o acesso geral; dentro ficam somente capacidades de negócio. Não expandir todas as páginas inicialmente.
4. Checkbox individual com nome simples (“Finalizar recebimento”), descrição curta e dependências. Dependente sem página mostra “Requer acesso a Recebimento”. Seleção coletiva possui estado indeterminado e escopo explícito (“Selecionar as 5 capacidades desta página”); nunca aplicar silenciosamente a itens ocultos pela busca.
5. Habilitar dependência apresenta mudança associada no resumo; remover dependência mostra quais ações serão desabilitadas e exige confirmação da alteração composta. Persistência rejeita conjunto inconsistente mesmo se a UI for ignorada.
6. Área de revisão antes de salvar: concedidas/removidas, restrições mantidas, impacto previsto e origem de exceções individuais. Estado alterado permanece ao navegar entre grupos. Trocar perfil ou sair com alterações pede confirmação segundo Interaction Standards.
7. Salvar uma versão atômica de permissões com `useAsyncAction`, botão loading e bloqueio de reenvio. Falha preserva edição; 409 oferece recarregar versão atual e revisar diferenças, sem sobrescrever automaticamente. Sucesso atualiza contexto/versão e mensagem visível.
8. Horários em seção própria com as três faixas existentes. Nenhum editor de janela individual enquanto sua semântica não for decidida. Exibir auditoria de permissões em detalhe autorizado, com ator/data/antes/depois, separada do histórico de logins.

## Design System obrigatório

Usar `PageContainer`, `PageHeader`, `Card`, `Section`, `Badge`, `FormField`, `Combobox`, `Button`, `Alert`, `ConfirmDialog`, `FormErrorSummary`, `useAsyncAction` e composição existente de diálogo, confirmados no index do DS. O DS ainda não exporta Checkbox: compor o controle de seleção com o primitivo existente de `ui/checkbox` e tokens aprovados, sem modificá-lo; eventual promoção ao DS exige decisão própria. Accordion pode ser composição local do Collapsible já disponível, sem criar novo padrão global antecipadamente. Não alterar `src/components/ui/*`.

Filtros v 2: `FilterPanel` e `FilterFieldGroup` com label + ícone lucide + description, rascunho/aplicado quando houver busca remota; busca local não deve refazer consulta por tecla. Tokens de foundations e conteúdo da tela em português. Indicadores de seleção têm texto, não dependem só de cor. Foco de teclado, aria-expanded, checkbox mixed, labels e alvos de toque devem ser testados em desktop/mobile. DialogBody rola e ações permanecem acessíveis conforme o DS.

Fontes: `docs/design-system/README.md:42`, `interaction-standards.md`, `components-e-patterns.md` (filtros v 2); `.agents/rules/design-system.md`; `src/components/design-system/`.

## Aceite proposto

- Gestor consegue localizar uma capacidade pela descrição, entender dependências e revisar todas as mudanças sem percorrer lista única de centenas de itens.
- Nenhum direito muda ao expandir, filtrar ou cancelar. Seleção coletiva informa escopo e total; resumo detecta todas as mudanças.
- Sem perda de edição após falha, sem resultado de perfil anterior em perfil novo, sem duplo salvamento, sem sobrescrita de versão concorrente.
- Direitos sensíveis de custo/role/cron não aparecem como opções capazes de violar regras fixas. Capacidade operacional indisponível mantém motivo claro e dados não são carregados.
- UI e API concordam; alterar DOM/payload não concede acesso. Testes de componente de dependência/tri-state, testes de API 403/409 e E2E por perfil em DEV.
