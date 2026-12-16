// PGlite in-memory only. Never creates a Supabase client or a network request.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PRANCHETA_PGLITE_RUNTIME;
if (!runtime) throw new Error('Provide the already installed PRANCHETA_PGLITE_RUNTIME');
const { PGlite } = await import(pathToFileURL(runtime).href);
const db = new PGlite();
const sql = readFileSync('environments/supabase-dev/supabase/migrations/20261209015106_dev_recebimento_categorias_decisoes.sql', 'utf8');
try {
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key); create schema sgi_privado; create table sgi_privado.sentinel(id int primary key); insert into sgi_privado.sentinel values (1);');
  // Recovery rehearsal: transactional rollback removes only our own uncommitted DDL.
  await db.exec('begin;'); await db.exec(sql); await db.exec('rollback;');
  assert.equal((await db.query("select to_regclass('public.recebimento_categorias_decisoes') as rel")).rows[0].rel, null);
  await db.exec(sql);
  const result = (await db.query("select relrowsecurity as rls from pg_class where oid='public.recebimento_categorias_decisoes'::regclass")).rows[0];
  assert.equal(result.rls, true);
  for (const role of ['anon', 'authenticated']) {
    for (const privilege of ['SELECT', 'INSERT', 'UPDATE', 'DELETE']) {
      assert.equal((await db.query(`select has_table_privilege('${role}','public.recebimento_categorias_decisoes','${privilege}') as permitted`)).rows[0].permitted, false);
    }
  }
  await db.exec("set role service_role; insert into public.recebimento_categorias_decisoes(descricao_normalizada,categoria) values ('FIXTURE','berco'); reset role;");
  await assert.rejects(() => db.exec("insert into public.recebimento_categorias_decisoes(descricao_normalizada,categoria) values ('INVALID','invalida')"));
  await assert.rejects(() => db.exec("insert into public.recebimento_categorias_decisoes(descricao_normalizada,categoria,updated_by) values ('FK','berco','00000000-0000-4000-8000-000000000001')"));
  assert.equal((await db.query('select count(*)::int as n from sgi_privado.sentinel')).rows[0].n, 1);
  console.log(JSON.stringify({ passed: true, checks: ['transactional recovery', 'RLS', 'anon/authenticated no privileges', 'service_role write', 'category check', 'auth FK', 'SGI sentinel preserved'], remoteWrites: false }));
} finally { await db.close(); }
