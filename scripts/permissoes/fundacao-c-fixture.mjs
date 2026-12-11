import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'

export const TABELAS_LEGADAS = ['app_modulos', 'app_perfis_acesso', 'app_permissoes_perfil', 'app_permissoes_usuario', 'app_usuarios_perfis', 'usuarios_permitidos']
export const TABELAS_NOVAS = ['app_permissoes', 'app_permissoes_funcionais_perfil', 'app_permissoes_funcionais_usuario', 'app_permissoes_versoes', 'app_permissoes_auditoria', 'app_permissoes_migracao']
export const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
export const IDS = { admin: uuid(1), admin2: uuid(2), inativo: uuid(3), semPerfil: uuid(4), usuario: uuid(10), perfil: uuid(100) }
const ident = value => { assert.match(value, /^[a-z_]+$/); return `"${value}"` }
const tipos = new Set(['uuid', 'text', 'boolean', 'integer', 'timestamp with time zone'])
const defaults = new Set(['gen_random_uuid()', 'false', 'true', 'now()', "'user'::text"])

/** Somente metadados confirmados + identidades sintéticas. Nenhum dado remoto. */
export async function criarFixture(db, metadata) {
  const { prerequisitos: p, preflight } = metadata
  assert.equal(preflight.server_version_num, '170006')
  assert.equal(preflight.modulos.length, 26)
  assert.equal(preflight.perfis.length, 5)
  assert.deepEqual(p.roles.find(r => r.role === 'postgres'), { role: 'postgres', bypassrls: true, superuser: false })
  // PGlite impede ALTER ROLE postgres (0A000). Nome mapeado explicitamente:
  // fixture_owner representa o postgres NOSUPERUSER/BYPASSRLS de PROD.
  const bootstrap = `create role fixture_owner nosuperuser bypassrls;
    create role anon nosuperuser nobypassrls;
    create role authenticated nosuperuser nobypassrls;
    create role service_role nosuperuser bypassrls;
    grant postgres to fixture_owner with inherit true, set false;
    grant create,usage on schema public to fixture_owner with grant option;
    set role fixture_owner;
    grant usage on schema public to anon,authenticated,service_role;
    alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
    alter default privileges in schema public grant execute on functions to anon,authenticated,service_role;
    alter default privileges in schema public grant all on sequences to anon,authenticated,service_role;`
  // Statements de roles/ACL separados também evitam o cache de catálogo do WASM
  // reutilizar uma tupla alterada pelo bootstrap na mesma instrução múltipla.
  for (const sql of bootstrap.split(';').filter(s => s.trim())) await db.exec(sql)
  for (const table of TABELAS_LEGADAS) {
    const cols = p.colunas.filter(c => c.tabela === table)
    assert.ok(cols.length > 0)
    const sql = cols.map(c => {
      assert.ok(tipos.has(c.tipo), c.tipo)
      assert.ok(c.default === null || defaults.has(c.default), c.default)
      return `${ident(c.coluna)} ${c.tipo}${c.nullable === 'NO' ? ' not null' : ''}${c.default === null ? '' : ' default ' + c.default}`
    }).join(',')
    await db.exec(`create table public.${ident(table)} (${sql})`)
  }
  // PK/UNIQUE primeiro, para referências não dependerem da ordem da consulta.
  for (const c of [...p.constraints.filter(c => c.tipo !== 'f'), ...p.constraints.filter(c => c.tipo === 'f')]) {
    assert.ok(TABELAS_LEGADAS.includes(c.tabela))
    assert.ok(!/[;$]/.test(c.definicao))
    await db.exec(`alter table public.${ident(c.tabela)} add constraint ${ident(c.nome)} ${c.definicao}`)
  }
  for (const t of p.acl_rls) {
    assert.ok(TABELAS_LEGADAS.includes(t.tabela)); assert.equal(t.owner, 'postgres'); assert.equal(t.rls, true); assert.equal(t.force, false)
    await db.exec(`alter table public.${ident(t.tabela)} enable row level security;
      revoke all on public.${ident(t.tabela)} from public,anon,authenticated,service_role;
      grant all on public.${ident(t.tabela)} to service_role;`)
    if (t.tabela === 'usuarios_permitidos') await db.exec('grant all on public.usuarios_permitidos to anon,authenticated')
  }
  // Corpos locais de contexto/RLS/último SA são fixtures explícitas. Não são
  // cópia do JWT nem da lista protegida da função remota (não foi lida).
  await db.exec(`create function public.is_superadmin() returns boolean language sql security definer as $$
      select exists(select 1 from public.usuarios_permitidos where id=nullif(current_setting('fixture.usuario',true),'')::uuid and ativo and role='superadmin') $$;
    create function public.is_own_record(p_email text) returns boolean language sql as $$
      select p_email=current_setting('fixture.email',true) $$;
    create policy usuarios_permitidos_select on public.usuarios_permitidos for select to authenticated using (is_superadmin() or is_own_record(email));
    create policy usuarios_permitidos_insert on public.usuarios_permitidos for insert to authenticated with check (is_superadmin());
    create policy usuarios_permitidos_update on public.usuarios_permitidos for update to authenticated using (is_superadmin()) with check (is_superadmin());
    create policy usuarios_permitidos_delete on public.usuarios_permitidos for delete to authenticated using (is_superadmin());
    create function public.update_updated_at_column() returns trigger language plpgsql as $$begin new.updated_at=now(); return new; end$$;
    create function public.validar_superadmin_ativo() returns trigger language plpgsql as $$begin
      if old.ativo and old.role='superadmin' and (tg_op='DELETE' or not new.ativo or new.role<>'superadmin')
        and not exists(select 1 from public.usuarios_permitidos where id<>old.id and ativo and role='superadmin')
      then raise exception using errcode='P0001',message='ultimo_superadmin_fixture'; end if;
      if tg_op='DELETE' then return old; end if; return new; end$$;`)
  for (const t of p.triggers) {
    assert.ok(TABELAS_LEGADAS.includes(t.tabela)); assert.equal(t.security_definer, false)
    assert.ok(!/[;$]/.test(t.definicao))
    await db.exec(t.definicao)
  }
  for (const [i, m] of preflight.modulos.entries()) {
    await db.query('insert into public.app_modulos(id,chave,nome,ativo,publico,somente_superadmin,ordem) values($1,$2,$2,$3,$4,$5,$6)', [uuid(200 + i), m.chave, m.ativo, m.publico, m.somente_superadmin, i])
  }
  for (const [i, perfil] of preflight.perfis.entries()) {
    await db.query('insert into public.app_perfis_acesso(id,chave,nome,ativo) values($1,$2,$2,$3)', [uuid(100 + i), perfil.chave, perfil.ativo])
    await db.query('insert into public.usuarios_permitidos(id,email) values($1,$2)', [uuid(10 + i), `fixture-${i}@example.invalid`])
    await db.query('insert into public.app_usuarios_perfis(usuario_id,perfil_id) values($1,$2)', [uuid(10 + i), uuid(100 + i)])
  }
  for (const [id, role, active] of [[IDS.admin, 'superadmin', true], [IDS.admin2, 'superadmin', true], [IDS.inativo, 'user', false], [IDS.semPerfil, 'user', true]]) {
    await db.query('insert into public.usuarios_permitidos(id,email,role,ativo) values($1,$2,$3,$4)', [id, `fixture-${id.slice(-3)}@example.invalid`, role, active])
  }
  // Mantém apenas o VOLUME agregado observado (88), não a distribuição real.
  for (const [pi, perfil] of preflight.perfis.entries()) if (perfil.ativo) {
    for (const [mi] of [...preflight.modulos.entries()].filter(([, m]) => !m.somente_superadmin).slice(0, 22)) {
      await db.query('insert into public.app_permissoes_perfil(perfil_id,modulo_id) values($1,$2)', [uuid(100 + pi), uuid(200 + mi)])
    }
  }
  return { identidades: 'somente sintéticas example.invalid', concessoes: '88 sintéticas; mapa real não consultado', owner: 'postgres PROD NOSUPERUSER/BYPASSRLS representado por fixture_owner; PGlite impede ALTER ROLE postgres/GRANT CREATE template1; herança local do owner de DB, SET FALSE, para CREATE SCHEMA; bootstrap não executa migrations', triggers: 'nomes/eventos reais; corpos de contexto/último SA sintéticos, sem lista protegida' }
}

