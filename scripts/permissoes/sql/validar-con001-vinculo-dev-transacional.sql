-- ENSAIO EXCLUSIVO DEV: executado via MCP em09/12/2026 local, com ROLLBACK.
-- Destino exclusivo: DEV lwsahhiivxewvwlctppx, após revisão/aplicação da
-- migration 20261209235741. Nunca usar em PROD. Executar inteiro na mesma sessão.
-- Sem Auth, convites, usuários reais, modos globais ou DDL/triggers compartilhados.
-- Não demonstra concorrência entre sessões nem falha de auditoria (ensaio PGlite separado).
begin;
set local statement_timeout = '15s';
set local lock_timeout = '3s';
set local role service_role;

do $ensaio$
declare
  ator constant uuid := 'b0f0d6c3-6bd0-49cb-a77f-57b6689ad125';
  alvo constant uuid := 'f144b8a8-0db9-437a-85a8-75f4038232e5';
  perfil_ator constant uuid := '53182d8f-1e17-495d-a1ca-0dad21f043f8';
  perfil_alvo constant uuid := 'c3ecfb63-cf9f-491b-b72b-22f633a812bc';
  modulo uuid;
  resultado jsonb;
  auditorias bigint;
  negada boolean;
  assinatura text;
begin
  if current_user <> 'service_role' then raise exception 'ensaio_role_invalida'; end if;
  foreach assinatura in array array[
    'public.operar_vinculo_perfil_legado(uuid,uuid,text,uuid)',
    'permissoes_privado.operar_vinculo_perfil_legado(uuid,uuid,text,uuid)'
  ] loop
    if to_regprocedure(assinatura) is null then raise exception 'ensaio_migration_ausente'; end if;
    if has_function_privilege('anon',assinatura,'EXECUTE')
      or has_function_privilege('authenticated',assinatura,'EXECUTE')
      or not has_function_privilege('service_role',assinatura,'EXECUTE') then
      raise exception 'ensaio_acl_invalida';
    end if;
    if not exists (select 1 from pg_proc where oid=to_regprocedure(assinatura)
      and not prosecdef and proconfig @> array['search_path=""']) then
      raise exception 'ensaio_contrato_funcao_invalido';
    end if;
  end loop;
  if exists(select 1 from public.usuarios_permitidos where id in (ator,alvo)
      or email in ('con001-vinculo-ator-b0f0d6c3@example.invalid','con001-vinculo-alvo-f144b8a8@example.invalid'))
    or exists(select 1 from public.app_perfis_acesso where id in (perfil_ator,perfil_alvo)
      or chave in ('fixture_con001_vinculo_53182d8f','fixture_con001_vinculo_c3ecfb63'))
    or exists(select 1 from public.app_auditoria_permissoes where ator_usuario_id in (ator,alvo)
      or alvo_usuario_id in (ator,alvo) or entidade_id in (perfil_ator,perfil_alvo)) then
    raise exception 'ensaio_colisao_fixture';
  end if;
  select id into modulo from public.app_modulos
    where chave='superadmin_usuarios' and ativo and not publico and not somente_superadmin;
  if not found then raise exception 'ensaio_modulo_incompativel_sem_alteracao'; end if;

  insert into public.usuarios_permitidos(id,email,role,ativo) values
    (ator,'con001-vinculo-ator-b0f0d6c3@example.invalid','user',true),
    (alvo,'con001-vinculo-alvo-f144b8a8@example.invalid','user',true);
  insert into public.app_perfis_acesso(id,chave,nome,ativo,sistema) values
    (perfil_ator,'fixture_con001_vinculo_53182d8f','Fixture CON001 delegado',true,false),
    (perfil_alvo,'fixture_con001_vinculo_c3ecfb63','Fixture CON001 operacional',true,false);
  insert into public.app_permissoes_perfil(perfil_id,modulo_id,permitido) values(perfil_ator,modulo,true);
  insert into public.app_usuarios_perfis(usuario_id,perfil_id,atribuido_por) values(ator,perfil_ator,ator);

  resultado := public.operar_vinculo_perfil_legado(ator,alvo,'atribuir',perfil_alvo);
  if resultado is distinct from '{"ok":true}'::jsonb then raise exception 'ensaio_atribuicao_sem_ok'; end if;
  if not exists(select 1 from public.app_usuarios_perfis
      where usuario_id=alvo and perfil_id=perfil_alvo and atribuido_por=ator)
    or not exists(select 1 from public.app_auditoria_permissoes
      where ator_usuario_id=ator and alvo_usuario_id=alvo and acao='atribuir_perfil'
        and entidade='app_usuarios_perfis' and entidade_id=perfil_alvo and antes is null
        and depois=jsonb_build_object('perfil_id',perfil_alvo,'perfil_chave','fixture_con001_vinculo_c3ecfb63')
        and metadata=jsonb_build_object('usuario_email','con001-vinculo-alvo-f144b8a8@example.invalid','perfil_nome','Fixture CON001 operacional')) then
    raise exception 'ensaio_atribuicao_ou_auditoria_incorreta';
  end if;
  -- Repetição mantém o sucesso/auditoria do cliente legado, sem idempotência nova.
  resultado := public.operar_vinculo_perfil_legado(ator,alvo,'atribuir',perfil_alvo);
  if resultado is distinct from '{"ok":true}'::jsonb then raise exception 'ensaio_repeticao_sem_ok'; end if;

  negada := false;
  begin
    perform public.operar_vinculo_perfil_legado(ator,alvo,'atribuir',perfil_ator);
  exception when sqlstate '42501' then
    if sqlerrm <> 'vinculo_perfil_administrativo' then raise; end if;
    negada := true;
  end;
  if not negada then raise exception 'ensaio_perfil_administrativo_permitido'; end if;
  negada := false;
  begin
    perform public.operar_vinculo_perfil_legado(ator,ator,'atribuir',perfil_alvo);
  exception when sqlstate '42501' then
    if sqlerrm <> 'vinculo_perfil_acesso_negado' then raise; end if;
    negada := true;
  end;
  if not negada then raise exception 'ensaio_autoalteracao_permitida'; end if;
  negada := false;
  begin
    perform public.operar_vinculo_perfil_legado(alvo,ator,'remover',null);
  exception when sqlstate '42501' then
    if sqlerrm <> 'vinculo_perfil_acesso_negado' then raise; end if;
    negada := true;
  end;
  if not negada then raise exception 'ensaio_ator_sem_concessao_permitido'; end if;
  select count(*) into auditorias from public.app_auditoria_permissoes where ator_usuario_id=ator;
  if auditorias<>2 or not exists(select 1 from public.app_usuarios_perfis where usuario_id=alvo and perfil_id=perfil_alvo)
    or not exists(select 1 from public.app_usuarios_perfis where usuario_id=ator and perfil_id=perfil_ator) then
    raise exception 'ensaio_negacoes_alteraram_estado';
  end if;

  resultado := public.operar_vinculo_perfil_legado(ator,alvo,'remover',null);
  if resultado is distinct from '{"ok":true}'::jsonb then raise exception 'ensaio_remocao_sem_ok'; end if;
  negada := false;
  begin
    perform public.operar_vinculo_perfil_legado(ator,alvo,'remover',null);
  exception when sqlstate 'P0002' then
    if sqlerrm <> 'vinculo_perfil_ausente' then raise; end if;
    negada := true;
  end;
  if not negada then raise exception 'ensaio_remocao_ausente_permitida'; end if;
  select count(*) into auditorias from public.app_auditoria_permissoes where ator_usuario_id=ator;
  if auditorias<>3 or exists(select 1 from public.app_usuarios_perfis where usuario_id=alvo)
    or not exists(select 1 from public.app_auditoria_permissoes where ator_usuario_id=ator and alvo_usuario_id=alvo
      and acao='remover_perfil' and entidade='app_usuarios_perfis' and entidade_id=perfil_alvo
      and antes=jsonb_build_object('perfil_id',perfil_alvo) and depois is null)
    or (select count(*) from public.usuarios_permitidos where id in (ator,alvo) and role='user' and ativo)<>2 then
    raise exception 'ensaio_estado_final_incorreto';
  end if;
  raise notice 'CON001 vínculo: atribuir/repetir/remover, quatro negações, três auditorias verificadas; rollback a seguir';
