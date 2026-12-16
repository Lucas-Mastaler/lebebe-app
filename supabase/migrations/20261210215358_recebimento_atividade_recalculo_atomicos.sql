-- Writers ordinários: não criam contexto nem autorizam continuidade após corte.
-- RPCs INVOKER, locks pai→item→volumes→pausas e rollback integral.
do $preflight$ begin
 if current_user<>'postgres' or to_regprocedure('public.conferir_recebimento_item(uuid,uuid,integer,integer)') is null
 or to_regprocedure('public.salvar_recebimento_os(uuid,text,jsonb)') is null
 or not exists(select 1 from pg_catalog.pg_class where oid=to_regclass('public.recebimentos') and relrowsecurity)
 or not exists(select 1 from pg_catalog.pg_constraint where conrelid='public.recebimento_pausas'::regclass and conname='recebimento_pausas_gap_unico' and contype='u') then
  raise exception 'contrato_escritas_recebimento_nao_confirmado';end if;
end $preflight$;
create schema recebimento_escritas_privado;
revoke all on schema recebimento_escritas_privado from public,anon,service_role;
grant usage on schema recebimento_escritas_privado to authenticated;

-- Cálculo extraído literalmente do delta+atividade validado em D-029.
-- Nenhum parâmetro aceita relógio ou estado calculado pelo cliente.
create function recebimento_escritas_privado.registrar_atividade(p_recebimento uuid) returns jsonb
language plpgsql security invoker set search_path='' set timezone='UTC' as $$
declare timer public.recebimentos%rowtype;pausa public.recebimento_pausas%rowtype;
 instante timestamptz;inicio timestamptz;ultima timestamptz;limite timestamptz;fim timestamptz;
 total integer;rodando boolean;expirou boolean:=false;pausa_dto jsonb:=null;
begin
 if auth.uid() is null or not coalesce(public.is_matic_user(),false) then raise sqlstate 'PT403' using message='acesso_negado';end if;
 select * into timer from public.recebimentos where id=p_recebimento for update;
 if not found then raise sqlstate 'PT404' using message='recebimento_ausente';end if;
 if timer.status<>'aberto' then raise sqlstate 'PT409' using message='recebimento_fechado';end if;
 instante:=pg_catalog.date_trunc('milliseconds',pg_catalog.clock_timestamp());
 total:=coalesce(timer.timer_segundos_totais,0);rodando:=coalesce(timer.timer_rodando,false);
 if rodando and timer.timer_ultima_acao is not null then
  inicio:=pg_catalog.date_trunc('milliseconds',timer.timer_ultima_acao);
  ultima:=pg_catalog.date_trunc('milliseconds',coalesce(timer.ultima_atividade_conferencia,timer.timer_ultima_acao));
  limite:=ultima+interval '5 minutes';
  if instante>=limite then
   fim:=greatest(limite,inicio);
   total:=total+greatest(0,floor(extract(epoch from(fim-inicio))))::integer;
   rodando:=false;expirou:=true;
  end if;
 end if;
 if timer.ultima_atividade_conferencia is not null then
  ultima:=pg_catalog.date_trunc('milliseconds',timer.ultima_atividade_conferencia);
  if instante-ultima>interval '15 minutes' then
   insert into public.recebimento_pausas(recebimento_id,ultima_atividade,inicio_pausa,fim_pausa,duracao_pausa_segundos,status)
    values(p_recebimento,ultima,ultima+interval '5 minutes',instante,floor(extract(epoch from(instante-(ultima+interval '5 minutes'))))::integer,'pendente')
    on conflict on constraint recebimento_pausas_gap_unico do nothing returning * into pausa;
   if not found then
    select * into pausa from public.recebimento_pausas where recebimento_id=p_recebimento and ultima_atividade=ultima for update;
    if not found then raise sqlstate 'PT503' using message='pausa_nao_confirmada';end if;
   end if;
   pausa_dto:=to_jsonb(pausa);
  end if;
 end if;
 update public.recebimentos set timer_segundos_totais=case when expirou then total else timer_segundos_totais end,
  timer_rodando=true,timer_ultima_acao=case when not rodando then instante else timer_ultima_acao end,
  ultima_atividade_conferencia=instante where id=p_recebimento and status='aberto';
 if not found then raise sqlstate 'PT503' using message='atividade_nao_confirmada';end if;
 return pausa_dto;
end $$;
revoke all on function recebimento_escritas_privado.registrar_atividade(uuid) from public,anon,authenticated,service_role;
grant execute on function recebimento_escritas_privado.registrar_atividade(uuid) to authenticated;