/** Executa o guard TS REAL com SQL local. Auth, NextResponse e transporte são fixtures. */
export function carregarGuardLegado(ts, source, db) {
  let identidade = IDS.usuario
  let consultas = 0
  const query = async (table, filters) => {
    consultas++
    const allowed = {
      app_modulos: ['chave'], app_permissoes_usuario: ['usuario_id', 'modulo_id'],
      app_usuarios_perfis: ['usuario_id'], app_permissoes_perfil: ['perfil_id', 'modulo_id'],
    }
    assert.ok(allowed[table], table)
    assert.ok(filters.every(([c]) => allowed[table].includes(c)))
    const values = filters.map(([, v]) => v)
    const where = filters.map(([c], i) => `t.${ident(c)}=$${i + 1}`).join(' and ')
    const sql = table === 'app_usuarios_perfis'
      ? `select t.perfil_id,jsonb_build_object('id',p.id,'chave',p.chave,'nome',p.nome,'ativo',p.ativo) app_perfis_acesso from public.app_usuarios_perfis t join public.app_perfis_acesso p on p.id=t.perfil_id where ${where}`
      : `select t.* from public.${ident(table)} t where ${where}`
    const result = await db.query(sql, values)
    assert.ok(result.rows.length <= 1)
    return { data: result.rows[0] ?? null, error: null }
  }
  const client = { from(table) {
    const filters = []
    const chain = { select() { return chain }, eq(c, v) { filters.push([c, v]); return chain }, single() { return query(table, filters) }, maybeSingle() { return query(table, filters) } }
    return chain
  } }
  const mocks = {
    '@/lib/supabase/service': { createServiceClient: () => client },
    '@/lib/auth/api-auth': { requireAuthenticatedUser: async () => {
      const u = (await db.query('select id,email,role,ativo from public.usuarios_permitidos where id=$1', [identidade])).rows[0]
      return u?.ativo ? { ok: true, allowedUser: u, email: u.email, user: { id: 'auth-fixture' } } : { ok: false }
    } },
    'next/server': { NextResponse: { json: (body, options) => ({ body, status: options.status }) } },
    '@/lib/auth/access-window': { checkAccessWindowForUser: () => { throw new Error('janela_fora_do_ensaio') } },
  }
  const loadedModule = { exports: {} }
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText
  new Function('require', 'module', 'exports', js)(name => { assert.ok(mocks[name], `import não isolado: ${name}`); return mocks[name] }, loadedModule, loadedModule.exports)
  return { ...loadedModule.exports, definirUsuario(id) { identidade = id }, contagem: () => consultas }
}

