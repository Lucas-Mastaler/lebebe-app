-- Reset de configuração de volumes com RLS e prova integral no COMMIT.
-- DELETE não é global: somente cap privada da mesma TX/ator/item, emitida sob
-- locks do pai e item. Nenhuma mutação de domínio executa como DEFINER.
do $preflight$ begin
 if current_user<>'postgres' or to_regprocedure('recebimento_escritas_privado.registrar_atividade(uuid)') is null
 or not exists(select 1 from pg_catalog.pg_class where oid=to_regclass('public.recebimento_item_volumes') and relrowsecurity)
 or not has_table_privilege('authenticated','public.recebimento_item_volumes','DELETE')
 or exists(select 1 from pg_catalog.pg_policy where polrelid='public.recebimento_item_volumes'::regclass and polcmd in('d','*') and polpermissive) then
  raise exception 'contrato_delete_restrito_nao_confirmado';end if;
end $preflight$;
create table recebimento_escritas_privado.resets (
 transacao xid8 not null,
 ator uuid not null,
 recebimento_id uuid not null,
 item_id uuid not null,
 volumes_por_item integer not null check(volumes_por_item>0),
 quantidade integer not null,
 total_previsto integer not null,
 volumes_anteriores integer not null,
 primary key(transacao,item_id)
);
alter table recebimento_escritas_privado.resets enable row level security;
revoke all on recebimento_escritas_privado.resets from public,anon,authenticated,service_role;

