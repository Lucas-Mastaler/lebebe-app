-- Outbox de finalização. Nenhum worker/cron ou retry é ativado por esta migration.
-- O fechamento continua INVOKER e sujeito a RLS. Somente o journal é DEFINER.
do $preflight$ begin
 if current_user<>'postgres' or to_regprocedure('public.finalizar_recebimento_local_validado(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text,jsonb)') is null
 or to_regprocedure('public.is_matic_user()') is null or to_regprocedure('auth.uid()') is null
 or not exists(select 1 from pg_catalog.pg_class where oid=to_regclass('public.recebimentos') and relrowsecurity)
 or not exists(select 1 from pg_catalog.pg_attribute where attrelid='public.recebimentos'::regclass and attname='data_fim' and atttypid='timestamptz'::regtype and not attisdropped)
 then raise exception 'contrato_outbox_nao_confirmado';end if;
end $preflight$;
create schema recebimento_integracoes_privado;
revoke all on schema recebimento_integracoes_privado from public,anon,authenticated,service_role;
grant usage on schema recebimento_integracoes_privado to authenticated;

create table recebimento_integracoes_privado.entregas (
 recebimento_id uuid not null references public.recebimentos(id),
 destino text not null check(destino in('sheets','vps','calendar')),
 ordem smallint not null check(ordem between 1 and 3),
 finalizado_em timestamptz not null,
 ator uuid,
 transacao xid8 not null,
 payload jsonb,
 estado text not null default 'pendente' check(estado in('pendente','processando','confirmado','incerto')),
 tentativa uuid,
 referencia text,
 atualizado_em timestamptz not null default clock_timestamp(),
 primary key(recebimento_id,destino), unique(recebimento_id,ordem),
 check(payload is null or jsonb_typeof(payload)='object'),
 check((estado='pendente' and tentativa is null) or (estado<>'pendente' and tentativa is not null))
);
alter table recebimento_integracoes_privado.entregas enable row level security;
revoke all on recebimento_integracoes_privado.entregas from public,anon,authenticated,service_role;

create table recebimento_integracoes_privado.reconciliacoes (
 id bigint generated always as identity primary key,
 recebimento_id uuid not null,
 destino text not null,
 tentativa uuid not null,
 estado_anterior text not null,
 estado_novo text not null,
 evidencia text not null check(length(btrim(evidencia)) between 1 and 500),
 criado_em timestamptz not null default clock_timestamp(),
 foreign key(recebimento_id,destino) references recebimento_integracoes_privado.entregas
);
alter table recebimento_integracoes_privado.reconciliacoes enable row level security;
revoke all on recebimento_integracoes_privado.reconciliacoes from public,anon,authenticated,service_role;

create function recebimento_integracoes_privado.registrar_fechamento() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.status='aberto' and new.status='fechado' then
  if new.data_fim is null then raise exception using errcode='23514',message='Fechamento sem instante';end if;
  insert into recebimento_integracoes_privado.entregas(recebimento_id,destino,ordem,finalizado_em,ator,transacao)
   values(new.id,'sheets',1,new.data_fim,auth.uid(),pg_current_xact_id()),
         (new.id,'vps',2,new.data_fim,auth.uid(),pg_current_xact_id()),
         (new.id,'calendar',3,new.data_fim,auth.uid(),pg_current_xact_id());
 end if;
 return new;
end $$;
revoke all on function recebimento_integracoes_privado.registrar_fechamento() from public,anon,authenticated,service_role;
create trigger recebimento_integracoes_registrar_fechamento after update of status on public.recebimentos
for each row execute function recebimento_integracoes_privado.registrar_fechamento();

