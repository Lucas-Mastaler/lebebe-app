-- CON-001: role/status + auditoria_acessos no mesmo commit. Sem CAS novo.
-- Somente serviço; p_ator/p_email_ator vêm do Auth SSR e IP/UA dos headers SSR.
-- Não depende do schema de permissões funcionais nem altera tabelas/policies/triggers.
create function public.alterar_role_usuario_legado(
  p_ator uuid,p_email_ator text,p_usuario uuid,p_role text,p_ip text,p_user_agent text
) returns jsonb language plpgsql security invoker set search_path='' as $f$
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

create function public.alterar_status_usuario_legado(
  p_ator uuid,p_email_ator text,p_usuario uuid,p_ativo boolean,p_ip text,p_user_agent text
) returns jsonb language plpgsql security invoker set search_path='' as $f$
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
