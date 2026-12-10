-- CON-001: compatibilidade das duas RPCs novas com trigger legado INVOKER.
-- Não altera trigger/corpos legados, tabelas, policies, concessões funcionais ou dados.
-- Executar como migration transacional; o SET LOCAL também protege a resolução
-- de tipos na criação. O contexto anterior é restaurado ao terminar a transação.
set local search_path = pg_catalog, public, pg_temp;

do $guard_role_status$
declare
  v_role text;
  v_schema text;
  v_total integer;
  v_esperado record;
  v_proc record;
begin
  if current_user <> 'postgres' then
    raise exception using errcode='22023',message='role_status_executor_inesperado';
  end if;
  foreach v_role in array array['anon','authenticated','service_role'] loop
    foreach v_schema in array array['pg_catalog','public'] loop
      if pg_catalog.has_schema_privilege(v_role,v_schema,'CREATE') then
        raise exception using errcode='22023',message='role_status_schema_nao_confiavel';
      end if;
    end loop;
  end loop;
  select count(*) into v_total from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('alterar_role_usuario_legado','alterar_status_usuario_legado');
  if v_total not in (0,2) then
    raise exception using errcode='22023',message='role_status_funcoes_inesperadas';
  end if;
  if v_total=2 then
    for v_esperado in select * from (values
      ('public.alterar_role_usuario_legado(uuid,text,uuid,text,text,text)',
       array['p_ator','p_email_ator','p_usuario','p_role','p_ip','p_user_agent'],
       'acd537ccd866a2e3250bd924c3022e7b'),
      ('public.alterar_status_usuario_legado(uuid,text,uuid,boolean,text,text)',
       array['p_ator','p_email_ator','p_usuario','p_ativo','p_ip','p_user_agent'],
       '7f2bc1e4bdf8d5b1610a77b7489733c5')
    ) as esperado(assinatura,argumentos,corpo_md5_lf) loop
      select p.*,l.lanname into v_proc from pg_catalog.pg_proc p
        join pg_catalog.pg_language l on l.oid=p.prolang
        where p.oid=pg_catalog.to_regprocedure(v_esperado.assinatura);
      if not found or v_proc.proowner <> 'postgres'::regrole
         or v_proc.prosecdef or v_proc.prokind <> 'f' or v_proc.lanname <> 'plpgsql'
         or v_proc.prorettype <> 'jsonb'::regtype or v_proc.proretset
         or v_proc.provolatile <> 'v' or v_proc.proparallel <> 'u'
         or v_proc.proisstrict or v_proc.proleakproof or v_proc.pronargdefaults <> 0 or v_proc.procost <> 100
         or v_proc.proargmodes is not null or v_proc.proargnames is distinct from v_esperado.argumentos
         or pg_catalog.md5(pg_catalog.replace(v_proc.prosrc,E'\r\n',E'\n')) <> v_esperado.corpo_md5_lf
         or (v_proc.proconfig is distinct from array['search_path=""']
             and v_proc.proconfig is distinct from array['search_path=pg_catalog, public, pg_temp']) then
        raise exception using errcode='22023',message='role_status_contrato_inesperado';
      end if;
      if pg_catalog.has_function_privilege('anon',v_proc.oid,'EXECUTE')
         or pg_catalog.has_function_privilege('authenticated',v_proc.oid,'EXECUTE')
         or not pg_catalog.has_function_privilege('service_role',v_proc.oid,'EXECUTE')
         or exists (select 1 from pg_catalog.aclexplode(coalesce(v_proc.proacl,pg_catalog.acldefault('f',v_proc.proowner))) a
           where a.grantee not in (v_proc.proowner,'service_role'::regrole)
              or a.grantor <> v_proc.proowner or a.privilege_type <> 'EXECUTE' or a.is_grantable) then
        raise exception using errcode='22023',message='role_status_acl_inesperada';
      end if;
    end loop;
  end if;
end
$guard_role_status$;

create or replace function public.alterar_role_usuario_legado(
  p_ator uuid,p_email_ator text,p_usuario uuid,p_role text,p_ip text,p_user_agent text
) returns jsonb language plpgsql volatile parallel unsafe called on null input security invoker cost 100 set search_path=pg_catalog,public,pg_temp as $f$
declare
  v_ator public.usuarios_permitidos%rowtype;
  v_usuario public.usuarios_permitidos%rowtype;
  v_metadata text;
  -- Whitespace ECMAScript do EMAIL_REGEX existente, incluindo NBSP/BOM.
  v_espacos text := U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF';
