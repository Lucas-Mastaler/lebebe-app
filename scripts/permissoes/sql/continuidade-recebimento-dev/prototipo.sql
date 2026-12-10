-- SOMENTE PGLITE DESCARTAVEL. NAO PUBLICAVEL / NAO MIGRATION / NAO EXECUTAR REMOTO.
-- O runner fixa engine/runtime e bloqueia rede. Este marcador nao autentica destino.
-- Nenhum consumidor/cron/middleware/guard operacional e alterado.
-- Interfaces EXTERNAS nao cobertas: JWT assinatura/issuer/audience/env/gateway,
-- getUser fresco, transporte preso ao mesmo JWT, whitelist real, modulo/capacidade,
-- unidade/autoria/prazo e semantica completa Auth (refresh/inactivity/single-session).
-- auth.users/sessions abaixo sao apenas own-pair SQL; nao substituem esses ANDs.
-- Trigger LAB prova efeito real sob RLS, NAO que o DML chamou exatamente o wrapper.
do $f$ begin
 if current_setting('laboratorio.continuidade',true) is distinct from 'pglite-descartavel' then raise exception 'laboratorio_nao_confirmado';end if;
end $f$;
create schema continuidade_privado;
revoke all on schema continuidade_privado from public,anon,authenticated,service_role;
grant usage on schema continuidade_privado to authenticated;
create table public.app_recibos_comandos_recebimento(
 comando_id uuid primary key, ator_id uuid not null,auth_user_id uuid not null,sessao_id uuid not null,
 recebimento_id uuid not null,item_id uuid not null,volume_numero integer not null,delta integer not null check(delta in(-1,1)),
 modulo text not null check(modulo='recebimento'),etapa text not null check(etapa='conferencia'),
 aceito_em timestamptz not null,origem_id uuid not null,data_brt date not null,hora_inicio time not null,hora_fim time not null,
 timezone text not null check(timezone='America/Sao_Paulo'),fingerprint text not null,resultado jsonb not null
);
-- Referencias historicas sao UUIDs sem FK para Auth/entidade/origem: logout,
-- remocao e old-app nao sao bloqueados nem apagam historia por cascata.
create table continuidade_privado.auditoria_recibos(
 comando_id uuid primary key references public.app_recibos_comandos_recebimento(comando_id) on delete restrict,
 ator_id uuid not null,auth_user_id uuid not null,sessao_id uuid not null,aceito_em timestamptz not null,
 acao text not null check(acao='delta_volume_aceito')
);
alter table public.app_recibos_comandos_recebimento enable row level security;
alter table continuidade_privado.auditoria_recibos enable row level security;
revoke all on public.app_recibos_comandos_recebimento,continuidade_privado.auditoria_recibos from public,anon,authenticated,service_role;
create function continuidade_privado.agora() returns timestamptz language sql volatile set search_path='' as $f$ select clock_timestamp() $f$;
revoke all on function continuidade_privado.agora() from public,anon,authenticated,service_role;

-- DEF apenas le/bloqueia a identidade propria; nenhum parametro de sujeito/sessao.
-- FOR SHARE exige SELECT+UPDATE do OWNER, nao do caller (metadados Root).
create function continuidade_privado.ator_atual() returns jsonb
language plpgsql volatile security definer set search_path='' set timezone='UTC' as $f$
declare j jsonb; singular jsonb; plural jsonb; u uuid; sid uuid; email_atual text; limite timestamptz;
 ator uuid; perfil uuid; ativo boolean; n integer; uid_atual uuid;
