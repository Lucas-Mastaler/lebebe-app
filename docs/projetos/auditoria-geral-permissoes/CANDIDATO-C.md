# Candidato C — estrutura de permissões sem ativação

09/12/2026. **PREPARADO / PENDENTE. Não liberado para aplicação ou publicação.**
Recorte de D-022: somente fundação, catálogo e validação de dependências; nenhuma
interface/rota/consumidor operacional migrado. Este manifesto não autoriza DDL.
Contrato humano de ciclo de vida resolvido emD-026: usuários/perfis/módulos usam desativação e reativação controlada, preservando histórico/vínculos/auditoria e último superadmin; desativados não concedem acesso. Exclusão definitiva excepcional exige procedimento próprio. Permanecem gates técnicos de compatibilidade/ensaio/recuperação com as FKs `ON DELETE RESTRICT`. Não alterar essas FKs para liberar a publicação.

## Gate técnico de versão — 10/12/2026

O runtime local atual C:/workspace/pglite-runtime/package/dist/index.js foi confirmado por SELECT current_setting como PostgreSQL18.3 (PGlite0.5.8). Os casos isolados executados nele são evidência nessa versão, não prova de equivalência17.6PROD. A frenteC prepara runtime17isolado, sem alterar dependências do aplicativo. DEVreal17.12 teve ensaios MCP próprios nas migrations aplicadas; isso não substitui o ensaioC de appantiga/banco novo. Nenhum DDL C emPROD.

## Evidência do destino — MCP somente leitura

PROD Le Bébé `phsoawbdvhurroryfnok`, PostgreSQL **17.6**. Consulta dirigida aos
objetos destas três migrations, sem ler identidades ou dados comerciais:

- Schema `permissoes_privado`, seis tabelas abaixo e quatro funções finais:
  **ausentes**. As três versões também estão ausentes de
  `supabase_migrations.schema_migrations`.
- **26 módulos** existentes; todas as **23 chaves de módulo usadas nas entradas**
  do catálogo estão presentes. O catálogo fonte tem **92 capacidades / 112
  entradas**, sem concessões a pessoas ou perfis.
- Pré-requisitos confirmados: UUIDs e unicidades dos módulos/perfis/usuários;
  usuário ativo/role; perfil ativo/chave; um perfil por usuário; pares únicos de
  concessão legada por perfil/usuário; campos booleanos de autorização. A versão
  PostgreSQL suporta `UNIQUE NULLS NOT DISTINCT` da fundação.
- Baseline agregado: **88 concessões legadas por perfil / 0 individuais**.
  Essas concessões existentes devem ser preservadas; não são a matriz nova.
  RLS está ativo nas seis tabelas legadas consultadas. ACLs antigas não fazem
  parte desta mudança.

Objetos ainda ausentes não permitem atestar ACL/RLS ou contagens pós-aplicação.
Repetir o preflight imediatamente antes de qualquer execução aprovada.

## Allowlist SQL potencial — nesta ordem, sem modificar os arquivos

| Fonte | Conteúdo estritamente necessário |
| --- | --- |
| `supabase/migrations/20261209120740_fundacao_permissoes_funcionais.sql` | Schema privado; seis tabelas, índices/constraints/RLS; RPC de contexto e escrita transacional; modos iniciais legados. |
| `supabase/migrations/20261209120741_catalogo_permissoes_funcionais.sql` | 92 registros de metadados em `app_permissoes`; não atribui direitos. |
| `supabase/migrations/20261209142619_validar_dependencias_permissoes_funcionais.sql` | Helper privado de dependências e substituição da função privada de escrita; nenhuma concessão. |

SHA-256 dos arquivos revisados, respectivamente:

```text
f5b44610ebb45ec0de16af32e22b03b23b39cfe3542e60604651f9af4b8f1fe6
7de725d878a78f0c86bd4aa5e4bdfb9eaf30f0fb017bc493affb129408b082ff
c273298a7bb126bfb05615245c964845f3a77ff93ff3152de2d231b2dbc46d95
```

Estado esperado após o bloco completo, caso venha a ser aprovado:

| Tabela nova | Estado esperado |
| --- | --- |
| `app_permissoes` | 92 metadados; referências a módulos existentes. |
| `app_permissoes_funcionais_perfil` | 0 linhas. |
| `app_permissoes_funcionais_usuario` | 0 linhas. |
| `app_permissoes_versoes` | 0 linhas. |
| `app_permissoes_auditoria` | 0 linhas. |
| `app_permissoes_migracao` | 26 linhas se o catálogo de módulos não mudar; todas `legado`, versão 0. |

