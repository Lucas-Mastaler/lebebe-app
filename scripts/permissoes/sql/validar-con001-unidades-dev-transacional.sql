-- ENSAIO EXECUTADO via MCP DEV em09/12/2026 local, com ROLLBACK integral.
-- Após review/apply da migration 20261210002711. Executar inteiro na mesma sessão.
-- Tudo termina em ROLLBACK: sem Auth, convites, conta real, modo global, módulo
-- alterado, trigger/função compartilhada nova ou grant a perfil operacional.
-- Não demonstra concorrência real nem reproduz falhas induzidas de insert/audit.
begin;
set local statement_timeout='15s';set local lock_timeout='3s';set local role service_role;
do $ensaio$
declare
  ator constant uuid := '452d7bdf-866e-4416-9771-a382f67e80ec';
  alvo constant uuid := '35c7f75c-7cd5-47a4-8e69-dbb4f430f371';
  perfil constant uuid := 'daf18253-b24e-4f0e-b1ac-e3185837d38f';
  ua constant uuid := '124b6ee9-ecac-46e8-a647-96da140ddbaa';
  ub constant uuid := '28f62a59-cea1-4742-a0a3-83f116ad4545';
  ui constant uuid := '4dab93bd-8da9-4b91-aee2-39e6ed0b4989';
  ausente constant uuid := '1d9190d3-4110-454b-9ee5-607fe9b00af3';
  modulo uuid; assinatura text; resultado jsonb; negada boolean; quantidade bigint;
begin
  if current_user<>'service_role' then raise exception 'ensaio_papel_invalido'; end if;
  foreach assinatura in array array['public.substituir_unidades_usuario_legado(uuid,uuid,uuid[])',
    'permissoes_privado.substituir_unidades_usuario_legado(uuid,uuid,uuid[])'] loop
    if to_regprocedure(assinatura) is null then raise exception 'ensaio_migration_ausente'; end if;
    if has_function_privilege('anon',assinatura,'EXECUTE') or has_function_privilege('authenticated',assinatura,'EXECUTE')
      or not has_function_privilege('service_role',assinatura,'EXECUTE') then raise exception 'ensaio_acl_invalida'; end if;
    if not exists(select 1 from pg_proc where oid=to_regprocedure(assinatura) and not prosecdef
      and proconfig @> array['search_path=""']) then raise exception 'ensaio_contrato_funcao_invalido'; end if;
  end loop;
  if exists(select 1 from public.usuarios_permitidos where id in(ator,alvo)
      or email in('con001-unidades-452d7bdf@example.invalid','con001-unidades-35c7f75c@example.invalid'))
    or exists(select 1 from public.app_perfis_acesso where id=perfil or chave='fixture_con001_unidades_daf18253')
    or exists(select 1 from public.app_unidades where id in(ua,ub,ui,ausente)
      or chave in('fixture_con001_ua_124b6ee9','fixture_con001_ub_28f62a59','fixture_con001_ui_4dab93bd'))
    or exists(select 1 from public.app_auditoria_permissoes where ator_usuario_id in(ator,alvo)
      or alvo_usuario_id in(ator,alvo) or entidade_id in(ator,alvo,perfil,ua,ub,ui)) then
    raise exception 'ensaio_colisao_fixture';
  end if;
  select id into modulo from public.app_modulos where chave='superadmin_usuarios' and ativo and not publico and not somente_superadmin;
  if not found then raise exception 'ensaio_modulo_incompativel_sem_alteracao'; end if;
  insert into public.usuarios_permitidos(id,email,role,ativo) values
    (ator,'con001-unidades-452d7bdf@example.invalid','user',true),(alvo,'con001-unidades-35c7f75c@example.invalid','user',true);
  insert into public.app_perfis_acesso(id,chave,nome,ativo,sistema) values(perfil,'fixture_con001_unidades_daf18253','Fixture CON001 unidades',true,false);
  insert into public.app_usuarios_perfis(usuario_id,perfil_id,atribuido_por) values(ator,perfil,ator);
  insert into public.app_permissoes_perfil(perfil_id,modulo_id,permitido) values(perfil,modulo,true);
  insert into public.app_unidades(id,chave,nome,ativo) values
    (ua,'fixture_con001_ua_124b6ee9','Fixture unidade A',true),
    (ub,'fixture_con001_ub_28f62a59','Fixture unidade B',true),
    (ui,'fixture_con001_ui_4dab93bd','Fixture unidade inativa',false);

  resultado:=public.substituir_unidades_usuario_legado(ator,alvo,array[ub,ua,ub]);
  if resultado is distinct from '{"ok":true}'::jsonb then raise exception 'ensaio_atribuicao_sem_ok'; end if;
  if (select count(*) from public.app_usuarios_unidades where usuario_id=alvo and unidade_id in(ua,ub) and atribuido_por=ator)<>2
    or not exists(select 1 from public.app_auditoria_permissoes where ator_usuario_id=ator and alvo_usuario_id=alvo
      and acao='alterar_unidades_usuario' and entidade='app_usuarios_unidades' and entidade_id=alvo
      and antes='{"unidade_ids":[]}'::jsonb and depois=jsonb_build_object('unidade_ids',jsonb_build_array(ub,ua))
      and metadata=jsonb_build_object('usuario_email','con001-unidades-35c7f75c@example.invalid')) then
    raise exception 'ensaio_atribuicao_deduplicacao_audit_incorreta';
  end if;
  resultado:=public.substituir_unidades_usuario_legado(ator,alvo,array[ua]);
  if resultado is distinct from '{"ok":true}'::jsonb then raise exception 'ensaio_substituicao_sem_ok'; end if;
  if (select count(*) from public.app_usuarios_unidades where usuario_id=alvo)<>1
    or not exists(select 1 from public.app_usuarios_unidades where usuario_id=alvo and unidade_id=ua and atribuido_por=ator)
    or not exists(select 1 from public.app_auditoria_permissoes where ator_usuario_id=ator and alvo_usuario_id=alvo
      and antes=jsonb_build_object('unidade_ids',jsonb_build_array(ua,ub)) and depois=jsonb_build_object('unidade_ids',jsonb_build_array(ua))) then
    raise exception 'ensaio_substituicao_audit_incorreta';
  end if;
  negada:=false;
  begin perform public.substituir_unidades_usuario_legado(ator,ator,array[ua]);
  exception when sqlstate '42501' then if sqlerrm<>'unidades_usuario_acesso_negado' then raise; end if;negada:=true;end;
  if not negada then raise exception 'ensaio_autoalteracao_permitida'; end if;
  negada:=false;
  begin perform public.substituir_unidades_usuario_legado(alvo,ator,'{}'::uuid[]);
  exception when sqlstate '42501' then if sqlerrm<>'unidades_usuario_acesso_negado' then raise; end if;negada:=true;end;
  if not negada then raise exception 'ensaio_ator_sem_acesso_permitido'; end if;
  negada:=false;
  begin perform public.substituir_unidades_usuario_legado(ator,alvo,array[ua,ui]);
  exception when sqlstate 'P0001' then if sqlerrm<>'unidades_usuario_invalidas' then raise; end if;negada:=true;end;
  if not negada then raise exception 'ensaio_unidade_inativa_permitida'; end if;
  negada:=false;
  begin perform public.substituir_unidades_usuario_legado(ator,alvo,array[ausente]);
  exception when sqlstate 'P0001' then if sqlerrm<>'unidades_usuario_invalidas' then raise; end if;negada:=true;end;
  if not negada then raise exception 'ensaio_unidade_ausente_permitida'; end if;
  select count(*) into quantidade from public.app_auditoria_permissoes where ator_usuario_id=ator;
  if quantidade<>2 or (select count(*) from public.app_usuarios_unidades where usuario_id=alvo)<>1
    or not exists(select 1 from public.app_usuarios_unidades where usuario_id=alvo and unidade_id=ua) then
    raise exception 'ensaio_negacoes_alteraram_estado';
  end if;
  resultado:=public.substituir_unidades_usuario_legado(ator,alvo,'{}'::uuid[]);
  select count(*) into quantidade from public.app_auditoria_permissoes where ator_usuario_id=ator;
  if resultado is distinct from '{"ok":true}'::jsonb or quantidade<>3
    or exists(select 1 from public.app_usuarios_unidades where usuario_id=alvo)
    or not exists(select 1 from public.app_auditoria_permissoes where ator_usuario_id=ator and alvo_usuario_id=alvo
      and acao='alterar_unidades_usuario' and antes=jsonb_build_object('unidade_ids',jsonb_build_array(ua)) and depois='{"unidade_ids":[]}'::jsonb)
    or (select count(*) from public.usuarios_permitidos where id in(ator,alvo) and role='user' and ativo)<>2 then
    raise exception 'ensaio_limpeza_audit_incorreta';
  end if;
  raise notice 'CON001 unidades: atribuir/deduplicar/substituir/limpar, quatro negações e três auditorias verificadas; rollback a seguir';
