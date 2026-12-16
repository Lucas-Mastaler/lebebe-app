import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { criarFixture, carregarGuardLegado, carregarNucleoFuturo, IDS, uuid, TABELAS_LEGADAS, TABELAS_NOVAS } from './fundacao-c-fixture.mjs'

// Ensaio opt-in: nenhum cliente Supabase, rede, .env loader ou DB remoto.
// Flags adicionais: --app=A5 --sql-repo=checkout --sql-ref=commit.
// SQL sempre vem de blobs Git LF selados; não há transporte remoto ou fallback raw.
const args = Object.fromEntries(process.argv.slice(2).map(arg => { const at = arg.indexOf('='); assert.ok(at > 2, 'use --nome=caminho'); return [arg.slice(2, at), arg.slice(at + 1)] }))
for (const key of ['runtime', 'typescript', 'fontes', 'metadados', 'saida', 'app', 'sql-repo', 'sql-ref']) assert.ok(args[key], `falta --${key}`)
const root = resolve(args.app)
const fonte = resolve(args.fontes)
const sqlRepo = resolve(args['sql-repo'])
const hash = value => createHash('sha256').update(value).digest('hex')
const read = path => readFileSync(path, 'utf8')
const git = (cwd, values) => execFileSync('git', values, { cwd, stdio: ['ignore', 'pipe', 'pipe'] })
const gitText = (cwd, values) => git(cwd, values).toString('utf8').trim()
const baseAppEsperada = 'bfeb7b1f4023280f9b87aece2e10e43bd50cfb64'
const caminhosRuntime = ['src', 'package.json', 'package-lock.json', 'next.config.ts', 'tsconfig.json']
assert.equal(resolve(gitText(root, ['rev-parse', '--show-toplevel'])).toLowerCase(), root.toLowerCase(), '--app deve ser a raiz do checkout')
assert.equal(gitText(root, ['status', '--porcelain', '--', ...caminhosRuntime]), '', 'app_runtime_alterado: exige caminhos runtime limpos')
assert.equal(gitText(root, ['diff', '--name-only', baseAppEsperada, 'HEAD', '--', ...caminhosRuntime]), '', 'app_runtime_base_inesperada: exige runtime A5 bfeb')
const sqlCommit = gitText(sqlRepo, ['rev-parse', '--verify', '--end-of-options', args['sql-ref'] + '^{commit}'])
assert.match(sqlCommit, /^[0-9a-f]{40}$/, 'sql-ref deve resolver um commit Git')
const arquivos = [
  ['20261209120740_fundacao_permissoes_funcionais.sql', '5cc452fdfce7b404b48b89d86b73d3c8b9ba4c15d63abd7d7e5eb5af8ea7b8db'],
  ['20261209120741_catalogo_permissoes_funcionais.sql', '3e648b044cb45ec900d4936164af9450740c32b6e3c7a3340fbfc40e9d7c4ae9'],
  ['20261209142619_validar_dependencias_permissoes_funcionais.sql', '6959a3dfd4f9c9de2a68b80bd0a82d0e555cc6a60ca454682796c2ef619a7483'],
  ['20261210050800_atualizar_metadados_d013_catalogo_permissoes.sql', '02bb8a0576ea540fbf4815347c81a9f2461d8419618369b4cdd947d5b7f34d7f'],
].map(([name, expected]) => {
  const path = 'supabase/migrations/' + name
  const blob = git(sqlRepo, ['show', sqlCommit + ':' + path])
  const raw = readFileSync(resolve(sqlRepo, path))
  const normalizado = Buffer.from(raw.toString('utf8').replaceAll('\r\n', '\n'))
  assert.equal(hash(blob), expected, name + ': hash Git LF inesperado')
  assert.ok(blob.equals(normalizado), name + ': raw normalizado difere do blob Git')
  return { name, sha256GitBlobLF: expected, sha256WorkingRaw: hash(raw), gitBlobOid: gitText(sqlRepo, ['rev-parse', sqlCommit + ':' + path]), rawReplaceCRLFEqualsGitBlob: true, sql: blob.toString('utf8') }
})
const metadata = JSON.parse(read(args.metadados))
const sourceGuard = read(resolve(root, 'src/lib/auth/module-access.ts'))
const { default: ts } = await import(pathToFileURL(resolve(args.typescript)).href)
const { PGlite } = await import(pathToFileURL(resolve(args.runtime)).href)
const db = new PGlite()
const execOriginal = db.exec.bind(db)
db.exec = async sql => {
  try { return await execOriginal(sql) }
  catch (error) { error.etapaFixture = sql.trim().slice(0, 100); throw error }
}
const report = {
  tipo: 'ensaio LOCAL sintético, sem rede/DB remoto/DDL remoto/grants reais',
  baseApp: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  fonteFuturaHead: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: fonte, encoding: 'utf8' }).trim(),
  appRuntime: { baseEsperada: baseAppEsperada, caminhos: caminhosRuntime, equivalenteA5: true },
  fonteSqlCommit: sqlCommit,
  fontesSql: arquivos.map(a => ({ name: a.name, sha256GitBlobLF: a.sha256GitBlobLF, sha256WorkingRaw: a.sha256WorkingRaw, gitBlobOid: a.gitBlobOid, rawReplaceCRLFEqualsGitBlob: a.rawReplaceCRLFEqualsGitBlob })),
  guardReal: { path: 'src/lib/auth/module-access.ts', sha256: hash(sourceGuard), camada: 'funções TS reais transpileModule; adaptador SQL PGlite; Auth/NextResponse/transporte sintéticos; NÃO HTTP/Next SSR/JWT/cookies reais' },
  metadados: { sha256: hash(readFileSync(args.metadados)), coletaUTC: metadata.coletadoEmUTC, destino: metadata.destino, versaoProd: metadata.preflight.server_version },
  limites: [
    'PGlite PostgreSQL17.5 WASM single-backend; não equivale ao cluster nativo PROD17.6/DEV17.12.',
    'Não cobre sessões concorrentes, ordem real de locks/deadlocks, PostgREST/JWT/NextSSR/HTTP/Auth real ou produção.',
    '88 concessões legadas e todas as identidades são sintéticas; não reproduzem distribuição real nem lista protegida.',
    'RLS usa corpos de identidade/últimoSA de fixture; nomes/eventos/constraints/ACL/defaultACL vêm de metadados reais RO.',
    'Operações administrativas antigas são SQL equivalentes, não execução de handlers HTTP.',
    'Runtime sintético anterior PGlite0.5.8 era PG18.3; os resultados anteriores continuam casos próprios, sem claim PG17.',
    'Três canônicas intactas; quarta migration corrige somente metadata CAP047; guard app A5 real, núcleo futuro só fixture externa.',
  ], casos: [],
}
const rows = async (sql, params = []) => (await db.query(sql, params)).rows
const count = async table => (await rows(`select count(*)::int n from public.${table}`))[0].n
const snapshot = async (id = IDS.usuario) => (await rows('select public.consultar_contexto_permissoes($1) contexto', [id]))[0].contexto
const salvar = async (version = 0, values = { 'dashboard.visualizar': true }, type = 'perfil', target = IDS.perfil, actor = IDS.admin) => (await rows('select public.alterar_permissoes_funcionais($1,$2,$3,$4,$5::jsonb) versao', [actor, type, target, version, JSON.stringify(values)]))[0].versao
const erro = async (work, code) => {
  await db.exec('savepoint erro_esperado')
  await assert.rejects(work, e => { assert.equal(e.code, code, `SQLSTATE real ${e.code}; esperado ${code}`); return true })
  await db.exec('rollback to savepoint erro_esperado; release savepoint erro_esperado')
}
async function caso(nome, fn, transaction = true) {
  const start = performance.now()
  try {
    if (transaction) await db.exec('set role fixture_owner; begin')
    await fn()
    report.casos.push({ nome, resultado: 'PASS', ms: Math.round(performance.now() - start) })
  } catch (error) {
    report.casos.push({ nome, resultado: 'FAIL', codigo: error.code ?? error.name, mensagem: error.message, ms: Math.round(performance.now() - start) })
    console.error(`FAIL: ${nome}: ${error.code ?? error.name}: ${error.message}`)
  } finally {
    if (transaction) await db.exec('rollback; reset role; set role fixture_owner')
  }
}
async function legadoFingerprint() {
  const result = {}
  for (const t of TABELAS_LEGADAS) result[t] = await rows(`select to_jsonb(t) linha from public.${t} t order by id`)
  return hash(JSON.stringify(result))
}
async function estruturaLegadaFingerprint() {
  const result = {
    colunas: await rows("select table_name,column_name,data_type,is_nullable,column_default from information_schema.columns where table_schema='public' and table_name=any($1) order by table_name,ordinal_position", [TABELAS_LEGADAS]),
    constraints: await rows("select conrelid::regclass::text tabela,conname,pg_get_constraintdef(oid) definicao from pg_constraint where conrelid=any(select oid from pg_class where relnamespace='public'::regnamespace and relname=any($1)) order by conrelid::regclass::text,conname", [TABELAS_LEGADAS]),
    acl: await rows("select relname,relacl,relrowsecurity,relforcerowsecurity from pg_class where relnamespace='public'::regnamespace and relname=any($1) order by relname", [TABELAS_LEGADAS]),
    policies: await rows("select tablename,policyname,roles,cmd,qual,with_check from pg_policies where schemaname='public' and tablename=any($1) order by tablename,policyname", [TABELAS_LEGADAS]),
    triggers: await rows("select t.tgrelid::regclass::text tabela,t.tgname,t.tgenabled,pg_get_triggerdef(t.oid) definicao,md5(p.prosrc) corpo from pg_trigger t join pg_proc p on p.oid=t.tgfoid where not t.tgisinternal and t.tgrelid=any(select oid from pg_class where relnamespace='public'::regnamespace and relname=any($1)) order by t.tgrelid::regclass::text,t.tgname", [TABELAS_LEGADAS]),
    defaults: await rows('select defaclnamespace::regnamespace::text schema,defaclrole::regrole::text owner,defaclobjtype,defaclacl from pg_default_acl order by 1,2,3'),
  }
  return hash(JSON.stringify(result))
}
async function matrizGuard(guard) {
  const result = []
  for (const user of [IDS.admin, IDS.inativo, IDS.semPerfil, ...metadata.preflight.perfis.map((_, i) => uuid(10 + i))]) {
    guard.definirUsuario(user)
    for (const m of metadata.preflight.modulos) {
      const r = await guard.checkModuleAccess(m.chave)
      result.push({ usuarioSintetico: user, modulo: m.chave, permitido: r.ok, origem: r.ok ? r.origem : r.reason })
    }
  }
  return result
}