As seis tabelas terão RLS ativo, sem policies de cliente. `PUBLIC`, `anon` e
`authenticated` sem acesso; `service_role` somente `SELECT`, sem escrita direta.
Escrita passa exclusivamente pela RPC transacional: wrapper público
`alterar_permissoes_funcionais(uuid,text,uuid,bigint,jsonb)` **INVOKER** → função
privada homônima **DEFINER**, ator superadmin ativo validado no banco, versão
esperada e auditoria no mesmo commit. `consultar_contexto_permissoes(uuid)` e
`permissoes_privado.dependencias_satisfeitas(text,jsonb,text,text,text[])` são
**INVOKER**. As quatro funções têm `search_path=''` e execução somente pelo
serviço. Confirmar proprietário confiável e ACLs após a aplicação; não presumir
que a configuração esperada já existe em PROD.

A constraint `app_permissoes_fundacao_sem_aplicacao` continua presente. Não mudar
modo para comparação/aplicação, remover constraint, carregar matriz ou chamar
RPC de concessão contra perfil/usuário real. A terceira migration é parte do
recorte: não liberar escrita com a versão intermediária sem dependências.

## Compatibilidade e limite material

As fontes não alteram colunas, policies ou concessões das tabelas antigas.
Também não substituem Auth, gates, janelas, Sidebar ou resposta de API antiga.
Isso **não prova compatibilidade total**: as novas FKs de `app_permissoes` e
`app_permissoes_migracao` para `app_modulos` são `ON DELETE RESTRICT`. A população
dos modos passa a impedir a remoção dos 26 módulos, mesmo sem concessões novas.
Hoje as duas referências legadas a módulos são `ON DELETE CASCADE` (MCP PROD).
A revisão dirigida dos callers legados em `origin/main`, commit
`ad7ea5442574cb9f450aa64b9a6202e059e4637e`, distingue esse efeito de uma
regressão de interface: **não foi demonstrada exclusão dos pais por esses callers**.

| Fonte legada e linhas nesse commit | Operação real |
| --- | --- |
| `src/app/api/superadmin/modulos/route.ts:8,23` | Somente GET de `app_modulos`; não oferece DELETE de módulo. |
| `src/app/api/superadmin/usuarios/[id]/perfil/route.ts:202–204` | DELETE de `app_usuarios_perfis`, removendo vínculo; não exclui perfil nem usuário. |
| `src/app/api/superadmin/usuarios/[id]/unidades/route.ts:106–108` | DELETE de `app_usuarios_unidades`, substituindo vínculos; não exclui usuário. |
| `src/app/api/superadmin/usuarios/[id]/status/route.ts:104–106` | UPDATE de `usuarios_permitidos.ativo`; não exclui usuário. |

Essas operações não são os DELETEs de pais afetados pelas novas FKs. O ciclo de
manutenção SQL/administrativo fora dessas rotas não foi homologado. O bloqueio
de DELETE de módulo é concreto nas fontes; uma quebra de operação de UI legada
não foi demonstrada. A compatibilidade ainda exige ensaio da aplicação antiga
com banco novo e revisão explícita do lifecycle/recuperação, sem mudança de FK
ou regra nesta preparação.

Há também um limite futuro de retenção: a fundação referencia perfil/usuário nas
concessões e versões (`20261209120740_fundacao_permissoes_funcionais.sql:21,28,37–38`),
e configuração/ator na auditoria (`:47–48`), todos com RESTRICT. O writer final
cria versão e auditoria mesmo ao salvar `{}`
(`20261209142619_validar_dependencias_permissoes_funcionais.sql:71–100`). Assim,
uma escrita futura pode impedir DELETE físico do alvo ou do ator mesmo depois
de remover suas concessões. Isso não ocorre por dados funcionais iniciais, que
devem estar vazios, nem demonstra uma exclusão de pai oferecida pela UI antiga.
Os snapshots JSON da auditoria preservam chaves/valores, mas não substituem por
si só um contrato de retenção e identidade histórica dos alvos. Não foi
demonstrada recuperação por exclusão de catálogo, versões, ator ou alvo; não
presumir que trocar RESTRICT por CASCADE/SET NULL preserve a auditoria durável.

Rollback preferencial de aplicação: voltar ao deployment anterior e deixar
estruturas aditivas inertes, modos legados e concessões funcionais vazias. Sem
drop, restore, reset ou replay automático. **Leave-additive não restaura a
semântica anterior de DELETE de módulo**; essa recuperação também não está
demonstrada enquanto o gate de lifecycle permanecer aberto.

### Limites de um bootstrap estrutural vazio

