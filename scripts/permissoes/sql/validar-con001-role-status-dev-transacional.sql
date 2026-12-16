-- ENSAIO DEV D-025 EXECUTADO E REVERTIDO. NÃO É MIGRATION/RELEASE.
-- Somente DEV, após revisão e aplicação das duas RPCs pelo agente principal.
-- Confirmar projeto/ACL/atores/locks externamente; este SQL não identifica o
-- projeto Supabase com confiança. NÃO executar em PROD.
-- Não cria Auth, convites, grants, perfis, módulos, triggers ou funções.
-- Usa somente UUIDs novos e emails de fixture@example.invalid; se encontrar
-- resíduos no prefixo reservado, aborta sem tocar neles. Nunca usa upsert/delete.
-- Executar integralmente na mesma sessão. Em qualquer erro: ROLLBACK explícito
-- antes de sair e repetir as duas contagens finais (devem ser zero).
-- Este ensaio cobre efeito+auditoria, rollback externo e contagens de limpeza.
-- Falha injetada NO INSERT da auditoria foi ensaiada somente no PGlite.
-- Não é ensaio de concorrência, Auth, guard HTTP ou fluxo comercial.

begin;
set local lock_timeout='2s';
set local statement_timeout='10s';
set local role service_role;

do $ensaio$
declare
  v_ator uuid := gen_random_uuid();
  v_outro_admin uuid := gen_random_uuid();
  v_alvo uuid := gen_random_uuid();
  v_token text := gen_random_uuid()::text;
  v_email_ator text;
  v_email_outro text;
  v_email_alvo text;
  v_funcoes integer;
  v_contagem integer;
begin
  -- ACL somente do contrato novo, sem alterar ACL de função/tabela existente.
  select count(*) into v_funcoes from pg_proc p where p.oid in (
    to_regprocedure('public.alterar_role_usuario_legado(uuid,text,uuid,text,text,text)'),
    to_regprocedure('public.alterar_status_usuario_legado(uuid,text,uuid,boolean,text,text)'));
  if v_funcoes<>2 then raise exception 'ensaio_con001_rpc_ausente';end if;
  if exists(select 1 from pg_proc p where p.oid in (
    to_regprocedure('public.alterar_role_usuario_legado(uuid,text,uuid,text,text,text)'),
    to_regprocedure('public.alterar_status_usuario_legado(uuid,text,uuid,boolean,text,text)')) and
    (p.prosecdef or p.proconfig is distinct from array['search_path=""']::text[]
      or has_function_privilege('anon',p.oid,'execute')
      or has_function_privilege('authenticated',p.oid,'execute')
      or not has_function_privilege('service_role',p.oid,'execute'))) then
    raise exception 'ensaio_con001_acl_divergente';
  end if;
  if exists(select 1 from public.usuarios_permitidos where email like 'con001-rs-ensaio-%@example.invalid')
    or exists(select 1 from public.auditoria_acessos where email like 'con001-rs-ensaio-%@example.invalid'
      or metadata->>'usuario_alvo' like 'con001-rs-ensaio-%@example.invalid') then
    raise exception 'ensaio_con001_prefixo_ja_ocupado';
  end if;
  v_email_ator := 'con001-rs-ensaio-'||v_token||'-ator@example.invalid';
  v_email_outro := 'con001-rs-ensaio-'||v_token||'-outro@example.invalid';
  v_email_alvo := 'con001-rs-ensaio-'||v_token||'-alvo@example.invalid';
  insert into public.usuarios_permitidos(id,email,role,ativo) values
    (v_ator,v_email_ator,'superadmin',true),
    (v_outro_admin,v_email_outro,'superadmin',true),
    (v_alvo,v_email_alvo,'user',true);

  -- A exceção sentinela reverte a subtransação após a RPC completa. Não cria
  -- trigger/fault injection em tabela compartilhada de DEV.
  begin
    perform public.alterar_role_usuario_legado(v_ator,v_email_ator,v_alvo,'superadmin','192.0.2.10','CON001-fixture-local');
    raise exception using errcode='P0099',message='ensaio_con001_rollback_sentinela';
  exception when sqlstate 'P0099' then
    null;
  end;
  if not exists(select 1 from public.usuarios_permitidos where id=v_alvo and role='user' and ativo)
    or exists(select 1 from public.auditoria_acessos where email=v_email_ator) then
    raise exception 'ensaio_con001_rollback_nao_confirmado';
  end if;

  perform public.alterar_role_usuario_legado(v_ator,v_email_ator,v_alvo,'superadmin','192.0.2.10','CON001-fixture-local');
  perform public.alterar_status_usuario_legado(v_ator,v_email_ator,v_alvo,false,'192.0.2.10','CON001-fixture-local');
  if not exists(select 1 from public.usuarios_permitidos where id=v_alvo and role='superadmin' and not ativo) then
    raise exception 'ensaio_con001_estado_divergente';
  end if;
  select count(*) into v_contagem from public.auditoria_acessos where email=v_email_ator;
  if v_contagem<>2 then raise exception 'ensaio_con001_auditoria_contagem_divergente';end if;
  if not exists(select 1 from public.auditoria_acessos where email=v_email_ator and acao='ROLE_ALTERADA'
    and metadata=jsonb_build_object('usuario_alvo',v_email_alvo,'usuario_alvo_id',v_alvo,'role_anterior','user','role_nova','superadmin')
    and ip='192.0.2.10' and user_agent='CON001-fixture-local')
    or not exists(select 1 from public.auditoria_acessos where email=v_email_ator and acao='USUARIO_BLOQUEADO'
    and metadata=jsonb_build_object('usuario_alvo',v_email_alvo,'usuario_alvo_id',v_alvo,'role_anterior','superadmin')
    and ip='192.0.2.10' and user_agent='CON001-fixture-local') then
    raise exception 'ensaio_con001_metadata_divergente';
  end if;
  raise notice 'CON001: fixtures=3, operacoes=2, auditorias=2, rollback_subtransacao=confirmado; rollback_total_pendente';
end $ensaio$;

-- Nunca COMMIT: apaga integralmente as três fixtures e seus dois eventos.
rollback;

select
  (select count(*) from public.usuarios_permitidos where email like 'con001-rs-ensaio-%@example.invalid') as usuarios_residuais_esperado_zero,
  (select count(*) from public.auditoria_acessos where email like 'con001-rs-ensaio-%@example.invalid'
    or metadata->>'usuario_alvo' like 'con001-rs-ensaio-%@example.invalid') as auditorias_residuais_esperado_zero;

