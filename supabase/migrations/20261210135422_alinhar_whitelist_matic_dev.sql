-- DEV EXCLUSIVO. Autorizacao especifica do usuario: Autorizar somente alinhamento DEV.
-- Nao executar/replay em PROD: preflight exige PG17.12 e corpo DEV exato anterior.
-- Alinha apenas dois literais a whitelist operacional CODE=PROD; zero conta/grant novo.
-- Reversao exata revisada consta no projeto auditoria-geral-permissoes.
do $proposta$
declare p pg_proc;antes text;depois text;proc_meta text;
begin
 perform set_config('statement_timeout','10s',true); perform set_config('lock_timeout','2s',true);
 if current_user<>'postgres' or current_setting('server_version_num')<>'170012' then raise exception 'MATIC_PROPOSTA_DESTINO_EXECUTOR_DIVERGENTE';end if;
 select * into strict p from pg_proc where oid='public.is_matic_user()'::regprocedure;
 if md5(p.prosrc)<>'09f0ace3ffa73a02a42bae2947da556d' or pg_get_userbyid(p.proowner)<>'postgres' or not p.prosecdef or p.provolatile<>'s' or p.pronargs<>0 or p.proretset or p.prorettype<>'boolean'::regtype or p.proconfig is distinct from array['search_path=public, extensions, pg_temp']::text[] then raise exception 'MATIC_PROPOSTA_BODY_OWNER_CONFIG_DIVERGENTE';end if;
 if not has_function_privilege('authenticated',p.oid,'execute') or not has_function_privilege('service_role',p.oid,'execute') or has_function_privilege('anon',p.oid,'execute') or exists(select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where a.grantee not in(p.proowner,'authenticated'::regrole::oid,'service_role'::regrole::oid) or (a.grantee<>p.proowner and a.is_grantable)) then raise exception 'MATIC_PROPOSTA_ACL_DIVERGENTE';end if;
 proc_meta:=md5((to_jsonb(p)-'prosrc')::text);
 select x.hash into antes from(with dados as(
 select 'policies:'||coalesce(string_agg(to_jsonb(pol)::text,E'\n' order by pol.oid),'') v from pg_policy pol
 union all select 'tables:'||coalesce(string_agg((to_jsonb(c)-'reltuples'-'relpages'-'relallvisible'-'relallfrozen')::text,E'\n' order by c.oid),'') from pg_class c where c.oid in('public.recebimentos'::regclass,'public.recebimento_problemas_pendentes'::regclass,'public.usuarios_permitidos'::regclass)
 union all select 'constraints:'||coalesce(string_agg(to_jsonb(c)::text,E'\n' order by c.oid),'') from pg_constraint c where c.conrelid in('public.recebimentos'::regclass,'public.recebimento_problemas_pendentes'::regclass,'public.usuarios_permitidos'::regclass) or c.confrelid in('public.recebimentos'::regclass,'public.recebimento_problemas_pendentes'::regclass,'public.usuarios_permitidos'::regclass)
 union all select 'triggers:'||coalesce(string_agg(to_jsonb(t)::text,E'\n' order by t.oid),'') from pg_trigger t where t.tgrelid in('public.recebimentos'::regclass,'public.recebimento_problemas_pendentes'::regclass,'public.usuarios_permitidos'::regclass)
 union all select 'dependencies:'||coalesce(string_agg(to_jsonb(d)::text,E'\n' order by to_jsonb(d)::text),'') from pg_depend d where (d.classid='pg_proc'::regclass and d.objid='public.is_matic_user()'::regprocedure) or (d.refclassid='pg_proc'::regclass and d.refobjid='public.is_matic_user()'::regprocedure)
 union all select 'helper_privado:'||coalesce(string_agg(to_jsonb(helper)::text,E'\n' order by helper.oid),'') from pg_proc helper where helper.oid='recebimento_autorizacao_privado.usuario_matic_nao_desativado()'::regprocedure
)select md5(string_agg(v,E'\n' order by v)) from dados) x(hash);
 execute $def$CREATE OR REPLACE FUNCTION public.is_matic_user()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
BEGIN
  RETURN (
    SELECT auth.jwt() ->> 'email' IN (
      'posvenda@lebebe.com.br',
      'lucas@lebebe.com.br'
    )
  );
END;
$function$
$def$;
 select * into strict p from pg_proc where oid='public.is_matic_user()'::regprocedure;
 select x.hash into depois from(with dados as(
 select 'policies:'||coalesce(string_agg(to_jsonb(pol)::text,E'\n' order by pol.oid),'') v from pg_policy pol
 union all select 'tables:'||coalesce(string_agg((to_jsonb(c)-'reltuples'-'relpages'-'relallvisible'-'relallfrozen')::text,E'\n' order by c.oid),'') from pg_class c where c.oid in('public.recebimentos'::regclass,'public.recebimento_problemas_pendentes'::regclass,'public.usuarios_permitidos'::regclass)
 union all select 'constraints:'||coalesce(string_agg(to_jsonb(c)::text,E'\n' order by c.oid),'') from pg_constraint c where c.conrelid in('public.recebimentos'::regclass,'public.recebimento_problemas_pendentes'::regclass,'public.usuarios_permitidos'::regclass) or c.confrelid in('public.recebimentos'::regclass,'public.recebimento_problemas_pendentes'::regclass,'public.usuarios_permitidos'::regclass)
 union all select 'triggers:'||coalesce(string_agg(to_jsonb(t)::text,E'\n' order by t.oid),'') from pg_trigger t where t.tgrelid in('public.recebimentos'::regclass,'public.recebimento_problemas_pendentes'::regclass,'public.usuarios_permitidos'::regclass)
 union all select 'dependencies:'||coalesce(string_agg(to_jsonb(d)::text,E'\n' order by to_jsonb(d)::text),'') from pg_depend d where (d.classid='pg_proc'::regclass and d.objid='public.is_matic_user()'::regprocedure) or (d.refclassid='pg_proc'::regclass and d.refobjid='public.is_matic_user()'::regprocedure)
 union all select 'helper_privado:'||coalesce(string_agg(to_jsonb(helper)::text,E'\n' order by helper.oid),'') from pg_proc helper where helper.oid='recebimento_autorizacao_privado.usuario_matic_nao_desativado()'::regprocedure
)select md5(string_agg(v,E'\n' order by v)) from dados) x(hash);
 if md5(p.prosrc)<>'c9f4a3918604b6c7fb76fa7592b8973c' or md5((to_jsonb(p)-'prosrc')::text)<>proc_meta or antes<>depois then raise exception 'MATIC_PROPOSTA_METADATA_NAO_PRESERVADA';end if;
end $proposta$;
