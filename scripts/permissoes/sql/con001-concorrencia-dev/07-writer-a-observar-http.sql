-- EXCLUSIVO DEV lwsahhiivxewvwlctppx. Preparado localmente; execução remota só pelo agente principal.
-- Fixtures sem Auth/convite. Não altera conta real, modo funcional, módulo ou schema.
-- Writer A: hold8s, observar SOMENTE PIDs bloqueados por este backend.
-- Executar com runner HTTP B concorrente e escopo local pré-checado. Sem dados de queries.
-- 200/409 são equivalentes HTTP do SQLSTATE, não requests HTTP da aplicação.
begin;
set local statement_timeout='12s';set local lock_timeout='6s';set local role service_role;
do $writer$
declare
  v_p constant uuid := '79b05c36-4e7f-4739-839e-474f29e6cc5b'; v_ator constant uuid := 'c54c03d4-a734-4828-a2c7-2b7eef48bac3';
  v_meta jsonb; v_snapshot jsonb; v_relatorio jsonb;
  v_inicio timestamptz := clock_timestamp(); v_antes_lock timestamptz; v_lock timestamptz;
  v_bloqueados jsonb := '[]'::jsonb; v_amostra jsonb; v_passo integer;
  v_rpc_inicio timestamptz; v_rpc_fim timestamptz; v_status integer; v_codigo text;
begin
  if current_user<>'service_role' then raise exception 'CON001 lock: papel inválido'; end if;
  select descricao::jsonb into v_meta from public.app_perfis_acesso where id=v_p and chave='con001_lock_79b05c36' and nome='Fixture CON001 lock DEV' and ativo;
  if not found or v_meta->>'ensaio' is distinct from 'con001_lock_dev_79b05c36' or v_meta->>'destino' is distinct from 'lwsahhiivxewvwlctppx'
    or v_meta->>'ator_a' is distinct from 'c54c03d4-a734-4828-a2c7-2b7eef48bac3' or v_meta->>'ator_b' is distinct from 'b2f0ec01-0219-475d-9978-1c0c5fa2c5c9'
    or coalesce(v_meta->>'revisao_inicial','') !~ '^[a-f0-9]{64}$' then raise exception 'CON001 lock: recibo da fixture inválido'; end if;
  if v_meta#>'{resultados,a}' is not null then raise exception 'CON001 lock: writer já executado; não repetir'; end if;
  if not exists(select 1 from public.usuarios_permitidos where id=v_ator and email='con001-lock-a-c54c03d4@example.invalid' and role='superadmin' and ativo) then raise exception 'CON001 lock: ator sintético divergente'; end if;
  v_antes_lock := clock_timestamp();
  perform 1 from public.app_perfis_acesso where id=v_p for update;
  v_lock := clock_timestamp();
  for v_passo in 1..16 loop
    perform pg_catalog.pg_sleep(0.5);
    -- Atualizar apenas o snapshot local de observação, sem zerar contadores.
    perform pg_catalog.pg_stat_clear_snapshot();
    select coalesce(jsonb_agg(jsonb_build_object('pid',a.pid,'observado_em',clock_timestamp())),'[]'::jsonb)
      into v_amostra from pg_catalog.pg_stat_activity a
      where a.pid<>pg_backend_pid() and pg_backend_pid()=any(pg_catalog.pg_blocking_pids(a.pid));
    v_bloqueados := v_bloqueados || v_amostra;
  end loop;
  v_rpc_inicio := clock_timestamp();
  begin
    v_snapshot := public.operar_perfil_legado(v_ator,v_p,'permissoes',jsonb_build_array(jsonb_build_object('moduloId',v_meta->>'modulo','permitido',true)),v_meta->>'revisao_inicial');
    v_status := 200; v_codigo := '00000';
  exception when serialization_failure then v_status := 409;v_codigo := SQLSTATE;
    when others then v_status := 500;v_codigo := SQLSTATE;
  end;
  v_rpc_fim := clock_timestamp();
  v_relatorio := jsonb_build_object('writer','a','bloqueados_observados',v_bloqueados,'pid',pg_backend_pid(),'inicio_sql',v_inicio,'antes_lock_pai',v_antes_lock,'lock_pai_obtido',v_lock,
    'rpc_inicio',v_rpc_inicio,'rpc_fim',v_rpc_fim,'fim_sql',clock_timestamp(),'duracao_rpc_ms',extract(epoch from(v_rpc_fim-v_rpc_inicio))*1000,
    'http_equivalente',v_status,'sqlstate',v_codigo,'revisao_esperada',v_meta->>'revisao_inicial','revisao_resultante',v_snapshot->>'revisao');
  -- Somente o recibo fixture; usar a descrição atual preserva o resultado do outro writer.
  update public.app_perfis_acesso set descricao=jsonb_set(descricao::jsonb,'{resultados,a}',v_relatorio,true)::text where id=v_p and chave='con001_lock_79b05c36';
  if not found then raise exception 'CON001 lock: perfil desapareceu antes do recibo'; end if;
end $writer$;
commit;
select jsonb_build_object('pid_pos_commit',pg_backend_pid(),'apos_commit',clock_timestamp(),'resultado',descricao::jsonb#>'{resultados,a}') as writer_a from public.app_perfis_acesso where id='79b05c36-4e7f-4739-839e-474f29e6cc5b' and chave='con001_lock_79b05c36';
