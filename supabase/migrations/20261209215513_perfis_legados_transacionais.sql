-- CON-001 parcial: somente permissões e janelas de perfil do editor legado.
-- Revisão SHA-256 por estado/recurso (não é contador monotônico). Sem revisão,
-- clientes antigos têm atomicidade, mas não proteção contra lost update.
-- Não altera regras D-004, grants/policies existentes ou outras rotas de usuário.
create function permissoes_privado.estado_perfil_legado(p_perfil uuid,p_recurso text)
returns jsonb language sql stable security invoker set search_path='' as $f$
  select jsonb_build_object('perfil',jsonb_build_object('id',p.id,'chave',p.chave,'nome',p.nome,'ativo',p.ativo)) ||
    case p_recurso when 'permissoes' then jsonb_build_object(
      'permissoes',coalesce((select jsonb_agg(jsonb_build_object('modulo_id',x.modulo_id,'permitido',x.permitido) order by x.modulo_id)
        from public.app_permissoes_perfil x where x.perfil_id=p.id),'[]'::jsonb),
      'modulos',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'chave',m.chave,'nome',m.nome,'rota_base',m.rota_base,'categoria',m.categoria,'ordem',m.ordem) order by m.ordem asc nulls last,m.nome,m.id)
        from public.app_modulos m where m.ativo and not m.publico and not m.somente_superadmin),'[]'::jsonb))
    else jsonb_build_object('janelas',coalesce((select jsonb_agg(jsonb_build_object('id',j.id,'tipo',j.tipo,'ativo',j.ativo,
      'hora_inicio',j.hora_inicio,'hora_fim',j.hora_fim,'timezone',j.timezone) order by j.tipo)
      from public.app_janelas_acesso_perfil j where j.perfil_id=p.id),'[]'::jsonb)) end
  from public.app_perfis_acesso p where p.id=p_perfil;
$f$;
revoke all on function permissoes_privado.estado_perfil_legado(uuid,text) from public,anon,authenticated;
grant execute on function permissoes_privado.estado_perfil_legado(uuid,text) to service_role;

create function permissoes_privado.operar_perfil_legado(
  p_ator uuid,p_perfil uuid,p_recurso text,p_itens jsonb default null,p_revisao_esperada text default null
) returns jsonb language plpgsql security invoker set search_path='' as $f$
declare
  v_perfil public.app_perfis_acesso%rowtype;
  v_antes jsonb;
  v_depois jsonb;
  v_revisao text;
  v_nova_revisao text;
  v_item jsonb;
  v_modulo uuid;
  v_antes_audit jsonb;
  v_depois_audit jsonb;