create function public.conferir_recebimento_item_com_atividade(p_recebimento_id uuid,p_item_id uuid,p_volume_numero integer,p_delta integer) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare resultado jsonb;pausa jsonb;
begin
 resultado:=public.conferir_recebimento_item(p_recebimento_id,p_item_id,p_volume_numero,p_delta);
 if jsonb_typeof(resultado) is distinct from 'object' then raise sqlstate 'PT503' using message='conferencia_nao_confirmada';end if;
 pausa:=recebimento_escritas_privado.registrar_atividade(p_recebimento_id);
 return resultado||jsonb_build_object('pausa_criada',pausa);
end $$;

create function public.salvar_recebimento_os_com_atividade(p_recebimento_id uuid,p_os_numero text,p_alteracao jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare resultado jsonb;pausa jsonb;
begin
 resultado:=public.salvar_recebimento_os(p_recebimento_id,p_os_numero,p_alteracao);
 if jsonb_typeof(resultado) is distinct from 'object' then raise sqlstate 'PT503' using message='os_nao_confirmada';end if;
 pausa:=recebimento_escritas_privado.registrar_atividade(p_recebimento_id);
 return resultado||jsonb_build_object('pausa_criada',pausa);
end $$;

create function public.recalcular_recebimento_atomico(p_recebimento uuid) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare item record;total integer;n integer:=0;
begin
 if auth.uid() is null or not coalesce(public.is_matic_user(),false) then raise sqlstate 'PT403' using message='acesso_negado';end if;
 perform r.id from public.recebimentos r where r.id=p_recebimento for update;
 if not found then raise sqlstate 'PT404' using message='recebimento_ausente';end if;
 -- Manutenção fresca pós-fecho preservada: não iniciar timer/contexto nem
 -- transportar totais lidos em outro request para dentro desta transação.
 perform i.id from public.recebimento_itens i where i.recebimento_id=p_recebimento order by i.id for update;
 perform v.id from public.recebimento_item_volumes v where v.recebimento_item_id in(select id from public.recebimento_itens where recebimento_id=p_recebimento) order by v.id for update;
 for item in select i.id from public.recebimento_itens i where i.recebimento_id=p_recebimento order by i.id loop
  select coalesce(sum(v.qtd_recebida),0)::integer into total from public.recebimento_item_volumes v where v.recebimento_item_id=item.id;
  update public.recebimento_itens set volumes_recebidos_total=total where id=item.id and recebimento_id=p_recebimento;
  if not found then raise sqlstate 'PT503' using message='recalculo_nao_confirmado';end if;
  n:=n+1;
 end loop;
 return jsonb_build_object('message','Recálculo concluído','itens_atualizados',n,'erros',0);
end $$;

create function public.verificar_inatividade_recebimento_atomica(p_recebimento uuid) returns boolean
language plpgsql security invoker set search_path='' set timezone='UTC' as $$
declare r public.recebimentos%rowtype;instante timestamptz;inicio timestamptz;ultima timestamptz;limite timestamptz;fim timestamptz;total integer;
begin
 if auth.uid() is null or not coalesce(public.is_matic_user(),false) then raise sqlstate 'PT403' using message='acesso_negado';end if;
 select * into r from public.recebimentos where id=p_recebimento for update;
 if not found then raise sqlstate 'PT404' using message='recebimento_ausente';end if;
 if r.status<>'aberto' or not coalesce(r.timer_rodando,false) or r.timer_ultima_acao is null then return false;end if;
 instante:=pg_catalog.date_trunc('milliseconds',pg_catalog.clock_timestamp());
 inicio:=pg_catalog.date_trunc('milliseconds',r.timer_ultima_acao);
 ultima:=pg_catalog.date_trunc('milliseconds',coalesce(r.ultima_atividade_conferencia,r.timer_ultima_acao));limite:=ultima+interval '5 minutes';
 if instante<limite then return false;end if;
 fim:=greatest(limite,inicio);total:=coalesce(r.timer_segundos_totais,0)+greatest(0,floor(extract(epoch from(fim-inicio))))::integer;
 update public.recebimentos set timer_rodando=false,timer_segundos_totais=total,timer_ultima_acao=fim where id=p_recebimento and status='aberto';
 if not found then raise sqlstate 'PT503' using message='inatividade_nao_confirmada';end if;
 return true;
end $$;

revoke all on function public.conferir_recebimento_item_com_atividade(uuid,uuid,integer,integer),public.salvar_recebimento_os_com_atividade(uuid,text,jsonb),public.recalcular_recebimento_atomico(uuid),public.verificar_inatividade_recebimento_atomica(uuid) from public,anon,authenticated,service_role;
grant execute on function public.conferir_recebimento_item_com_atividade(uuid,uuid,integer,integer),public.salvar_recebimento_os_com_atividade(uuid,text,jsonb),public.recalcular_recebimento_atomico(uuid),public.verificar_inatividade_recebimento_atomica(uuid) to authenticated;
