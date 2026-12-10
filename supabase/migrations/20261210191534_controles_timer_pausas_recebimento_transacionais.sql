-- Controles manuais somente: SQL antes do app, sem alterar helpers/core/horários.
-- Recovery: app anterior + RPCs aditivas inertes; não fazer DROP/restore de dados.
do $preflight$ begin
 if current_user<>'postgres' then raise exception 'owner_migration_nao_confirmado';end if;
 if to_regprocedure('public.controlar_timer_recebimento(uuid,boolean)') is not null
  or to_regprocedure('public.revisar_pausa_recebimento(uuid,uuid,text,text,text)') is not null then raise exception 'rpc_controle_ja_existe';end if;
 if not exists(select 1 from pg_catalog.pg_class where oid=to_regclass('public.recebimentos') and relrowsecurity)
  or not exists(select 1 from pg_catalog.pg_class where oid=to_regclass('public.recebimento_pausas') and relrowsecurity) then raise exception 'tabelas_rls_ausentes';end if;
 if not exists(select 1 from pg_catalog.pg_constraint where conrelid='public.recebimento_pausas'::regclass and conname='recebimento_pausas_recebimento_id_fkey' and confrelid='public.recebimentos'::regclass)
  or not exists(select 1 from pg_catalog.pg_attribute where attrelid='public.recebimentos'::regclass and attname='timer_segundos_totais' and atttypid='integer'::regtype and not attisdropped)
  or not exists(select 1 from pg_catalog.pg_attribute where attrelid='public.recebimentos'::regclass and attname='timer_rodando' and atttypid='boolean'::regtype and not attisdropped) then raise exception 'contrato_timer_pausa_divergente';end if;
end $preflight$;

create function public.controlar_timer_recebimento(p_recebimento uuid,p_rodando boolean) returns jsonb
language plpgsql volatile security invoker set search_path='' set timezone='UTC' as $$
declare r public.recebimentos%rowtype;instante timestamptz;inicio timestamptz;ultima timestamptz;limite timestamptz;fim timestamptz;
 total integer;rodando boolean;expirou boolean:=false;marca timestamptz;resultado jsonb;