begin
 begin
  singular:=nullif(current_setting('request.jwt.claim',true),'')::jsonb;
  plural:=nullif(current_setting('request.jwt.claims',true),'')::jsonb;
  j:=auth.jwt();uid_atual:=auth.uid();
  if singular is not null and plural is not null and singular<>plural then raise exception 'claims_ambiguos';end if;
  if jsonb_typeof(j) is distinct from 'object' or j->>'role' is distinct from 'authenticated'
   or coalesce(j->>'sub','') !~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$'
   or coalesce(j->>'session_id','') !~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$'
   or jsonb_typeof(j->'exp') is distinct from 'number' or (j->>'exp')::numeric<>trunc((j->>'exp')::numeric) then raise exception 'claims_invalidos';end if;
  u:=(j->>'sub')::uuid;sid:=(j->>'session_id')::uuid;
  if uid_atual is distinct from u then raise exception 'uid_divergente';end if;
 exception when others then raise sqlstate 'PT403' using message='sessao_nao_confirmada';end;
 select a.email into email_atual from auth.users a where a.id=u for share;
 if not found or email_atual is null then raise sqlstate 'PT403' using message='sessao_nao_confirmada';end if;
 select s.not_after into limite from auth.sessions s where s.id=sid and s.user_id=u for share;
 if not found or (limite is not null and limite<=continuidade_privado.agora())
  or (j->>'exp')::numeric<=extract(epoch from continuidade_privado.agora()) then raise sqlstate 'PT403' using message='sessao_nao_confirmada';end if;
 perform 1 from public.usuarios_permitidos a where lower(a.email)=lower(email_atual) order by a.id for share;
 select count(*) into n from public.usuarios_permitidos a where lower(a.email)=lower(email_atual);
 if n<>1 then raise sqlstate 'PT403' using message='ator_publico_nao_confirmado';end if;
 select a.id,a.ativo into ator,ativo from public.usuarios_permitidos a where lower(a.email)=lower(email_atual);
 if not ativo then raise sqlstate 'PT403' using message='ator_publico_nao_confirmado';end if;
 perform 1 from public.app_usuarios_perfis x where x.usuario_id=ator for share;
 select x.perfil_id into perfil from public.app_usuarios_perfis x where x.usuario_id=ator;
 select p.ativo into ativo from public.app_perfis_acesso p where p.id=perfil for share;
 if not found or not ativo then raise sqlstate 'PT403' using message='perfil_nao_confirmado';end if;
 perform 1 from public.app_janelas_acesso_perfil w where w.perfil_id=perfil order by w.id for share;
 -- Tempo tambem pode ter passado esperando locks de ator/perfil/origem.
 if (limite is not null and limite<=continuidade_privado.agora())
  or (j->>'exp')::numeric<=extract(epoch from continuidade_privado.agora()) then raise sqlstate 'PT403' using message='sessao_nao_confirmada';end if;
 return jsonb_build_object('ator',ator,'auth',u,'sessao',sid,'perfil',perfil);
end $f$;
revoke all on function continuidade_privado.ator_atual() from public,anon,authenticated,service_role;
grant execute on function continuidade_privado.ator_atual() to authenticated;

create function continuidade_privado.ler_recibo(p_comando uuid) returns jsonb
language plpgsql volatile security definer set search_path='' as $f$
declare a jsonb; r public.app_recibos_comandos_recebimento%rowtype;
begin
 a:=continuidade_privado.ator_atual();
 select * into r from public.app_recibos_comandos_recebimento
 where comando_id=p_comando and ator_id=(a->>'ator')::uuid and auth_user_id=(a->>'auth')::uuid and sessao_id=(a->>'sessao')::uuid;
 if not found then return null;end if;
 return jsonb_build_object('fingerprint',r.fingerprint,'resultado',r.resultado);
end $f$;
revoke all on function continuidade_privado.ler_recibo(uuid) from public,anon,authenticated,service_role;
grant execute on function continuidade_privado.ler_recibo(uuid) to authenticated;

-- Escritor nao tem EXECUTE de caller; so TG OLD/NEW podem criar fatos.
create function continuidade_privado.capturar_efeito() returns trigger
language plpgsql security definer set search_path='' set timezone='UTC' as $f$
declare cmd text; d integer; a jsonb; r record; janela record; instante timestamptz; local_brt timestamp;
 resultado jsonb; volumes jsonb; recebido bigint; fp text;
