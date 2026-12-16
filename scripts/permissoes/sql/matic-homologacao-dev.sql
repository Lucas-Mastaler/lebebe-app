-- DEV EXCLUSIVO. D-030. NÃO incluir em releases/migrations PROD.
-- Root deve conferir destino MCP lwsahhiivxewvwlctppx e reservar a identidade
-- própria e cadastrar somente ela na reserva privada. Não concede Auth/RLS.
-- O corpo operacional anterior e sua ACL são preservados na reversão dirigida.
create schema recebimento_homologacao_dev;
revoke all on schema recebimento_homologacao_dev from public,anon,authenticated,service_role;
create table recebimento_homologacao_dev.identidade (
  auth_id uuid primary key references auth.users(id) on delete cascade,
  usuario_id uuid unique not null references public.usuarios_permitidos(id) on delete cascade,
  perfil_id uuid not null references public.app_perfis_acesso(id) on delete restrict,
  modulo_id uuid not null references public.app_modulos(id) on delete restrict,
  expira_em timestamptz not null
);
alter table recebimento_homologacao_dev.identidade enable row level security;
revoke all on recebimento_homologacao_dev.identidade from public,anon,authenticated,service_role;
create or replace function public.is_matic_user()
returns boolean language plpgsql stable security definer
set search_path to 'public','extensions','pg_temp'
as $function$
begin
  if (select auth.jwt()->>'email' in ('posvenda@lebebe.com.br','lucas@lebebe.com.br')) then
    return true;
  end if;
  if auth.jwt()->>'iss' is distinct from 'https://lwsahhiivxewvwlctppx.supabase.co/auth/v1'
    or auth.jwt()->>'role' is distinct from 'authenticated'
    or auth.jwt()->>'email' !~ '^matic-homologacao-[a-f0-9-]{36}@example\.invalid$'
    or coalesce(auth.jwt()->>'session_id','') !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
    or auth.uid() is null then return false; end if;
  return exists (
    select 1
    from recebimento_homologacao_dev.identidade h
    join public.usuarios_permitidos u on u.id=h.usuario_id and u.ativo and u.role='user'
    join public.app_perfis_acesso p on p.id=h.perfil_id and p.ativo and p.chave like 'teste_permissoes_%'
    join public.app_usuarios_perfis up on up.usuario_id=u.id and up.perfil_id=p.id
    join public.app_modulos m on m.id=h.modulo_id and m.chave='recebimento' and m.ativo
    join public.app_permissoes_perfil pm on pm.perfil_id=p.id and pm.modulo_id=m.id and pm.permitido
    join auth.users a on a.id=h.auth_id and a.email=u.email and a.email_confirmed_at is not null
    join auth.sessions s on s.user_id=a.id and s.id=(auth.jwt()->>'session_id')::uuid
    where h.auth_id=auth.uid() and u.email=auth.jwt()->>'email'
      and h.expira_em>statement_timestamp()
      and (s.not_after is null or s.not_after>statement_timestamp())
      and (a.banned_until is null or a.banned_until<=statement_timestamp())
  );
end;
$function$;