begin
 if not coalesce(public.is_matic_user(),false) then raise sqlstate 'PT403' using message='acesso_negado';end if;
 select * into r from public.recebimentos where id=p_recebimento for update;
 if not found then raise sqlstate 'PT404' using message='recebimento_ausente';end if;
 if r.status<>'aberto' then raise sqlstate 'PT400' using message='recebimento_fechado';end if;
 if p_rodando is null then raise sqlstate 'PT400' using message='campo_ausente';end if;
 instante:=pg_catalog.date_trunc('milliseconds',pg_catalog.clock_timestamp());
 total:=coalesce(r.timer_segundos_totais,0);rodando:=r.timer_rodando;marca:=r.timer_ultima_acao;
 -- Mesmos cálculos de reconciliarInatividade; Date opera em milissegundos.
 if rodando and marca is not null then
  inicio:=pg_catalog.date_trunc('milliseconds',marca);
  ultima:=pg_catalog.date_trunc('milliseconds',coalesce(r.ultima_atividade_conferencia,marca));limite:=ultima+interval '5 minutes';
  if instante>=limite then
   fim:=greatest(limite,inicio);total:=total+greatest(0,floor(extract(epoch from(fim-inicio))))::integer;
   rodando:=false;expirou:=true;marca:=fim;
  end if;
 end if;
 if p_rodando then
  -- Retomar repetido também inicia novo segmento, conforme helper legado.
  update public.recebimentos set timer_rodando=true,timer_ultima_acao=instante,ultima_atividade_conferencia=instante,
   timer_segundos_totais=case when expirou then total else timer_segundos_totais end where id=p_recebimento and status='aberto';
  if not found then raise sqlstate 'PT503' using message='timer_nao_confirmado';end if;
  return jsonb_build_object('timer_rodando',true,'timer_segundos_totais',total,'timer_ultima_acao',to_char(instante at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
 end if;
 if not coalesce(rodando,false) then
  if expirou then
   update public.recebimentos set timer_rodando=false,timer_segundos_totais=total,timer_ultima_acao=marca where id=p_recebimento and status='aberto';
   if not found then raise sqlstate 'PT503' using message='timer_nao_confirmado';end if;
  end if;
  -- NOOP legítimo tem pai existente/aberto sob lock; preserva os cinco campos.
  return jsonb_build_object('pausadoAgora',expirou,'timer_rodando',rodando,'timer_segundos_totais',total,
   'timer_ultima_acao',case when expirou then to_jsonb(to_char(marca at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) else to_jsonb(marca) end,'ultimaAtividadeAnterior',r.ultima_atividade_conferencia);
 end if;
 -- new Date(null) no helper legado significa epoch, não relógio/body novo.
 inicio:=coalesce(pg_catalog.date_trunc('milliseconds',marca),'epoch'::timestamptz);
 total:=total+greatest(0,floor(extract(epoch from(instante-inicio))))::integer;
 update public.recebimentos set timer_rodando=false,timer_segundos_totais=total,timer_ultima_acao=instante where id=p_recebimento and status='aberto';
 if not found then raise sqlstate 'PT503' using message='timer_nao_confirmado';end if;
 return jsonb_build_object('timer_rodando',false,'timer_segundos_totais',total,'timer_ultima_acao',to_char(instante at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
end$$;

create function public.revisar_pausa_recebimento(p_recebimento uuid,p_pausa uuid,p_decisao text,p_inicio text,p_fim text) returns jsonb
language plpgsql volatile security invoker set search_path='' set timezone='UTC' as $$
declare r public.recebimentos%rowtype;p public.recebimento_pausas%rowtype;inicio timestamptz;fim timestamptz;instante timestamptz;
begin
 if not coalesce(public.is_matic_user(),false) then raise sqlstate 'PT403' using message='acesso_negado';end if;
 select * into r from public.recebimentos where id=p_recebimento for update;
 if not found then raise sqlstate 'PT404' using message='recebimento_ausente';end if;
 if r.status<>'aberto' then raise sqlstate 'PT400' using message='recebimento_fechado';end if;
 if p_decisao is null or p_decisao not in('trabalhando','pausado','editado') then raise sqlstate 'PT400' using message='decisao_invalida';end if;
 select * into p from public.recebimento_pausas where id=p_pausa and recebimento_id=p_recebimento for update;
 if not found then raise sqlstate 'PT400' using message='pausa_ausente';end if;
 if p_decisao='editado' then
  if p_inicio is null or p_inicio='' then raise sqlstate 'PT400' using message='inicio_ausente';end if;
  if p_fim is null or p_fim='' then raise sqlstate 'PT400' using message='fim_ausente';end if;
  begin
   if p_inicio!~'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$' then raise exception 'formato';end if;
   inicio:=p_inicio::timestamptz;
  exception when others then raise sqlstate 'PT400' using message='inicio_invalido';end;
  begin
   if p_fim!~'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$' then raise exception 'formato';end if;
   fim:=p_fim::timestamptz;
  exception when others then raise sqlstate 'PT400' using message='fim_invalido';end;
  if fim<=inicio then raise sqlstate 'PT400' using message='ordem_invalida';end if;
  if inicio<pg_catalog.date_trunc('milliseconds',p.inicio_pausa) or fim>pg_catalog.date_trunc('milliseconds',p.fim_pausa) then raise sqlstate 'PT400' using message='periodo_fora_janela';end if;
 end if;
 instante:=pg_catalog.date_trunc('milliseconds',pg_catalog.clock_timestamp());
 update public.recebimento_pausas set status='revisado',decisao=p_decisao,periodo_trabalhado_inicio=inicio,periodo_trabalhado_fim=fim,updated_at=instante
  where id=p_pausa and recebimento_id=p_recebimento returning * into p;
 if not found then raise sqlstate 'PT503' using message='pausa_nao_confirmada';end if;
 return to_jsonb(p);
end$$;
revoke all on function public.controlar_timer_recebimento(uuid,boolean),public.revisar_pausa_recebimento(uuid,uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.controlar_timer_recebimento(uuid,boolean),public.revisar_pausa_recebimento(uuid,uuid,text,text,text) to authenticated;