begin
  if p_perfil is null or p_ator is null or p_recurso is null or p_recurso not in ('permissoes','janelas') then
    raise exception using errcode='22023',message='perfil_legado_parametros_invalidos';
  end if;
  -- Revalida o ator no banco e impede desativação/retirada da role durante a transação.
  perform 1 from public.usuarios_permitidos u where u.id=p_ator and u.ativo and u.role='superadmin' for share;
  if not found then raise exception using errcode='42501',message='perfil_legado_ator_invalido'; end if;
  -- Lock comum para as duas operações e leituras coerentes neste conjunto de RPCs.
  select * into v_perfil from public.app_perfis_acesso where id=p_perfil for update;
  if not found then raise exception using errcode='P0002',message='perfil_legado_nao_encontrado'; end if;
  v_antes := permissoes_privado.estado_perfil_legado(p_perfil,p_recurso);
  v_revisao := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_recurso||':'||v_antes::text,'UTF8')),'hex');
  if p_itens is null then return v_antes||jsonb_build_object('revisao',v_revisao); end if;
  if not v_perfil.ativo then raise exception using errcode='P0001',message='perfil_legado_inativo'; end if;
  if jsonb_typeof(p_itens) is distinct from 'array' then
    raise exception using errcode='22023',message='perfil_legado_itens_invalidos';
  end if;
  if jsonb_array_length(p_itens)=0 then raise exception using errcode='22023',message='perfil_legado_itens_vazios'; end if;
  if p_revisao_esperada is not null and p_revisao_esperada !~ '^[a-f0-9]{64}$' then
    raise exception using errcode='22023',message='perfil_legado_revisao_invalida';
  end if;
  if p_revisao_esperada is not null and p_revisao_esperada<>v_revisao then
    raise exception using errcode='40001',message='perfil_legado_conflito_revisao';
  end if;

  if p_recurso='permissoes' then
    for v_item in select value from jsonb_array_elements(p_itens) loop
      if jsonb_typeof(v_item->'moduloId') is distinct from 'string' or jsonb_typeof(v_item->'permitido') is distinct from 'boolean' then
        raise exception using errcode='22023',message='perfil_legado_permissao_invalida';
      end if;
      v_modulo := (v_item->>'moduloId')::uuid;
      perform 1 from public.app_modulos m where m.id=v_modulo and m.ativo and not m.publico and not m.somente_superadmin for share;
      if not found then raise exception using errcode='22023',message='perfil_legado_modulo_invalido'; end if;
    end loop;
    -- Upsert parcial idêntico ao legado: módulos ausentes não são apagados.
    insert into public.app_permissoes_perfil(perfil_id,modulo_id,permitido)
      select p_perfil,(x->>'moduloId')::uuid,(x->>'permitido')::boolean from jsonb_array_elements(p_itens) x
      on conflict(perfil_id,modulo_id) do update set permitido=excluded.permitido;
    v_antes_audit := jsonb_build_object('permissoes',v_antes->'permissoes');
    v_depois_audit := jsonb_build_object('permissoes',(select jsonb_agg(jsonb_build_object('modulo_id',x->>'moduloId','permitido',x->'permitido')) from jsonb_array_elements(p_itens) x));
  else
    for v_item in select value from jsonb_array_elements(p_itens) loop
      if jsonb_typeof(v_item) is distinct from 'object' or (v_item->>'tipo') is null
        or (v_item->>'tipo') not in ('seg_sex','sabado','domingo') or jsonb_typeof(v_item->'ativo') is distinct from 'boolean' then
        raise exception using errcode='22023',message='perfil_legado_janela_invalida';
      end if;
      if (v_item->>'ativo')::boolean and (
        jsonb_typeof(v_item->'horaInicio') is distinct from 'string' or coalesce(btrim(v_item->>'horaInicio'),'')=''
        or jsonb_typeof(v_item->'horaFim') is distinct from 'string' or coalesce(btrim(v_item->>'horaFim'),'')=''
        or (v_item->>'horaFim') collate "C" <= (v_item->>'horaInicio') collate "C") then
        raise exception using errcode='22023',message='perfil_legado_horas_invalidas';
      end if;
    end loop;
    if (select count(*)<>count(distinct x->>'tipo') from jsonb_array_elements(p_itens) x) then
      raise exception using errcode='22023',message='perfil_legado_tipos_duplicados';
    end if;
    insert into public.app_janelas_acesso_perfil(perfil_id,tipo,ativo,hora_inicio,hora_fim,timezone)
      select p_perfil,x->>'tipo',(x->>'ativo')::boolean,
        case when (x->>'ativo')::boolean then (x->>'horaInicio')::time else null end,
        case when (x->>'ativo')::boolean then (x->>'horaFim')::time else null end,
        case when jsonb_typeof(x->'timezone')='string' and btrim(x->>'timezone')<>'' then x->>'timezone' else 'America/Sao_Paulo' end
      from jsonb_array_elements(p_itens) x
      on conflict(perfil_id,tipo) do update set ativo=excluded.ativo,hora_inicio=excluded.hora_inicio,hora_fim=excluded.hora_fim,timezone=excluded.timezone;
    v_antes_audit := jsonb_build_object('janelas',(select coalesce(jsonb_agg(x-'id'),'[]'::jsonb) from jsonb_array_elements(v_antes->'janelas') x));
    v_depois_audit := jsonb_build_object('janelas',(select jsonb_agg(jsonb_build_object('tipo',x->>'tipo','ativo',x->'ativo',
      'hora_inicio',case when (x->>'ativo')::boolean then x->>'horaInicio' else null end,
      'hora_fim',case when (x->>'ativo')::boolean then x->>'horaFim' else null end)) from jsonb_array_elements(p_itens) x));
  end if;
  v_depois := permissoes_privado.estado_perfil_legado(p_perfil,p_recurso);
  v_nova_revisao := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_recurso||':'||v_depois::text,'UTF8')),'hex');
  -- Qualquer falha de auditoria aborta também o upsert; nunca há sucesso parcial.
  insert into public.app_auditoria_permissoes(ator_usuario_id,alvo_usuario_id,acao,entidade,entidade_id,antes,depois,metadata)
    values(p_ator,null,case p_recurso when 'permissoes' then 'atualizar_permissoes_perfil' else 'atualizar_janelas_perfil' end,
      case p_recurso when 'permissoes' then 'app_permissoes_perfil' else 'app_janelas_acesso_perfil' end,p_perfil,v_antes_audit,v_depois_audit,
      jsonb_build_object('perfil_chave',v_perfil.chave,'perfil_nome',v_perfil.nome,'revisao_antes',v_revisao,'revisao_depois',v_nova_revisao,
        'controle_concorrencia',case when p_revisao_esperada is null then 'legado_sem_revisao' else 'revisao_esperada' end));
  return v_depois||jsonb_build_object('revisao',v_nova_revisao);
end $f$;
revoke all on function permissoes_privado.operar_perfil_legado(uuid,uuid,text,jsonb,text) from public,anon,authenticated;
grant execute on function permissoes_privado.operar_perfil_legado(uuid,uuid,text,jsonb,text) to service_role;

create function public.operar_perfil_legado(p_ator uuid,p_perfil uuid,p_recurso text,p_itens jsonb default null,p_revisao_esperada text default null)
returns jsonb language sql security invoker set search_path='' as $f$
  select permissoes_privado.operar_perfil_legado(p_ator,p_perfil,p_recurso,p_itens,p_revisao_esperada);
$f$;
revoke all on function public.operar_perfil_legado(uuid,uuid,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.operar_perfil_legado(uuid,uuid,text,jsonb,text) to service_role;
