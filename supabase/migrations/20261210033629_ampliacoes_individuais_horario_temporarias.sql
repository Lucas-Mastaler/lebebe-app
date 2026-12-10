-- D-026: proposta aditiva, sem população/ativação ou consumidor operacional.
-- IDs são de usuarios_permitidos, não de auth.users. Sem schema C ou bootstrap.
alter table public.app_janelas_acesso_usuario
  add column vigencia_inicio date,
  add column vigencia_fim date,
  add column autorizado_por uuid,
  add column autorizado_em timestamptz,
  add column revogado_em timestamptz,
  add constraint app_janelas_usuario_autorizador_fk foreign key(autorizado_por)
    references public.usuarios_permitidos(id) on delete restrict,
  add constraint app_janelas_usuario_contrato_temporal_check check (
    ((vigencia_inicio is null and vigencia_fim is null and autorizado_por is null and autorizado_em is null)
      or (vigencia_inicio is not null and vigencia_fim is not null and autorizado_por is not null
        and autorizado_em is not null and vigencia_fim>=vigencia_inicio))
    and (revogado_em is null or (not ativo and (autorizado_em is null or revogado_em>=autorizado_em)))
  );

create function public.consultar_ampliacoes_horario_usuario(p_ator uuid,p_usuario uuid)
returns jsonb language plpgsql security invoker set search_path='' set timezone='UTC' as $f$
declare
  v_role text; v_ator_ativo boolean; v_usuario_ativo boolean; v_perfil uuid; v_perfil_ativo boolean;
  v_agora timestamptz; v_local timestamp; v_linhas jsonb; v_resposta jsonb;
begin
  if p_ator is null or p_usuario is null then raise exception using errcode='22023',message='ampliacao_parametros_invalidos';end if;
  perform 1 from public.usuarios_permitidos u where u.id in (p_ator,p_usuario) order by u.id for share;
  select role,ativo into v_role,v_ator_ativo from public.usuarios_permitidos where id=p_ator;
  if not found or not v_ator_ativo or (v_role<>'superadmin' and p_ator<>p_usuario) then
    raise exception using errcode='42501',message='ampliacao_acesso_negado';
  end if;
  select ativo into v_usuario_ativo from public.usuarios_permitidos where id=p_usuario;
  if not found then raise exception using errcode='P0002',message='ampliacao_usuario_nao_encontrado';end if;
  perform 1 from public.app_usuarios_perfis x where x.usuario_id=p_usuario for share;
  select perfil_id into v_perfil from public.app_usuarios_perfis where usuario_id=p_usuario;
  select ativo into v_perfil_ativo from public.app_perfis_acesso where id=v_perfil for share;
  v_perfil_ativo:=coalesce(v_perfil_ativo,false);
  v_agora:=clock_timestamp();v_local:=v_agora at time zone 'America/Sao_Paulo';
  -- Revisão exclui relógio/flags calculadas. Ambos agregados usam a mesma leitura.
  with dados as (
    select j.*, (j.vigencia_inicio is not null and j.vigencia_fim is not null
      and j.autorizado_por is not null and j.autorizado_em is not null) contrato_completo
    from public.app_janelas_acesso_usuario j where j.usuario_id=p_usuario
  ) select coalesce(jsonb_agg(to_jsonb(d)-'contrato_completo' order by d.id),'[]'::jsonb),
      coalesce(jsonb_agg((to_jsonb(d)-'contrato_completo')||jsonb_build_object(
        'contrato_temporal_completo',d.contrato_completo,
        'vigente',coalesce(v_usuario_ativo and v_perfil_ativo and d.contrato_completo and d.ativo
          and d.revogado_em is null and d.autorizado_em<=v_agora and d.timezone='America/Sao_Paulo'
          and v_local::date between d.vigencia_inicio and d.vigencia_fim
          and extract(dow from v_local)::smallint=any(d.dias_semana)
          and v_local::time>=d.hora_inicio and v_local::time<d.hora_fim,false)) order by d.id),'[]'::jsonb)
    into v_linhas,v_resposta from dados d;
  return jsonb_build_object('usuario_id',p_usuario,'usuario_ativo',v_usuario_ativo,'perfil_ativo',v_perfil_ativo,
    'referencia',v_agora,'revisao',encode(sha256(convert_to(v_linhas::text,'UTF8')),'hex'),'janelas',v_resposta);
