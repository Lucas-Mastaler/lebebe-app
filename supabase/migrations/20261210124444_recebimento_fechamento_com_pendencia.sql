-- CON-005 parcial. Aplicar ANTES do consumidor HTTP. Rollback de aplicação:
-- manter esta função aditiva sem uso; não reabrir recebimentos nem repetir efeitos.
-- Não abrange cache/SKU/timer anteriores ou writers legados concorrentes.
do $preflight$
begin
  if current_user <> 'postgres' then
    raise exception 'Executar migration com o owner PostgreSQL revisado';
  end if;
  if to_regprocedure('public.fechar_recebimento_com_pendencia(uuid,timestamp with time zone,integer,boolean,timestamp with time zone,timestamp with time zone,text)') is not null then
    raise exception 'Fechamento local já preparado; revisar definição antes de reaplicar';
  end if;
  if not exists(select 1 from pg_catalog.pg_class where oid = 'public.recebimentos'::regclass and relrowsecurity)
    or not exists(select 1 from pg_catalog.pg_class where oid = 'public.recebimento_problemas_pendentes'::regclass and relrowsecurity)
    or to_regprocedure('public.is_matic_user()') is null then
    raise exception 'Pré-requisitos RLS do fechamento local ausentes';
  end if;
  if not has_table_privilege('authenticated', 'public.recebimentos', 'SELECT')
    or not has_table_privilege('authenticated', 'public.recebimentos', 'UPDATE')
    or not has_table_privilege('authenticated', 'public.recebimento_problemas_pendentes', 'INSERT')
    or not has_function_privilege('authenticated', 'public.is_matic_user()', 'EXECUTE') then
    raise exception 'Privilégios existentes incompatíveis com fechamento INVOKER';
  end if;
  if exists (
    select 1 from (values
      ('recebimentos','id','uuid'), ('recebimentos','status','text'),
      ('recebimentos','data_fim','timestamp with time zone'),
      ('recebimentos','timer_rodando','boolean'), ('recebimentos','timer_segundos_totais','integer'),
      ('recebimentos','timer_ultima_acao','timestamp with time zone'),
      ('recebimentos','tempo_correcao_manual','boolean'),
      ('recebimentos','tempo_manual_inicio','timestamp with time zone'),
      ('recebimentos','tempo_manual_fim','timestamp with time zone'),
      ('recebimento_problemas_pendentes','recebimento_id','uuid'),
      ('recebimento_problemas_pendentes','descricao','text')
    ) expected(tabela, coluna, tipo)
    where not exists (
      select 1 from pg_catalog.pg_attribute a
      where a.attrelid = ('public.' || expected.tabela)::regclass
        and a.attname = expected.coluna and not a.attisdropped
        and pg_catalog.format_type(a.atttypid, a.atttypmod) = expected.tipo
    )
  ) then
    raise exception 'Contrato de colunas do fechamento local divergente';
  end if;
  if not exists(select 1 from pg_catalog.pg_constraint where conrelid = 'public.recebimentos'::regclass and conname = 'recebimentos_correcao_manual_consistente' and contype = 'c' and convalidated)
    or not exists(select 1 from pg_catalog.pg_constraint where conrelid = 'public.recebimentos'::regclass and conname = 'recebimentos_status_check' and contype = 'c' and convalidated)
    or not exists(select 1 from pg_catalog.pg_constraint where conrelid = 'public.recebimento_problemas_pendentes'::regclass and confrelid = 'public.recebimentos'::regclass and contype = 'f' and convalidated) then
    raise exception 'Constraints existentes do fechamento local ausentes';
  end if;
  if exists(select 1 from pg_catalog.pg_trigger where tgrelid in ('public.recebimentos'::regclass, 'public.recebimento_problemas_pendentes'::regclass) and not tgisinternal) then
    raise exception 'Trigger de fechamento local não revisado';
  end if;
end;
$preflight$;

create function public.fechar_recebimento_com_pendencia(
  p_recebimento uuid,
  p_data_fim timestamptz,
  p_duracao_segundos integer,
  p_correcao_manual boolean,
  p_manual_inicio timestamptz,
  p_manual_fim timestamptz,
  p_problema text
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  estado text;
begin
  if not coalesce(public.is_matic_user(), false) then
    raise exception using errcode = '42501', message = 'Acesso negado ao fechamento local';
  end if;
  if p_recebimento is null or p_data_fim is null or not pg_catalog.isfinite(p_data_fim)
    or p_duracao_segundos is null or p_duracao_segundos < 0 or p_correcao_manual is null then
    raise exception using errcode = '22023', message = 'Estado final inválido';
  end if;

  -- Mesma ordem pai→filhos da conferência canônica. Este lock não transforma
  -- preflights anteriores em snapshot consistente nem protege de DML legado tardio.
  select r.status into estado from public.recebimentos r
    where r.id = p_recebimento for update;
  if not found then return '{"status":"ausente"}'::jsonb; end if;
  if estado <> 'aberto' then return '{"status":"ja_fechado"}'::jsonb; end if;

  update public.recebimentos set
    status = 'fechado', data_fim = p_data_fim,
    timer_rodando = false, timer_segundos_totais = p_duracao_segundos,
    timer_ultima_acao = p_data_fim, tempo_correcao_manual = p_correcao_manual,
    tempo_manual_inicio = p_manual_inicio, tempo_manual_fim = p_manual_fim
    where id = p_recebimento and status = 'aberto';
  if not found then
    raise exception using errcode = '42501', message = 'Fechamento local não persistido';
  end if;

  -- Texto já normalizado por trim no consumidor JS. Não substituir por btrim:
  -- a normalização JS de espaços Unicode deve continuar a mesma.
  if p_problema is not null and p_problema <> '' then
    insert into public.recebimento_problemas_pendentes(recebimento_id, descricao)
      values (p_recebimento, p_problema);
    if not found then
      raise exception using errcode = '42501', message = 'Pendência local não persistida';
    end if;
  end if;
  return '{"status":"fechado"}'::jsonb;
end;
$function$;

revoke all on function public.fechar_recebimento_com_pendencia(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text) from public, anon, service_role;
grant execute on function public.fechar_recebimento_com_pendencia(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text) to authenticated;

do $poscheck$
begin
  if has_function_privilege('anon','public.fechar_recebimento_com_pendencia(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text)','EXECUTE')
    or has_function_privilege('service_role','public.fechar_recebimento_com_pendencia(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text)','EXECUTE')
    or not has_function_privilege('authenticated','public.fechar_recebimento_com_pendencia(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text)','EXECUTE') then
    raise exception 'ACL efetiva do fechamento local divergente';
  end if;
end;
$poscheck$;
