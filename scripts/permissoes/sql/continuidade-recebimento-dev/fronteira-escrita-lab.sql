-- LAB DESCARTAVEL, NAO MIGRATION. Nao aplicar DEV/PROD.
-- SELECT/RLS/grants de dominio e canonica4args permanecem intactos.
-- OFF = legado. ON restringe DML authenticated nas3 tabelas abaixo.
-- getUser fresco/SAMEJWT/HTTP/capacidade permanecem ANDs externos.
-- Preparar intent nao inicia atividade: COMMIT exige efeito+receipt+cache reais.
-- Historico e XID nao possuem FK Auth; nao bloqueiam logout/soft-disable.
do $preflight$ begin
 if current_setting('lebebe.laboratorio_descartavel',true) is distinct from 'fronteira-d028' then raise exception 'Somente LAB descartavel explicitamente marcado';end if;
 if current_user<>'postgres' or to_regnamespace('recebimento_fronteira_lab') is not null then raise exception 'LAB owner/ausencia nao confirmados';end if;
 if (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid=to_regprocedure('public.conferir_delta_recebimento_com_continuidade(uuid,uuid,uuid,uuid,integer,integer)'))
  is distinct from '7dd908dbc283279e22226fddc7430018' then raise exception 'Wrapper6 de continuidade incompatível com esta LAB';end if;
 if (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='public.conferir_recebimento_item(uuid,uuid,integer,integer)'::regprocedure)<>'8f1deb18dcc24b6876a6eee2f3a3df4b'
  or (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='recebimento_continuidade_privado.ator_atual()'::regprocedure)<>'7ad9d06e7385955fad38bbd16da47977' then raise exception 'Fontes canonicamente revistas divergentes';end if;
end $preflight$;
create schema recebimento_fronteira_lab;
revoke all on schema recebimento_fronteira_lab from public,anon,authenticated,service_role;
grant usage on schema recebimento_fronteira_lab to authenticated;
create table recebimento_fronteira_lab.intencoes(
 ordem bigint generated always as identity unique,tx xid8 not null,comando uuid not null,contexto uuid not null,
 recebimento uuid not null,item uuid not null,volume integer not null,delta integer not null check(delta in(-1,1)),
 ator uuid not null,auth_user uuid not null,sessao uuid not null,item_antes jsonb not null,
 volume_antes jsonb,volume_depois jsonb,item_depois jsonb,receipt jsonb,receipt_tx xid8,
 primary key(tx,comando)
);
alter table recebimento_fronteira_lab.intencoes enable row level security;
revoke all on all tables in schema recebimento_fronteira_lab from public,anon,authenticated,service_role;
revoke all on all sequences in schema recebimento_fronteira_lab from public,anon,authenticated,service_role;

-- Sem locks de ator/perfil/modulo depois de o legado travar o dominio.
-- Apenas o proprio par Auth usa SHARE; nunca dados Auth retornados ao caller.
create function recebimento_fronteira_lab.inicio_permitido() returns boolean
language plpgsql volatile security definer set search_path='' set timezone='UTC' as $$
declare j jsonb;singular jsonb;plural jsonb;u uuid;sid uuid;email_atual text;limite timestamptz;
 ator uuid;perfil uuid;chave text;ativo boolean;papel text;n integer;snapshot jsonb;instante timestamptz;local_brt timestamp;ligado boolean;
