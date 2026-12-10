-- Correção aditiva da fundação; ensaiada localmente, sem concessões ou ativação.
-- OR entre entradas, AND dentro da entrada; preferência pelo mesmo contexto.
create function permissoes_privado.dependencias_satisfeitas(
  p_chave text,p_concessoes jsonb,p_modulo text,p_rota text,p_pilha text[]
) returns boolean language plpgsql stable security invoker set search_path='' as $funcao$
declare v_entradas jsonb; v_entrada jsonb; v_dep text; v_ok boolean; v_opcoes jsonb;
begin
  if p_chave=any(p_pilha) then return false; end if;
  if coalesce(p_concessoes->p_chave,'false'::jsonb) <> 'true'::jsonb then
    if p_chave <> 'hub_vendas_recuperacao.visualizar' or not exists (
      select 1 from jsonb_each(p_concessoes) e join public.app_permissoes p on p.chave=e.key and p.ativo
      where e.value='true'::jsonb and p.chave like 'hub_vendas_gestao.%'
    ) then return false; end if;
  end if;
  select entradas into v_entradas from public.app_permissoes where chave=p_chave and ativo;
  if v_entradas is null then return false; end if;
  select jsonb_agg(e) into v_opcoes from jsonb_array_elements(v_entradas) e where e->>'modulo'=p_modulo and e->>'rota'=p_rota;
  if v_opcoes is null then select jsonb_agg(e) into v_opcoes from jsonb_array_elements(v_entradas) e where e->>'modulo'=p_modulo; end if;
  v_opcoes := coalesce(v_opcoes,v_entradas);
  for v_entrada in select value from jsonb_array_elements(v_opcoes) loop
    v_ok := true;
    for v_dep in select jsonb_array_elements_text(v_entrada->'dependencias') loop
      if not permissoes_privado.dependencias_satisfeitas(v_dep,p_concessoes,v_entrada->>'modulo',v_entrada->>'rota',p_pilha||p_chave) then
        v_ok := false; exit;
      end if;
    end loop;
    if v_ok then return true; end if;
  end loop;
  return false;
end $funcao$;
revoke all on function permissoes_privado.dependencias_satisfeitas(text,jsonb,text,text,text[]) from public,anon,authenticated;
grant execute on function permissoes_privado.dependencias_satisfeitas(text,jsonb,text,text,text[]) to service_role;

create or replace function permissoes_privado.alterar_permissoes_funcionais(
  p_ator uuid, p_tipo text, p_alvo uuid, p_versao_esperada bigint, p_concessoes jsonb
) returns bigint language plpgsql security definer set search_path = '' as $funcao$
declare
  v_config public.app_permissoes_versoes%rowtype;
  v_antes jsonb; v_depois jsonb; v_adicionadas text[]; v_removidas text[];
begin
  if not exists (select 1 from public.usuarios_permitidos where id=p_ator and ativo and role='superadmin') then
    raise exception using errcode='42501', message='ator_nao_autorizado';
  end if;
  if p_tipo is null or p_tipo not in ('perfil','usuario') or p_versao_esperada is null or p_versao_esperada < 0
    or p_concessoes is null or jsonb_typeof(p_concessoes) <> 'object' then
    raise exception using errcode='22023', message='contrato_invalido';
  end if;
  if p_tipo='perfil' then
    perform 1 from public.app_perfis_acesso where id=p_alvo for update;
  else
    perform 1 from public.usuarios_permitidos where id=p_alvo for update;
  end if;
  if not found then raise exception using errcode='22023', message='alvo_inexistente'; end if;
  if exists (select 1 from jsonb_each(p_concessoes) e left join public.app_permissoes p on p.chave=e.key
    where p.chave is null or not p.ativo or jsonb_typeof(e.value) <> 'boolean') then
    raise exception using errcode='22023', message='concessao_invalida';
  end if;
  -- Valida o conjunto efetivo; overrides não precisam duplicar concessões do perfil.
  if p_tipo='perfil' then
    v_depois := p_concessoes;
  else
    select coalesce(jsonb_object_agg(fp.permissao_chave,fp.permitido),'{}'::jsonb) into v_depois
    from public.app_usuarios_perfis up join public.app_perfis_acesso p on p.id=up.perfil_id and p.ativo
    join public.app_permissoes_funcionais_perfil fp on fp.perfil_id=p.id where up.usuario_id=p_alvo;
    v_depois := v_depois || p_concessoes;
  end if;
  if exists (select 1 from jsonb_each(v_depois) e where e.value='true'::jsonb
    and not permissoes_privado.dependencias_satisfeitas(e.key,v_depois,null,null,'{}'::text[])) then
    raise exception using errcode='22023', message='dependencias_invalidas';
  end if;
  insert into public.app_permissoes_versoes(perfil_id,usuario_id)
    values(case when p_tipo='perfil' then p_alvo end,case when p_tipo='usuario' then p_alvo end)
    on conflict (perfil_id,usuario_id) do nothing;
  select * into strict v_config from public.app_permissoes_versoes
    where (p_tipo='perfil' and perfil_id=p_alvo) or (p_tipo='usuario' and usuario_id=p_alvo) for update;
  if v_config.versao <> p_versao_esperada then
    raise exception using errcode='40001', message='conflito_versao';
  end if;
  if p_tipo='perfil' then
    select coalesce(jsonb_object_agg(permissao_chave,permitido),'{}'::jsonb) into v_antes
      from public.app_permissoes_funcionais_perfil where perfil_id=p_alvo;
    delete from public.app_permissoes_funcionais_perfil where perfil_id=p_alvo;
    insert into public.app_permissoes_funcionais_perfil(perfil_id,permissao_chave,permitido)
      select p_alvo,key,value::boolean from jsonb_each_text(p_concessoes);
  else
    select coalesce(jsonb_object_agg(permissao_chave,permitido),'{}'::jsonb) into v_antes
      from public.app_permissoes_funcionais_usuario where usuario_id=p_alvo;
    delete from public.app_permissoes_funcionais_usuario where usuario_id=p_alvo;
    insert into public.app_permissoes_funcionais_usuario(usuario_id,permissao_chave,permitido)
      select p_alvo,key,value::boolean from jsonb_each_text(p_concessoes);
  end if;
  v_depois := p_concessoes;
  select coalesce(array_agg(key order by key),'{}') into v_adicionadas
    from jsonb_each(v_depois) where value='true'::jsonb and (v_antes->key) is distinct from 'true'::jsonb;
  select coalesce(array_agg(key order by key),'{}') into v_removidas
    from jsonb_each(v_antes) where value='true'::jsonb and (v_depois->key) is distinct from 'true'::jsonb;
  update public.app_permissoes_versoes set versao=versao+1 where id=v_config.id;
  insert into public.app_permissoes_auditoria(configuracao_id,ator_usuario_id,antes,depois,adicionadas,removidas,versao_anterior,versao_resultante)
    values(v_config.id,p_ator,v_antes,v_depois,v_adicionadas,v_removidas,v_config.versao,v_config.versao+1);
  return v_config.versao+1;
end $funcao$;
