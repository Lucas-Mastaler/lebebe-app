-- FIXTURE LOCAL DESCARTAVEL. Nao e clone de DEV/PROD nem migration.
-- Auth GUCs abaixo simulam o gateway: NAO verificam assinatura/issuer/Auth remoto.
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create schema laboratorio;
create table laboratorio.relogio(agora timestamptz not null);
insert into laboratorio.relogio values ('2026-12-09 14:00:00+00');
create table auth.users(id uuid primary key,email varchar(255));
create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id) on delete cascade,not_after timestamptz);
alter table auth.users enable row level security;
alter table auth.sessions enable row level security;
grant usage on schema auth to anon,authenticated,service_role;
-- Semantica transcrita dos builtins conferidos pelo Root: mesma precedencia.
-- Fixture reformatada, nao mesmo prosrc textual (hashes REAIS uid cdef18... / jwt 2db09...).
create function auth.jwt() returns jsonb language sql stable as $f$
  select coalesce(nullif(current_setting('request.jwt.claim',true),''),nullif(current_setting('request.jwt.claims',true),''))::jsonb
$f$;
create function auth.uid() returns uuid language sql stable as $f$
  select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub'))::uuid
$f$;
create table public.usuarios_permitidos(id uuid primary key,email text not null unique,role text not null default 'user',ativo boolean not null default true);
create table public.app_perfis_acesso(id uuid primary key,chave text not null unique,ativo boolean not null);
create table public.app_usuarios_perfis(usuario_id uuid primary key references public.usuarios_permitidos(id),perfil_id uuid not null references public.app_perfis_acesso(id));
create table public.app_janelas_acesso_perfil(id uuid primary key,perfil_id uuid not null references public.app_perfis_acesso(id),tipo text not null,ativo boolean not null,hora_inicio time,hora_fim time,timezone text not null,unique(perfil_id,tipo));
create table public.recebimentos(id uuid primary key,status text not null);
create table public.recebimento_itens(id uuid primary key,recebimento_id uuid not null references public.recebimentos(id),volumes_por_item integer not null,volumes_previstos_total integer not null,volumes_recebidos_total integer not null);
create table public.recebimento_item_volumes(id uuid primary key default gen_random_uuid(),recebimento_item_id uuid not null references public.recebimento_itens(id),volume_numero integer not null,qtd_prevista integer not null,qtd_recebida integer not null,unique(recebimento_item_id,volume_numero));
-- Whitelist e policies SIMULADAS, sem emails operacionais/protegidos reais.
create function public.is_matic_user() returns boolean language sql stable security definer set search_path='' as $f$
 select coalesce(current_setting('laboratorio.matic',true),'')='true'
$f$;
grant usage on schema public to authenticated,anon,service_role;
grant select,update on public.recebimentos,public.recebimento_itens to authenticated;
grant select,insert,update,delete on public.recebimento_item_volumes to authenticated;
alter table public.recebimentos enable row level security;
alter table public.recebimento_itens enable row level security;
alter table public.recebimento_item_volumes enable row level security;
create policy matic on public.recebimentos to authenticated using(public.is_matic_user()) with check(public.is_matic_user());
create policy matic on public.recebimento_itens to authenticated using(public.is_matic_user()) with check(public.is_matic_user());
create policy matic on public.recebimento_item_volumes to authenticated using(public.is_matic_user()) with check(public.is_matic_user());