begin
  if p_ator is null or p_usuario is null or p_role is null or p_role not in ('user','superadmin') then
    raise exception using errcode='22023',message='usuario_administracao_parametros_invalidos';
  end if;
  -- Mutex transacional comum às duas RPCs, antes de qualquer lock de usuário.
  -- Convites, DML direto e aplicação antiga não participam deste protocolo.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('lebebe:con001:role-status',0));
  perform 1 from public.usuarios_permitidos u where u.id in (p_ator,p_usuario) order by u.id for update;
  select * into v_ator from public.usuarios_permitidos where id=p_ator;
  if not found or not v_ator.ativo or v_ator.role<>'superadmin' or p_email_ator is distinct from v_ator.email then
    raise exception using errcode='42501',message='usuario_administracao_acesso_negado';
  end if;
  select * into v_usuario from public.usuarios_permitidos where id=p_usuario;
  if not found then raise exception using errcode='P0002',message='usuario_administracao_nao_encontrado'; end if;
  -- Condição HTTP legada, inclusive quando o alvo já está inativo.
  if v_usuario.role='superadmin' and p_role='user' and
    (select count(*) from public.usuarios_permitidos where role='superadmin' and ativo)<=1 then
    raise exception using errcode='P0001',message='usuario_administracao_ultimo_superadmin';
  end if;
  -- Mantém o trigger existente, inclusive seus erros. Não adiciona a restrição
  -- de role dos emails protegidos que existe apenas na interface.
  if char_length(p_email_ator)+regexp_count(p_email_ator,U&'[\+010000-\+10FFFF]')>255
    or p_email_ator ~ ('['||v_espacos||']') or p_email_ator !~ '^[^@]+@[^@]+\.[^@]+$' then
    raise exception using errcode='22023',message='usuario_administracao_auditoria_invalida';
  end if;
  -- JSON compacto equivale a JSON.stringify do metadata legado. PostgreSQL
  -- conta codepoints; cada caractere fora do BMP acrescenta uma unidade UTF-16.
  v_metadata := '{"usuario_alvo":'||to_json(v_usuario.email)::text||',"usuario_alvo_id":'||to_json(v_usuario.id)::text||
    ',"role_anterior":'||to_json(v_usuario.role)::text||',"role_nova":'||to_json(p_role)::text||'}';
  if char_length(v_metadata)+regexp_count(v_metadata,U&'[\+010000-\+10FFFF]')>2048 then
    raise exception using errcode='22023',message='usuario_administracao_auditoria_invalida';
  end if;
  update public.usuarios_permitidos set role=p_role where id=p_usuario;
  insert into public.auditoria_acessos(acao,email,ip,user_agent,metadata)
    values('ROLE_ALTERADA',p_email_ator,p_ip,p_user_agent,
      v_metadata::jsonb);
  return jsonb_build_object('ok',true);