create function recebimento_escritas_privado.abrir_reset(p_recebimento uuid,p_item uuid,p_volumes integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.recebimento_itens%rowtype;estado text;qtd integer;antigos integer;
begin
 if auth.uid() is null or not coalesce(public.is_matic_user(),false) then raise sqlstate 'PT403' using message='acesso_negado';end if;
 select status into estado from public.recebimentos where id=p_recebimento for update;
 if not found or estado<>'aberto' then raise sqlstate 'PT409' using message='recebimento_nao_aberto';end if;
 select * into r from public.recebimento_itens where id=p_item and recebimento_id=p_recebimento for update;
 if not found then raise sqlstate 'PT404' using message='item_nao_pertence';end if;
 if p_volumes is null or p_volumes<1 or p_volumes=coalesce(nullif(r.volumes_por_item,0),1) then raise sqlstate 'PT400' using message='reset_invalido';end if;
 perform v.id from public.recebimento_item_volumes v where v.recebimento_item_id=p_item order by v.id for update;
 select count(*)::integer into antigos from public.recebimento_item_volumes where recebimento_item_id=p_item;
 -- Mesma quantidade agrupada derivada pelo consumidor legado (Math.round).
 qtd:=case when coalesce(nullif(r.volumes_por_item,0),1)>0 then round(r.volumes_previstos_total::numeric/coalesce(nullif(r.volumes_por_item,0),1))::integer else 0 end;
 insert into recebimento_escritas_privado.resets(transacao,ator,recebimento_id,item_id,volumes_por_item,quantidade,total_previsto,volumes_anteriores)
 values(pg_current_xact_id(),auth.uid(),p_recebimento,p_item,p_volumes,qtd,qtd*p_volumes,antigos);
 return jsonb_build_object('quantidade',qtd,'total_previsto',qtd*p_volumes,'volumes_anteriores',antigos);
end $$;
revoke all on function recebimento_escritas_privado.abrir_reset(uuid,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function recebimento_escritas_privado.abrir_reset(uuid,uuid,integer) to authenticated;

create function recebimento_escritas_privado.reset_permitido(p_item uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from recebimento_escritas_privado.resets r
 where r.transacao=pg_current_xact_id() and r.ator=auth.uid() and r.item_id=p_item)
$$;
revoke all on function recebimento_escritas_privado.reset_permitido(uuid) from public,anon,authenticated,service_role;
grant execute on function recebimento_escritas_privado.reset_permitido(uuid) to authenticated;
create policy recebimento_volumes_delete_reset_tx on public.recebimento_item_volumes
for delete to authenticated using(public.is_matic_user() and recebimento_escritas_privado.reset_permitido(recebimento_item_id));

create function recebimento_escritas_privado.comprovar_reset() returns trigger
language plpgsql security definer set search_path='' as $$
declare item public.recebimento_itens%rowtype;n integer;valido boolean;
begin
 if new.transacao<>pg_current_xact_id() then raise sqlstate 'PT409' using message='transacao_reset_divergente';end if;
 select * into item from public.recebimento_itens where id=new.item_id and recebimento_id=new.recebimento_id;
 if not found or item.volumes_por_item<>new.volumes_por_item or item.volumes_previstos_total<>new.total_previsto or item.volumes_recebidos_total<>0 then
  raise sqlstate 'PT409' using message='reset_item_nao_comprovado';end if;
 select count(*)::integer,coalesce(bool_and(v.volume_numero between 1 and new.volumes_por_item and v.qtd_prevista=new.quantidade and v.qtd_recebida=0),false)
 into n,valido from public.recebimento_item_volumes v where v.recebimento_item_id=new.item_id;
 if n<>new.volumes_por_item or not valido then raise sqlstate 'PT409' using message='rebuild_volumes_nao_comprovado';end if;
 -- Capacidade efêmera: a prova terminou, não reter XID/ator nem autorização.
 delete from recebimento_escritas_privado.resets where transacao=new.transacao and item_id=new.item_id;
 return null;
end $$;
revoke all on function recebimento_escritas_privado.comprovar_reset() from public,anon,authenticated,service_role;
create constraint trigger recebimento_reset_comprovar after insert on recebimento_escritas_privado.resets
deferrable initially deferred for each row execute function recebimento_escritas_privado.comprovar_reset();

create function public.editar_recebimento_item_atomico(p_recebimento uuid,p_item uuid,p_campos jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare r public.recebimento_itens%rowtype;novo public.recebimento_itens%rowtype;estado text;cap jsonb;vpi integer;mudou boolean:=false;n integer;pausa jsonb;
begin
 if auth.uid() is null or not coalesce(public.is_matic_user(),false) then raise sqlstate 'PT403' using message='acesso_negado';end if;
 if jsonb_typeof(p_campos) is distinct from 'object' or exists(select 1 from jsonb_object_keys(p_campos) k where k not in('corredor_final','nivel_final','prateleira_final','divergencia_tipo','divergencia_obs','avaria_foto_url','volumes_por_item')) then
  raise sqlstate 'PT400' using message='campos_invalidos';end if;
 select status into estado from public.recebimentos where id=p_recebimento for update;
 if not found then raise sqlstate 'PT404' using message='recebimento_ausente';end if;
 if estado<>'aberto' then raise sqlstate 'PT409' using message='recebimento_fechado';end if;
 select * into r from public.recebimento_itens where id=p_item and recebimento_id=p_recebimento for update;
 if not found then raise sqlstate 'PT404' using message='item_nao_pertence';end if;
 novo:=jsonb_populate_record(r,p_campos);
 if p_campos?'volumes_por_item' then
  vpi:=novo.volumes_por_item;
  if vpi is null or vpi<1 then raise sqlstate 'PT400' using message='volumes_invalidos';end if;
  mudou:=vpi<>coalesce(nullif(r.volumes_por_item,0),1);
  if mudou then
   cap:=recebimento_escritas_privado.abrir_reset(p_recebimento,p_item,vpi);
   delete from public.recebimento_item_volumes where recebimento_item_id=p_item;
   get diagnostics n=row_count;
   if n<>(cap->>'volumes_anteriores')::integer then raise sqlstate 'PT503' using message='delete_nao_confirmado';end if;
   insert into public.recebimento_item_volumes(recebimento_item_id,volume_numero,qtd_prevista,qtd_recebida)
   select p_item,v,(cap->>'quantidade')::integer,0 from generate_series(1,vpi)v;
   get diagnostics n=row_count;
   if n<>vpi then raise sqlstate 'PT503' using message='rebuild_nao_confirmado';end if;
   novo.volumes_previstos_total:=(cap->>'total_previsto')::integer;novo.volumes_recebidos_total:=0;
  end if;
 end if;
 if (p_campos-'volumes_por_item')='{}'::jsonb and not mudou then raise sqlstate 'PT400' using message='nenhum_campo_para_atualizar';end if;
 update public.recebimento_itens set corredor_final=novo.corredor_final,nivel_final=novo.nivel_final,prateleira_final=novo.prateleira_final,
  divergencia_tipo=novo.divergencia_tipo,divergencia_obs=novo.divergencia_obs,avaria_foto_url=novo.avaria_foto_url,
  volumes_por_item=case when mudou then novo.volumes_por_item else volumes_por_item end,
  volumes_previstos_total=case when mudou then novo.volumes_previstos_total else volumes_previstos_total end,
  volumes_recebidos_total=case when mudou then 0 else volumes_recebidos_total end
 where id=p_item and recebimento_id=p_recebimento returning * into novo;
 if not found then raise sqlstate 'PT503' using message='item_nao_confirmado';end if;
 pausa:=recebimento_escritas_privado.registrar_atividade(p_recebimento);
 return to_jsonb(novo)||jsonb_build_object('pausa_criada',pausa);
end $$;
revoke all on function public.editar_recebimento_item_atomico(uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.editar_recebimento_item_atomico(uuid,uuid,jsonb) to authenticated;