begin
 select habilitado into ligado from recebimento_continuidade_privado.configuracao where id for share;
 if not found or not ligado then raise sqlstate 'PT503' using message='piloto_desligado';end if;
 if not coalesce(public.is_matic_user(),false) then raise sqlstate 'PT403' using message='Acesso negado';end if;
 begin
  singular:=nullif(current_setting('request.jwt.claim',true),'')::jsonb;plural:=nullif(current_setting('request.jwt.claims',true),'')::jsonb;j:=auth.jwt();
  if singular is not null and plural is not null and singular<>plural then raise exception 'claims_ambiguos';end if;
  if jsonb_typeof(j) is distinct from 'object' or j->>'role' is distinct from 'authenticated'
   or coalesce(j->>'sub','') !~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$'
   or coalesce(j->>'session_id','') !~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$'
   or jsonb_typeof(j->'exp') is distinct from 'number' or (j->>'exp')::numeric<>trunc((j->>'exp')::numeric) then raise exception 'claims_invalidos';end if;
  u:=(j->>'sub')::uuid;sid:=(j->>'session_id')::uuid;if auth.uid() is distinct from u then raise exception 'uid_divergente';end if;
 exception when others then raise sqlstate 'PT403' using message='sessao_nao_confirmada';end;
 select a.email into email_atual from auth.users a where a.id=u for share;
 if not found or email_atual is null or lower(email_atual) is distinct from lower(j->>'email') then raise sqlstate 'PT403' using message='sessao_nao_confirmada';end if;
 select s.not_after into limite from auth.sessions s where s.id=sid and s.user_id=u for share;
 if not found then raise sqlstate 'PT403' using message='sessao_nao_confirmada';end if;
 select count(*) into n from public.usuarios_permitidos a where lower(a.email)=lower(email_atual);
 if n<>1 then raise sqlstate 'PT403' using message='ator_nao_confirmado';end if;
 select a.id,a.ativo,a.role into ator,ativo,papel from public.usuarios_permitidos a where lower(a.email)=lower(email_atual);
 if not ativo then raise sqlstate 'PT403' using message='ator_nao_confirmado';end if;
 if papel is distinct from 'superadmin' then
  select p.id,p.chave,p.ativo into perfil,chave,ativo from public.app_usuarios_perfis x join public.app_perfis_acesso p on p.id=x.perfil_id where x.usuario_id=ator;
  if not found or not ativo then raise sqlstate 'PT403' using message='perfil_nao_confirmado';end if;
  begin select public.consultar_contexto_permissoes(ator) into snapshot;exception when others then raise sqlstate 'PT503' using message='snapshot_nao_confirmado';end;
  if snapshot#>>'{modulos,recebimento,modo}' is distinct from 'legado' then raise sqlstate 'PT503' using message='modo_nao_suportado';end if;
  if snapshot#>>'{perfil,chave}' is distinct from chave or snapshot#>'{perfil,ativo}' is distinct from 'true'::jsonb
   or snapshot#>'{usuario,ativo}' is distinct from 'true'::jsonb or snapshot#>'{modulos,recebimento,ativo}' is distinct from 'true'::jsonb
   or snapshot#>'{modulos,recebimento,permitido}' is distinct from 'true'::jsonb then raise sqlstate 'PT403' using message='acesso_modulo_nao_confirmado';end if;
 end if;
 instante:=recebimento_continuidade_privado.agora();local_brt:=instante at time zone 'America/Sao_Paulo';
 if (limite is not null and limite<=instante) or (j->>'exp')::numeric<=extract(epoch from instante) then raise sqlstate 'PT403' using message='sessao_nao_confirmada';end if;
 if papel='superadmin' then return true;end if;
 return exists(select 1 from public.app_janelas_acesso_perfil w where w.perfil_id=perfil and w.ativo and w.timezone='America/Sao_Paulo'
  and w.tipo=case extract(isodow from local_brt)::integer when 6 then 'sabado' when 7 then 'domingo' else 'seg_sex' end
  and local_brt::time>=w.hora_inicio and local_brt::time<w.hora_fim)
  or exists(select 1 from public.app_janelas_acesso_usuario w where w.usuario_id=ator and w.ativo and w.revogado_em is null and w.timezone='America/Sao_Paulo'
   and w.vigencia_inicio is not null and w.vigencia_fim is not null and w.autorizado_por is not null and w.autorizado_em is not null and w.autorizado_em<=instante
   and local_brt::date between w.vigencia_inicio and w.vigencia_fim and extract(dow from local_brt)::smallint=any(w.dias_semana)
   and local_brt::time>=w.hora_inicio and local_brt::time<w.hora_fim);
end$$;
create function public.consultar_janela_recebimento() returns jsonb language sql volatile security invoker set search_path='' as $$
 select jsonb_build_object('permitido',recebimento_fronteira_lab.inicio_permitido())
$$;