begin
 cmd:=nullif(current_setting('laboratorio.comando_id',true),'');
 if cmd is null then return new;end if; -- old-app: nenhuma emissao retroativa.
 if cmd !~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' then raise sqlstate 'PT400' using message='comando_invalido';end if;
 if tg_op='UPDATE' and (new.id,new.recebimento_item_id,new.volume_numero,new.qtd_prevista)
  is distinct from (old.id,old.recebimento_item_id,old.volume_numero,old.qtd_prevista) then raise sqlstate 'PT400' using message='linhagem_imutavel';end if;
 d:=new.qtd_recebida-case when tg_op='INSERT' then 0 else old.qtd_recebida end;
 if d not in(-1,1) or new.qtd_prevista<1 or new.qtd_recebida<0 or new.qtd_recebida>new.qtd_prevista then raise sqlstate 'PT400' using message='efeito_nao_confirmado';end if;
 if not coalesce(public.is_matic_user(),false) then raise sqlstate 'PT403' using message='Acesso negado';end if;
 a:=continuidade_privado.ator_atual();
 select i.recebimento_id,i.volumes_previstos_total,i.volumes_por_item,p.status into r
 from public.recebimento_itens i join public.recebimentos p on p.id=i.recebimento_id where i.id=new.recebimento_item_id;
 -- Delta legado exige volume existente >=1, nao impoe teto volumes_por_item.
 if not found or r.status<>'aberto' or new.volume_numero<1 then raise sqlstate 'PT409' using message='fluxo_nao_confirmado';end if;
 instante:=continuidade_privado.agora();local_brt:=instante at time zone 'America/Sao_Paulo';
 select * into janela from public.app_janelas_acesso_perfil w where w.perfil_id=(a->>'perfil')::uuid and w.ativo and w.timezone='America/Sao_Paulo'
 and w.tipo=case extract(isodow from local_brt)::integer when 6 then 'sabado' when 7 then 'domingo' else 'seg_sex' end
 and local_brt::time>=w.hora_inicio and local_brt::time<w.hora_fim;
 if not found then raise sqlstate 'PT403' using message='inicio_fora_da_janela';end if;
 select coalesce(sum(v.qtd_recebida),0),jsonb_agg(jsonb_build_object('id',v.id,'volume_numero',v.volume_numero,'qtd_prevista',v.qtd_prevista,'qtd_recebida',v.qtd_recebida) order by v.volume_numero)
 into recebido,volumes from public.recebimento_item_volumes v where v.recebimento_item_id=new.recebimento_item_id;
 resultado:=jsonb_build_object('volumes',volumes,'item_total_recebido',recebido,'item_total_previsto',r.volumes_previstos_total,'item_status',case when recebido>=r.volumes_previstos_total and r.volumes_previstos_total>0 then 'concluido' when recebido>0 then 'parcial' else 'pendente' end);
 fp:=md5(jsonb_build_array(a->>'ator',a->>'auth',a->>'sessao',r.recebimento_id,new.recebimento_item_id,new.volume_numero,d,'recebimento','conferencia')::text);
 begin
  insert into public.app_recibos_comandos_recebimento values(cmd::uuid,(a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid,r.recebimento_id,new.recebimento_item_id,new.volume_numero,d,'recebimento','conferencia',instante,janela.id,local_brt::date,janela.hora_inicio,janela.hora_fim,'America/Sao_Paulo',fp,resultado);
 exception when unique_violation then raise sqlstate 'PT409' using message='comando_conflitante';end;
 insert into continuidade_privado.auditoria_recibos values(cmd::uuid,(a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid,instante,'delta_volume_aceito');
 return new;
end $f$;
revoke all on function continuidade_privado.capturar_efeito() from public,anon,authenticated,service_role;
create trigger laboratorio_recibo_efeito after insert or update on public.recebimento_item_volumes for each row execute function continuidade_privado.capturar_efeito();

-- Valida ao final: DML direto marcado sem atualizar o agregado nao confirma comando.
create function continuidade_privado.validar_agregado() returns trigger language plpgsql security definer set search_path='' as $f$
declare total bigint; atual bigint;
begin
 select i.volumes_recebidos_total into atual from public.recebimento_itens i where i.id=new.item_id;
 if found then
  select coalesce(sum(v.qtd_recebida),0) into total from public.recebimento_item_volumes v where v.recebimento_item_id=new.item_id;
  if atual<>total then raise sqlstate 'PT409' using message='agregado_nao_confirmado';end if;
 end if;
 return null;
end $f$;
revoke all on function continuidade_privado.validar_agregado() from public,anon,authenticated,service_role;
create constraint trigger laboratorio_agregado after insert on public.app_recibos_comandos_recebimento deferrable initially deferred for each row execute function continuidade_privado.validar_agregado();
create function continuidade_privado.imutavel() returns trigger language plpgsql set search_path='' as $f$ begin raise sqlstate 'PT403' using message='historico_imutavel';end $f$;
revoke all on function continuidade_privado.imutavel() from public,anon,authenticated,service_role;
create trigger recibo_imutavel before update or delete on public.app_recibos_comandos_recebimento for each row execute function continuidade_privado.imutavel();
create trigger auditoria_imutavel before update or delete on continuidade_privado.auditoria_recibos for each row execute function continuidade_privado.imutavel();

create function public.laboratorio_conferir_delta_com_recibo(p_comando uuid,p_recebimento uuid,p_item uuid,p_volume integer,p_delta integer)
returns jsonb language plpgsql security invoker set search_path='' as $f$
declare a jsonb; existente jsonb; resultado jsonb; fp text; anterior text;
begin
 if p_comando is null or p_volume is null or p_volume<1 or p_delta is null or p_delta not in(-1,1) then raise sqlstate 'PT400' using message='comando_invalido';end if;
 if not coalesce(public.is_matic_user(),false) then raise sqlstate 'PT403' using message='Acesso negado';end if;
 a:=continuidade_privado.ator_atual();
 -- Mesmo prefixo de locks de dominio da RPC nao modificada.
 perform 1 from public.recebimentos p where p.id=p_recebimento and p.status='aberto' for update;
 if not found then raise sqlstate 'PT409' using message='fluxo_nao_confirmado';end if;
 perform 1 from public.recebimento_itens i where i.id=p_item and i.recebimento_id=p_recebimento for update;
 if not found then raise sqlstate 'PT404' using message='item_nao_confirmado';end if;
 perform 1 from public.recebimento_item_volumes v where v.recebimento_item_id=p_item order by v.volume_numero for update;
 fp:=md5(jsonb_build_array(a->>'ator',a->>'auth',a->>'sessao',p_recebimento,p_item,p_volume,p_delta,'recebimento','conferencia')::text);
 existente:=continuidade_privado.ler_recibo(p_comando);
 if existente is not null then
  if existente->>'fingerprint'<>fp then raise sqlstate 'PT409' using message='comando_conflitante';end if;
  return existente->'resultado'; -- Reconciliacao: nunca renova origem/instante/delta.
 end if;
 anterior:=current_setting('laboratorio.comando_id',true);
 perform set_config('laboratorio.comando_id',p_comando::text,true);
 resultado:=public.conferir_recebimento_item(p_recebimento,p_item,p_volume,p_delta);
 perform set_config('laboratorio.comando_id',coalesce(anterior,''),true);
 existente:=continuidade_privado.ler_recibo(p_comando);
 if existente is null or existente->'resultado' is distinct from resultado then raise sqlstate 'PT409' using message='efeito_recibo_divergente';end if;
 return resultado;
end $f$;
revoke all on function public.laboratorio_conferir_delta_com_recibo(uuid,uuid,uuid,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.laboratorio_conferir_delta_com_recibo(uuid,uuid,uuid,integer,integer) to authenticated;
