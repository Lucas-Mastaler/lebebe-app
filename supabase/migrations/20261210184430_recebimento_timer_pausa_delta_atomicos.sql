-- Lote A consumido, piloto local OFF: delta + atividade + pausa na mesma TX.
-- Migration antes do app: o mutador passa a retornar {recibo,pausa_criada}.
-- Getter/recibo10/resultado4/canônica4 ficam intactos. Não aplicar a LAB
-- fronteira-escrita por cima deste corpo sem integração/revisão própria.
-- Rollback de app: manter SQL aditivo, flags OFF; não restaurar a canônica.
do $preflight$ begin
 if (select md5(replace(prosrc,E'\r\n',E'\n')) from pg_catalog.pg_proc where oid='public.conferir_recebimento_item(uuid,uuid,integer,integer)'::regprocedure)
   is distinct from '8f1deb18dcc24b6876a6eee2f3a3df4b' then raise exception 'canonica_divergente';end if;
 if (select md5(replace(prosrc,E'\r\n',E'\n')) from pg_catalog.pg_proc where oid='public.conferir_delta_recebimento_com_continuidade(uuid,uuid,uuid,uuid,integer,integer)'::regprocedure)
   is distinct from '7dd908dbc283279e22226fddc7430018' then raise exception 'wrapper_divergente';end if;
 if (select md5(replace(prosrc,E'\r\n',E'\n')) from pg_catalog.pg_proc where oid='public.consultar_comando_delta_recebimento(uuid,uuid,uuid,uuid,integer,integer)'::regprocedure)
   is distinct from '4cb699c6faef4089a03d4344167ee903' then raise exception 'getter_divergente';end if;
 if not exists(select 1 from pg_catalog.pg_constraint where conrelid='public.recebimento_pausas'::regclass and conname='recebimento_pausas_gap_unico' and contype='u')
   then raise exception 'pausas_sem_chave_gap';end if;
end $preflight$;

create or replace function public.conferir_delta_recebimento_com_continuidade(p_contexto uuid,p_comando uuid,p_recebimento uuid,p_item uuid,p_volume integer,p_delta integer) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare a jsonb;existente jsonb;resultado jsonb;ctx_anterior text;cmd_anterior text;
 timer public.recebimentos%rowtype;pausa public.recebimento_pausas%rowtype;
 instante timestamptz;inicio timestamptz;ultima timestamptz;limite timestamptz;fim timestamptz;
 total integer;rodando boolean;expirou boolean:=false;pausa_dto jsonb:=null;
begin
 if p_contexto is null or p_comando is null or p_recebimento is null or p_item is null or p_volume is null or p_volume<1 or p_delta is null or p_delta not in(-1,1) then raise sqlstate 'PT400' using message='comando_invalido';end if;
 if not coalesce(public.is_matic_user(),false) then raise sqlstate 'PT403' using message='Acesso negado';end if;
 a:=recebimento_continuidade_privado.ator_atual();
 if not (a->>'habilitado')::boolean then raise sqlstate 'PT503' using message='piloto_desligado';end if;
 -- Ordem existente: identidade/origem, pai, item, volumes; pausa só depois.
 select * into timer from public.recebimentos p where p.id=p_recebimento for update;
 if not found then raise sqlstate 'PT404' using message='recebimento_nao_encontrado';end if;
 perform 1 from public.recebimento_itens i where i.id=p_item and i.recebimento_id=p_recebimento for update;
 if not found then raise sqlstate 'PT404' using message='item_nao_encontrado';end if;
 perform 1 from public.recebimento_item_volumes v where v.recebimento_item_id=p_item order by v.volume_numero for update;
 existente:=recebimento_continuidade_privado.ler_comando(p_contexto,p_comando,p_recebimento,p_item,p_volume,p_delta);
 if existente->>'status'='confirmado' then return jsonb_build_object('recibo',existente,'pausa_criada',null);end if;
 ctx_anterior:=current_setting('recebimento_continuidade.contexto',true);cmd_anterior:=current_setting('recebimento_continuidade.comando',true);
 perform set_config('recebimento_continuidade.contexto',p_contexto::text,true);perform set_config('recebimento_continuidade.comando',p_comando::text,true);
 resultado:=public.conferir_recebimento_item(p_recebimento,p_item,p_volume,p_delta);
 perform set_config('recebimento_continuidade.contexto',coalesce(ctx_anterior,''),true);perform set_config('recebimento_continuidade.comando',coalesce(cmd_anterior,''),true);
 existente:=recebimento_continuidade_privado.ler_comando(p_contexto,p_comando,p_recebimento,p_item,p_volume,p_delta);
 if existente->>'status' is distinct from 'confirmado' or existente->'resultado' is distinct from resultado then raise sqlstate 'PT409' using message='efeito_nao_confirmado';end if;

 -- Date/Date.toISOString do helper legado operam em milissegundos. Truncar
 -- as entradas antes de subtrair preserva os floors nas fronteiras com micros.
 -- Só este instante rege TODA a atividade/pausa, inclusive depois de espera.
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
    -- Mesmo gap criado por outro writer: devolver a linha real, sem reabrir
    -- decisão nem sobrescrever limites/status já persistidos.
    select * into pausa from public.recebimento_pausas where recebimento_id=p_recebimento and ultima_atividade=ultima for update;
    if not found then raise exception 'pausa_nao_confirmada';end if;
   end if;
   pausa_dto:=jsonb_build_object('id',pausa.id,'recebimento_id',pausa.recebimento_id,'ultima_atividade',pausa.ultima_atividade,
    'inicio_pausa',pausa.inicio_pausa,'fim_pausa',pausa.fim_pausa,'duracao_pausa_segundos',pausa.duracao_pausa_segundos,
    'status',pausa.status,'decisao',pausa.decisao,'periodo_trabalhado_inicio',pausa.periodo_trabalhado_inicio,
    'periodo_trabalhado_fim',pausa.periodo_trabalhado_fim,'created_at',pausa.created_at,'updated_at',pausa.updated_at);
  end if;
 end if;
 -- INVOKER: RLS/ACL dos writes continuam vigentes. Zero rows nunca confirma.
 update public.recebimentos set timer_segundos_totais=case when expirou then total else timer_segundos_totais end,
  timer_rodando=true,timer_ultima_acao=case when not rodando then instante else timer_ultima_acao end,
  ultima_atividade_conferencia=instante where id=p_recebimento and status='aberto';
 if not found then raise exception 'atividade_nao_confirmada';end if;
 -- Campo transitório fora do recibo histórico. Replay/getter não o reconstituem.
 return jsonb_build_object('recibo',existente||'{"efeito_novo":true}'::jsonb,'pausa_criada',pausa_dto);
end$$;

-- CREATE OR REPLACE conserva owner/ACL; declarar a superfície pública exata.
revoke all on function public.conferir_delta_recebimento_com_continuidade(uuid,uuid,uuid,uuid,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.conferir_delta_recebimento_com_continuidade(uuid,uuid,uuid,uuid,integer,integer) to authenticated;
