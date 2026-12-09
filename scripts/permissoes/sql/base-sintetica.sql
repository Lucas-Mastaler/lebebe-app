-- 1. Fixture mínima das estruturas confirmadas via MCP em DEV e PROD.
create role anon;
create role authenticated;
create role service_role bypassrls;
create table public.usuarios_permitidos(id uuid primary key,email text unique not null,role text not null check(role in ('user','superadmin')),ativo boolean not null default true);
create table public.app_perfis_acesso(id uuid primary key,chave text unique not null,ativo boolean not null default true);
create table public.app_usuarios_perfis(usuario_id uuid unique references public.usuarios_permitidos(id),perfil_id uuid references public.app_perfis_acesso(id));
create table public.app_modulos(id uuid primary key,chave text unique not null,ativo boolean not null default true,publico boolean not null default false,somente_superadmin boolean not null default false);
create table public.app_permissoes_perfil(id uuid primary key default gen_random_uuid(),perfil_id uuid references public.app_perfis_acesso(id),modulo_id uuid references public.app_modulos(id),permitido boolean not null,unique(perfil_id,modulo_id));
create table public.app_permissoes_usuario(id uuid primary key default gen_random_uuid(),usuario_id uuid references public.usuarios_permitidos(id),modulo_id uuid references public.app_modulos(id),permitido boolean not null,unique(usuario_id,modulo_id));
grant select on all tables in schema public to service_role;
-- 2. ACL padrão propositalmente ampla para testar a revogação explícita do aditivo.
alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
create schema sgi_privado;
create table sgi_privado.sentinela(filial text,identidade text,primary key(filial,identidade));
insert into sgi_privado.sentinela values('sintetica_a','sku_1'),('sintetica_b','sku_1');
insert into public.usuarios_permitidos values
 ('00000000-0000-4000-8000-000000000001','admin@example.invalid','superadmin',true),
 ('00000000-0000-4000-8000-000000000002','user@example.invalid','user',true),
 ('00000000-0000-4000-8000-000000000003','inativo@example.invalid','superadmin',false);
insert into public.app_perfis_acesso values('00000000-0000-4000-8000-000000000004','gestao',true);
insert into public.app_usuarios_perfis values('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000004');
insert into public.app_modulos values('00000000-0000-4000-8000-000000000005','dashboard',true,false,false);
insert into public.app_permissoes_perfil(perfil_id,modulo_id,permitido) values('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000005',true);
