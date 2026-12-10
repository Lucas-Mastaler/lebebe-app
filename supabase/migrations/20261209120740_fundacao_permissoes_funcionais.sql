-- 1. Estruturas aditivas. Não modifica políticas, módulos ou concessões antigas.
create schema if not exists permissoes_privado;
revoke all on schema permissoes_privado from public, anon, authenticated;
grant usage on schema permissoes_privado to service_role;

create table public.app_permissoes (
  chave text primary key check (chave ~ '^[a-z_]+\.[a-z_]+$'),
  nome text not null,
  descricao text not null,
  modulo_id uuid references public.app_modulos(id) on delete restrict,
  categoria text not null check (categoria in ('consulta','acao','sensivel')),
  sensibilidade text not null check (sensibilidade in ('normal','custo_interno','conteudo_restrito')),
  ordem integer not null,
  entradas jsonb not null check (jsonb_typeof(entradas) = 'array' and jsonb_array_length(entradas)>0),
  versao_catalogo integer not null check (versao_catalogo > 0),
  ativo boolean not null default true
);
create index app_permissoes_modulo_idx on public.app_permissoes(modulo_id);

create table public.app_permissoes_funcionais_perfil (
  perfil_id uuid not null references public.app_perfis_acesso(id) on delete restrict,
  permissao_chave text not null references public.app_permissoes(chave) on delete restrict,
  permitido boolean not null,
  primary key (perfil_id, permissao_chave)
);
create index app_permissoes_funcionais_perfil_chave_idx on public.app_permissoes_funcionais_perfil(permissao_chave);
create table public.app_permissoes_funcionais_usuario (
  usuario_id uuid not null references public.usuarios_permitidos(id) on delete restrict,
  permissao_chave text not null references public.app_permissoes(chave) on delete restrict,
  permitido boolean not null,
  primary key (usuario_id, permissao_chave)
);
create index app_permissoes_funcionais_usuario_chave_idx on public.app_permissoes_funcionais_usuario(permissao_chave);

create table public.app_permissoes_versoes (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid references public.app_perfis_acesso(id) on delete restrict,
  usuario_id uuid references public.usuarios_permitidos(id) on delete restrict,
  versao bigint not null default 0 check (versao >= 0 and versao <= 9007199254740991),
  check ((perfil_id is not null)::int + (usuario_id is not null)::int = 1),
  unique nulls not distinct (perfil_id,usuario_id)
);
create index app_permissoes_versoes_usuario_idx on public.app_permissoes_versoes(usuario_id) where usuario_id is not null;

create table public.app_permissoes_auditoria (
  id uuid primary key default gen_random_uuid(),
  configuracao_id uuid not null references public.app_permissoes_versoes(id) on delete restrict,
  ator_usuario_id uuid not null references public.usuarios_permitidos(id) on delete restrict,
  antes jsonb not null,
  depois jsonb not null,
  adicionadas text[] not null,
  removidas text[] not null,
  versao_anterior bigint not null,
  versao_resultante bigint not null,
  criado_em timestamptz not null default now(),
  check (versao_anterior >= 0 and versao_resultante = versao_anterior + 1),
  unique (configuracao_id,versao_resultante)
);
create index app_permissoes_auditoria_ator_idx on public.app_permissoes_auditoria(ator_usuario_id);

create table public.app_permissoes_migracao (
  modulo_id uuid primary key references public.app_modulos(id) on delete restrict,
  modo text not null default 'legado' check (modo in ('legado','comparacao','aplicacao')),
  versao bigint not null default 0 check (versao >= 0),
  constraint app_permissoes_fundacao_sem_aplicacao check (modo <> 'aplicacao')
);

