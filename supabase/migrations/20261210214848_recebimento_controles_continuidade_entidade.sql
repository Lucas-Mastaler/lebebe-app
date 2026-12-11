-- R03: capacidades transacionais estreitas para controles da entidade iniciada.
-- Nao cria contexto. OFF nega novos wrappers PT503; janela atual delega a canonica.
set local lock_timeout='5s';
set local statement_timeout='60s';
do $preflight$ begin
 if current_user<>'postgres' or not exists(select 1 from recebimento_continuidade_privado.configuracao where id and not habilitado)
  or to_regclass('recebimento_fronteira_privado.controles')is not null or to_regprocedure('public.controlar_timer_recebimento_com_continuidade(uuid,boolean)')is not null
  or to_regprocedure('public.revisar_pausa_recebimento_com_continuidade(uuid,uuid,text,text,text)')is not null
  then raise exception 'Fronteira OFF/ausencia nao confirmada';end if;
 if(select md5(replace(prosrc,chr(13),''))from pg_proc where oid=to_regprocedure('recebimento_fronteira_privado.proteger_dml()'))is distinct from'70c3d6d5d0a5e3e4a4abaa9254132042'then raise exception 'Fronteira base divergente';end if;
 if (select md5(replace(prosrc,chr(13),''))from pg_proc where oid=to_regprocedure('public.controlar_timer_recebimento(uuid,boolean)'))is distinct from'f73c751707816cd5b9b1348a2aab5d35'
  or(select md5(replace(prosrc,chr(13),''))from pg_proc where oid=to_regprocedure('public.revisar_pausa_recebimento(uuid,uuid,text,text,text)'))is distinct from'ebc28c71d45fc065b11aa0b1de40a8d1'
  then raise exception 'Controles canonicos divergentes';end if;
