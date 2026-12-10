import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

type Banco = { exec: (sql: string) => Promise<unknown>; query: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }>; close: () => Promise<void> }
const runtime = process.env.PRANCHETA_PGLITE_RUNTIME
const migration = readFileSync('supabase/migrations/20261210041516_matic_usuario_desativado_restricao_aditiva.sql', 'utf8')
const canonicas = [
  'supabase/migrations/20261023125155_recebimento_upload_xml_seguro.sql',
  'supabase/migrations/20261023152859_recebimento_email_anexos.sql',
  'supabase/migrations/20261103125021_recebimento_conferir_todos.sql',
]
const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const operator = 'operator@fixture.invalid', missing = 'missing@fixture.invalid'
const nf = uid(10), rec = uid(20), item = uid(21)
const tables = ['matic_sku', 'nfe', 'nfe_itens', 'nfe_assistencias', 'recebimentos', 'recebimento_nfes', 'recebimento_itens', 'recebimento_item_volumes', 'recebimento_os', 'recebimento_problemas_pendentes', 'recebimento_pausas', 'nfe_email_anexos'] as const
const rpcNames = ['conferir_recebimento_item', 'importar_xml_recebimento', 'importar_anexo_email_recebimento', 'is_matic_user']
let db: Banco
let beforePolicies: Record<string, unknown>[], beforeAcl: Record<string, unknown>[], beforeRpcs: Record<string, unknown>[]

// Apenas JSON de claims sintéticas em PostgreSQL descartável: não gera JWT,
// não cria Auth, não usa identidades/whitelist operacional ou transportes reais.
async function asRole<T>(role: 'authenticated' | 'anon' | 'service_role', email: string | null | undefined, work: () => Promise<T>, sub = true) {
  await db.exec(`reset role;set search_path=public;set role ${role}`)
  await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ ...(sub ? { sub: uid(99) } : {}), ...(email === undefined ? {} : { email }) })])
  try { return await work() } finally { await db.exec('reset role;set search_path=public') }
}
async function service(email: string | null) {
  return asRole('service_role', undefined, async () => (await db.query<{ permitido: boolean }>('select public.verificar_usuario_matic_nao_desativado($1) permitido', [email])).rows[0].permitido)
}
const policies = () => db.query(`select c.relname,p.polname,p.polpermissive,p.polcmd,p.polroles::text,pg_get_expr(p.polqual,p.polrelid) qual,pg_get_expr(p.polwithcheck,p.polrelid) with_check
  from pg_policy p join pg_class c on c.oid=p.polrelid join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and p.polname<>'matic_usuario_nao_desativado' order by c.relname,p.polname`)
const acl = () => db.query(`select relname,relrowsecurity,relforcerowsecurity,relacl::text from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and relkind='r' order by relname`)
const rpcs = () => db.query(`select p.proname,p.prosecdef,p.proconfig,p.proacl::text,pg_get_functiondef(p.oid) definition from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname=any($1) order by p.proname`, [rpcNames])
const counts = async () => Object.fromEntries(await Promise.all(tables.map(async t => [t, (await db.query<{ total: number }>(`select count(*)::int total from public.${t}`)).rows[0].total])))
const effects = async () => Object.fromEntries(await Promise.all(tables.map(async t => [t, (await db.query(`select fixture_valor from public.${t} order by fixture_valor`)).rows])))

const insert = (t: typeof tables[number]) => {
  const required: Partial<Record<typeof tables[number], string>> = {
    matic_sku: "(codigo_produto) values('SKU-INSERT')",
    nfe: "(numero_nf,data_emissao) values('999','2026-12-10')",
    nfe_itens: `(nfe_id,n_item,codigo_produto) values('${nf}',2,'SKU-INSERT')`,
    nfe_assistencias: `(nfe_id,os_oc_numero) values('${nf}','OS-INSERT')`,
    recebimento_itens: `(recebimento_id) values('${rec}')`,
    recebimento_item_volumes: `(recebimento_item_id,volume_numero) values('${item}',3)`,
    nfe_email_anexos: `(origem_sha256,nfe_id) values('${'9'.repeat(64)}','${nf}')`,
  }
  return `insert into public.${t} ${required[t] ?? 'default values'} returning fixture_valor`
}

// Número/chave inteiramente fictícios, sem documento ou importação remota.
const nota = { numero_nf: '123', chave_acesso: '35261000000000000000550010000001231000000010', data_emissao: '2026-12-10', peso_total: 2, volumes_total: 2, obs: '', is_os: false,
  itens: [{ n_item: 1, codigo_produto: 'SKU-RPC', descricao: 'Fixture', quantidade: 2 }], assistencias: [] }