/** Núcleo futuro REAL executado somente por esta fixture, fora do app antigo. */
export function carregarNucleoFuturo(ts, rootBase, rootFonte) {
  const nomes = ['permissoes-app', 'modulos-app', 'custo-interno', 'permissoes/catalogo-dados', 'permissoes/resolvedor', 'permissoes/contexto', 'permissoes/servidor', 'permissoes/editor-modelo']
  const files = new Map(nomes.map(n => [resolve(rootFonte, `src/lib/auth/${n}.ts`), n]))
  const cache = new Map()
  const sources = []
  function load(path) {
    if (cache.has(path)) return cache.get(path)
    const name = files.get(path); assert.ok(name, `import fora da allowlist: ${path}`)
    const actual = ['modulos-app', 'custo-interno'].includes(name) ? resolve(rootBase, `src/lib/auth/${name}.ts`) : path
    const source = readFileSync(actual, 'utf8')
    sources.push({ path: `src/lib/auth/${name}.ts`, origem: actual.startsWith(rootBase) ? 'baseApp' : 'fonteFutura', source })
    const mod = { exports: {} }; cache.set(path, mod.exports)
    const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
    new Function('require', 'module', 'exports', js)(specifier => {
      if (specifier === '../api-auth' || specifier === '@/lib/supabase/service') return new Proxy({}, { get: () => () => { throw Error('Auth/transporte futuro fora do ensaio') } })
      assert.ok(specifier.startsWith('.'), specifier)
      return load(resolve(dirname(path), specifier + '.ts'))
    }, mod, mod.exports)
    return mod.exports
  }
  return {
    catalogo: load(resolve(rootFonte, 'src/lib/auth/permissoes-app.ts')).CATALOGO_PERMISSOES,
    ...load(resolve(rootFonte, 'src/lib/auth/permissoes/resolvedor.ts')),
    normalizarSnapshot: load(resolve(rootFonte, 'src/lib/auth/permissoes/servidor.ts')).normalizarSnapshot,
    proporAlteracao: load(resolve(rootFonte, 'src/lib/auth/permissoes/editor-modelo.ts')).proporAlteracao,
    sources,
  }
}