end $preflight$;
create table recebimento_fronteira_privado.controles(
 tx xid8 primary key,recebimento uuid not null,operacao text not null check(operacao in('timer','pausa')),
 auth_user uuid not null,sessao uuid not null,alvo uuid not null,antes jsonb not null,esperado jsonb not null,
 aplicado boolean not null default false,referencia timestamptz not null
);
alter table recebimento_fronteira_privado.controles enable row level security;
revoke all on recebimento_fronteira_privado.controles from public,anon,authenticated,service_role;
create function recebimento_fronteira_privado.preparar_controle(p_recebimento uuid,p_operacao text,p_rodando boolean,p_pausa uuid,p_decisao text,p_inicio text,p_fim text)returns timestamptz
language plpgsql volatile security definer set search_path='' set timezone='UTC'as $$
declare a jsonb;r public.recebimentos%rowtype;p public.recebimento_pausas%rowtype;instante timestamptz;ref timestamptz;inicio timestamptz;fim timestamptz;ultima timestamptz;limite timestamptz;marca timestamptz;total integer;rodando boolean;expirou boolean:=false;antes jsonb;esperado jsonb;alvo uuid;
begin
 if not coalesce((select habilitado from recebimento_continuidade_privado.configuracao where id),false)then raise sqlstate'PT503'using message='piloto_desligado';end if;
 if recebimento_fronteira_privado.inicio_permitido()then return null;end if;
 if p_operacao is null or p_operacao not in('timer','pausa')or p_recebimento is null then raise sqlstate'PT400'using message='controle_invalido';end if;
 a:=recebimento_continuidade_privado.ator_atual();
 select * into r from public.recebimentos where id=p_recebimento for update;
 if not found then raise sqlstate'PT404'using message='recebimento_ausente';end if;
 if r.status<>'aberto'then raise sqlstate'PT400'using message='recebimento_fechado';end if;
 if (recebimento_continuidade_privado.ler_retomada_recebimento(p_recebimento)->>'permitido')is distinct from'true'then raise sqlstate'PT403'using message='continuidade_da_entidade_nao_confirmada';end if;
 instante:=recebimento_continuidade_privado.agora();
 if(auth.jwt()->>'exp')::numeric<=extract(epoch from instante)or not exists(select 1 from auth.sessions s where s.id=(a->>'sessao')::uuid and s.user_id=(a->>'auth')::uuid and(s.not_after is null or s.not_after>instante))then raise sqlstate'PT403'using message='sessao_nao_confirmada';end if;
 ref:=date_trunc('milliseconds',instante);
 if p_operacao='timer'then
  if p_rodando is null or p_pausa is not null or p_decisao is not null or p_inicio is not null or p_fim is not null then raise sqlstate'PT400'using message='campo_ausente';end if;
  antes:=to_jsonb(r);esperado:=antes;alvo:=r.id;total:=coalesce(r.timer_segundos_totais,0);rodando:=r.timer_rodando;marca:=r.timer_ultima_acao;
  if rodando and marca is not null then
   inicio:=date_trunc('milliseconds',marca);ultima:=date_trunc('milliseconds',coalesce(r.ultima_atividade_conferencia,marca));limite:=ultima+interval'5 minutes';
   if ref>=limite then fim:=greatest(limite,inicio);total:=total+greatest(0,floor(extract(epoch from(fim-inicio))))::integer;rodando:=false;expirou:=true;marca:=fim;end if;
  end if;
  if p_rodando then
   esperado:=antes||jsonb_build_object('timer_rodando',true,'timer_ultima_acao',ref,'ultima_atividade_conferencia',ref,'timer_segundos_totais',case when expirou then total else r.timer_segundos_totais end);
  elsif not coalesce(rodando,false)then
   if expirou then esperado:=antes||jsonb_build_object('timer_rodando',false,'timer_segundos_totais',total,'timer_ultima_acao',marca);end if;
  else
   inicio:=coalesce(date_trunc('milliseconds',marca),'epoch'::timestamptz);total:=total+greatest(0,floor(extract(epoch from(ref-inicio))))::integer;
   esperado:=antes||jsonb_build_object('timer_rodando',false,'timer_segundos_totais',total,'timer_ultima_acao',ref);
  end if;
 else
  if p_rodando is not null or p_decisao is null or p_decisao not in('trabalhando','pausado','editado')then raise sqlstate'PT400'using message='decisao_invalida';end if;
  select * into p from public.recebimento_pausas where id=p_pausa and recebimento_id=p_recebimento for update;
  if not found then raise sqlstate'PT400'using message='pausa_ausente';end if;
  if p_decisao='editado'then
   if p_inicio is null or p_inicio=''then raise sqlstate'PT400'using message='inicio_ausente';end if;
   if p_fim is null or p_fim=''then raise sqlstate'PT400'using message='fim_ausente';end if;
   begin if p_inicio!~'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$'then raise exception'formato';end if;inicio:=p_inicio::timestamptz;exception when others then raise sqlstate'PT400'using message='inicio_invalido';end;
   begin if p_fim!~'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$'then raise exception'formato';end if;fim:=p_fim::timestamptz;exception when others then raise sqlstate'PT400'using message='fim_invalido';end;
   if fim<=inicio then raise sqlstate'PT400'using message='ordem_invalida';end if;
   if inicio<date_trunc('milliseconds',p.inicio_pausa)or fim>date_trunc('milliseconds',p.fim_pausa)then raise sqlstate'PT400'using message='periodo_fora_janela';end if;
  end if;
  antes:=to_jsonb(p);alvo:=p.id;esperado:=antes||jsonb_build_object('status','revisado','decisao',p_decisao,'periodo_trabalhado_inicio',inicio,'periodo_trabalhado_fim',fim,'updated_at',ref);
 end if;
 insert into recebimento_fronteira_privado.controles(tx,recebimento,operacao,auth_user,sessao,alvo,antes,esperado,referencia)
 values(pg_current_xact_id(),p_recebimento,p_operacao,(a->>'auth')::uuid,(a->>'sessao')::uuid,alvo,antes,esperado,ref);
 return ref;