const importXml = () => db.query('select public.importar_xml_recebimento($1::jsonb,$2) resultado', [JSON.stringify(nota), 'a'.repeat(64)])
const importEmail = () => db.query('select public.importar_anexo_email_recebimento($1,$2::jsonb,$3) resultado', ['b'.repeat(64), JSON.stringify(nota), 'a'.repeat(64)])
const conferir = () => db.query('select public.conferir_recebimento_item($1,$2) resultado', [rec, item])

describe.skipIf(!runtime || !existsSync(runtime))('AUT-002: camada aditiva de inatividade, PostgreSQL isolado', () => {
  beforeAll(async () => {
    const { PGlite } = await import(/* @vite-ignore */ pathToFileURL(runtime!).href)
    db = new PGlite() as Banco
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
      create schema auth;grant usage on schema public,auth to anon,authenticated,service_role;
      create function auth.jwt() returns jsonb language sql stable as $$select nullif(current_setting('request.jwt.claims',true),'')::jsonb$$;
      create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
      create table public.usuarios_permitidos(id uuid primary key default gen_random_uuid(),email text unique not null,ativo boolean not null default true,role text not null default 'user');
      alter table public.usuarios_permitidos enable row level security;
      -- Mesmas dependências de leitura atuais; PROD não fixa search_path aqui.
      create function public.is_superadmin() returns boolean language plpgsql security definer as $$begin return exists(select 1 from usuarios_permitidos where lower(email)=lower(auth.jwt()->>'email') and ativo and role='superadmin');end$$;
      create function public.is_own_record(record_email text) returns boolean language sql security definer as $$select lower(auth.jwt()->>'email')=lower(record_email)$$;
      create policy usuarios_permitidos_select on public.usuarios_permitidos for select to authenticated using(public.is_superadmin() or public.is_own_record(email));
      create policy usuarios_permitidos_insert on public.usuarios_permitidos for insert to authenticated with check(public.is_superadmin());
      create policy usuarios_permitidos_update on public.usuarios_permitidos for update to authenticated using(public.is_superadmin()) with check(public.is_superadmin());
      create policy usuarios_permitidos_delete on public.usuarios_permitidos for delete to authenticated using(public.is_superadmin());
      create function public.is_matic_user() returns boolean language plpgsql stable security definer as $$begin return (select auth.jwt()->>'email' in ('${operator}','${missing}'));end$$;
      revoke all on function public.is_matic_user() from public;grant execute on function public.is_matic_user() to anon,authenticated,service_role;
      create table public.matic_sku(codigo_produto text primary key,volumes_por_item integer not null default 1,ref_meia text,ref_inteira text,fixture_valor integer not null default 0);
      create table public.nfe(id uuid primary key default gen_random_uuid(),numero_nf text not null unique,data_emissao date not null,peso_total numeric,volumes_total integer,obs text,is_os boolean not null default false,fixture_valor integer not null default 0);
      create table public.nfe_itens(id uuid primary key default gen_random_uuid(),nfe_id uuid not null,n_item integer not null,codigo_produto text not null,descricao text not null default '',quantidade integer not null default 0,volumes_por_item integer not null default 1,volumes_previstos_total integer not null default 0,status text not null default 'pendente',fixture_valor integer not null default 0);
      create table public.nfe_assistencias(id uuid primary key default gen_random_uuid(),nfe_id uuid not null,os_oc_numero text not null,fixture_valor integer not null default 0);
      create table public.recebimentos(id uuid primary key default gen_random_uuid(),status text not null default 'aberto',fixture_valor integer not null default 0);
      create table public.recebimento_itens(id uuid primary key default gen_random_uuid(),recebimento_id uuid not null,volumes_por_item integer not null default 1,volumes_previstos_total integer not null default 0,volumes_recebidos_total integer not null default 0,fixture_valor integer not null default 0);
      create table public.recebimento_item_volumes(id uuid primary key default gen_random_uuid(),recebimento_item_id uuid not null,volume_numero integer not null,qtd_prevista integer not null default 0,qtd_recebida integer not null default 0,fixture_valor integer not null default 0);`)
    // Contêineres mínimos de RLS; fixture_valor existe apenas no ensaio. Não é
    // réplica de constraints/relacionamentos/cálculo de todo o domínio comercial.
    for (const t of ['recebimento_nfes', 'recebimento_os', 'recebimento_problemas_pendentes', 'recebimento_pausas']) {
      await db.exec(`create table public.${t}(id uuid primary key default gen_random_uuid(),fixture_valor integer not null default 0)`)
    }
    for (const t of tables.filter(t => t !== 'nfe_email_anexos')) {
      await db.exec(`alter table public.${t} enable row level security;
        grant select,insert,update,delete on public.${t} to authenticated,service_role;grant select on public.${t} to anon;
        create policy ${t}_select on public.${t} for select using(public.is_matic_user());
        create policy ${t}_insert on public.${t} for insert with check(public.is_matic_user());`)
      if (t !== 'recebimento_nfes' && t !== 'nfe_assistencias') {
        await db.exec(`create policy ${t}_update on public.${t} for update using(public.is_matic_user())${t === 'recebimento_os' || t === 'recebimento_pausas' ? ' with check(public.is_matic_user())' : ''}`)
      }
    }
    for (const f of canonicas) await db.exec(readFileSync(f, 'utf8'))
    await db.exec(`alter table public.nfe_email_anexos add column fixture_valor integer not null default 0;
      grant select,insert,update,delete on public.usuarios_permitidos to authenticated,service_role;
      grant select,insert,update,delete on public.nfe_email_anexos to service_role;
      grant execute on function public.conferir_recebimento_item(uuid,uuid,integer,integer),public.importar_xml_recebimento(jsonb,text),public.importar_anexo_email_recebimento(text,jsonb,text) to service_role;`)
    beforePolicies = (await policies()).rows;beforeAcl = (await acl()).rows;beforeRpcs = (await rpcs()).rows
    expect(beforePolicies.filter(p => p.relname !== 'usuarios_permitidos')).toHaveLength(33)
    // Prova diferencial da lacuna: mesmo cadastro explicitamente inativo era
    // visível pelo whitelist/RLS legado antes da migration, sem Auth real.
    await db.exec(`insert into public.usuarios_permitidos(email,ativo) values('${operator}',false);insert into public.recebimentos(id) values('${rec}')`)
    expect((await asRole('authenticated', operator, () => db.query('select id from public.recebimentos'))).rows).toHaveLength(1)
    await db.exec(migration)
    expect((await asRole('authenticated', operator, () => db.query('select id from public.recebimentos'))).rows).toHaveLength(0)
  }, 30_000)

  beforeEach(async () => {
    await db.exec(`reset role;set search_path=public;select set_config('request.jwt.claims','{}',false);
      truncate ${tables.map(t => `public.${t}`).join(',')},public.usuarios_permitidos cascade;
      insert into public.usuarios_permitidos(email,ativo) values('${operator}',true);
      insert into public.matic_sku(codigo_produto) values('SKU-SEED');
      insert into public.nfe(id,numero_nf,data_emissao) values('${nf}','11','2026-12-10');
      insert into public.nfe_itens(nfe_id,n_item,codigo_produto) values('${nf}',1,'SKU-SEED');
      insert into public.nfe_assistencias(nfe_id,os_oc_numero) values('${nf}','OS-SEED');
      insert into public.recebimentos(id) values('${rec}');
      insert into public.recebimento_itens(id,recebimento_id,volumes_por_item,volumes_previstos_total) values('${item}','${rec}',2,4);
      insert into public.recebimento_item_volumes(recebimento_item_id,volume_numero,qtd_prevista) values('${item}',1,2),('${item}',2,2);
      insert into public.nfe_email_anexos(origem_sha256,nfe_id) values('${'0'.repeat(64)}','${nf}');`)
    for (const t of ['recebimento_nfes', 'recebimento_os', 'recebimento_problemas_pendentes', 'recebimento_pausas']) await db.exec(`insert into public.${t} default values`)
  })
  afterAll(async () => { if (db) await db.close() })

  it('executa no engine 17 e preserva 33 permissivas, ACL/RLS e definições das 3 RPCs INVOKER', async () => {
    expect(Number((await db.query<{ versao: string }>("select current_setting('server_version_num') versao")).rows[0].versao)).toBeGreaterThanOrEqual(170000)
    expect(Number((await db.query<{ versao: string }>("select current_setting('server_version_num') versao")).rows[0].versao)).toBeLessThan(180000)
    expect((await policies()).rows).toEqual(beforePolicies);expect((await acl()).rows).toEqual(beforeAcl);expect((await rpcs()).rows).toEqual(beforeRpcs)
    const added = (await db.query(`select c.relname,p.polpermissive,p.polcmd,p.polqual is not null as using_ok,p.polwithcheck is not null as check_ok,p.polroles=array['authenticated'::regrole::oid] as role_ok from pg_policy p join pg_class c on c.oid=p.polrelid where p.polname='matic_usuario_nao_desativado'`)).rows
    expect(added).toHaveLength(12)
    for (const p of added) expect(p).toMatchObject({ polpermissive: false, polcmd: '*', using_ok: true, check_ok: true, role_ok: true })
    for (const p of beforeRpcs.filter(p => p.proname !== 'is_matic_user')) expect(p.prosecdef).toBe(false)
  })
  it('lookup arbitrário é serviço-only; Auth só recebe a função sem argumentos para si', async () => {
    const fs = (await db.query(`select n.nspname,p.proname,p.prosecdef,p.provolatile,p.proconfig,has_function_privilege('anon',p.oid,'execute') anon,
      has_function_privilege('authenticated',p.oid,'execute') authenticated,has_function_privilege('service_role',p.oid,'execute') service
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='recebimento_autorizacao_privado' or (n.nspname='public' and p.proname='verificar_usuario_matic_nao_desativado')`)).rows
    expect(fs).toHaveLength(3)
    expect(fs.find(f => f.proname === 'usuario_nao_desativado')).toMatchObject({ prosecdef: true, anon: false, authenticated: false, service: true })
    expect(fs.find(f => f.proname === 'usuario_matic_nao_desativado')).toMatchObject({ prosecdef: true, anon: false, authenticated: true, service: false })
    expect(fs.find(f => f.proname === 'verificar_usuario_matic_nao_desativado')).toMatchObject({ prosecdef: false, anon: false, authenticated: false, service: true })
    for (const f of fs) expect(f).toMatchObject({ provolatile: 's', proconfig: ['search_path=""'] })
    for (const role of ['anon', 'authenticated'] as const) {
      await asRole(role, operator, async () => {
        await expect(db.query('select public.verificar_usuario_matic_nao_desativado($1)', ['outro@fixture.invalid'])).rejects.toMatchObject({ code: '42501' })
        await expect(db.query('select recebimento_autorizacao_privado.usuario_nao_desativado($1)', ['outro@fixture.invalid'])).rejects.toMatchObject({ code: '42501' })
      })
    }
  })
  it.each(tables)('ativo preserva SELECT/INSERT e DELETE já negado: %s', async t => {
    const before = await counts()
    await asRole('authenticated', operator, async () => {
      expect((await db.query(`select * from public.${t}`)).rows.length).toBeGreaterThan(0)
      expect((await db.query(insert(t))).rows).toHaveLength(1)
      if (t === 'nfe_email_anexos') await expect(db.query(`update public.${t} set fixture_valor=1`)).rejects.toMatchObject({ code: '42501' })
      else expect((await db.query(`update public.${t} set fixture_valor=1 returning fixture_valor`)).rows.length).toBe(t === 'recebimento_nfes' || t === 'nfe_assistencias' ? 0 : before[t] + 1)
      if (t !== 'nfe_email_anexos') expect((await db.query(`delete from public.${t} returning fixture_valor`)).rows).toHaveLength(0)
      else await expect(db.query(`delete from public.${t}`)).rejects.toMatchObject({ code: '42501' })
    })
    expect((await counts())[t]).toBe(before[t] + 1)
  })
  it.each(tables)('inativo nega dados e escritas sem efeito: %s', async t => {
    await db.exec(`update public.usuarios_permitidos set ativo=false`)
    const before = await counts(), values = await effects()
    await asRole('authenticated', operator, async () => {
      expect((await db.query(`select * from public.${t}`)).rows).toHaveLength(0)
      await expect(db.query(insert(t))).rejects.toMatchObject({ code: '42501' })
      if (t !== 'nfe_email_anexos') expect((await db.query(`update public.${t} set fixture_valor=1 returning fixture_valor`)).rows).toHaveLength(0)
      else await expect(db.query(`update public.${t} set fixture_valor=1`)).rejects.toMatchObject({ code: '42501' })
    })
    expect(await counts()).toEqual(before);expect(await effects()).toEqual(values)
  })
  it.each([operator.toUpperCase(), operator, null, '', 'ausente@fixture.invalid'])('serviço mantém semântica estrita para %s', async email => {
    expect(await service(email)).toBe(true)
    await db.exec(`update public.usuarios_permitidos set ativo=false`)
    expect(await service(email)).toBe(email === null || email === '' || email === 'ausente@fixture.invalid')
  })
  it('casefold exato não trata percent/underscore como wildcard e nega qualquer inativo ambíguo', async () => {
    await db.exec(`insert into public.usuarios_permitidos(email,ativo) values('operator_AB@fixture.invalid',false)`)
    expect(await service('operator_%@fixture.invalid')).toBe(true)
    await db.exec(`insert into public.usuarios_permitidos(email,ativo) values('OPERATOR@fixture.invalid',false)`)
    expect(await service(operator)).toBe(false)
    expect((await asRole('authenticated', operator, () => db.query('select * from public.recebimentos'))).rows).toHaveLength(0)
  })
  it('ausência não cria matrícula nova e a whitelist continua sendo AND obrigatório', async () => {
    expect((await asRole('authenticated', missing, () => db.query('select id from public.recebimentos'))).rows).toHaveLength(1)
    await db.exec("insert into public.usuarios_permitidos(email,ativo,role) values('sa-fora-whitelist@fixture.invalid',true,'superadmin')")
    expect(await service('sa-fora-whitelist@fixture.invalid')).toBe(true)
    expect((await asRole('authenticated', 'sa-fora-whitelist@fixture.invalid', () => db.query('select id from public.recebimentos'))).rows).toHaveLength(0)
  })
  it.each([undefined, null, 'fora-whitelist@fixture.invalid'])('claim sem autorização legada continua negada: %s', async email => {
    expect((await asRole('authenticated', email, () => db.query('select * from public.recebimentos'))).rows).toHaveLength(0)
  })
  it('não cria exigência de UID nem usa role/perfil/módulo/override para reativar usuário', async () => {
    expect((await asRole('authenticated', operator, () => db.query('select id from public.recebimentos'), false)).rows).toHaveLength(1)
    await db.exec(`update public.usuarios_permitidos set role='superadmin';
      create table public.perfil_modulo_override_fixture(perfil_ativo boolean,modulo_ativo boolean,override_permitido boolean);
      insert into public.perfil_modulo_override_fixture values(false,false,true);`)
    expect((await asRole('authenticated', operator, () => db.query('select id from public.recebimentos'))).rows).toHaveLength(1)
    await db.exec('update public.usuarios_permitidos set ativo=false')
    expect((await asRole('authenticated', operator, () => db.query('select id from public.recebimentos'))).rows).toHaveLength(0)
    await db.exec('drop table public.perfil_modulo_override_fixture')
  })
  it('reativação passa a valer sem trocar JWT; serviço BYPASSRLS continua fora da restrição', async () => {
    await db.exec('update public.usuarios_permitidos set ativo=false')
    expect((await asRole('service_role', operator, () => db.query('select id from public.recebimentos'))).rows).toHaveLength(1)
    expect(await service(operator)).toBe(false)
    await db.exec('update public.usuarios_permitidos set ativo=true')
    expect((await asRole('authenticated', operator, () => db.query('select id from public.recebimentos'))).rows).toHaveLength(1)
  })
  it('core privado evita RLS/search_path legado e erros de lookup não viram TRUE', async () => {
    await asRole('service_role', undefined, async () => {
      await db.exec("set search_path=''")
      expect((await db.query<{ permitido: boolean }>('select public.verificar_usuario_matic_nao_desativado($1) permitido', [operator])).rows[0].permitido).toBe(true)
    })
    await db.exec('alter table public.usuarios_permitidos rename to usuarios_indisponiveis_fixture')
    try {
      await expect(service(operator)).rejects.toMatchObject({ code: '42P01' })
      await expect(asRole('authenticated', operator, () => db.query('select * from public.recebimentos'))).rejects.toMatchObject({ code: '42P01' })
    } finally { await db.exec('alter table public.usuarios_indisponiveis_fixture rename to usuarios_permitidos') }
  })
  it('3 RPCs canônicas preservam operações de ativo e perdem efeitos com inativo', async () => {
    await asRole('authenticated', operator, async () => {
      expect((await conferir()).rows[0].resultado).toMatchObject({ item_total_recebido: 4 })
      expect((await importXml()).rows[0].resultado).toMatchObject({ banco: 'cadastrada' })
      expect((await importEmail()).rows[0].resultado).toMatchObject({ banco: 'existente' })
    })
    const before = await counts(), beforeValues = await effects()
    await db.exec('update public.usuarios_permitidos set ativo=false')
    await asRole('authenticated', operator, async () => {
      await expect(conferir()).rejects.toMatchObject({ code: 'PT404' })
      await expect(importXml()).rejects.toMatchObject({ code: '42501' })
      await expect(importEmail()).rejects.toMatchObject({ code: '42501' })
    })
    expect(await counts()).toEqual(before);expect(await effects()).toEqual(beforeValues)
  })
})
