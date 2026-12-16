import assert from 'node:assert/strict'
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

type Banco = { exec: (sql: string) => Promise<unknown>; query: <T = Record<string, unknown>>(sql: string, args?: unknown[]) => Promise<{ rows: T[] }>; close: () => Promise<void> }
type Usuario = { id: string; email: string; role: string; ativo: boolean; updated_at: string }
type Auditoria = { metadata: Record<string, unknown> }
const runtime = process.env.PRANCHETA_PGLITE_RUNTIME
const canonical = readFileSync(new URL('../../../supabase/migrations/20261210013734_usuarios_role_status_legados_transacionais.sql', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const sqlNova = readFileSync(new URL('../../../supabase/migrations/20261210070104_usuarios_role_status_search_path_compativel.sql', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const ids = {
  "ator": "00000000-0000-4000-8000-000000000001",
  "outroAdmin": "00000000-0000-4000-8000-000000000002",
  "alvo": "00000000-0000-4000-8000-000000000003",
  "delegado": "00000000-0000-4000-8000-000000000004",
  "protegido": "00000000-0000-4000-8000-000000000005",
  "perfil": "00000000-0000-4000-8000-000000000010",
  "modulo": "00000000-0000-4000-8000-000000000020"
}
const signatures = ['public.alterar_role_usuario_legado(uuid,text,uuid,text,text,text)', 'public.alterar_status_usuario_legado(uuid,text,uuid,boolean,text,text)']
let db: Banco
const rows = async <T = Record<string, unknown>>(query: string, args: unknown[] = []) => (await db.query<T>(query,args)).rows
const triggerState = () => rows("select md5(prosrc) body_fixture,proconfig,prosecdef from pg_proc where proname='validar_superadmin_ativo'")
const rpcState = () => rows("select oid::regprocedure::text assinatura,prosrc,proconfig,proacl::text,proowner,prosecdef,proargnames,procost from pg_proc where proname in ('alterar_role_usuario_legado','alterar_status_usuario_legado') order by 1")
const snapshot = async () => ({ users: await rows<Usuario>('select id,email,role,ativo,updated_at from public.usuarios_permitidos order by id'), audit: await rows<Auditoria>('select * from public.auditoria_acessos order by id') })
const email = (id: string) => id===ids.ator?'ator@example.invalid':id===ids.outroAdmin?'outro@example.invalid':'delegado@example.invalid'
const role = (target=ids.outroAdmin,value='user',actor=ids.ator) => rows<{resultado: {ok: boolean}}>('select public.alterar_role_usuario_legado($1,$2,$3,$4,$5,$6) resultado',[actor,email(actor),target,value,'192.0.2.10','fixture-UA'])
const status = (target=ids.outroAdmin,value=false,actor=ids.ator) => rows('select public.alterar_status_usuario_legado($1,$2,$3,$4,$5,$6) resultado',[actor,email(actor),target,value,'192.0.2.10','fixture-UA'])
async function erro(fn: () => Promise<unknown>, code: string) {
  await db.exec('savepoint esperado')
  try { await assert.rejects(fn, (error: unknown) => { assert.equal((error as {code?: string}).code,code); return true }) }
  finally { await db.exec('rollback to savepoint esperado;release savepoint esperado') }
}
function caso(nome: string, seguro: boolean, fn: () => Promise<void>) {
  it(nome, async () => {
    const triggerAntes = await triggerState()
    if(seguro) await db.exec(sqlNova)
    await db.exec('set role service_role')
    await fn()
    assert.deepEqual(await triggerState(),triggerAntes)
  })
}
async function driftRejeitado(preparar: () => Promise<unknown>) {
  await preparar()
  const before = await rpcState(), trigger = await triggerState()
  await erro(() => db.exec(sqlNova),'22023')
  assert.deepEqual(await rpcState(),before)
  assert.deepEqual(await triggerState(),trigger)
}

// Shape PROD: INVOKER, proconfigNULL e FROM sem schema. Somente identidades
// sintéticas já usadas na regressão D025; nenhum corpo/email protegido real.
describe.skipIf(!runtime || !existsSync(runtime))('CON-001: migration aditiva path confiável, sem alterar trigger legado', () => {
  beforeAll(async () => {
    const { PGlite } = await import(/* @vite-ignore */ pathToFileURL(runtime!).href)
    db = new PGlite() as Banco
    assert.equal((await rows("select current_setting('server_version_num') numero"))[0].numero,'170005')
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
      create table public.usuarios_permitidos(id uuid primary key,email text not null unique,role text not null check(role in ('user','superadmin')),ativo boolean not null,updated_at timestamptz default now());
      create table public.auditoria_acessos(id uuid primary key default gen_random_uuid(),acao text not null,email text,ip text,user_agent text,metadata jsonb,created_at timestamptz not null default now());
      create table public.app_perfis_acesso(id uuid primary key,chave text not null unique,ativo boolean not null);
      create table public.app_modulos(id uuid primary key,chave text not null unique,ativo boolean not null,publico boolean not null,somente_superadmin boolean not null);
      create table public.app_usuarios_perfis(usuario_id uuid primary key references public.usuarios_permitidos(id) on delete cascade,perfil_id uuid not null references public.app_perfis_acesso(id));
      create table public.app_permissoes_perfil(perfil_id uuid references public.app_perfis_acesso(id),modulo_id uuid references public.app_modulos(id),permitido boolean not null,primary key(perfil_id,modulo_id));
      create table public.app_permissoes_usuario(usuario_id uuid references public.usuarios_permitidos(id),modulo_id uuid references public.app_modulos(id),permitido boolean not null,primary key(usuario_id,modulo_id));
      alter table public.usuarios_permitidos enable row level security;alter table public.auditoria_acessos enable row level security;
      grant select,insert,update,delete on all tables in schema public to service_role;
      -- Cláusulas do trigger real conferidas MCP DEV/PROD; identidades substituídas
      -- explicitamente por fixtures. Não é cópia de identidades protegidas reais.
      create function public.validar_superadmin_ativo() returns trigger language plpgsql as $$declare superadmin_count integer;begin
        if TG_OP='DELETE' then
          select count(*) into superadmin_count from usuarios_permitidos where role='superadmin' and ativo and id<>OLD.id;
          if superadmin_count=0 then raise exception 'Não é permitido remover o último superadmin ativo';end if;return OLD;
        elsif TG_OP='UPDATE' then
          if OLD.role='superadmin' and OLD.ativo then
            if not NEW.ativo or NEW.role<>'superadmin' then
              select count(*) into superadmin_count from usuarios_permitidos where role='superadmin' and ativo and id<>OLD.id;
              if superadmin_count=0 then raise exception 'Não é permitido desativar ou alterar o último superadmin ativo';end if;
            end if;
          end if;
          if OLD.email in ('protegido@example.invalid','protegido2@example.invalid') and not NEW.ativo then raise exception 'Não é permitido desativar os superadmins iniciais';end if;
          return NEW;
        end if;return NEW;
      end$$;
      create trigger trigger_validar_superadmin_ativo before delete or update on public.usuarios_permitidos for each row execute function public.validar_superadmin_ativo();
      create function public.updated_at_fixture() returns trigger language plpgsql as $$begin NEW.updated_at=now();return NEW;end$$;
      create trigger updated_at before update on public.usuarios_permitidos for each row execute function public.updated_at_fixture();
      create function public.falha_usuario_fixture() returns trigger language plpgsql as $$begin if current_setting('test.falha_update',true)='1' then raise exception using errcode='P0097',message='update_indisponivel';end if;return NEW;end$$;
      create trigger falha_usuario before update on public.usuarios_permitidos for each row execute function public.falha_usuario_fixture();
      create function public.falha_audit_fixture() returns trigger language plpgsql as $$begin if current_setting('test.falha_audit',true)='1' then raise exception using errcode='P0098',message='audit_indisponivel';end if;return NEW;end$$;
      create trigger falha_audit before insert on public.auditoria_acessos for each row execute function public.falha_audit_fixture();`)
    await db.exec('revoke create on schema public from public,anon,authenticated,service_role;grant usage on schema public to anon,authenticated,service_role;create schema fixture_hostil;grant usage on schema fixture_hostil to service_role;create role fixture_owner;grant create,usage on schema public to fixture_owner')
    await db.exec(`create function fixture_hostil.to_json(text) returns json language sql as $$select '"tainted"'::json$$;create function fixture_hostil.jsonb_build_object(text,boolean) returns jsonb language sql as $$select '{"tainted":true}'::jsonb$$`)
    await db.exec(canonical)
  })
  beforeEach(async () => { await db.exec(`reset role;select set_config('test.falha_update','0',false);select set_config('test.falha_audit','0',false);
      truncate public.usuarios_permitidos,public.auditoria_acessos,public.app_usuarios_perfis,public.app_permissoes_usuario,public.app_permissoes_perfil,public.app_perfis_acesso,public.app_modulos cascade;
      insert into public.usuarios_permitidos(id,email,role,ativo) values
        ('00000000-0000-4000-8000-000000000001','ator@example.invalid','superadmin',true),('00000000-0000-4000-8000-000000000002','outro@example.invalid','superadmin',true),
        ('00000000-0000-4000-8000-000000000003','alvo@example.invalid','user',true),('00000000-0000-4000-8000-000000000004','delegado@example.invalid','user',true),('00000000-0000-4000-8000-000000000005','protegido@example.invalid','user',true);
      insert into public.app_perfis_acesso values('00000000-0000-4000-8000-000000000010','delegado',true);
      insert into public.app_modulos values('00000000-0000-4000-8000-000000000020','superadmin_usuarios',true,false,false);
      insert into public.app_usuarios_perfis values('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000010');
      insert into public.app_permissoes_perfil values('00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000020',true);
      set role service_role;`); await db.exec('begin;reset role') })
  afterEach(async () => { await db.exec('rollback;reset role') })
  afterAll(async () => { await db?.close() })
 caso('vazio: rebaixar SA atravessa preflight e falha42P01 no trigger sem schema',false,async()=>{const before=await snapshot();await erro(()=>role(),'42P01');assert.deepEqual(await snapshot(),before)});
 caso('vazio: desativar SA falha42P01 e mantém usuário/auditoria',false,async()=>{const before=await snapshot();await erro(()=>status(),'42P01');assert.deepEqual(await snapshot(),before)});
 caso('vazio: usuário comum ainda funciona; falha é de ramo que consulta tabela no trigger',false,async()=>{await status(ids.alvo);assert.equal((await snapshot()).audit.length,1)});
 caso('proposto: rebaixar SA preserva regra e grava1auditoria',true,async()=>{assert.deepEqual((await role())[0].resultado,{ok:true});const s=await snapshot();assert.equal(s.users.find(u=>u.id===ids.outroAdmin)?.role,'user');assert.equal(s.audit.length,1)});
 caso('proposto: desativar SA preserva regra e grava1auditoria',true,async()=>{await status();const s=await snapshot();assert.equal(s.users.find(u=>u.id===ids.outroAdmin)?.ativo,false);assert.equal(s.audit.length,1)});
 caso('proposto: pg_temp com usuarios_permitidos vazio não mascara public',true,async()=>{await db.exec('create temporary table usuarios_permitidos(id uuid,role text,ativo boolean)');await role();assert.equal((await snapshot()).audit.length,1);assert.equal((await rows('select count(*)::int n from pg_temp.usuarios_permitidos'))[0].n,0)});
 caso('vazio: pg_temp implícito primeiro alcança tabela falsa e causa negação indevida',false,async()=>{await db.exec('create temporary table usuarios_permitidos(id uuid,role text,ativo boolean)');const before=await snapshot();await erro(()=>role(),'P0001');assert.deepEqual(await snapshot(),before)});
 caso('proposto: path hostil do caller não troca builtins e path do caller volta após RPC',true,async()=>{await db.exec('set local search_path=fixture_hostil,pg_temp,public');assert.deepEqual((await role())[0].resultado,{ok:true});assert.equal((await snapshot()).audit[0].metadata.usuario_alvo,'outro@example.invalid');assert.equal((await rows('show search_path'))[0].search_path,'fixture_hostil, pg_temp, public')});
 for(const kind of ['role','status'])caso('proposto: último SA negado antes de escrita '+kind,true,async()=>{await db.exec("update public.usuarios_permitidos set role='user' where id='"+ids.outroAdmin+"'");const before=await snapshot();await erro(()=>kind==='role'?role(ids.ator):status(ids.ator),'P0001');assert.deepEqual(await snapshot(),before)});
 caso('proposto: identidade protegida sintética continua não desativável',true,async()=>{const before=await snapshot();await erro(()=>status(ids.protegido),'P0001');assert.deepEqual(await snapshot(),before)});
 caso('proposto: não inventa restrição backend de role que existe só na UI protegida',true,async()=>{await role(ids.protegido,'superadmin');assert.equal((await snapshot()).audit.length,1)});
 caso('proposto: delegado autorizado mantém status de comum',true,async()=>{await status(ids.alvo,false,ids.delegado);assert.equal((await snapshot()).audit.length,1)});
 caso('proposto: delegado continua sem permissão de role',true,async()=>{const before=await snapshot();await erro(()=>role(ids.alvo,'superadmin',ids.delegado),'42501');assert.deepEqual(await snapshot(),before)});
 for(const kind of ['role','status'])caso('proposto: falha auditoria mantém rollback integral '+kind,true,async()=>{await db.exec("select set_config('test.falha_audit','1',true)");const before=await snapshot();await erro(()=>kind==='role'?role():status(),'P0098');assert.deepEqual(await snapshot(),before)});
 caso('proposto: INVOKER/service-only permanece, clientes sem EXECUTE',true,async()=>{for(const signature of signatures){const r=(await rows('select p.prosecdef,p.proconfig,has_function_privilege(\'anon\',p.oid,\'EXECUTE\') anon,has_function_privilege(\'authenticated\',p.oid,\'EXECUTE\') auth,has_function_privilege(\'service_role\',p.oid,\'EXECUTE\') service from pg_proc p where p.oid=$1::regprocedure',[signature]))[0];assert.equal(r.prosecdef,false);assert.deepEqual(r.proconfig,['search_path=pg_catalog, public, pg_temp']);assert.deepEqual([r.anon,r.auth,r.service],[false,false,true])}});
 caso('proposto: serviço não pode criar função em public; CREATE efetivo dos3roles negado',true,async()=>{for(const name of ['anon','authenticated','service_role'])assert.equal((await rows("select has_schema_privilege($1,'public','CREATE') permitido",[name]))[0].permitido,false);await erro(()=>db.exec('create function public.falsa_fixture() returns integer language sql as $$select 1$$'),'42501')});

  it('ausentes: cria só as duas RPCs e mantém corpo canônico/config/ACL/trigger', async () => {
    for(const signature of signatures) await db.exec('drop function '+signature)
    const trigger = await triggerState()
    await db.exec(sqlNova)
    const bodies = [...canonical.matchAll(/as \$f\$([\s\S]*?)\$f\$;/g)].map(m=>m[1])
    const installed = await rows<{prosrc: string;prosecdef: boolean;proconfig: string[];owner: string}>("select prosrc,prosecdef,proconfig,pg_get_userbyid(proowner) owner from pg_proc where proname in ('alterar_role_usuario_legado','alterar_status_usuario_legado') order by proname")
    assert.equal(installed.length,2)
    for(let i=0;i<2;i++){assert.equal(installed[i].prosrc.replace(/\r\n/g,'\n'),bodies[i]);assert.equal(installed[i].prosecdef,false);assert.equal(installed[i].owner,'postgres');assert.deepEqual(installed[i].proconfig,['search_path=pg_catalog, public, pg_temp'])}
    assert.deepEqual(await triggerState(),trigger)
    assert.equal((await rows("select to_regnamespace('permissoes_privado') n"))[0].n,null)
  })
  it('conhecidas: migra configuração vazia e aceita reaplicação sem mudar corpo/ACL', async () => {
    const before = await rpcState()
    await db.exec(sqlNova);const after = await rpcState()
    assert.deepEqual(after.map(row=>({...row,proconfig:null})),before.map(row=>({...row,proconfig:null})))
    await db.exec(sqlNova);assert.deepEqual(await rpcState(),after)
  })
  for(const roleName of ['anon','authenticated','service_role']) for(const schema of ['pg_catalog','public']) it('CREATE '+roleName+'/'+schema+' causa abort sem mutação dasRPCs',async()=>{
    await driftRejeitado(()=>db.exec('grant create on schema '+schema+' to '+roleName))
  })
  it('um único objeto prévio é drift, não instalação parcial silenciosa',async()=>{await driftRejeitado(()=>db.exec('drop function '+signatures[1]))})
  it('overload adicional é rejeitado',async()=>{await driftRejeitado(()=>db.exec("create function public.alterar_role_usuario_legado() returns jsonb language sql as $$select '{}'::jsonb$$"))})
  it('assinatura inesperada é rejeitada sem sobrescrever',async()=>{await driftRejeitado(async()=>{await db.exec('drop function '+signatures[1]);await db.exec("create function public.alterar_status_usuario_legado(uuid) returns jsonb language sql as $$select '{}'::jsonb$$")})})
  it('owner inesperado é rejeitado',async()=>{await driftRejeitado(()=>db.exec('alter function '+signatures[0]+' owner to fixture_owner'))})
  it('config extra/inesperada é rejeitada',async()=>{await driftRejeitado(()=>db.exec('alter function '+signatures[0]+' set search_path=public'))})
  it('security definer inesperado é rejeitado',async()=>{await driftRejeitado(()=>db.exec('alter function '+signatures[0]+' security definer'))})
  it('corpo diferente é rejeitado antes de substituir',async()=>{await driftRejeitado(()=>db.exec(canonical.replaceAll('create function public.alterar_','create or replace function public.alterar_').replace(/as \$f\$[\s\S]*?\$f\$;/,"as $f$begin return '{}'::jsonb;end$f$;")))})
  for(const roleName of ['public','authenticated','fixture_owner']) it('ACL adicional '+roleName+' é rejeitada',async()=>{await driftRejeitado(()=>db.exec('grant execute on function '+signatures[0]+' to '+roleName))})
  it('defaultACL inesperada em instalação ausente reverte ambas criações',async()=>{
    await driftRejeitado(async()=>{for(const signature of signatures)await db.exec('drop function '+signature);await db.exec('alter default privileges in schema public grant execute on functions to fixture_owner')})
    assert.equal((await rpcState()).length,0)
  })
})
