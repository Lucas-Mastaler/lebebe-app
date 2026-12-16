// SOMENTE PGlite local. Executa as fases sequencialmente e exige prova_lock=false.
// Não conecta Supabase/MCP/Auth e não comprova concorrência entre conexões reais.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PRANCHETA_PGLITE_RUNTIME;
if (!runtime || !existsSync(runtime)) throw Error('Informar runtime PGlite local existente');
const { PGlite } = await import(pathToFileURL(runtime).href);
const sql = name => readFileSync(new URL('./sql/con001-concorrencia-dev/' + name, import.meta.url), 'utf8');
const a = 'c54c03d4-a734-4828-a2c7-2b7eef48bac3', b = 'b2f0ec01-0219-475d-9978-1c0c5fa2c5c9';
const perfil = '79b05c36-4e7f-4739-839e-474f29e6cc5b';
const baseline = '00000000-0000-4000-8000-000000000001';
const modulo = '00000000-0000-4000-8000-000000000002';
const db = new PGlite();
const counts = async () => (await db.query(`select
  (select count(*)::int from public.usuarios_permitidos where id in('${a}','${b}')) atores,
  (select count(*)::int from public.app_perfis_acesso where id='${perfil}') perfil,
  (select count(*)::int from public.app_permissoes_perfil where perfil_id='${perfil}') permissoes,
  (select count(*)::int from public.app_auditoria_permissoes where entidade_id='${perfil}') auditoria`)).rows[0];
try {
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
    create schema permissoes_privado;grant usage on schema public,permissoes_privado to service_role;
    create table public.usuarios_permitidos(id uuid primary key,email text unique not null,role text not null check(role in('user','superadmin')),ativo boolean not null);
    create table public.app_perfis_acesso(id uuid primary key,chave text unique not null,nome text not null,descricao text,ativo boolean not null);
    create table public.app_modulos(id uuid primary key,chave text unique not null,nome text not null,rota_base text,categoria text,ordem integer,ativo boolean not null,publico boolean not null,somente_superadmin boolean not null);
    create table public.app_permissoes_perfil(id uuid primary key default gen_random_uuid(),perfil_id uuid not null references public.app_perfis_acesso(id) on delete cascade,modulo_id uuid not null references public.app_modulos(id) on delete cascade,permitido boolean not null default true,unique(perfil_id,modulo_id));
    create table public.app_janelas_acesso_perfil(id uuid primary key default gen_random_uuid(),perfil_id uuid not null references public.app_perfis_acesso(id) on delete cascade,tipo text not null check(tipo in('seg_sex','sabado','domingo')),ativo boolean not null default true,hora_inicio time,hora_fim time,timezone text not null default 'America/Sao_Paulo',unique(perfil_id,tipo),check(not ativo or(hora_inicio is not null and hora_fim is not null and hora_fim>hora_inicio)));
    create table public.app_auditoria_permissoes(id uuid primary key default gen_random_uuid(),ator_usuario_id uuid references public.usuarios_permitidos(id),alvo_usuario_id uuid references public.usuarios_permitidos(id),acao text not null,entidade text not null,entidade_id uuid,antes jsonb,depois jsonb,metadata jsonb,created_at timestamptz not null default now());
    grant select,insert,update,delete on all tables in schema public to service_role;
    alter table public.app_permissoes_perfil enable row level security;alter table public.app_auditoria_permissoes enable row level security;
    create function public.proteger_ultimo_admin_fixture() returns trigger language plpgsql as $$begin
      if OLD.role='superadmin' and OLD.ativo and (TG_OP='DELETE' or not NEW.ativo or NEW.role<>'superadmin')
        and not exists(select 1 from public.usuarios_permitidos where id<>OLD.id and ativo and role='superadmin') then
        raise exception 'ultimo_admin_fixture';end if;
      if TG_OP='DELETE' then return OLD;else return NEW;end if;end$$;
    create trigger proteger before delete or update on public.usuarios_permitidos for each row execute function public.proteger_ultimo_admin_fixture();
    insert into public.app_modulos values('${modulo}','dashboard','Dashboard','/',null,1,true,false,false);`);
  await db.exec(readFileSync(new URL('../../supabase/migrations/20261209215513_perfis_legados_transacionais.sql', import.meta.url), 'utf8'));

  // Sem baseline seguro, setup não cria nem o primeiro ator.
  await assert.rejects(db.exec(sql('01-setup.sql')), /sem outro superadmin ativo/);
  await db.exec('rollback');
  assert.deepEqual(await counts(), { atores: 0, perfil: 0, permissoes: 0, auditoria: 0 });
  await db.query(`insert into public.usuarios_permitidos values($1,'baseline-local@example.invalid','superadmin',true)`, [baseline]);
  const catalogoAntes = (await db.query('select * from public.app_modulos')).rows;

  // Colisão de perfil preserva o registro existente e não cria atores.
  await db.query(`insert into public.app_perfis_acesso values($1,'outra_chave','Outro',null,true)`, [perfil]);
  await assert.rejects(db.exec(sql('01-setup.sql')), /colisão de fixture/);
  await db.exec('rollback');
  assert.equal((await counts()).atores, 0);
  await db.query('delete from public.app_perfis_acesso where id=$1', [perfil]);

  await db.exec(sql('00-preflight.sql'));
  await db.exec(sql('01-setup.sql'));
  assert.deepEqual(await counts(), { atores: 2, perfil: 1, permissoes: 0, auditoria: 0 });
  await db.exec(sql('02-writer-a.sql'));
  await db.exec(sql('03-writer-b.sql'));
  const verificacao = (await db.query(sql('04-verificacao.sql'))).rows[0].verificacao;
  assert.equal(verificacao.cas_coerente, true);
  assert.equal(verificacao.lock_concorrente_demonstrado, false);
  assert.equal(verificacao.pids_distintos, false);
  assert.equal(verificacao.resultado_a.http_equivalente, 200);
  assert.equal(verificacao.resultado_b.http_equivalente, 409);
  assert.deepEqual(await counts(), { atores: 2, perfil: 1, permissoes: 1, auditoria: 1 });

  // Alteração APENAS da baseline PGlite: simula perda do admin externo às fixtures.
  await db.query('update public.usuarios_permitidos set ativo=false where id=$1', [baseline]);
  await assert.rejects(db.exec(sql('05-cleanup.sql')), /cleanup bloqueado/);
  await db.exec('rollback');
  assert.deepEqual(await counts(), { atores: 2, perfil: 1, permissoes: 1, auditoria: 1 });
  await db.query('update public.usuarios_permitidos set ativo=true where id=$1', [baseline]);
  await db.exec(sql('05-cleanup.sql'));
  assert.deepEqual(await counts(), { atores: 0, perfil: 0, permissoes: 0, auditoria: 0 });
  assert.equal((await db.query('select count(*)::int n from public.usuarios_permitidos')).rows[0].n, 1);
  assert.deepEqual((await db.query('select * from public.app_modulos')).rows, catalogoAntes);
  console.log(JSON.stringify({ ambiente: 'PGlite local isolado', fasesSql: 6, setupSemBaselineBloqueado: true, colisaoBloqueada: true, casSequencial: true, recusaFalsaProvaConcorrente: true, cleanupSemBaselineBloqueado: true, residuos: 0, concorrenciaRealValidada: false }));
} finally { await db.close(); }