-- Prefixo mantem a ordem do wrapper. Chamavel diretamente nao e prova de
-- wrapper: o ticket e somente intencao, inutil sem efeito+receipt+cache.
create function recebimento_fronteira_lab.preparar_delta(p_contexto uuid,p_comando uuid,p_recebimento uuid,p_item uuid,p_volume integer,p_delta integer) returns void
language plpgsql volatile security definer set search_path='' set timezone='UTC' as $$
declare a jsonb;i public.recebimento_itens%rowtype;estado text;
begin
 if p_contexto is null or p_comando is null or p_recebimento is null or p_item is null or p_volume is null or p_volume<1 or p_delta is null or p_delta not in(-1,1) then raise sqlstate 'PT400' using message='comando_invalido';end if;
 if not coalesce(public.is_matic_user(),false) then raise sqlstate 'PT403' using message='Acesso negado';end if;
 a:=recebimento_continuidade_privado.ator_atual();
 if not (a->>'habilitado')::boolean then raise sqlstate 'PT503' using message='piloto_desligado';end if;
 select status into estado from public.recebimentos where id=p_recebimento for update;
 if not found then raise sqlstate 'PT404' using message='recebimento_nao_encontrado';end if;
 if estado<>'aberto' then raise sqlstate 'PT409' using message='recebimento_nao_aberto';end if;
 select * into i from public.recebimento_itens where id=p_item and recebimento_id=p_recebimento for update;
 if not found then raise sqlstate 'PT404' using message='item_nao_encontrado';end if;
 perform 1 from public.recebimento_item_volumes where recebimento_item_id=p_item order by volume_numero for update;
 insert into recebimento_fronteira_lab.intencoes(tx,comando,contexto,recebimento,item,volume,delta,ator,auth_user,sessao,item_antes)
 values(pg_current_xact_id(),p_comando,p_contexto,p_recebimento,p_item,p_volume,p_delta,(a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid,to_jsonb(i));
exception when unique_violation then raise sqlstate 'PT409' using message='intencao_duplicada';end$$;

create function recebimento_fronteira_lab.proteger_dml() returns trigger
language plpgsql volatile security definer set search_path='' set timezone='UTC' as $$
declare ligado boolean;cmd text;ctx text;c recebimento_fronteira_lab.intencoes%rowtype;v jsonb;total bigint;
begin
 -- Servico/owner continuam legados, nao autorizados por este prototipo.
 if current_setting('role',true) is distinct from 'authenticated' then if tg_op='DELETE' then return old;else return new;end if;end if;
 select habilitado into ligado from recebimento_continuidade_privado.configuracao where id;
 if not found then raise sqlstate 'PT503' using message='configuracao_ausente';end if;
 if not ligado then if tg_op='DELETE' then return old;else return new;end if;end if;
 cmd:=nullif(current_setting('recebimento_continuidade.comando',true),'');ctx:=nullif(current_setting('recebimento_continuidade.contexto',true),'');
 if tg_op='UPDATE' and tg_table_name in('recebimento_item_volumes','recebimento_itens') and (cmd is not null or ctx is not null) then
  if cmd is null or ctx is null or cmd !~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' or ctx !~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' then raise sqlstate 'PT400' using message='comando_invalido';end if;
  select * into c from recebimento_fronteira_lab.intencoes where tx=pg_current_xact_id() and comando=cmd::uuid and contexto=ctx::uuid for update;
  if not found or auth.uid() is distinct from c.auth_user or (auth.jwt()->>'session_id')::uuid is distinct from c.sessao then raise sqlstate 'PT403' using message='cap_transacional_ausente';end if;
  if tg_table_name='recebimento_item_volumes' then
   if c.volume_antes is not null or old.recebimento_item_id<>c.item or old.volume_numero<>c.volume
    or to_jsonb(new)-'qtd_recebida' is distinct from to_jsonb(old)-'qtd_recebida'
    or new.qtd_recebida::bigint-old.qtd_recebida::bigint<>c.delta or new.qtd_recebida<0 or new.qtd_recebida>new.qtd_prevista then raise sqlstate 'PT400' using message='efeito_fora_cap';end if;
   if not recebimento_continuidade_privado.item_normal(c.recebimento,c.item) then raise sqlstate 'PT403' using message='item_fora_piloto';end if;
   update recebimento_fronteira_lab.intencoes set volume_antes=to_jsonb(old),volume_depois=to_jsonb(new) where tx=c.tx and comando=c.comando;
  else
   if c.receipt_tx is distinct from pg_current_xact_id() or c.receipt is null or c.item_depois is not null or old.id<>c.item
    or to_jsonb(old) is distinct from c.item_antes or to_jsonb(new)-'volumes_recebidos_total' is distinct from to_jsonb(old)-'volumes_recebidos_total'
    or new.volumes_recebidos_total::bigint is distinct from (c.receipt#>>'{resultado,item_total_recebido}')::bigint then raise sqlstate 'PT403' using message='cache_fora_cap';end if;
   select coalesce(sum(qtd_recebida),0) into total from public.recebimento_item_volumes where recebimento_item_id=c.item;
   if new.volumes_recebidos_total::bigint<>total then raise sqlstate 'PT409' using message='agregado_nao_confirmado';end if;
   update recebimento_fronteira_lab.intencoes set item_depois=to_jsonb(new) where tx=c.tx and comando=c.comando;
  end if;
  return new;
 end if;
 -- Nenhum contexto de delta concede status/timer/metadados/INSERT/DELETE.
 if not recebimento_fronteira_lab.inicio_permitido() then raise sqlstate 'PT403' using message='inicio_fora_da_janela';end if;
 if tg_op='DELETE' then return old;else return new;end if;
end$$;
create trigger fronteira_dml before insert or update or delete on public.recebimentos for each row execute function recebimento_fronteira_lab.proteger_dml();
create trigger fronteira_dml before insert or update or delete on public.recebimento_itens for each row execute function recebimento_fronteira_lab.proteger_dml();
create trigger fronteira_dml before insert or update or delete on public.recebimento_item_volumes for each row execute function recebimento_fronteira_lab.proteger_dml();

create function recebimento_fronteira_lab.receber_comando() returns trigger
language plpgsql volatile security definer set search_path='' set timezone='UTC' as $$
declare c recebimento_fronteira_lab.intencoes%rowtype;v jsonb;volumes jsonb;total bigint;previsto bigint;esperado jsonb;
begin
 select * into c from recebimento_fronteira_lab.intencoes where tx=pg_current_xact_id() and comando=new.id for update;
 if not found or c.receipt_tx is not null or c.volume_depois is null or (new.contexto_id,new.recebimento_id,new.item_id,new.volume_numero,new.delta) is distinct from(c.contexto,c.recebimento,c.item,c.volume,c.delta) then raise sqlstate 'PT403' using message='receipt_sem_efeito_cap';end if;
 select x into v from jsonb_array_elements(new.resultado->'volumes') x where x->>'id'=c.volume_depois->>'id';
 if v is distinct from (c.volume_depois-'recebimento_item_id') then raise sqlstate 'PT409' using message='receipt_volume_divergente';end if;
 select coalesce(sum(qtd_recebida),0),coalesce(jsonb_agg(jsonb_build_object('id',id,'volume_numero',volume_numero,'qtd_prevista',qtd_prevista,'qtd_recebida',qtd_recebida) order by volume_numero),'[]'::jsonb)
  into total,volumes from public.recebimento_item_volumes where recebimento_item_id=c.item;
 previsto:=(c.item_antes->>'volumes_previstos_total')::bigint;
 esperado:=jsonb_build_object('volumes',volumes,'item_total_recebido',total,'item_total_previsto',previsto,'item_status',case when total>=previsto and previsto>0 then 'concluido' when total>0 then 'parcial' else 'pendente' end);
 if new.resultado is distinct from esperado then raise sqlstate 'PT409' using message='receipt_agregado_divergente';end if;
 update recebimento_fronteira_lab.intencoes set receipt=to_jsonb(new),receipt_tx=pg_current_xact_id() where tx=c.tx and comando=c.comando;
 return new;
end$$;
create trigger fronteira_receipt after insert on recebimento_continuidade_privado.comandos for each row execute function recebimento_fronteira_lab.receber_comando();

create function recebimento_fronteira_lab.validar_cadeia() returns trigger
language plpgsql volatile security definer set search_path='' set timezone='UTC' as $$
declare c recebimento_fronteira_lab.intencoes%rowtype;ultimo recebimento_fronteira_lab.intencoes%rowtype;anterior recebimento_fronteira_lab.intencoes%rowtype;atual jsonb;
begin
 if new.tx is distinct from pg_current_xact_id() then raise sqlstate 'PT403' using message='transacao_divergente';end if;
 -- Validar o conjunto antes de apagar qualquer ticket. Eventos ja enfileirados
 -- depois da limpeza privada nao encontram linhas; cliente nao tem DELETE.
 for c in select * from recebimento_fronteira_lab.intencoes where tx=new.tx order by ordem loop
 if c.receipt_tx is distinct from c.tx or c.volume_antes is null or c.volume_depois is null or c.item_depois is null or c.receipt is null
  or c.receipt is distinct from (select to_jsonb(x) from recebimento_continuidade_privado.comandos x where x.id=c.comando)
  or not exists(select 1 from recebimento_continuidade_privado.auditoria a where a.comando_id=c.comando and a.contexto_id=c.contexto and a.acao='delta_aceito' and a.criado_em=(c.receipt->>'aceito_em')::timestamptz)
  then raise sqlstate 'PT409' using message='cadeia_incompleta';end if;
 select * into anterior from recebimento_fronteira_lab.intencoes where tx=c.tx and item=c.item and ordem<c.ordem order by ordem desc limit 1;
 if found and c.item_antes is distinct from anterior.item_depois then raise sqlstate 'PT409' using message='cadeia_item_divergente';end if;
 select * into anterior from recebimento_fronteira_lab.intencoes where tx=c.tx and volume_depois->>'id'=c.volume_depois->>'id' and ordem<c.ordem order by ordem desc limit 1;
 if found and c.volume_antes is distinct from anterior.volume_depois then raise sqlstate 'PT409' using message='cadeia_volume_divergente';end if;
 select * into ultimo from recebimento_fronteira_lab.intencoes where tx=c.tx and volume_depois->>'id'=c.volume_depois->>'id' order by ordem desc limit 1;
 select to_jsonb(x) into atual from public.recebimento_item_volumes x where x.id=(c.volume_depois->>'id')::uuid;
 if atual is distinct from ultimo.volume_depois then raise sqlstate 'PT409' using message='volume_final_divergente';end if;
 select * into ultimo from recebimento_fronteira_lab.intencoes where tx=c.tx and item=c.item order by ordem desc limit 1;
 select to_jsonb(x) into atual from public.recebimento_itens x where x.id=c.item;
 if atual is distinct from ultimo.item_depois then raise sqlstate 'PT409' using message='item_final_divergente';end if;
 end loop;
 delete from recebimento_fronteira_lab.intencoes where tx=new.tx;
 return null;
end$$;
create constraint trigger fronteira_commit after insert on recebimento_fronteira_lab.intencoes deferrable initially deferred for each row execute function recebimento_fronteira_lab.validar_cadeia();

-- Apenas1PERFORM novo apos replay, sem tocar o corpo da canonica4args.
create or replace function public.conferir_delta_recebimento_com_continuidade(p_contexto uuid,p_comando uuid,p_recebimento uuid,p_item uuid,p_volume integer,p_delta integer) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare a jsonb;existente jsonb;resultado jsonb;ctx_anterior text;cmd_anterior text;
begin
 if p_contexto is null or p_comando is null or p_recebimento is null or p_item is null or p_volume is null or p_volume<1 or p_delta is null or p_delta not in(-1,1) then raise sqlstate 'PT400' using message='comando_invalido';end if;
 if not coalesce(public.is_matic_user(),false) then raise sqlstate 'PT403' using message='Acesso negado';end if;
 a:=recebimento_continuidade_privado.ator_atual();
 if not (a->>'habilitado')::boolean then raise sqlstate 'PT503' using message='piloto_desligado';end if;
 -- Prefixo de identidade/origem acima; domínio mantém pai→item→volumes.
 perform 1 from public.recebimentos p where p.id=p_recebimento for update;
 if not found then raise sqlstate 'PT404' using message='recebimento_nao_encontrado';end if;
 perform 1 from public.recebimento_itens i where i.id=p_item and i.recebimento_id=p_recebimento for update;
 if not found then raise sqlstate 'PT404' using message='item_nao_encontrado';end if;
 perform 1 from public.recebimento_item_volumes v where v.recebimento_item_id=p_item order by v.volume_numero for update;
 existente:=recebimento_continuidade_privado.ler_comando(p_contexto,p_comando,p_recebimento,p_item,p_volume,p_delta);
 if existente->>'status'='confirmado' then return existente;end if;
 perform recebimento_fronteira_lab.preparar_delta(p_contexto,p_comando,p_recebimento,p_item,p_volume,p_delta);
 ctx_anterior:=current_setting('recebimento_continuidade.contexto',true);cmd_anterior:=current_setting('recebimento_continuidade.comando',true);
 perform set_config('recebimento_continuidade.contexto',p_contexto::text,true);perform set_config('recebimento_continuidade.comando',p_comando::text,true);
 resultado:=public.conferir_recebimento_item(p_recebimento,p_item,p_volume,p_delta);
 perform set_config('recebimento_continuidade.contexto',coalesce(ctx_anterior,''),true);perform set_config('recebimento_continuidade.comando',coalesce(cmd_anterior,''),true);
 existente:=recebimento_continuidade_privado.ler_comando(p_contexto,p_comando,p_recebimento,p_item,p_volume,p_delta);
 if existente->>'status' is distinct from 'confirmado' or existente->'resultado' is distinct from resultado then raise sqlstate 'PT409' using message='efeito_nao_confirmado';end if;
 return existente || '{"efeito_novo":true}'::jsonb;
end$$;
revoke all on all functions in schema recebimento_fronteira_lab from public,anon,authenticated,service_role;
grant execute on function recebimento_fronteira_lab.inicio_permitido(),recebimento_fronteira_lab.preparar_delta(uuid,uuid,uuid,uuid,integer,integer) to authenticated;
revoke all on function public.consultar_janela_recebimento() from public,anon,authenticated,service_role;
grant execute on function public.consultar_janela_recebimento() to authenticated;
