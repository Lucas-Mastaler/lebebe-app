# Candidato C — estrutura de permissões sem ativação

09/12/2026. **PREPARADO / PENDENTE. Não liberado para aplicação ou publicação.**
Recorte de D-022: somente fundação, catálogo e validação de dependências; nenhuma
interface/rota/consumidor operacional migrado. Este manifesto não autoriza DDL.
Gate material aberto: compatibilidade do ciclo de vida de módulos com novas FKs
`ON DELETE RESTRICT`. Não alterar essas FKs unilateralmente.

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
A rota atual `api/superadmin/modulos` é GET; o ciclo de manutenção SQL/administrativo
fora dela não foi homologado. O efeito precisa revisão explícita e ensaio antes
de considerar C compatível; nenhuma mudança de FK foi proposta ou aplicada.

Rollback preferencial de aplicação: voltar ao deployment anterior e deixar
estruturas aditivas inertes, modos legados e concessões funcionais vazias. Sem
drop, restore, reset ou replay automático. **Leave-additive não restaura a
semântica anterior de DELETE de módulo**; essa recuperação também não está
demonstrada enquanto o gate de lifecycle permanecer aberto.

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

Nesta revisão, **88 testes passaram** (`fundacao.test.ts`, `persistencia.test.ts`
com PGlite explícito e `servidor.test.ts`, `--maxWorkers=1`). Cobrem catálogo,
resolvedor/adapters, três migrations, ACL, auditoria, versão/dependências e
rollback em base sintética isolada. Nenhuma fonte produtiva/SQL foi alterada.
Isso não substitui ensaio representativo de PROD nem validação de release.

Antes de liberar C:

1. Reconfirmar destino/objetos/ACL/módulos e hashes; se o schema privado passar
   a existir, revisar o `REVOKE` sobre ele, sem retirar acesso de outro recorte.
2. Em PostgreSQL isolado compatível com PROD, reproduzir só metadados/constraints,
   ACL/RLS e nomes de módulo necessários, sem dados/identidades operacionais.
   Ensaiar exatamente as três fontes e a aplicação antiga com banco novo.
3. Comprovar contagens esperadas, preservação dos contratos antigos, negação de
   cliente direto e escrita direta do serviço, RPC autorizada, conflito de versão,
   dependências inválidas e rollback de falha da auditoria. Fixtures ficam no ensaio.
4. Comparar DELETE de módulo antes/depois, registrar o bloqueio RESTRICT e obter
   avaliação explícita do lifecycle/recuperação; não resolver alterando a FK por conta própria.
5. Extrair candidato mínimo com SHA imutável; cumprir checks D-022/D-023 na base
   final e demonstrar rollback de aplicação sem depender de DROP. Só depois avaliar
   migrations individuais/pós-check e monitoramento pelo agente principal.

Nenhum DDL DEV/PROD, grant real, modo, commit ou deployment foi executado nesta preparação.