exception when unique_violation then raise sqlstate'PT409'using message='controle_concorrente_na_transacao';end$$;
-- Somente o trigger owner chama o checker; nenhuma capacidade vem do body/GUC.
create function recebimento_fronteira_privado.controle_dml(p_tabela text,p_operacao text,p_antes jsonb,p_depois jsonb)returns boolean
language plpgsql volatile security definer set search_path=''as $$
declare c recebimento_fronteira_privado.controles%rowtype;
begin
 select * into c from recebimento_fronteira_privado.controles where tx=pg_current_xact_id()for update;
 if not found or p_operacao<>'UPDATE'or p_tabela<>(case c.operacao when'timer'then'recebimentos'else'recebimento_pausas'end) or p_antes->>'id'<>c.alvo::text then return false;end if;
 if c.aplicado or auth.uid()is distinct from c.auth_user or(auth.jwt()->>'session_id')::uuid is distinct from c.sessao or p_antes is distinct from c.antes or p_depois is distinct from c.esperado then raise sqlstate'PT403'using message='controle_fora_capacidade';end if;
 return true;
end$$;
create function recebimento_fronteira_privado.controle_efeito()returns trigger
language plpgsql volatile security definer set search_path=''as $$
begin
 if recebimento_fronteira_privado.controle_dml(tg_table_name,tg_op,to_jsonb(old),to_jsonb(new))then update recebimento_fronteira_privado.controles set aplicado=true where tx=pg_current_xact_id();end if;
 return new;
end$$;
create trigger fronteira_controle_efeito after update on public.recebimentos for each row execute function recebimento_fronteira_privado.controle_efeito();
create trigger fronteira_controle_efeito after update on public.recebimento_pausas for each row execute function recebimento_fronteira_privado.controle_efeito();
create function recebimento_fronteira_privado.controle_commit()returns trigger
language plpgsql volatile security definer set search_path=''as $$
declare c recebimento_fronteira_privado.controles%rowtype;atual jsonb;a jsonb;
begin
 select * into c from recebimento_fronteira_privado.controles where tx=new.tx;
 if not found then return null;end if;
 if c.tx is distinct from pg_current_xact_id()or(c.antes is distinct from c.esperado and not c.aplicado)then raise sqlstate'PT409'using message='controle_sem_efeito_real';end if;
 a:=recebimento_continuidade_privado.ator_atual();
 if (a->>'auth')::uuid is distinct from c.auth_user or(a->>'sessao')::uuid is distinct from c.sessao or(recebimento_continuidade_privado.ler_retomada_recebimento(c.recebimento)->>'permitido')is distinct from'true'then raise sqlstate'PT403'using message='continuidade_da_entidade_nao_confirmada';end if;
 if c.operacao='timer'then select to_jsonb(r)into atual from public.recebimentos r where id=c.alvo;else select to_jsonb(p)into atual from public.recebimento_pausas p where id=c.alvo;end if;
 if atual is distinct from c.esperado then raise sqlstate'PT409'using message='controle_final_divergente';end if;
 delete from recebimento_fronteira_privado.controles where tx=c.tx;return null;
end$$;
create constraint trigger fronteira_controle_commit after insert on recebimento_fronteira_privado.controles deferrable initially deferred for each row execute function recebimento_fronteira_privado.controle_commit();