try {
  report.engine = (await rows('select version() engine,current_setting(\'server_version_num\') numero'))[0]
  assert.equal(report.engine.numero, '170005', 'runtime PG17.5 fixado, não aceitar substituição silenciosa')
  report.fixture = await criarFixture(db, metadata)
  const guard = carregarGuardLegado(ts, sourceGuard, db)
  const futuro = carregarNucleoFuturo(ts, root, fonte)
  report.nucleoFuturo = { camada: 'normalizador/resolvedor/modelo TS reais opt-in SOMENTE no ensaio, sem consumidor publicado nem Auth/transporte', fontes: futuro.sources.map(({ source, ...f }) => ({ ...f, sha256: hash(source) })) }
  const gates = Object.fromEntries(['unidade', 'autoria', 'estado', 'prazo', 'horario', 'whitelist', 'adicional'].map(n => [n, { aplica: false }]))
  const pedido = { chave: 'dashboard.visualizar', modulo: 'dashboard', rota: '/dashboard', gates }
  const decidir = async (id = IDS.usuario) => futuro.resolverPermissao(futuro.normalizarSnapshot(await snapshot(id)), pedido)
  const legacyBefore = await legadoFingerprint()
  const structureBefore = await estruturaLegadaFingerprint()
  const before = await matrizGuard(guard)
  report.guardReal.avaliacoesPorFase = before.length
  report.guardReal.antes = hash(JSON.stringify(before))

  await caso('baseline representativa: owner/roles não-superuser, 26 módulos, 5 perfis, 88 grants sintéticos', async () => {
    for (const role of ['fixture_owner', 'service_role']) assert.deepEqual((await rows('select rolsuper,rolbypassrls from pg_roles where rolname=$1', [role]))[0], { rolsuper: false, rolbypassrls: true })
    assert.equal(await count('app_modulos'), 26); assert.equal(await count('app_perfis_acesso'), 5); assert.equal(await count('app_permissoes_perfil'), 88); assert.equal(await count('app_permissoes_usuario'), 0)
  })
  await caso('antes de C: excluir módulo cascateia legado; rollback conserva dados', async () => {
    await db.exec("delete from public.app_modulos where chave='dashboard'")
    assert.equal(await count('app_permissoes_perfil'), 84)
  })
  await caso('BEGIN quatro SQL exatos ROLLBACK: zero objetos novos e legado íntegro', async () => {
    for (const m of arquivos) await db.exec(m.sql)
    assert.equal(await count('app_permissoes'), 92)
  })
  await caso('rollback de schema confirmado fora da transação', async () => {
    for (const t of TABELAS_NOVAS) assert.equal((await rows('select to_regclass($1) objeto', ['public.' + t]))[0].objeto, null)
    assert.equal((await rows("select to_regnamespace('permissoes_privado') objeto"))[0].objeto, null)
    assert.equal(await legadoFingerprint(), legacyBefore)
  })
  // Aplicação SOMENTE nesta instância efêmera local; nenhuma conexão remota.
  await db.exec('begin')
  for (const m of arquivos) await db.exec(m.sql)
  await db.exec('commit')
  const after = await matrizGuard(guard)
  report.guardReal.depois = hash(JSON.stringify(after))
  await caso('guard real antes/depois: 208 decisões idênticas, sem app nova/capacidade exigida', async () => {
    assert.deepEqual(after, before); assert.equal(await legadoFingerprint(), legacyBefore)
    assert.equal(await estruturaLegadaFingerprint(), structureBefore)
  })
  await caso('colunas/constraints/RLS/policies/triggers/defaultACL legados permanecem sem alteração', async () => {
    assert.equal(await estruturaLegadaFingerprint(), structureBefore)
    await db.exec('set role anon')
    assert.equal(await count('usuarios_permitidos'), 0)
    await erro(() => rows('select * from public.app_modulos'), '42501')
    await db.exec('set role authenticated')
    assert.equal(await count('usuarios_permitidos'), 0)
    await db.query("select set_config('fixture.email',$1,true)", ['fixture-0@example.invalid'])
    assert.equal(await count('usuarios_permitidos'), 1)
    assert.equal((await rows('update public.usuarios_permitidos set ativo=false returning id')).length, 0)
  })
  await caso('catálogo 92/112, 26 modos legado, zero grants/versões/auditorias funcionais', async () => {
    assert.equal(await count('app_permissoes'), 92)
    assert.equal((await rows('select sum(jsonb_array_length(entradas))::int n from public.app_permissoes'))[0].n, 112)
    for (const t of TABELAS_NOVAS.slice(1, 5)) assert.equal(await count(t), 0)
    assert.deepEqual(await rows('select modo,count(*)::int n from public.app_permissoes_migracao group by modo'), [{ modo: 'legado', n: 26 }])
    assert.equal((await rows('select count(*)::int n from public.app_permissoes where modulo_id is null'))[0].n, 0)
  })
  for (const role of ['anon', 'authenticated']) await caso(`${role}: ACL e RLS negam novas tabelas/funções, mesmo com defaultACL permissiva`, async () => {
    for (const table of TABELAS_NOVAS) {
      assert.deepEqual((await rows('select relrowsecurity,relforcerowsecurity,pg_get_userbyid(relowner) owner from pg_class where oid=$1::regclass', ['public.' + table]))[0], { relrowsecurity: true, relforcerowsecurity: false, owner: 'fixture_owner' })
      for (const privilege of ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) assert.equal((await rows('select has_table_privilege($1,$2,$3) ok', [role, 'public.' + table, privilege]))[0].ok, false)
    }
    assert.equal((await rows("select count(*)::int n from pg_policies where tablename=any($1)", [TABELAS_NOVAS]))[0].n, 0)
    for (const f of ['public.alterar_permissoes_funcionais(uuid,text,uuid,bigint,jsonb)', 'public.consultar_contexto_permissoes(uuid)', 'permissoes_privado.alterar_permissoes_funcionais(uuid,text,uuid,bigint,jsonb)', 'permissoes_privado.dependencias_satisfeitas(text,jsonb,text,text,text[])']) assert.equal((await rows('select has_function_privilege($1,$2,\'EXECUTE\') ok', [role, f]))[0].ok, false)
    assert.equal((await rows('select has_schema_privilege($1,\'permissoes_privado\',\'USAGE\') ok', [role]))[0].ok, false)
    await db.exec(`set role ${role}`)
    await erro(() => rows('select * from public.app_permissoes'), '42501')
    await erro(() => snapshot(), '42501')
    await erro(() => salvar(), '42501')
  })
  await caso('service: SELECT permitido, DML direto negado, RPC autorizada com ator operacional', async () => {
    await db.exec('set role service_role')
    assert.equal(await count('app_permissoes'), 92)
    await erro(() => db.exec("insert into public.app_permissoes_funcionais_perfil values ('" + IDS.perfil + "','dashboard.visualizar',true)"), '42501')
    await erro(() => db.exec("update public.app_permissoes_migracao set modo='comparacao'"), '42501')
    assert.equal(Number(await salvar()), 1)
  })
  await caso('funções owner/search_path/invoker-definer canônicos, sem privilégios PUBLIC', async () => {
    const functions = await rows("select n.nspname schema,p.proname nome,p.prosecdef definer,p.proconfig config,pg_get_userbyid(p.proowner) owner from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname='permissoes_privado' or p.proname in ('alterar_permissoes_funcionais','consultar_contexto_permissoes')) order by n.nspname,p.proname")
    assert.equal(functions.length, 4)
    for (const f of functions) { assert.equal(f.owner, 'fixture_owner'); assert.ok(f.config.includes('search_path=""')); assert.equal(f.definer, f.schema === 'permissoes_privado' && f.nome === 'alterar_permissoes_funcionais') }
    assert.equal((await rows("select count(*)::int n from pg_proc p join pg_namespace n on n.oid=p.pronamespace cross join lateral aclexplode(p.proacl) a where (n.nspname='permissoes_privado' or p.proname in ('alterar_permissoes_funcionais','consultar_contexto_permissoes')) and a.grantee=0"))[0].n, 0)
  })
  for (const [nome, actor] of [['usuário comum', IDS.usuario], ['usuário inativo', IDS.inativo], ['ausente', uuid(999)]]) await caso(`actor ${nome}: rejeitado sem versão/audit`, async () => {
    await db.exec('set role service_role'); await erro(() => salvar(0, {}, 'perfil', IDS.perfil, actor), '42501')
    assert.equal(await count('app_permissoes_versoes'), 0); assert.equal(await count('app_permissoes_auditoria'), 0)
  })
  await caso('superadmin inativo rejeitado apesar de role; perfil inativo não retira override de SA ativo', async () => {
    await db.query('update public.usuarios_permitidos set ativo=false where id=$1', [IDS.admin2])
    await db.query('insert into public.app_usuarios_perfis(usuario_id,perfil_id) values($1,$2)', [IDS.admin, uuid(103)])
    await db.exec('set role service_role'); await erro(() => salvar(0, {}, 'perfil', IDS.perfil, IDS.admin2), '42501')
    assert.equal(Number(await salvar()), 1)
    guard.definirUsuario(IDS.admin); assert.equal((await guard.checkModuleAccess('dashboard')).origem, 'superadmin')
  })
  for (const [nome, fn] of [
    ['alvo inexistente', () => salvar(0, {}, 'perfil', uuid(999))],
    ['tipo inválido', () => salvar(0, {}, 'outro')],
    ['versão negativa', () => salvar(-1)],
    ['concessão desconhecida', () => salvar(0, { 'inexistente.visualizar': true })],
    ['valor não booleano', () => salvar(0, { 'dashboard.visualizar': 'true' })],
    ['JSON array', () => salvar(0, [])],
    ['JSON null', () => salvar(0, null)],
  ]) await caso(`${nome}: contrato22023 e rollback sem objetos funcionais`, async () => {
    await db.exec('set role service_role'); await erro(fn, '22023')
    assert.equal(await count('app_permissoes_versoes'), 0); assert.equal(await count('app_permissoes_auditoria'), 0)
  })
  await caso('capacidade inativa rejeitada; aplicação bloqueada por constraint mesmo owner', async () => {
    await db.exec("update public.app_permissoes set ativo=false where chave='dashboard.visualizar'")
    await erro(() => salvar(), '22023')
    await erro(() => db.exec("update public.app_permissoes_migracao set modo='aplicacao'"), '23514')
  })
  await caso('writer transacional audita diferenças true→false→ausente, versão única NULLS NOT DISTINCT', async () => {
    await db.exec('set role service_role')
    assert.equal(Number(await salvar()), 1)
    assert.equal(Number(await salvar(1, { 'dashboard.visualizar': false })), 2)
    assert.equal(Number(await salvar(2, {})), 3)
    assert.equal(await count('app_permissoes_versoes'), 1); assert.equal(await count('app_permissoes_funcionais_perfil'), 0)
    const audit = await rows('select antes,depois,adicionadas,removidas from public.app_permissoes_auditoria order by versao_resultante')
    assert.deepEqual(audit, [
      { antes: {}, depois: { 'dashboard.visualizar': true }, adicionadas: ['dashboard.visualizar'], removidas: [] },
      { antes: { 'dashboard.visualizar': true }, depois: { 'dashboard.visualizar': false }, adicionadas: [], removidas: ['dashboard.visualizar'] },
      { antes: { 'dashboard.visualizar': false }, depois: {}, adicionadas: [], removidas: [] },
    ])
  })
  await caso('submissões SEQUENCIAIS versão0: um vencedor, stale40001 preserva primeiro; não prova corrida', async () => {
    await db.exec('set role service_role'); await salvar(); await erro(() => salvar(0, {}), '40001')
    assert.equal(await count('app_permissoes_auditoria'), 1); assert.equal(await count('app_permissoes_versoes'), 1)
    assert.equal((await rows('select permitido from public.app_permissoes_funcionais_perfil'))[0].permitido, true)
  })
  await caso('falha audit rollback integral do insert inicial: zero concessão/versão/audit', async () => {
    await db.exec("create function permissoes_privado.falha_fixture() returns trigger language plpgsql as $$begin raise exception 'audit_fixture';end$$; create trigger falha_fixture before insert on public.app_permissoes_auditoria for each row execute function permissoes_privado.falha_fixture()")
    await db.exec('set role service_role'); await erro(() => salvar(), 'P0001')
    for (const table of TABELAS_NOVAS.slice(1, 5)) assert.equal(await count(table), 0)
  })
  await caso('falha audit rollback integral em substituição mantém concessão e versão anteriores', async () => {
    await salvar()
    await db.exec("create function permissoes_privado.falha_fixture() returns trigger language plpgsql as $$begin raise exception 'audit_fixture';end$$; create trigger falha_fixture before insert on public.app_permissoes_auditoria for each row execute function permissoes_privado.falha_fixture()")
    await db.exec('set role service_role'); await erro(() => salvar(1, {}), 'P0001')
    assert.equal(Number((await rows('select versao from public.app_permissoes_versoes'))[0].versao), 1)
    assert.equal(await count('app_permissoes_funcionais_perfil'), 1); assert.equal(await count('app_permissoes_auditoria'), 1)
  })
  await caso('dependência ausente rejeita sem escrita', async () => {
    await erro(() => salvar(0, { 'atendimento_presencial.clientes_criar': true }), '22023')
    assert.equal(await count('app_permissoes_versoes'), 0)
  })
  for (const key of ['atendimento_presencial.clientes_visualizar', 'atendimento_presencial_ficha.visualizar']) await caso(`OR de entradas aceita dependência ${key}`, async () => {
    await salvar(0, { 'atendimento_presencial.clientes_criar': true, [key]: true }); assert.equal(await count('app_permissoes_funcionais_perfil'), 2)
  })
  await caso('override funcional independente usa perfil ativo sem duplicar linhas; false explícito prevalece', async () => {
    await salvar(0, { 'atendimento_presencial_ficha.visualizar': true })
    await salvar(0, { 'atendimento_presencial.concluir': true }, 'usuario', IDS.usuario)
    assert.equal(await count('app_permissoes_funcionais_usuario'), 1)
    await erro(() => salvar(1, { 'atendimento_presencial.concluir': true, 'atendimento_presencial_ficha.visualizar': false }, 'usuario', IDS.usuario), '22023')
    assert.deepEqual((await snapshot()).excecoes, { 'atendimento_presencial.concluir': true })
  })
  await caso('perfil inativo não supre dependência de override; override completo continua independente', async () => {
    await salvar(0, { 'atendimento_presencial_ficha.visualizar': true })
    await db.query('update public.app_perfis_acesso set ativo=false where id=$1', [IDS.perfil])
    await erro(() => salvar(0, { 'atendimento_presencial.concluir': true }, 'usuario', IDS.usuario), '22023')
    await salvar(0, { 'atendimento_presencial.concluir': true, 'atendimento_presencial_ficha.visualizar': true }, 'usuario', IDS.usuario)
    assert.equal(await count('app_permissoes_funcionais_usuario'), 2)
  })
  await caso('Hub gestão implica consulta sem linha redundante/auditoria inventada', async () => {
    await salvar(0, { 'hub_vendas_gestao.fila_operar': true })
    assert.equal(await count('app_permissoes_funcionais_perfil'), 1)
    assert.deepEqual((await rows('select adicionadas from public.app_permissoes_auditoria'))[0].adicionadas, ['hub_vendas_gestao.fila_operar'])
  })
  await caso('contexto consistente, sem email/identidade; muda versão após revogação sem login', async () => {
    const before = await snapshot(); await salvar(); const middle = await snapshot(); await salvar(1, {}); const after = await snapshot()
    assert.notEqual(before.versao, middle.versao); assert.notEqual(middle.versao, after.versao)
    assert.deepEqual(after.usuario, { ativo: true, superadmin: false }); assert.equal(after.registradas.length, 92)
    assert.ok(!JSON.stringify(after).includes('@')); assert.ok(!JSON.stringify(after).includes(IDS.usuario)); assert.match(after.versao, /^[a-f0-9]{32}$/)
  })
  await caso('UTC↔America/Sao_Paulo: contexto/hash estáveis sem mutação; CAS numérico writer atravessa fuso', async () => {
    await db.exec("set local timezone='UTC'")
    const utc0 = await snapshot(); await salvar(); const utc1 = await snapshot()
    const timeUTC = (await rows('select criado_em::text valor from public.app_permissoes_auditoria'))[0].valor
    await db.exec("set local timezone='America/Sao_Paulo'")
    assert.deepEqual(await snapshot(), utc1)
    const timeBRT = (await rows('select criado_em::text valor from public.app_permissoes_auditoria'))[0].valor
    assert.notEqual(timeUTC, timeBRT, 'teste precisa exercitar representação timestamptz diferente')
    assert.equal(Number(await salvar(1, {})), 2)
    const brt2 = await snapshot(); assert.notEqual(brt2.versao, utc0.versao)
    await db.exec("set local timezone='UTC'"); assert.deepEqual(await snapshot(), brt2)
    report.timezone = { semMutacaoHashIgual: true, timestampAuditRepresentacaoDiferente: true, writerCASNumericoEntreFusos: true, origemHash: 'md5(contexto::text), sem timestamp; writer usa bigint' }
  })
  await caso('módulo soft-disable bloqueia usuário mas preserva SA; reativação retém grants/histórico', async () => {
    await salvar(); const fingerprint = await legadoFingerprint()
    await db.exec("update public.app_modulos set ativo=false where chave='dashboard'")
    guard.definirUsuario(IDS.usuario); assert.equal((await guard.checkModuleAccess('dashboard')).ok, false)
    guard.definirUsuario(IDS.admin); assert.equal((await guard.checkModuleAccess('dashboard')).origem, 'superadmin')
    assert.equal((await snapshot()).modulos.dashboard.ativo, false)
    await db.exec("update public.app_modulos set ativo=true where chave='dashboard'")
    guard.definirUsuario(IDS.usuario); assert.equal((await guard.checkModuleAccess('dashboard')).origem, 'perfil')
    assert.equal(await count('app_permissoes_auditoria'), 1); assert.equal(await count('app_permissoes_funcionais_perfil'), 1)
    // updated_at é atualizado pelo trigger legado, logo linhas não são byte-idênticas.
    assert.equal(await count('app_permissoes_perfil'), 88); assert.ok(fingerprint)
  })
  await caso('perfil soft-disable retira origem perfil; override legado/SA independentes; reativar retém histórico', async () => {
    await salvar(); await db.query('insert into public.app_permissoes_usuario(usuario_id,modulo_id,permitido) select $1,id,true from public.app_modulos where chave=\'dashboard\'', [IDS.usuario])
    await db.query('insert into public.app_usuarios_perfis(usuario_id,perfil_id) values($1,$2)', [IDS.admin, IDS.perfil])
    await db.query('update public.app_perfis_acesso set ativo=false where id=$1', [IDS.perfil])
    guard.definirUsuario(IDS.usuario); assert.equal((await guard.checkModuleAccess('chamados_finalizados')).ok, false); assert.equal((await guard.checkModuleAccess('dashboard')).origem, 'usuario')
    guard.definirUsuario(IDS.admin); assert.equal((await guard.checkModuleAccess('dashboard')).origem, 'superadmin')
    assert.equal((await snapshot()).perfil.ativo, false); assert.equal((await snapshot()).perfilConcessoes['dashboard.visualizar'], true)
    await db.query('update public.app_perfis_acesso set ativo=true where id=$1', [IDS.perfil])
    guard.definirUsuario(IDS.usuario); assert.equal((await guard.checkModuleAccess('chamados_finalizados')).origem, 'perfil')
    assert.equal(await count('app_permissoes_auditoria'), 1); assert.equal(await count('app_permissoes_perfil'), 88)
  })
  await caso('usuário soft-disable fecha Auth fixture, retém concessão/vínculo/audit e reativação restaura', async () => {
    await salvar(0, { 'dashboard.visualizar': true }, 'usuario', IDS.usuario)
    await db.query('update public.usuarios_permitidos set ativo=false where id=$1', [IDS.usuario])
    guard.definirUsuario(IDS.usuario); assert.deepEqual(await guard.checkModuleAccess('dashboard'), { ok: false, reason: 'unauthenticated' })
    assert.equal((await snapshot()).usuario.ativo, false); assert.equal(await count('app_permissoes_auditoria'), 1)
    await db.query('update public.usuarios_permitidos set ativo=true where id=$1', [IDS.usuario]); assert.equal((await guard.checkModuleAccess('dashboard')).origem, 'perfil')
    assert.equal(await count('app_permissoes_funcionais_usuario'), 1); assert.equal(await count('app_usuarios_perfis'), 5)
  })
  await caso('FK nova RESTRICT: DELETE módulo quebra contrato antigo, sem perda parcial por CASCADE', async () => {
    await erro(() => db.exec("delete from public.app_modulos where chave='dashboard'"), '23503')
    assert.equal(await count('app_modulos'), 26); assert.equal(await count('app_permissoes_perfil'), 88)
    report.restricaoDelete = { antes: 'SQL equivalente legado CASCADE permitido, rollback no ensaio', depois: 'RESTRICT23503 emPG17.5, sem perda; requer aplicação respeitar soft-disable D026; não é compatibilidade irrestrita com DELETE físico' }
  })
  await caso('RESTRICT após concessão removida: histórico mantém perfil/ator/versão; nenhum DROP de recuperação', async () => {
    await salvar(); await salvar(1, {})
    await db.query('delete from public.app_usuarios_perfis where perfil_id=$1', [IDS.perfil])
    await erro(() => db.query('delete from public.app_perfis_acesso where id=$1', [IDS.perfil]), '23503')
    await erro(() => db.query('delete from public.usuarios_permitidos where id=$1', [IDS.admin]), '23503')
    await erro(() => db.exec('delete from public.app_permissoes_versoes'), '23503')
    assert.equal(await count('app_permissoes_auditoria'), 2)
  })
  await caso('usuário alvo com versão vazia também retém histórico e rejeita DELETE físico', async () => {
    await salvar(0, {}, 'usuario', IDS.usuario)
    await erro(() => db.query('delete from public.usuarios_permitidos where id=$1', [IDS.usuario]), '23503')
    assert.equal(await count('app_permissoes_auditoria'), 1)
  })
  await caso('último superadmin: trigger local continua ativo após C; sem claim sobre lista protegida PROD', async () => {
    await db.query('update public.usuarios_permitidos set ativo=false where id=$1', [IDS.admin2])
    await erro(() => db.query('update public.usuarios_permitidos set ativo=false where id=$1', [IDS.admin]), 'P0001')
    await erro(() => db.query('delete from public.usuarios_permitidos where id=$1', [IDS.admin]), 'P0001')
    await db.query('update public.usuarios_permitidos set ativo=true where id=$1', [IDS.admin2])
    assert.equal((await rows("select count(*)::int n from public.usuarios_permitidos where role='superadmin' and ativo"))[0].n, 2)
  })
  await caso('SQL equivalente app antiga: trocar/remover perfil e upsert grant legado continuam funcionais', async () => {
    await db.query('insert into public.app_usuarios_perfis(usuario_id,perfil_id) values($1,$2) on conflict(usuario_id) do update set perfil_id=excluded.perfil_id', [IDS.usuario, uuid(101)])
    guard.definirUsuario(IDS.usuario); assert.equal((await guard.checkModuleAccess('dashboard')).ok, true)
    await db.query('delete from public.app_usuarios_perfis where usuario_id=$1', [IDS.usuario]); assert.equal((await guard.checkModuleAccess('dashboard')).ok, false)
    await db.query('insert into public.app_permissoes_usuario(usuario_id,modulo_id,permitido) select $1,id,true from public.app_modulos where chave=\'dashboard\' on conflict(usuario_id,modulo_id) do update set permitido=excluded.permitido', [IDS.usuario])
    assert.equal((await guard.checkModuleAccess('dashboard')).origem, 'usuario')
    assert.equal(await count('app_permissoes_auditoria'), 0)
  })
  await caso('112 entradas: modelo TS real e dependências SQL concordam em PG17.5', async () => {
    let entries = 0
    for (const permission of futuro.catalogo) for (const entry of permission.entradas) {
      const proposta = futuro.proporAlteracao({}, [{ chave: permission.chave, entrada: entry }], true)
      const result = await rows("select permissoes_privado.dependencias_satisfeitas($1,$2::jsonb,null,null,'{}'::text[]) ok", [permission.chave, JSON.stringify(proposta.proxima)])
      assert.equal(result[0].ok, true, entry.id); entries++
    }
    assert.equal(entries, 112); report.dependenciasEntradasComparadas = entries
  })
  await caso('snapshot + resolvedor futuro REAL: perfil inativo não concede; override individual mantém gate de módulo; SA independente', async () => {
    assert.equal((await decidir()).permitido, false)
    await salvar(); assert.equal((await decidir()).permitido, true)
    await db.query('update public.app_perfis_acesso set ativo=false where id=$1', [IDS.perfil]); assert.equal((await decidir()).permitido, false)
    await salvar(0, { 'dashboard.visualizar': true }, 'usuario', IDS.usuario)
    assert.equal((await decidir()).permitido, false, 'override funcional não dispensa acesso legado ao módulo')
    await db.query('insert into public.app_permissoes_usuario(usuario_id,modulo_id,permitido) select $1,id,true from public.app_modulos where chave=\'dashboard\'', [IDS.usuario])
    assert.equal((await decidir()).permitido, true, 'override com módulo independente não depende do perfil inativo')
    await db.query('update public.app_perfis_acesso set ativo=true where id=$1', [IDS.perfil]); assert.equal((await decidir()).permitido, true)
    await salvar(1, { 'dashboard.visualizar': false }, 'usuario', IDS.usuario); assert.equal((await decidir()).motivo, 'negacao_individual')
    await db.query('insert into public.app_usuarios_perfis(usuario_id,perfil_id) values($1,$2)', [IDS.admin, uuid(103)])
    await salvar(0, { 'dashboard.visualizar': false }, 'usuario', IDS.admin); assert.equal((await decidir(IDS.admin)).permitido, true)
    assert.equal(await count('app_permissoes_auditoria'), 4)
  })
  await caso('resolvedor futuro REAL: módulo inativo/usuário inativo não concedem; SA ativo independe módulo', async () => {
    await salvar(); assert.equal((await decidir()).permitido, true)
    await db.exec("update public.app_modulos set ativo=false where chave='dashboard'"); assert.equal((await decidir()).permitido, false)
    assert.equal((await decidir(IDS.admin)).permitido, true)
    await db.exec("update public.app_modulos set ativo=true where chave='dashboard'"); assert.equal((await decidir()).permitido, true)
    await db.query('update public.usuarios_permitidos set ativo=false where id=$1', [IDS.usuario]); assert.equal((await decidir()).motivo, 'usuario_inativo_ou_ausente')
    await db.query('update public.usuarios_permitidos set ativo=true where id=$1', [IDS.usuario]); assert.equal((await decidir()).permitido, true)
  })
  await caso('modo legado REAL recebe decisão guard antigo sem usar concessão nova; gates continuam no núcleo', async () => {
    const c = futuro.normalizarSnapshot(await snapshot())
    const legado = { permitido: true, motivo: 'permitido', status: 200 }
    assert.deepEqual(futuro.resolverMigracao(c, pedido, legado), { modo: 'legado', efetiva: legado, proposta: null, divergencia: false })
    await salvar(); const withGrant = futuro.normalizarSnapshot(await snapshot())
    assert.equal(futuro.resolverPermissao(withGrant, { ...pedido, gates: { ...gates, estado: { aplica: true, permitido: false } } }).motivo, 'gate_estado')
    assert.equal(futuro.resolverPermissao(withGrant, { ...pedido, gates: {} }).status, 503)
    assert.equal(futuro.resolverPermissao({ ...withGrant, leitura: 'erro' }, pedido).status, 503)
    assert.throws(() => futuro.normalizarSnapshot(null), /snapshot_invalido/)
  })
  await caso('catálogo SQL vs TS canônico: mesmas chaves/entradas/deps/textos incluindo CAP047 corrigido', async () => {
    const catalogPath = resolve(fonte, 'src/lib/auth/permissoes/catalogo-dados.ts')
    const source = read(catalogPath)
    const mod = { exports: {} }
    new Function('module', 'exports', ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(mod, mod.exports)
    const catalog = mod.exports.DADOS_PERMISSOES
    const sqlCatalog = await rows('select chave,nome,descricao,categoria,sensibilidade,ordem,entradas from public.app_permissoes order by chave')
    const differences = []
    assert.equal(catalog.length, sqlCatalog.length)
    for (const p of catalog) {
      const sql = sqlCatalog.find(s => s.chave === p.chave); assert.ok(sql)
      for (const field of ['nome', 'descricao', 'categoria', 'sensibilidade', 'ordem']) assert.deepEqual(sql[field], p[field], `${p.chave}.${field}`)
      assert.equal(sql.entradas.length, p.entradas.length)
      for (const entry of p.entradas) {
        const old = sql.entradas.find(e => e.id === entry.id); assert.ok(old)
        for (const field of ['id', 'modulo', 'rota', 'dependencias']) assert.deepEqual(old[field], entry[field], `${entry.id}.${field}`)
        if (old.regrasPreservadas !== entry.regrasPreservadas) differences.push({ chave: p.chave, entrada: entry.id, campo: 'regrasPreservadas', sql: old.regrasPreservadas, ts: entry.regrasPreservadas })
      }
    }
    assert.deepEqual(differences, [])
    report.catalogo = { pathTS: 'src/lib/auth/permissoes/catalogo-dados.ts', sha256TS: hash(source), divergenciasMetadata: differences, estruturaDepsIguais: true, pendenciasControles: 'campos somente TS; não persistidos por estas três migrations; nenhum grant implícito' }
  })

  const metadataSql = arquivos[3].sql
  const keyD013 = 'pedidos_personalizados.status_alterar'
  const textoAtual = (await rows('select entradas->0->>\'regrasPreservadas\' texto from public.app_permissoes where chave=$1', [keyD013]))[0].texto
  const originalSql = arquivos[1].sql.split(/\r?\n/).find(l => l.startsWith("('pedidos_personalizados.status_alterar',"))
  const textoAntigo = originalSql.match(/"regrasPreservadas":"([^"]+)"/)[1]
  const tabelaNovaSnapshot = async () => {
    const state = {}
    for (const t of TABELAS_NOVAS) state[t] = await rows('select to_jsonb(t) linha from public.'+t+' t order by to_jsonb(t)::text')
    return state
  }
  await caso('metadata D013: texto antigo muda apenas campo permitido; ativo/versão e demais tabelas idênticos', async () => {
    await db.query("update public.app_permissoes set entradas=jsonb_set(entradas,'{0,regrasPreservadas}',to_jsonb($1::text)),ativo=false,versao_catalogo=7 where chave=$2", [textoAntigo,keyD013])
    const beforeMeta = await tabelaNovaSnapshot()
    await db.exec(metadataSql)
    const afterMeta = await tabelaNovaSnapshot()
    const expectedMeta = structuredClone(beforeMeta)
    expectedMeta.app_permissoes.find(r=>r.linha.chave===keyD013).linha.entradas[0].regrasPreservadas=textoAtual
    assert.deepEqual(afterMeta, expectedMeta)
  })
  await caso('metadata D013: texto atual aceita reaplicação sem alterar linha ou demais tabelas', async () => {
    const beforeMeta = await tabelaNovaSnapshot()
    const xmin = (await rows('select xmin::text tx from public.app_permissoes where chave=$1',[keyD013]))[0].tx
    await db.exec(metadataSql); await db.exec(metadataSql)
    assert.deepEqual(await tabelaNovaSnapshot(),beforeMeta)
    assert.equal((await rows('select xmin::text tx from public.app_permissoes where chave=$1',[keyD013]))[0].tx,xmin)
  })
  for (const [field,value] of [
    ['id','CAP-999'],['modulo','dashboard'],['rota','/outra'],['dependencias',[]],['extra',true],['regrasPreservadas','texto inesperado'],['regrasPreservadas',null],
  ]) await caso('metadata D013: rejeita estrutura/texto inesperado '+field+' '+JSON.stringify(value), async () => {
    await db.query('update public.app_permissoes set entradas=jsonb_set(entradas,$1::text[], $2::jsonb,true) where chave=$3',[['0',field],JSON.stringify(value),keyD013])
    const beforeMeta = await tabelaNovaSnapshot()
    await erro(()=>db.exec(metadataSql),'22023')
    assert.deepEqual(await tabelaNovaSnapshot(),beforeMeta)
  })
  await caso('metadata D013: rejeita segunda entrada sem alterar catálogo', async () => {
    await db.query('update public.app_permissoes set entradas=entradas || entradas where chave=$1',[keyD013])
    const beforeMeta = await tabelaNovaSnapshot()
    await erro(()=>db.exec(metadataSql),'22023')
    assert.deepEqual(await tabelaNovaSnapshot(),beforeMeta)
  })
  await caso('metadata D013: chave ausente falha fechada e não modifica outras capacidades', async () => {
    await db.query('delete from public.app_permissoes where chave=$1',[keyD013])
    const beforeMeta = await tabelaNovaSnapshot()
    await erro(()=>db.exec(metadataSql),'22023')
    assert.deepEqual(await tabelaNovaSnapshot(),beforeMeta)
  })

  await caso('leave-additive: reverter só app mantém guard antigo idêntico, zero grants, 26 legado, dados intactos', async () => {
    const loadedOldAgain = carregarGuardLegado(ts, sourceGuard, db)
    const recovered = await matrizGuard(loadedOldAgain)
    assert.deepEqual(recovered, before); assert.equal(await legadoFingerprint(), legacyBefore)
    for (const table of TABELAS_NOVAS.slice(1, 5)) assert.equal(await count(table), 0)
    assert.equal((await rows("select count(*)::int n from public.app_permissoes_migracao where modo='legado'"))[0].n, 26)
    assert.equal(await count('app_permissoes'), 92)
    report.guardReal.leaveAdditive = hash(JSON.stringify(recovered)); report.guardReal.consultasSQL = guard.contagem() + loadedOldAgain.contagem()
  })
  report.legadoFingerprint = { antes: legacyBefore, final: await legadoFingerprint() }
  report.estruturaLegadaFingerprint = { antes: structureBefore, final: await estruturaLegadaFingerprint(), escopo: 'colunas, constraints, ACL/RLS, policies, triggers/corpos de fixture, defaultACL; não é cópia de funções Auth reais' }
} catch (error) {
  report.falhaSetup = { codigo: error.code ?? error.name, mensagem: error.message, etapa: error.etapaFixture }
  console.error('SETUP:', report.falhaSetup)
} finally {
  await db.close()
  report.resumo = { pass: report.casos.filter(c => c.resultado === 'PASS').length, fail: report.casos.filter(c => c.resultado === 'FAIL').length + (report.falhaSetup ? 1 : 0), skip: 0 }
  report.finalUTC = new Date().toISOString()
  writeFileSync(resolve(args.saida), JSON.stringify(report, null, 2) + '\n')
  console.log(JSON.stringify(report.resumo))
  process.exitCode = report.resumo.fail ? 1 : 0
}
