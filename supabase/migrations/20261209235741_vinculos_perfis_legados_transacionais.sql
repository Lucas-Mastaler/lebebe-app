-- CON-001: somente vínculo de perfil e sua auditoria. Sem revisão obrigatória:
-- escritas concorrentes são serializadas, mas não há promessa de evitar lost update.
-- O guard HTTP continua obrigatório; o serviço revalida a autorização legada no banco.
create function permissoes_privado.operar_vinculo_perfil_legado(
  p_ator uuid,p_usuario uuid,p_operacao text,p_perfil uuid default null
) returns jsonb language plpgsql security invoker set search_path='' as $f$
declare
  v_ator public.usuarios_permitidos%rowtype;
  v_usuario public.usuarios_permitidos%rowtype;
  v_perfil public.app_perfis_acesso%rowtype;
  v_modulo public.app_modulos%rowtype;
  v_perfil_ator uuid;
  v_perfil_anterior uuid;
  v_excecao boolean;
  v_tem_excecao boolean;
begin
  if p_ator is null or p_usuario is null or p_operacao is null
    or p_operacao not in ('atribuir','remover')
    or (p_operacao='atribuir' and p_perfil is null)
    or (p_operacao='remover' and p_perfil is not null) then
    raise exception using errcode='22023',message='vinculo_perfil_parametros_invalidos';
  end if;

  -- Ordem comum inclusive para A->B / B->A e autoalteração de superadmin.
  -- FOR UPDATE também protege a ausência de concessão individual via sua FK.
  perform 1 from public.usuarios_permitidos u where u.id in (p_ator,p_usuario) order by u.id for update;
  select * into v_ator from public.usuarios_permitidos where id=p_ator;
  if not found or not v_ator.ativo then
    raise exception using errcode='42501',message='vinculo_perfil_acesso_negado';
  end if;
  select * into v_usuario from public.usuarios_permitidos where id=p_usuario;
  if not found then raise exception using errcode='P0002',message='vinculo_perfil_usuario_nao_encontrado'; end if;

  perform 1 from public.app_usuarios_perfis x where x.usuario_id in (p_ator,p_usuario) order by x.usuario_id for update;
  select perfil_id into v_perfil_ator from public.app_usuarios_perfis where usuario_id=p_ator;
  select perfil_id into v_perfil_anterior from public.app_usuarios_perfis where usuario_id=p_usuario;
  -- Inclui perfis de origem/destino em ordem única. O mesmo lock é usado pelo
  -- editor transacional; FOR UPDATE protege também a ausência de concessão por FK.
  perform 1 from public.app_perfis_acesso p
    where p.id in (v_perfil_ator,v_perfil_anterior,p_perfil) order by p.id for update;

  if v_ator.role<>'superadmin' then
    select * into v_modulo from public.app_modulos where chave='superadmin_usuarios' for share;
    if not found or not v_modulo.ativo or v_modulo.somente_superadmin then
      raise exception using errcode='42501',message='vinculo_perfil_acesso_negado';
    end if;
    -- Exceção individual prevalece sobre o perfil, inclusive deny explícito.
    select permitido into v_excecao from public.app_permissoes_usuario
      where usuario_id=p_ator and modulo_id=v_modulo.id for share;
    v_tem_excecao := found;
    perform 1 from public.app_permissoes_perfil x
      where x.perfil_id in (v_perfil_ator,p_perfil) and x.modulo_id=v_modulo.id
      order by x.perfil_id for share;
    if not v_modulo.publico then
      if v_tem_excecao then
        if v_excecao is distinct from true then
          raise exception using errcode='42501',message='vinculo_perfil_acesso_negado';
        end if;
      elsif not exists (
        select 1 from public.app_perfis_acesso p join public.app_permissoes_perfil x on x.perfil_id=p.id
        where p.id=v_perfil_ator and p.ativo and x.modulo_id=v_modulo.id and x.permitido
      ) then
        raise exception using errcode='42501',message='vinculo_perfil_acesso_negado';
      end if;
    end if;
    if p_usuario=p_ator or v_usuario.role='superadmin' then
      raise exception using errcode='42501',message='vinculo_perfil_acesso_negado';
    end if;
  end if;

  if p_operacao='atribuir' then
    select * into v_perfil from public.app_perfis_acesso where id=p_perfil;
    if not found then raise exception using errcode='P0002',message='vinculo_perfil_nao_encontrado'; end if;
    if not v_perfil.ativo then raise exception using errcode='P0001',message='vinculo_perfil_inativo'; end if;
    -- Restrição atual do validador: limitado não atribui perfil que conceda
    -- superadmin_usuarios, independentemente das flags do módulo.
    if v_ator.role<>'superadmin' and exists (
      select 1 from public.app_permissoes_perfil x where x.perfil_id=p_perfil and x.modulo_id=v_modulo.id and x.permitido
    ) then
      raise exception using errcode='42501',message='vinculo_perfil_administrativo';
    end if;
    insert into public.app_usuarios_perfis(usuario_id,perfil_id,atribuido_por)
      values(p_usuario,p_perfil,p_ator)
      on conflict(usuario_id) do update set perfil_id=excluded.perfil_id,atribuido_por=excluded.atribuido_por;
    insert into public.app_auditoria_permissoes(ator_usuario_id,alvo_usuario_id,acao,entidade,entidade_id,antes,depois,metadata)
      values(p_ator,p_usuario,'atribuir_perfil','app_usuarios_perfis',p_perfil,
        case when v_perfil_anterior is null then null else jsonb_build_object('perfil_id',v_perfil_anterior) end,
        jsonb_build_object('perfil_id',p_perfil,'perfil_chave',v_perfil.chave),
        jsonb_build_object('usuario_email',v_usuario.email,'perfil_nome',v_perfil.nome));
  else
    if v_perfil_anterior is null then
      raise exception using errcode='P0002',message='vinculo_perfil_ausente';
    end if;
    delete from public.app_usuarios_perfis where usuario_id=p_usuario;
    insert into public.app_auditoria_permissoes(ator_usuario_id,alvo_usuario_id,acao,entidade,entidade_id,antes,depois,metadata)
      values(p_ator,p_usuario,'remover_perfil','app_usuarios_perfis',v_perfil_anterior,
        jsonb_build_object('perfil_id',v_perfil_anterior),null,jsonb_build_object('usuario_email',v_usuario.email));
  end if;
  return jsonb_build_object('ok',true);
end $f$;
revoke all on function permissoes_privado.operar_vinculo_perfil_legado(uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function permissoes_privado.operar_vinculo_perfil_legado(uuid,uuid,text,uuid) to service_role;

create function public.operar_vinculo_perfil_legado(p_ator uuid,p_usuario uuid,p_operacao text,p_perfil uuid default null)
returns jsonb language sql security invoker set search_path='' as $f$
  select permissoes_privado.operar_vinculo_perfil_legado(p_ator,p_usuario,p_operacao,p_perfil);
$f$;
revoke all on function public.operar_vinculo_perfil_legado(uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.operar_vinculo_perfil_legado(uuid,uuid,text,uuid) to service_role;