-- 2. Server-only: leitura de serviço; escritas somente por RPC transacional.
do $bloco$
declare t text;
begin
  foreach t in array array['app_permissoes','app_permissoes_funcionais_perfil','app_permissoes_funcionais_usuario','app_permissoes_versoes','app_permissoes_auditoria','app_permissoes_migracao'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role',t);
    execute format('grant select on public.%I to service_role',t);
  end loop;
end $bloco$;

-- 3. Definer privado mínimo: o serviço fornece ator já autenticado no servidor.
-- Não usa user_metadata nem recebe estado anterior/versão resultante do cliente.
create function permissoes_privado.alterar_permissoes_funcionais(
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
revoke all on function permissoes_privado.alterar_permissoes_funcionais(uuid,text,uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function permissoes_privado.alterar_permissoes_funcionais(uuid,text,uuid,bigint,jsonb) to service_role;

create function public.alterar_permissoes_funcionais(p_ator uuid,p_tipo text,p_alvo uuid,p_versao_esperada bigint,p_concessoes jsonb)
returns bigint language sql security invoker set search_path='' as $funcao$
  select permissoes_privado.alterar_permissoes_funcionais(p_ator,p_tipo,p_alvo,p_versao_esperada,p_concessoes);
$funcao$;
revoke all on function public.alterar_permissoes_funcionais(uuid,text,uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.alterar_permissoes_funcionais(uuid,text,uuid,bigint,jsonb) to service_role;

-- 4. Todos os módulos começam legados. Zero concessões funcionais ou versões.
insert into public.app_permissoes_migracao(modulo_id) select id from public.app_modulos;

-- 5. Snapshot de uma única instrução SQL, consistente e sem PII.
create function public.consultar_contexto_permissoes(p_usuario uuid)
returns jsonb language sql stable security invoker set search_path='' as $funcao$
  with base as (
    select u.id, u.ativo, u.role, p.id perfil_id,p.chave perfil_chave,p.ativo perfil_ativo
    from public.usuarios_permitidos u
    left join public.app_usuarios_perfis up on up.usuario_id=u.id
    left join public.app_perfis_acesso p on p.id=up.perfil_id
    where u.id=p_usuario
  ), dados as (
    select jsonb_build_object(
      'usuario',jsonb_build_object('ativo',b.ativo,'superadmin',b.role='superadmin'),
      'perfil',case when b.perfil_id is not null then jsonb_build_object('chave',b.perfil_chave,'ativo',b.perfil_ativo) end,
      'registradas',coalesce((select jsonb_agg(chave order by chave) from public.app_permissoes where ativo),'[]'::jsonb),
      'perfilConcessoes',coalesce((select jsonb_object_agg(permissao_chave,permitido) from public.app_permissoes_funcionais_perfil where perfil_id=b.perfil_id),'{}'::jsonb),
      'excecoes',coalesce((select jsonb_object_agg(permissao_chave,permitido) from public.app_permissoes_funcionais_usuario where usuario_id=b.id),'{}'::jsonb),
      'modulos',coalesce((select jsonb_object_agg(m.chave,jsonb_build_object('ativo',m.ativo,'somenteSuperadmin',m.somente_superadmin,
        'modo',coalesce(mig.modo,'legado'),
        'permitido',case when b.role='superadmin' then true when m.somente_superadmin then false when m.publico then true
          else coalesce(pu.permitido,coalesce(b.perfil_ativo,false) and coalesce(pp.permitido,false)) end))
        from public.app_modulos m
        left join public.app_permissoes_migracao mig on mig.modulo_id=m.id
        left join public.app_permissoes_usuario pu on pu.modulo_id=m.id and pu.usuario_id=b.id
        left join public.app_permissoes_perfil pp on pp.modulo_id=m.id and pp.perfil_id=b.perfil_id),'{}'::jsonb),
      'versoes',jsonb_build_array(
        coalesce((select versao from public.app_permissoes_versoes where perfil_id=b.perfil_id),0),
        coalesce((select versao from public.app_permissoes_versoes where usuario_id=b.id),0))
    ) contexto from base b
  ) select contexto || jsonb_build_object('versao',md5(contexto::text)) from dados;
$funcao$;
revoke all on function public.consultar_contexto_permissoes(uuid) from public,anon,authenticated;
grant execute on function public.consultar_contexto_permissoes(uuid) to service_role;
