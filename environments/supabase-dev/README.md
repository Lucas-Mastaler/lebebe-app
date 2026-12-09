# Ambiente local preparado

A configuração real já está em `.env.local` ignorado na worktree
`C:\Users\lebeb\.codex\worktrees\lebebe-auditoria-documentacao`.
O checkout principal não foi sobrescrito. `env.example` contém só placeholders.

Na raiz desta worktree:

```powershell
npm run dev:safe
npm run typecheck:safe
npm run lint:safe
npm run test:safe
npm run build:safe
node --test scripts/dev-safety/policy.test.mjs scripts/dev-safety/catalog.test.mjs
```

DEV local usa `http://127.0.0.1:3104`. A aplicação exige o runner quando
`LEBEBE_ENV=development`; `npm run dev` direto não carrega as proteções.
Não use scripts antigos de homologação, migrations ou serviços operacionais.
Os runners não aceitam comandos arbitrários de migration.

Neste recorte, o transporte Node permite só leitura HTTP no Supabase DEV e
fontes estáticas aprovadas. Escritas remotas/RPC POST, inclusive Auth POST pelo
servidor, permanecem bloqueadas. Testes unitários usam fixtures e bloqueiam também
a rede DEV. Não se trata de sandbox de SO nem homologação de browser: não abrir
fluxos operacionais reais ou iniciar crons/webhooks. A próxima etapa deverá
liberar apenas o ensaio necessário, sob seu contrato específico, preservando SGI.

O diretório `supabase/migrations` **dentro deste ambiente** guarda somente o
aditivo DEV aplicado e documentado. Não o copie para a cadeia de migrations PROD.
Versão do arquivo foi criada pela CLI; o registro MCP tem versão própria,
reconciliada em `docs/projetos/auditoria-geral-permissoes/manifesto-migrations-20261209.json`.
Não execute `db push`, reset ou repair para aproximar listas.

Para o ensaio SQL em memória, o runtime já instalado nesta máquina pode ser usado:

```powershell
$env:PRANCHETA_PGLITE_RUNTIME='C:/le-bebe/output/recebimento-conferir-todos-tools/node_modules/@electric-sql/pglite/dist/index.js'
node scripts/dev-safety/validate-categorias.mjs
npm run test:safe -- src/app/api/atendimento-presencial/negociacoes/route.test.ts
```

Não instala dependências, cria usuários ou envia mensagens. Resultado e lacunas
por módulo em `docs/projetos/auditoria-geral-permissoes/PREPARACAO-BASE.md`.