end $ensaio$;
rollback;
-- Todos os sete contadores após rollback devem ser ZERO; não expõe PII.
select
 (select count(*) from public.usuarios_permitidos where id in('452d7bdf-866e-4416-9771-a382f67e80ec','35c7f75c-7cd5-47a4-8e69-dbb4f430f371')) usuarios_fixture,
 (select count(*) from public.app_perfis_acesso where id='daf18253-b24e-4f0e-b1ac-e3185837d38f') perfis_fixture,
 (select count(*) from public.app_usuarios_perfis where usuario_id in('452d7bdf-866e-4416-9771-a382f67e80ec','35c7f75c-7cd5-47a4-8e69-dbb4f430f371')) perfis_vinculos_fixture,
 (select count(*) from public.app_permissoes_perfil where perfil_id='daf18253-b24e-4f0e-b1ac-e3185837d38f') concessoes_fixture,
 (select count(*) from public.app_unidades where id in('124b6ee9-ecac-46e8-a647-96da140ddbaa','28f62a59-cea1-4742-a0a3-83f116ad4545','4dab93bd-8da9-4b91-aee2-39e6ed0b4989')) unidades_fixture,
 (select count(*) from public.app_usuarios_unidades where usuario_id in('452d7bdf-866e-4416-9771-a382f67e80ec','35c7f75c-7cd5-47a4-8e69-dbb4f430f371')
    or unidade_id in('124b6ee9-ecac-46e8-a647-96da140ddbaa','28f62a59-cea1-4742-a0a3-83f116ad4545','4dab93bd-8da9-4b91-aee2-39e6ed0b4989')) unidades_vinculos_fixture,
 (select count(*) from public.app_auditoria_permissoes where ator_usuario_id in('452d7bdf-866e-4416-9771-a382f67e80ec','35c7f75c-7cd5-47a4-8e69-dbb4f430f371')
    or alvo_usuario_id in('452d7bdf-866e-4416-9771-a382f67e80ec','35c7f75c-7cd5-47a4-8e69-dbb4f430f371')
    or entidade_id in('452d7bdf-866e-4416-9771-a382f67e80ec','35c7f75c-7cd5-47a4-8e69-dbb4f430f371','daf18253-b24e-4f0e-b1ac-e3185837d38f')) auditorias_fixture;