-- Só a transação/ator que efetivamente fechou pode preencher o journal.
-- Chamada posterior ou replay não transforma registro histórico em novo envio.
create function recebimento_integracoes_privado.preencher_payload(p_recebimento uuid,p_payload jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if auth.uid() is null or not coalesce(public.is_matic_user(),false) then raise exception using errcode='42501',message='Operador inválido';end if;
 if (select count(*) from recebimento_integracoes_privado.entregas e where e.recebimento_id=p_recebimento
  and e.transacao=pg_current_xact_id() and e.ator=auth.uid() and e.payload is null and e.estado='pendente')<>3 then
  raise exception using errcode='42501',message='Transição de fechamento própria não comprovada';
 end if;
 if jsonb_typeof(p_payload) is distinct from 'object' or
    (select array_agg(k order by k) from jsonb_object_keys(p_payload) k) is distinct from array['calendar','sheets','vps']::text[] or
    exists(select 1 from jsonb_each(p_payload) e where jsonb_typeof(e.value)<>'object') then
  raise exception using errcode='22023',message='Payload de integrações inválido';
 end if;
 if p_payload->'vps'->>'recebimentoId' is distinct from p_recebimento::text
 or p_payload->'calendar'->>'recebimentoId' is distinct from p_recebimento::text
 or not exists(select 1 from recebimento_integracoes_privado.entregas e
  where e.recebimento_id=p_recebimento and e.destino='vps'
  and (p_payload->'vps'->>'finalizadoEm')::timestamptz=e.finalizado_em) then
  raise exception using errcode='22023',message='Entidade de integração divergente';
 end if;
 update recebimento_integracoes_privado.entregas e set payload=p_payload->e.destino
 where e.recebimento_id=p_recebimento and e.transacao=pg_current_xact_id() and e.ator=auth.uid()
 and e.payload is null and e.estado='pendente';
 get diagnostics n=row_count;
 if n<>3 then raise exception using errcode='42501',message='Transição de fechamento própria não comprovada';end if;
end $$;
revoke all on function recebimento_integracoes_privado.preencher_payload(uuid,jsonb) from public,anon,service_role;
grant execute on function recebimento_integracoes_privado.preencher_payload(uuid,jsonb) to authenticated;

create function public.finalizar_recebimento_com_integracoes(
 p_recebimento uuid,p_data_fim timestamptz,p_duracao_segundos integer,p_correcao_manual boolean,
 p_manual_inicio timestamptz,p_manual_fim timestamptz,p_problema text,p_snapshot jsonb,p_integracoes jsonb
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
 r:=public.finalizar_recebimento_local_validado(p_recebimento,p_data_fim,p_duracao_segundos,p_correcao_manual,p_manual_inicio,p_manual_fim,p_problema,p_snapshot);
 if r='{"status":"fechado"}'::jsonb then
  perform recebimento_integracoes_privado.preencher_payload(p_recebimento,p_integracoes);
 end if;
 return r;
end $$;
revoke all on function public.finalizar_recebimento_com_integracoes(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text,jsonb,jsonb) from public,anon,service_role;
grant execute on function public.finalizar_recebimento_com_integracoes(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text,jsonb,jsonb) to authenticated;

-- Claim durável ANTES da rede. Crash/resposta perdida conserva processando e
-- exige reconciliação; não existe lease que volte automaticamente a pendente.
create function public.iniciar_entrega_recebimento(p_recebimento uuid,p_destino text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare e recebimento_integracoes_privado.entregas; t uuid; fim timestamptz;
begin
 select r.data_fim into fim from public.recebimentos r where r.id=p_recebimento and r.status='fechado' for update;
 if not found then return jsonb_build_object('status','indisponivel');end if;
 select * into e from recebimento_integracoes_privado.entregas where recebimento_id=p_recebimento and destino=p_destino for update;
 if not found or e.payload is null then return jsonb_build_object('status','sem_payload');end if;
 if e.finalizado_em is distinct from fim then return jsonb_build_object('status','fechamento_divergente');end if;
 if e.estado<>'pendente' then return jsonb_build_object('status',e.estado);end if;
 if exists(select 1 from recebimento_integracoes_privado.entregas a where a.recebimento_id=p_recebimento and a.ordem<e.ordem and a.estado in('pendente','processando')) then return jsonb_build_object('status','aguardar_anterior');end if;
 t:=gen_random_uuid();
 update recebimento_integracoes_privado.entregas set estado='processando',tentativa=t,atualizado_em=clock_timestamp() where recebimento_id=p_recebimento and destino=p_destino;
 return jsonb_build_object('status','iniciada','tentativa',t,'payload',e.payload);
end $$;
revoke all on function public.iniciar_entrega_recebimento(uuid,text) from public,anon,authenticated;
grant execute on function public.iniciar_entrega_recebimento(uuid,text) to service_role;

create function public.concluir_entrega_recebimento(p_recebimento uuid,p_destino text,p_tentativa uuid,p_confirmada boolean,p_referencia text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if p_confirmada is null or length(coalesce(p_referencia,''))>500 then raise exception using errcode='22023',message='Resultado inválido';end if;
 update recebimento_integracoes_privado.entregas set estado=case when p_confirmada then 'confirmado' else 'incerto' end,referencia=p_referencia,atualizado_em=clock_timestamp()
 where recebimento_id=p_recebimento and destino=p_destino and tentativa=p_tentativa and estado='processando';
 return found;
end $$;
revoke all on function public.concluir_entrega_recebimento(uuid,text,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.concluir_entrega_recebimento(uuid,text,uuid,boolean,text) to service_role;

-- Exclusivamente após consultar o provedor e comprovar presente/ausente.
-- A evidência é referência sanitizada, jamais token, payload ou dado pessoal.
create function public.reconciliar_entrega_recebimento(p_recebimento uuid,p_destino text,p_tentativa uuid,p_presente boolean,p_evidencia text) returns boolean
language plpgsql security definer set search_path='' as $$
declare e recebimento_integracoes_privado.entregas; novo text;
begin
 if p_presente is null or length(btrim(coalesce(p_evidencia,''))) not between 1 and 500 then raise exception using errcode='22023',message='Evidência obrigatória';end if;
 perform r.id from public.recebimentos r where r.id=p_recebimento and r.status='fechado' for update;
 if not found then return false;end if;
 select * into e from recebimento_integracoes_privado.entregas where recebimento_id=p_recebimento and destino=p_destino for update;
 if not found or e.estado not in('processando','incerto') or e.tentativa is distinct from p_tentativa then return false;end if;
 novo:=case when p_presente then 'confirmado' else 'pendente' end;
 insert into recebimento_integracoes_privado.reconciliacoes(recebimento_id,destino,tentativa,estado_anterior,estado_novo,evidencia)
 values(p_recebimento,p_destino,p_tentativa,e.estado,novo,p_evidencia);
 update recebimento_integracoes_privado.entregas set estado=novo,tentativa=case when p_presente then tentativa else null end,referencia=p_evidencia,atualizado_em=clock_timestamp()
 where recebimento_id=p_recebimento and destino=p_destino;
 return true;
end $$;
revoke all on function public.reconciliar_entrega_recebimento(uuid,text,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.reconciliar_entrega_recebimento(uuid,text,uuid,boolean,text) to service_role;

-- Consulta dirigida, sem acesso direto às tabelas privadas e sem lista global.
create function public.consultar_entregas_recebimento(p_recebimento uuid) returns jsonb
language sql security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('destino',e.destino,'finalizado_em',e.finalizado_em,
  'estado',e.estado,'tentativa',e.tentativa,'payload',e.payload,'referencia',e.referencia,
  'atualizado_em',e.atualizado_em) order by e.ordem),'[]'::jsonb)
 from recebimento_integracoes_privado.entregas e where e.recebimento_id=p_recebimento
$$;
revoke all on function public.consultar_entregas_recebimento(uuid) from public,anon,authenticated;
grant execute on function public.consultar_entregas_recebimento(uuid) to service_role;