create or replace function recebimento_fronteira_privado.proteger_dml() returns trigger
language plpgsql volatile security definer set search_path='' set timezone='UTC' as $$
declare ligado boolean;cmd text;ctx text;c recebimento_fronteira_privado.intencoes%rowtype;v jsonb;total bigint;
begin
 -- Servico/owner mantem contrato legado; nao recebem capacidades de continuidade.
 if current_setting('role',true) is distinct from 'authenticated' then if tg_op='DELETE' then return old;else return new;end if;end if;
 select habilitado into ligado from recebimento_continuidade_privado.configuracao where id;
 if not found then raise sqlstate 'PT503' using message='configuracao_ausente';end if;
 if not ligado then if tg_op='DELETE' then return old;else return new;end if;end if;
 cmd:=nullif(current_setting('recebimento_continuidade.comando',true),'');ctx:=nullif(current_setting('recebimento_continuidade.contexto',true),'');
 if(tg_table_name='recebimentos' and tg_op='UPDATE')or(tg_table_name='recebimento_pausas' and tg_op='INSERT')then
  select * into c from recebimento_fronteira_privado.intencoes where tx=pg_current_xact_id() and recebimento=case when tg_table_name='recebimentos' then new.id else(to_jsonb(new)->>'recebimento_id')::uuid end
   and referencia is not null and pai_depois is null order by ordem limit 1 for update;
  if found then
   if auth.uid() is distinct from c.auth_user or(auth.jwt()->>'session_id')::uuid is distinct from c.sessao
    then raise sqlstate 'PT403' using message='cap_transacional_ausente';end if;
   if tg_table_name='recebimentos' then
    if c.pai_tentado or to_jsonb(old) is distinct from c.pai_antes or to_jsonb(new) is distinct from c.pai_esperado then raise sqlstate 'PT403' using message='atividade_fora_cap';end if;
    update recebimento_fronteira_privado.intencoes set pai_tentado=true where tx=c.tx and comando=c.comando;
   else
    if c.pausa_esperada is null or c.pausa_depois is not null or(to_jsonb(new)-'id'-'created_at'-'updated_at')is distinct from c.pausa_esperada
     or new.id is null or(new.created_at,new.updated_at)is distinct from(transaction_timestamp(),transaction_timestamp()) then raise sqlstate 'PT403' using message='pausa_fora_cap';end if;
   end if;
   return new;
  end if;
 end if;
 if tg_op='UPDATE' and tg_table_name in('recebimento_item_volumes','recebimento_itens') and (cmd is not null or ctx is not null) then
  if cmd is null or ctx is null or cmd !~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' or ctx !~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' then raise sqlstate 'PT400' using message='comando_invalido';end if;
  select * into c from recebimento_fronteira_privado.intencoes where tx=pg_current_xact_id() and comando=cmd::uuid and contexto=ctx::uuid for update;
  if not found or auth.uid() is distinct from c.auth_user or (auth.jwt()->>'session_id')::uuid is distinct from c.sessao then raise sqlstate 'PT403' using message='cap_transacional_ausente';end if;
  if tg_table_name='recebimento_item_volumes' then
   if c.volume_antes is not null or old.recebimento_item_id<>c.item or old.volume_numero<>c.volume
    or to_jsonb(new)-'qtd_recebida' is distinct from to_jsonb(old)-'qtd_recebida'
    or new.qtd_recebida::bigint-old.qtd_recebida::bigint<>c.delta or new.qtd_recebida<0 or new.qtd_recebida>new.qtd_prevista then raise sqlstate 'PT400' using message='efeito_fora_cap';end if;
   if not recebimento_continuidade_privado.item_normal(c.recebimento,c.item) then raise sqlstate 'PT403' using message='item_fora_piloto';end if;
   update recebimento_fronteira_privado.intencoes set volume_antes=to_jsonb(old),volume_depois=to_jsonb(new) where tx=c.tx and comando=c.comando;
  else
   if c.receipt_tx is distinct from pg_current_xact_id() or c.receipt is null or c.item_esperado is not null or c.item_depois is not null or old.id<>c.item
    or to_jsonb(old) is distinct from c.item_antes or to_jsonb(new)-'volumes_recebidos_total' is distinct from to_jsonb(old)-'volumes_recebidos_total'
    or new.volumes_recebidos_total::bigint is distinct from (c.receipt#>>'{resultado,item_total_recebido}')::bigint then raise sqlstate 'PT403' using message='cache_fora_cap';end if;
   select coalesce(sum(qtd_recebida),0) into total from public.recebimento_item_volumes where recebimento_item_id=c.item;
   if new.volumes_recebidos_total::bigint<>total then raise sqlstate 'PT409' using message='agregado_nao_confirmado';end if;
   update recebimento_fronteira_privado.intencoes set item_esperado=to_jsonb(new) where tx=c.tx and comando=c.comando;
  end if;
  return new;
 end if;
 if recebimento_fronteira_privado.controle_dml(tg_table_name,tg_op,case when tg_op='INSERT'then null else to_jsonb(old)end,case when tg_op='DELETE'then null else to_jsonb(new)end)then return new;end if;
 -- Nenhum contexto de delta concede status/timer/metadados/INSERT/DELETE.
 if not recebimento_fronteira_privado.inicio_permitido() then raise sqlstate 'PT403' using message='inicio_fora_da_janela';end if;
 if tg_op='DELETE' then return old;else return new;end if;
end$$;

create function public.controlar_timer_recebimento_com_continuidade(p_recebimento uuid,p_rodando boolean) returns jsonb
language plpgsql volatile security invoker set search_path='' set timezone='UTC' as $$
declare referencia_controle timestamptz;r public.recebimentos%rowtype;instante timestamptz;inicio timestamptz;ultima timestamptz;limite timestamptz;fim timestamptz;
 total integer;rodando boolean;expirou boolean:=false;marca timestamptz;resultado jsonb;
begin
 referencia_controle:=recebimento_fronteira_privado.preparar_controle(p_recebimento,'timer',p_rodando,null,null,null,null);
 if referencia_controle is null then return public.controlar_timer_recebimento(p_recebimento,p_rodando);end if;
 if not coalesce(public.is_matic_user(),false) then raise sqlstate 'PT403' using message='acesso_negado';end if;
 select * into r from public.recebimentos where id=p_recebimento for update;
 if not found then raise sqlstate 'PT404' using message='recebimento_ausente';end if;
 if r.status<>'aberto' then raise sqlstate 'PT400' using message='recebimento_fechado';end if;
 if p_rodando is null then raise sqlstate 'PT400' using message='campo_ausente';end if;
 instante:=referencia_controle;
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

create function public.revisar_pausa_recebimento_com_continuidade(p_recebimento uuid,p_pausa uuid,p_decisao text,p_inicio text,p_fim text) returns jsonb
language plpgsql volatile security invoker set search_path='' set timezone='UTC' as $$
declare referencia_controle timestamptz;r public.recebimentos%rowtype;p public.recebimento_pausas%rowtype;inicio timestamptz;fim timestamptz;instante timestamptz;
begin
 referencia_controle:=recebimento_fronteira_privado.preparar_controle(p_recebimento,'pausa',null,p_pausa,p_decisao,p_inicio,p_fim);
 if referencia_controle is null then return public.revisar_pausa_recebimento(p_recebimento,p_pausa,p_decisao,p_inicio,p_fim);end if;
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
 instante:=referencia_controle;
 update public.recebimento_pausas set status='revisado',decisao=p_decisao,periodo_trabalhado_inicio=inicio,periodo_trabalhado_fim=fim,updated_at=instante
  where id=p_pausa and recebimento_id=p_recebimento returning * into p;
 if not found then raise sqlstate 'PT503' using message='pausa_nao_confirmada';end if;
 return to_jsonb(p);
end$$;

revoke all on function recebimento_fronteira_privado.preparar_controle(uuid,text,boolean,uuid,text,text,text),recebimento_fronteira_privado.controle_dml(text,text,jsonb,jsonb),recebimento_fronteira_privado.controle_efeito(),recebimento_fronteira_privado.controle_commit()from public,anon,authenticated,service_role;
grant execute on function recebimento_fronteira_privado.preparar_controle(uuid,text,boolean,uuid,text,text,text)to authenticated;
revoke all on function public.controlar_timer_recebimento_com_continuidade(uuid,boolean),public.revisar_pausa_recebimento_com_continuidade(uuid,uuid,text,text,text)from public,anon,service_role;
grant execute on function public.controlar_timer_recebimento_com_continuidade(uuid,boolean),public.revisar_pausa_recebimento_com_continuidade(uuid,uuid,text,text,text)to authenticated;