end $ensaio$;
rollback;

-- Pós-rollback: todas as cinco contagens devem ser ZERO; não lista PII.
select
  (select count(*) from public.usuarios_permitidos where id in ('b0f0d6c3-6bd0-49cb-a77f-57b6689ad125','f144b8a8-0db9-437a-85a8-75f4038232e5')) usuarios_fixture,
  (select count(*) from public.app_perfis_acesso where id in ('53182d8f-1e17-495d-a1ca-0dad21f043f8','c3ecfb63-cf9f-491b-b72b-22f633a812bc')) perfis_fixture,
  (select count(*) from public.app_permissoes_perfil where perfil_id in ('53182d8f-1e17-495d-a1ca-0dad21f043f8','c3ecfb63-cf9f-491b-b72b-22f633a812bc')) concessoes_fixture,
  (select count(*) from public.app_usuarios_perfis where usuario_id in ('b0f0d6c3-6bd0-49cb-a77f-57b6689ad125','f144b8a8-0db9-437a-85a8-75f4038232e5')) vinculos_fixture,
  (select count(*) from public.app_auditoria_permissoes where ator_usuario_id in ('b0f0d6c3-6bd0-49cb-a77f-57b6689ad125','f144b8a8-0db9-437a-85a8-75f4038232e5')
    or alvo_usuario_id in ('b0f0d6c3-6bd0-49cb-a77f-57b6689ad125','f144b8a8-0db9-437a-85a8-75f4038232e5')
    or entidade_id in ('53182d8f-1e17-495d-a1ca-0dad21f043f8','c3ecfb63-cf9f-491b-b72b-22f633a812bc')) auditorias_fixture;