end $f$;
revoke all on function public.consultar_ampliacoes_horario_usuario(uuid,uuid) from public,anon,authenticated;
grant execute on function public.consultar_ampliacoes_horario_usuario(uuid,uuid) to service_role;

create function public.operar_ampliacao_horario_usuario(
  p_ator uuid,p_usuario uuid,p_operacao text,p_janela uuid,p_dados jsonb,p_revisao_esperada text
) returns jsonb language plpgsql security invoker set search_path='' set timezone='UTC' as $f$
declare
  v_role text;v_ator_ativo boolean;v_usuario_ativo boolean;v_perfil uuid;v_perfil_ativo boolean;
  v_snapshot jsonb;v_antes jsonb;v_depois jsonb;v_linha public.app_janelas_acesso_usuario%rowtype;
  v_existe boolean;v_dia jsonb;v_num numeric;v_dias smallint[]:='{}'::smallint[];
  v_inicio date;v_fim date;v_hora_inicio time;v_hora_fim time;
begin
  if p_ator is null or p_usuario is null or p_janela is null or p_operacao is null
    or p_operacao not in ('criar','alterar','revogar') or p_revisao_esperada is null
    or p_revisao_esperada !~ '^[a-f0-9]{64}$' then
    raise exception using errcode='22023',message='ampliacao_parametros_invalidos';
  end if;
  -- Mesma ordem de vínculo/unidades: usuários, vínculo, perfil, linhas por ID.
  perform 1 from public.usuarios_permitidos u where u.id in (p_ator,p_usuario) order by u.id for update;
  select role,ativo into v_role,v_ator_ativo from public.usuarios_permitidos where id=p_ator;
  if not found or not v_ator_ativo or v_role<>'superadmin' then
    raise exception using errcode='42501',message='ampliacao_acesso_negado';
  end if;
  select ativo into v_usuario_ativo from public.usuarios_permitidos where id=p_usuario;
  if not found then raise exception using errcode='P0002',message='ampliacao_usuario_nao_encontrado';end if;
  perform 1 from public.app_usuarios_perfis x where x.usuario_id=p_usuario for update;
  select perfil_id into v_perfil from public.app_usuarios_perfis where usuario_id=p_usuario;
  select ativo into v_perfil_ativo from public.app_perfis_acesso where id=v_perfil for update;
  if p_operacao<>'revogar' and (not v_usuario_ativo or not coalesce(v_perfil_ativo,false)) then
    raise exception using errcode='P0001',message='ampliacao_cadastro_inativo';
  end if;
  perform 1 from public.app_janelas_acesso_usuario j where j.usuario_id=p_usuario order by j.id for update;
  v_snapshot:=public.consultar_ampliacoes_horario_usuario(p_ator,p_usuario);
  if v_snapshot->>'revisao'<>p_revisao_esperada then raise exception using errcode='40001',message='ampliacao_conflito_revisao';end if;
  select * into v_linha from public.app_janelas_acesso_usuario where id=p_janela and usuario_id=p_usuario;
  v_existe:=found;v_antes:=case when v_existe then to_jsonb(v_linha) else null end;

  if p_operacao='revogar' then
    if p_dados is not null then raise exception using errcode='22023',message='ampliacao_parametros_invalidos';end if;
    if not v_existe then raise exception using errcode='P0002',message='ampliacao_nao_encontrada';end if;
    if v_linha.revogado_em is not null then return v_snapshot;end if;
    -- Legado pode ser retirado sem fabricar vigência/autorização que nunca teve.
    update public.app_janelas_acesso_usuario set ativo=false,revogado_em=clock_timestamp() where id=p_janela;
  else
    if p_operacao='criar' and v_existe then raise exception using errcode='23505',message='ampliacao_identificador_ocupado';end if;
    if p_operacao='alterar' then
      if not v_existe then raise exception using errcode='P0002',message='ampliacao_nao_encontrada';end if;
      if v_linha.vigencia_inicio is null then raise exception using errcode='22023',message='ampliacao_legada_sem_contrato';end if;
      if not v_linha.ativo or v_linha.revogado_em is not null then raise exception using errcode='P0001',message='ampliacao_revogada';end if;
    end if;
    if p_dados is null or jsonb_typeof(p_dados)<>'object' then raise exception using errcode='22023',message='ampliacao_parametros_invalidos';end if;
    if exists(select 1 from jsonb_object_keys(p_dados) k where k not in ('diasSemana','horaInicio','horaFim','vigenciaInicio','vigenciaFim'))
      or jsonb_typeof(p_dados->'diasSemana') is distinct from 'array'
      or jsonb_typeof(p_dados->'horaInicio') is distinct from 'string' or jsonb_typeof(p_dados->'horaFim') is distinct from 'string'
      or jsonb_typeof(p_dados->'vigenciaInicio') is distinct from 'string' or jsonb_typeof(p_dados->'vigenciaFim') is distinct from 'string' then
      raise exception using errcode='22023',message='ampliacao_parametros_invalidos';
    end if;
    if jsonb_array_length(p_dados->'diasSemana') not between 1 and 7
      or (p_dados->>'vigenciaInicio') !~ '^\d{4}-\d{2}-\d{2}$' or (p_dados->>'vigenciaFim') !~ '^\d{4}-\d{2}-\d{2}$'
      or (p_dados->>'horaInicio') !~ '^(([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?|24:00(:00)?)$'
      or (p_dados->>'horaFim') !~ '^(([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?|24:00(:00)?)$' then
      raise exception using errcode='22023',message='ampliacao_parametros_invalidos';
    end if;
    for v_dia in select value from jsonb_array_elements(p_dados->'diasSemana') loop
      if jsonb_typeof(v_dia)<>'number' then raise exception using errcode='22023',message='ampliacao_parametros_invalidos';end if;
      v_num:=(v_dia#>>'{}')::numeric;
      if v_num<>trunc(v_num) or v_num<0 or v_num>6 then raise exception using errcode='22023',message='ampliacao_parametros_invalidos';end if;
      v_dias:=array_append(v_dias,v_num::smallint);
    end loop;
    select array_agg(distinct d order by d) into v_dias from unnest(v_dias) d;
    begin
      v_inicio:=(p_dados->>'vigenciaInicio')::date;v_fim:=(p_dados->>'vigenciaFim')::date;
      v_hora_inicio:=(p_dados->>'horaInicio')::time;v_hora_fim:=(p_dados->>'horaFim')::time;
    exception when invalid_datetime_format or datetime_field_overflow then
      raise exception using errcode='22023',message='ampliacao_parametros_invalidos';
    end;
    if v_fim<v_inicio or v_hora_fim<=v_hora_inicio then raise exception using errcode='22023',message='ampliacao_parametros_invalidos';end if;
    if p_operacao='criar' then
      insert into public.app_janelas_acesso_usuario(id,usuario_id,dias_semana,hora_inicio,hora_fim,timezone,ativo,
        vigencia_inicio,vigencia_fim,autorizado_por,autorizado_em)
        values(p_janela,p_usuario,v_dias,v_hora_inicio,v_hora_fim,'America/Sao_Paulo',true,v_inicio,v_fim,p_ator,clock_timestamp());
    else
      -- Save normal preserva ID; histórico anterior permanece na auditoria.
      update public.app_janelas_acesso_usuario set dias_semana=v_dias,hora_inicio=v_hora_inicio,hora_fim=v_hora_fim,
        timezone='America/Sao_Paulo',vigencia_inicio=v_inicio,vigencia_fim=v_fim,autorizado_por=p_ator,autorizado_em=clock_timestamp()
        where id=p_janela;
    end if;
  end if;
  select to_jsonb(j) into v_depois from public.app_janelas_acesso_usuario j where j.id=p_janela;
  insert into public.app_auditoria_permissoes(ator_usuario_id,alvo_usuario_id,acao,entidade,entidade_id,antes,depois,metadata)
    values(p_ator,p_usuario,case p_operacao when 'criar' then 'criar_ampliacao_horario' when 'alterar' then 'alterar_ampliacao_horario' else 'revogar_ampliacao_horario' end,
      'app_janelas_acesso_usuario',p_janela,v_antes,v_depois,jsonb_build_object('revisao_antes',p_revisao_esperada));
  return public.consultar_ampliacoes_horario_usuario(p_ator,p_usuario);
end $f$;
revoke all on function public.operar_ampliacao_horario_usuario(uuid,uuid,text,uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.operar_ampliacao_horario_usuario(uuid,uuid,text,uuid,jsonb,text) to service_role;