Retirar somente o seed dos modos não elimina o efeito: a fundação os popula em
`20261209120740_fundacao_permissoes_funcionais.sql:147`, mas a carga do catálogo
também preenche `app_permissoes.modulo_id` (`20261209120741_catalogo_permissoes_funcionais.sql:3`
em diante), cuja FK é RESTRICT (`fundacao:10`). Retirar ambas as cargas deixaria
essas relações inicialmente vazias; o snapshot já usa `coalesce(mig.modo,'legado')`
(`fundacao:166`). Porém não haveria capacidades registradas nem benefício ativo
demonstrado para o aplicativo antigo.

Manter o writer executável nesse bootstrap ainda permitiria criar os vínculos
futuros de versão/auditoria descritos acima. Um bootstrap estritamente inerte,
sem cargas e sem writer executável, exigiria **outro artefato SQL, manifesto,
hashes e ensaios próprios**; não é um subconjunto pronto dos três arquivos
manifestados. Nenhum SQL vazio foi criado para publicação. O código puro sem
consumidores abaixo também tem valor preparatório, sem benefício operacional
imediato demonstrado. Nenhuma dessas possibilidades libera C ou decide o
lifecycle das entidades.

## Allowlist potencial de código, sem ativação

Somente arquivos novos/isolados, após comparação de imports com a base efetiva
de release: `src/lib/auth/permissoes-app.ts` e, em
`src/lib/auth/permissoes/`, `catalogo-dados.ts`, `resolvedor.ts`, `contexto.ts` e
`compatibilidade.ts`. Dependências `modulos-app.ts` e `custo-interno.ts` já existem
na base 9ea; não copiar seus diffs integrados por arrasto. `servidor.ts` é adapter
isolado opt-in e só pode entrar após ensaio dos contratos RPC acima, sem chamar
ou importar o adapter em fluxo ativo. A extração ainda precisa SHA próprio e
testes/build na base final; esta lista não é um commit pronto.

Não incluir `migracao-servidor.ts`, Provider/hook, menu, DTO/rotas de capacidades,
EditorCapacidades/PerfilEditor, chamadas de módulos operacionais, laboratórios,
Auth/identidades/reservas sintéticas, base de homologação, scripts/transportes ou
flags DEV, bucket/Storage, preparação de ambiente, schemas SGI/Mère ou migrations
posteriores. `planejar-ativacao.ts` é proposta pura futura, sem benefício de
deploy isolado demonstrado: permanece fora deste mínimo.

Código sem consumidores não produz benefício operacional imediato. O benefício
preparatório potencial é disponibilizar contrato/catalogação/RPC revisados para
uma próxima fase; não justifica publicar arquivos inertes ou DDL sem seus gates.
**C permanece pendente**, independentemente do avanço de A/B.

## Validação existente e mínimo ainda necessário

Na preparação anterior documentada, **88 testes passaram** (`fundacao.test.ts`, `persistencia.test.ts`
com PGlite explícito e `servidor.test.ts`, `--maxWorkers=1`). Cobrem catálogo,
resolvedor/adapters, três migrations, ACL, auditoria, versão/dependências e
rollback em base sintética isolada. Nenhuma fonte produtiva/SQL foi alterada.
Isso não substitui ensaio representativo de PROD nem validação de release.
A revisão dirigida de lifecycle acima foi estática: conferência dos três hashes
e leitura das fontes/callers; sem repetir os testes, consultar novamente PROD,
alterar SQL ou executar DDL.

Antes de liberar C:

1. Reconfirmar destino/objetos/ACL/módulos e hashes; se o schema privado passar
   a existir, revisar o `REVOKE` sobre ele, sem retirar acesso de outro recorte.
2. Em PostgreSQL isolado compatível com PROD, reproduzir só metadados/constraints,
   ACL/RLS e nomes de módulo necessários, sem dados/identidades operacionais.
   Ensaiar exatamente as três fontes e a aplicação antiga com banco novo.
3. Comprovar contagens esperadas, preservação dos contratos antigos, negação de
   cliente direto e escrita direta do serviço, RPC autorizada, conflito de versão,
   dependências inválidas e rollback de falha da auditoria. Fixtures ficam no ensaio.
4. Comparar DELETE de módulo antes/depois, registrar RESTRICT e comprovar tecnicamente desativação/reativação e recuperação conformeD-026; a decisão humana já foi aprovada. Não resolver alterando a FK por conta própria.
5. Extrair candidato mínimo com SHA imutável; cumprir checks D-022/D-023 na base
   final e demonstrar rollback de aplicação sem depender de DROP. Só depois avaliar
   migrations individuais/pós-check e monitoramento pelo agente principal.

Nenhum DDL DEV/PROD, grant real, modo, commit ou deployment foi executado nesta preparação.