end $f$;
revoke all on function public.alterar_role_usuario_legado(uuid,text,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.alterar_role_usuario_legado(uuid,text,uuid,text,text,text) to service_role;

create or replace function public.alterar_status_usuario_legado(
  p_ator uuid,p_email_ator text,p_usuario uuid,p_ativo boolean,p_ip text,p_user_agent text
) returns jsonb language plpgsql volatile parallel unsafe called on null input security invoker cost 100 set search_path=pg_catalog,public,pg_temp as $f$
declare
  v_ator public.usuarios_permitidos%rowtype;
  v_usuario public.usuarios_permitidos%rowtype;
  v_modulo public.app_modulos%rowtype;
  v_perfil_ator uuid;
  v_excecao boolean;
  v_tem_excecao boolean;
  v_metadata text;
  v_espacos text := U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF';
begin
  if p_ator is null or p_usuario is null or p_ativo is null then
    raise exception using errcode='22023',message='usuario_administracao_parametros_invalidos';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('lebebe:con001:role-status',0));
  -- Mesma ordem de vínculo de perfil/unidades: usuários, vínculo, perfil,
  -- módulo e concessões. A FK do pai bloqueado protege vínculos ausentes.
  perform 1 from public.usuarios_permitidos u where u.id in (p_ator,p_usuario) order by u.id for update;
  select * into v_ator from public.usuarios_permitidos where id=p_ator;
  if not found or not v_ator.ativo or p_email_ator is distinct from v_ator.email then
    raise exception using errcode='42501',message='usuario_administracao_acesso_negado';
  end if;
  select * into v_usuario from public.usuarios_permitidos where id=p_usuario;
  if not found then raise exception using errcode='P0002',message='usuario_administracao_nao_encontrado'; end if;
  if v_ator.role<>'superadmin' then
    perform 1 from public.app_usuarios_perfis x where x.usuario_id=p_ator for update;
    select perfil_id into v_perfil_ator from public.app_usuarios_perfis where usuario_id=p_ator;
    perform 1 from public.app_perfis_acesso p where p.id=v_perfil_ator for update;
    select * into v_modulo from public.app_modulos where chave='superadmin_usuarios' for share;
    if not found or not v_modulo.ativo or v_modulo.somente_superadmin then
      raise exception using errcode='42501',message='usuario_administracao_acesso_negado';
    end if;
    select permitido into v_excecao from public.app_permissoes_usuario
      where usuario_id=p_ator and modulo_id=v_modulo.id for share;
    v_tem_excecao := found;
    perform 1 from public.app_permissoes_perfil x where x.perfil_id=v_perfil_ator and x.modulo_id=v_modulo.id for share;
    if not v_modulo.publico then
      if v_tem_excecao then
        if v_excecao is distinct from true then raise exception using errcode='42501',message='usuario_administracao_acesso_negado'; end if;
      elsif not exists (
        select 1 from public.app_perfis_acesso p join public.app_permissoes_perfil x on x.perfil_id=p.id
        where p.id=v_perfil_ator and p.ativo and x.modulo_id=v_modulo.id and x.permitido
      ) then raise exception using errcode='42501',message='usuario_administracao_acesso_negado';
      end if;
    end if;
    if p_usuario=p_ator or v_usuario.role='superadmin' then
      raise exception using errcode='42501',message='usuario_administracao_acesso_negado';
    end if;
  end if;
  if v_usuario.role='superadmin' and not p_ativo and
    (select count(*) from public.usuarios_permitidos where role='superadmin' and ativo)<=1 then
    raise exception using errcode='P0001',message='usuario_administracao_ultimo_superadmin';
  end if;
  if char_length(p_email_ator)+regexp_count(p_email_ator,U&'[\+010000-\+10FFFF]')>255
    or p_email_ator ~ ('['||v_espacos||']') or p_email_ator !~ '^[^@]+@[^@]+\.[^@]+$' then
    raise exception using errcode='22023',message='usuario_administracao_auditoria_invalida';
  end if;
  v_metadata := '{"usuario_alvo":'||to_json(v_usuario.email)::text||',"usuario_alvo_id":'||to_json(v_usuario.id)::text||
    ',"role_anterior":'||to_json(v_usuario.role)::text||'}';
  if char_length(v_metadata)+regexp_count(v_metadata,U&'[\+010000-\+10FFFF]')>2048 then
    raise exception using errcode='22023',message='usuario_administracao_auditoria_invalida';
  end if;
  update public.usuarios_permitidos set ativo=p_ativo where id=p_usuario;
  insert into public.auditoria_acessos(acao,email,ip,user_agent,metadata)
    values(case when p_ativo then 'USUARIO_DESBLOQUEADO' else 'USUARIO_BLOQUEADO' end,
      p_email_ator,p_ip,p_user_agent,v_metadata::jsonb);
  return jsonb_build_object('ok',true);
end $f$;
revoke all on function public.alterar_status_usuario_legado(uuid,text,uuid,boolean,text,text) from public,anon,authenticated;
grant execute on function public.alterar_status_usuario_legado(uuid,text,uuid,boolean,text,text) to service_role;

-- CREATE OR REPLACE preserva ACLs; defaults do destino também não podem abrir
-- execução a outro papel. Falha final reverte as duas criações na transação.
do $acl_role_status$
begin
  if exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('alterar_role_usuario_legado','alterar_status_usuario_legado')
      and (p.prosecdef or p.proowner <> 'postgres'::regrole
        or p.proconfig is distinct from array['search_path=pg_catalog, public, pg_temp']
        or pg_catalog.has_function_privilege('anon',p.oid,'EXECUTE')
        or pg_catalog.has_function_privilege('authenticated',p.oid,'EXECUTE')
        or not pg_catalog.has_function_privilege('service_role',p.oid,'EXECUTE')
        or exists (select 1 from pg_catalog.aclexplode(coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner))) a
          where a.grantee not in (p.proowner,'service_role'::regrole)
             or a.grantor <> p.proowner or a.privilege_type <> 'EXECUTE' or a.is_grantable))) then
    raise exception using errcode='22023',message='role_status_acl_final_inesperada';
  end if;
end
$acl_role_status$;
