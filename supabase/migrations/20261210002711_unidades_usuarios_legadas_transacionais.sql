-- CON-001: substituição de unidades + auditoria no mesmo commit. Array vazio
-- continua limpando todos os vínculos. Sem CAS/revisão obrigatória ou regra nova.
create function permissoes_privado.substituir_unidades_usuario_legado(
  p_ator uuid,p_usuario uuid,p_unidades uuid[]
) returns jsonb language plpgsql security invoker set search_path='' as $f$
declare
  v_ator public.usuarios_permitidos%rowtype;
  v_usuario public.usuarios_permitidos%rowtype;
  v_modulo public.app_modulos%rowtype;
  v_perfil_ator uuid;
  v_perfil_alvo uuid;
  v_excecao boolean;
  v_tem_excecao boolean;
  v_unidades uuid[];
  v_antes jsonb;
begin
  if p_ator is null or p_usuario is null or p_unidades is null or coalesce(array_ndims(p_unidades),1)<>1 then
    raise exception using errcode='22023',message='unidades_usuario_parametros_invalidos';
  end if;
  if array_position(p_unidades,null) is not null then
    raise exception using errcode='22023',message='unidades_usuario_parametros_invalidos';
  end if;
  -- A mesma deduplicação do handler: primeira ocorrência e ordem do payload.
  select coalesce(array_agg(x.unidade_id order by x.primeira),'{}'::uuid[]) into v_unidades from (
    select unidade_id,min(ordem) primeira from unnest(p_unidades) with ordinality u(unidade_id,ordem) group by unidade_id
  ) x;

  -- Mesma ordem do vínculo de perfil: usuários, vínculos, perfis, módulo e concessões.
  perform 1 from public.usuarios_permitidos u where u.id in (p_ator,p_usuario) order by u.id for update;
  select * into v_ator from public.usuarios_permitidos where id=p_ator;
  if not found or not v_ator.ativo then raise exception using errcode='42501',message='unidades_usuario_acesso_negado'; end if;
  select * into v_usuario from public.usuarios_permitidos where id=p_usuario;
  if not found then raise exception using errcode='P0002',message='unidades_usuario_nao_encontrado'; end if;

  perform 1 from public.app_usuarios_perfis x where x.usuario_id in (p_ator,p_usuario) order by x.usuario_id for update;
  select perfil_id into v_perfil_ator from public.app_usuarios_perfis where usuario_id=p_ator;
  select perfil_id into v_perfil_alvo from public.app_usuarios_perfis where usuario_id=p_usuario;
  perform 1 from public.app_perfis_acesso p where p.id in (v_perfil_ator,v_perfil_alvo) order by p.id for update;
  if v_ator.role<>'superadmin' then
    select * into v_modulo from public.app_modulos where chave='superadmin_usuarios' for share;
    if not found or not v_modulo.ativo or v_modulo.somente_superadmin then
      raise exception using errcode='42501',message='unidades_usuario_acesso_negado';
    end if;
    select permitido into v_excecao from public.app_permissoes_usuario
      where usuario_id=p_ator and modulo_id=v_modulo.id for share;
    v_tem_excecao := found;
    perform 1 from public.app_permissoes_perfil x where x.perfil_id=v_perfil_ator and x.modulo_id=v_modulo.id for share;
    if not v_modulo.publico then
      if v_tem_excecao then
        if v_excecao is distinct from true then raise exception using errcode='42501',message='unidades_usuario_acesso_negado'; end if;
      elsif not exists (
        select 1 from public.app_perfis_acesso p join public.app_permissoes_perfil x on x.perfil_id=p.id
        where p.id=v_perfil_ator and p.ativo and x.modulo_id=v_modulo.id and x.permitido
      ) then raise exception using errcode='42501',message='unidades_usuario_acesso_negado';
      end if;
    end if;
    if p_usuario=p_ator or v_usuario.role='superadmin' then
      raise exception using errcode='42501',message='unidades_usuario_acesso_negado';
    end if;
  end if;

  -- Não permite desativar/excluir uma unidade validada durante a substituição.
  perform 1 from public.app_unidades u where u.id=any(v_unidades) order by u.id for update;
  if (select count(*) from public.app_unidades where id=any(v_unidades) and ativo)<>cardinality(v_unidades) then
    raise exception using errcode='P0001',message='unidades_usuario_invalidas';
  end if;
  perform 1 from public.app_usuarios_unidades x where x.usuario_id=p_usuario order by x.unidade_id for update;
  select coalesce(jsonb_agg(unidade_id order by unidade_id),'[]'::jsonb) into v_antes
    from public.app_usuarios_unidades where usuario_id=p_usuario;
  delete from public.app_usuarios_unidades where usuario_id=p_usuario;
  if cardinality(v_unidades)>0 then
    insert into public.app_usuarios_unidades(usuario_id,unidade_id,atribuido_por)
      select p_usuario,u.unidade_id,p_ator from unnest(v_unidades) with ordinality u(unidade_id,ordem) order by u.ordem;
  end if;
  -- Qualquer falha de insert ou auditoria reverte também o delete anterior.
  insert into public.app_auditoria_permissoes(ator_usuario_id,alvo_usuario_id,acao,entidade,entidade_id,antes,depois,metadata)
    values(p_ator,p_usuario,'alterar_unidades_usuario','app_usuarios_unidades',p_usuario,
      jsonb_build_object('unidade_ids',v_antes),jsonb_build_object('unidade_ids',to_jsonb(v_unidades)),
      jsonb_build_object('usuario_email',v_usuario.email));
  return jsonb_build_object('ok',true);
end $f$;
revoke all on function permissoes_privado.substituir_unidades_usuario_legado(uuid,uuid,uuid[]) from public,anon,authenticated;
grant execute on function permissoes_privado.substituir_unidades_usuario_legado(uuid,uuid,uuid[]) to service_role;

create function public.substituir_unidades_usuario_legado(p_ator uuid,p_usuario uuid,p_unidades uuid[])
returns jsonb language sql security invoker set search_path='' as $f$
  select permissoes_privado.substituir_unidades_usuario_legado(p_ator,p_usuario,p_unidades);
$f$;
revoke all on function public.substituir_unidades_usuario_legado(uuid,uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.substituir_unidades_usuario_legado(uuid,uuid,uuid[]) to service_role;
