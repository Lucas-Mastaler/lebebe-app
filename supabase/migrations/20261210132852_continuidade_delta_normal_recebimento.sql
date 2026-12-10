-- Piloto delta normal: aditivo, DESLIGADO. Migration-before-app. Sem fixtures,
-- concessões funcionais, alteração de Auth/RLS/canônica ou backfill.
-- Rollback: desligar configuracao (epoch muda) e reverter consumidor; conservar
-- história. ON torna falha da invalidação de contexto impeditiva do fechamento.
do $preflight$ begin
 if current_user <> 'postgres' or to_regnamespace('recebimento_continuidade_privado') is not null
  or to_regprocedure('public.conferir_delta_recebimento_com_continuidade(uuid,uuid,uuid,uuid,integer,integer)') is not null
  or to_regprocedure('public.consultar_comando_delta_recebimento(uuid,uuid,uuid,uuid,integer,integer)') is not null then
  raise exception 'Destino/ausência do núcleo de continuidade não confirmado';end if;
 if not exists(select 1 from pg_catalog.pg_proc where oid=to_regprocedure('public.conferir_recebimento_item(uuid,uuid,integer,integer)')
  and not prosecdef and md5(replace(prosrc,chr(13),''))='8f1deb18dcc24b6876a6eee2f3a3df4b') then
  raise exception 'Conferência canônica divergente';end if;
 if to_regprocedure('public.consultar_contexto_permissoes(uuid)') is null then raise exception 'Snapshot canônico ausente';end if;
 if exists(select 1 from (values ('vigencia_inicio'),('vigencia_fim'),('autorizado_por'),('autorizado_em'),('revogado_em')) v(coluna)
  where not exists(select 1 from pg_catalog.pg_attribute where attrelid='public.app_janelas_acesso_usuario'::regclass and attname=v.coluna and not attisdropped)) then
  raise exception 'Persistência temporal individual ainda não instalada';end if;
 if not has_table_privilege('postgres','auth.users','SELECT') or not has_table_privilege('postgres','auth.users','UPDATE')
  or not has_table_privilege('postgres','auth.sessions','SELECT') or not has_table_privilege('postgres','auth.sessions','UPDATE') then
  raise exception 'Own-pair Auth sem privilégios do owner revisado';end if;
 if exists(select 1 from pg_catalog.pg_trigger where tgname in ('recebimento_continuidade_capturar_delta','recebimento_continuidade_encerrar_operacoes') and not tgisinternal) then
  raise exception 'Trigger de continuidade já existe';end if;
end $preflight$;

create schema recebimento_continuidade_privado;
revoke all on schema recebimento_continuidade_privado from public,anon,authenticated,service_role;
grant usage on schema recebimento_continuidade_privado to authenticated;
create table recebimento_continuidade_privado.configuracao(
 id boolean primary key default true check(id),habilitado boolean not null default false,
 epoch bigint not null default 1 check(epoch>0)
);
insert into recebimento_continuidade_privado.configuracao(id) values(true);
create table recebimento_continuidade_privado.operacoes(
 id uuid primary key,ator_id uuid not null,auth_user_id uuid not null,sessao_id uuid not null,perfil_id uuid not null,
 recebimento_id uuid not null,etapa text not null check(etapa='conferencia_delta_normal'),epoch bigint not null,
 inicio_comando_id uuid not null,iniciado_em timestamptz not null,
 origem_tipo text not null check(origem_tipo in('perfil','ampliacao')),origem_id uuid not null,
 data_brt date not null,hora_inicio time not null,hora_fim time not null,timezone text not null check(timezone='America/Sao_Paulo'),
 encerrado_em timestamptz,revogado_em timestamptz,
 check(hora_fim>hora_inicio),check(encerrado_em is null or encerrado_em>=iniciado_em),check(revogado_em is null or revogado_em>=iniciado_em)
);
-- UUIDs históricos sem FK para Auth/atores/origens/domínio: logout e lifecycle
-- legado não ficam presos a esta história nem a apagam por cascata.
create index operacoes_recebimento_idx on recebimento_continuidade_privado.operacoes(recebimento_id);
create table recebimento_continuidade_privado.comandos(
 id uuid primary key,contexto_id uuid not null references recebimento_continuidade_privado.operacoes(id) on delete restrict,
 recebimento_id uuid not null,item_id uuid not null,volume_numero integer not null check(volume_numero>0),
 delta integer not null check(delta in(-1,1)),aceito_em timestamptz not null,fingerprint text not null,resultado jsonb not null
);
create table recebimento_continuidade_privado.auditoria(
 id uuid primary key default gen_random_uuid(),contexto_id uuid not null references recebimento_continuidade_privado.operacoes(id) on delete restrict,
 comando_id uuid unique references recebimento_continuidade_privado.comandos(id) on delete restrict,
 acao text not null check(acao in('delta_aceito','contexto_encerrado')),criado_em timestamptz not null
);
alter table recebimento_continuidade_privado.configuracao enable row level security;
alter table recebimento_continuidade_privado.operacoes enable row level security;
alter table recebimento_continuidade_privado.comandos enable row level security;
alter table recebimento_continuidade_privado.auditoria enable row level security;
revoke all on all tables in schema recebimento_continuidade_privado from public,anon,authenticated,service_role;

create function recebimento_continuidade_privado.agora() returns timestamptz language sql volatile set search_path='' as $$select clock_timestamp()$$;
create function recebimento_continuidade_privado.proteger_configuracao() returns trigger language plpgsql set search_path='' as $$begin
 if tg_op<>'UPDATE' or new.id is distinct from old.id then raise sqlstate 'PT403' using message='configuracao_imutavel';end if;
 new.epoch:=old.epoch+case when new.habilitado is distinct from old.habilitado then 1 else 0 end;return new;
end$$;
create trigger configuracao_epoch before update or delete on recebimento_continuidade_privado.configuracao for each row execute function recebimento_continuidade_privado.proteger_configuracao();

create function recebimento_continuidade_privado.normalizar_codigo(p_codigo text) returns text language sql immutable set search_path='' as $$
 select coalesce(nullif(regexp_replace(btrim(coalesce(p_codigo,''),U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'),'^0+',''),''),'0')
$$;
create function recebimento_continuidade_privado.item_normal(p_recebimento uuid,p_item uuid) returns boolean
language sql volatile security definer set search_path='' as $$
 select exists(select 1 from public.recebimento_itens i left join public.nfe_itens ni on ni.id=i.nfe_item_id
 where i.id=p_item and i.recebimento_id=p_recebimento
 and not exists(select 1 from public.recebimento_nfes rn join public.nfe n on n.id=rn.nfe_id
  where rn.recebimento_id=p_recebimento and rn.nfe_id=ni.nfe_id and n.is_os)
 and not (coalesce(ni.codigo_produto,'')<>'' and (coalesce(ni.descricao,'') collate "C") ~* '(^|[^A-Za-z0-9_])VOLUME($|[^A-Za-z0-9_])'
  and exists(select 1 from public.matic_sku s where
   (coalesce(s.ref_meia,'')<>'' and recebimento_continuidade_privado.normalizar_codigo(s.ref_meia)=recebimento_continuidade_privado.normalizar_codigo(ni.codigo_produto))
   or (coalesce(s.ref_inteira,'')<>'' and recebimento_continuidade_privado.normalizar_codigo(s.ref_inteira)=recebimento_continuidade_privado.normalizar_codigo(ni.codigo_produto)))))
$$;

-- Somente identidade própria do JWT, sem argumentos de ator/sessão. Não retorna
-- snapshot funcional, Auth rows ou credenciais. getUser fresco/SAMEJWT permanecem
-- ANDs do servidor; presença/not_after não representam todas as regras Auth.
create function recebimento_continuidade_privado.ator_atual() returns jsonb
language plpgsql volatile security definer set search_path='' set timezone='UTC' as $$
declare j jsonb;singular jsonb;plural jsonb;u uuid;sid uuid;email_atual text;limite timestamptz;
 ator uuid;perfil uuid;chave text;ativo boolean;role_atual text;n integer;snapshot jsonb;c record;
begin
 select * into c from recebimento_continuidade_privado.configuracao where id for share;
 if not found then raise sqlstate 'PT503' using message='configuracao_ausente';end if;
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
 if not found or (limite is not null and limite<=recebimento_continuidade_privado.agora())
  or (j->>'exp')::numeric<=extract(epoch from recebimento_continuidade_privado.agora()) then raise sqlstate 'PT403' using message='sessao_nao_confirmada';end if;
 perform 1 from public.usuarios_permitidos a where lower(a.email)=lower(email_atual) order by a.id for update;
 select count(*) into n from public.usuarios_permitidos a where lower(a.email)=lower(email_atual);
 if n<>1 then raise sqlstate 'PT403' using message='ator_nao_confirmado';end if;
 select a.id,a.ativo,a.role into ator,ativo,role_atual from public.usuarios_permitidos a where lower(a.email)=lower(email_atual);
 if not ativo then raise sqlstate 'PT403' using message='ator_nao_confirmado';end if;
 -- SA já tem bypass de horário no legado; não inventar origem temporal/perfil
 -- para ele. O cliente preserva o protocolo antigo; envelope manual não minta.
 if role_atual='superadmin' then raise sqlstate 'PT503' using message='piloto_nao_aplicavel';end if;
 perform 1 from public.app_usuarios_perfis x where x.usuario_id=ator for update;
 select x.perfil_id into perfil from public.app_usuarios_perfis x where x.usuario_id=ator;
 select p.chave,p.ativo into chave,ativo from public.app_perfis_acesso p where p.id=perfil for update;
 if not found or not ativo then raise sqlstate 'PT403' using message='perfil_nao_confirmado';end if;
 perform 1 from public.app_modulos m where m.chave='recebimento' order by m.id for update;
 perform 1 from public.app_permissoes_usuario p where p.usuario_id=ator order by p.id for share;
 perform 1 from public.app_permissoes_perfil p where p.perfil_id=perfil order by p.id for share;
 begin select public.consultar_contexto_permissoes(ator) into snapshot;
 exception when others then raise sqlstate 'PT503' using message='snapshot_nao_confirmado';end;
 if snapshot#>>'{modulos,recebimento,modo}' is distinct from 'legado' then raise sqlstate 'PT503' using message='modo_nao_suportado';end if;
 if snapshot#>>'{perfil,chave}' is distinct from chave or snapshot#>'{perfil,ativo}' is distinct from 'true'::jsonb
  or snapshot#>'{usuario,ativo}' is distinct from 'true'::jsonb
  or snapshot#>'{modulos,recebimento,ativo}' is distinct from 'true'::jsonb
  or snapshot#>'{modulos,recebimento,permitido}' is distinct from 'true'::jsonb then raise sqlstate 'PT403' using message='acesso_modulo_nao_confirmado';end if;
 perform 1 from public.app_janelas_acesso_perfil w where w.perfil_id=perfil order by w.id for share;
 perform 1 from public.app_janelas_acesso_usuario w where w.usuario_id=ator order by w.id for share;
 if (limite is not null and limite<=recebimento_continuidade_privado.agora()) or (j->>'exp')::numeric<=extract(epoch from recebimento_continuidade_privado.agora()) then raise sqlstate 'PT403' using message='sessao_nao_confirmada';end if;
 return jsonb_build_object('ator',ator,'auth',u,'sessao',sid,'perfil',perfil,'epoch',c.epoch,'habilitado',c.habilitado);
end$$;

create function recebimento_continuidade_privado.ler_comando(p_contexto uuid,p_comando uuid,p_recebimento uuid,p_item uuid,p_volume integer,p_delta integer) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare a jsonb;o recebimento_continuidade_privado.operacoes%rowtype;c recebimento_continuidade_privado.comandos%rowtype;
begin
 if p_contexto is null or p_comando is null or p_recebimento is null or p_item is null or p_volume is null or p_volume<1 or p_delta is null or p_delta not in(-1,1) then raise sqlstate 'PT400' using message='comando_invalido';end if;
 if not coalesce(public.is_matic_user(),false) then raise sqlstate 'PT403' using message='Acesso negado';end if;
 a:=recebimento_continuidade_privado.ator_atual();
 select * into o from recebimento_continuidade_privado.operacoes where id=p_contexto and ator_id=(a->>'ator')::uuid and auth_user_id=(a->>'auth')::uuid and sessao_id=(a->>'sessao')::uuid;
 if not found then return '{"status":"nao_confirmado"}'::jsonb;end if;
 select * into c from recebimento_continuidade_privado.comandos where id=p_comando and contexto_id=o.id;
 if not found then return '{"status":"nao_confirmado"}'::jsonb;end if;
 if (c.recebimento_id,c.item_id,c.volume_numero,c.delta) is distinct from (p_recebimento,p_item,p_volume,p_delta) then raise sqlstate 'PT409' using message='comando_conflitante';end if;
 return jsonb_build_object('status','confirmado','contexto_id',o.id,'comando_id',c.id,'recebimento_id',c.recebimento_id,'item_id',c.item_id,'volume_numero',c.volume_numero,'delta',c.delta,'fingerprint',c.fingerprint,'resultado',c.resultado,'efeito_novo',false);
end$$;

create function recebimento_continuidade_privado.capturar_delta() returns trigger
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare cmd text;ctx text;a jsonb;o recebimento_continuidade_privado.operacoes%rowtype;
 r record;janela record;origem text;instante timestamptz;local_brt timestamp;d integer;recebido bigint;volumes jsonb;resultado jsonb;
begin
 cmd:=nullif(current_setting('recebimento_continuidade.comando',true),'');ctx:=nullif(current_setting('recebimento_continuidade.contexto',true),'');
 if cmd is null and ctx is null then return new;end if;
 if not (select habilitado from recebimento_continuidade_privado.configuracao where id) then return new;end if;
 if cmd is null or ctx is null or cmd !~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' or ctx !~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' then raise sqlstate 'PT400' using message='comando_invalido';end if;
 d:=new.qtd_recebida-old.qtd_recebida;
 if (new.id,new.recebimento_item_id,new.volume_numero,new.qtd_prevista) is distinct from (old.id,old.recebimento_item_id,old.volume_numero,old.qtd_prevista)
  or d not in(-1,1) or new.qtd_recebida<0 or new.qtd_recebida>new.qtd_prevista then raise sqlstate 'PT400' using message='efeito_nao_confirmado';end if;
 if not coalesce(public.is_matic_user(),false) then raise sqlstate 'PT403' using message='Acesso negado';end if;
 a:=recebimento_continuidade_privado.ator_atual();
 select i.recebimento_id,i.volumes_previstos_total,p.status into r from public.recebimento_itens i join public.recebimentos p on p.id=i.recebimento_id where i.id=new.recebimento_item_id;
 if not found or r.status<>'aberto' then raise sqlstate 'PT409' using message='recebimento_nao_aberto';end if;
 if not recebimento_continuidade_privado.item_normal(r.recebimento_id,new.recebimento_item_id) then raise sqlstate 'PT403' using message='item_fora_piloto';end if;
 instante:=recebimento_continuidade_privado.agora();local_brt:=instante at time zone 'America/Sao_Paulo';
 -- A classificação também pode consumir tempo. Usar o mesmo instante de
 -- aceite para exp/not_after, sem devolver esses campos Auth ao caller.
 if (auth.jwt()->>'exp')::numeric<=extract(epoch from instante) or not exists(
  select 1 from auth.sessions s where s.id=(a->>'sessao')::uuid and s.user_id=(a->>'auth')::uuid and (s.not_after is null or s.not_after>instante)
 ) then raise sqlstate 'PT403' using message='sessao_nao_confirmada';end if;
 select * into o from recebimento_continuidade_privado.operacoes where id=ctx::uuid for update;
 if found then
  if (o.ator_id,o.auth_user_id,o.sessao_id,o.recebimento_id,o.etapa) is distinct from ((a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid,r.recebimento_id,'conferencia_delta_normal'::text)
   then raise sqlstate 'PT403' using message='contexto_nao_autorizado';end if;
  -- Só o contexto próprio pode produzir410. A tentativa é recusada com
  -- rollback, sem gravar tombstone adicional nesta transação abortada.
  if (o.perfil_id,o.epoch) is distinct from ((a->>'perfil')::uuid,(a->>'epoch')::bigint)
   or o.encerrado_em is not null or o.revogado_em is not null then raise sqlstate 'PT410' using message='contexto_obsoleto';end if;
  if o.origem_tipo='perfil' then
   if not exists(select 1 from public.app_janelas_acesso_perfil w where w.id=o.origem_id and w.perfil_id=o.perfil_id and w.ativo and w.timezone='America/Sao_Paulo' and w.tipo=case extract(isodow from o.iniciado_em at time zone 'America/Sao_Paulo')::integer when 6 then 'sabado' when 7 then 'domingo' else 'seg_sex' end)
    then raise sqlstate 'PT410' using message='origem_revogada';end if;
  else
   if not exists(select 1 from public.app_janelas_acesso_usuario w where w.id=o.origem_id and w.usuario_id=o.ator_id and w.ativo and w.revogado_em is null and w.timezone='America/Sao_Paulo')
    then raise sqlstate 'PT410' using message='origem_revogada';end if;
  end if;
 else
  select w.id,w.hora_inicio,w.hora_fim into janela from public.app_janelas_acesso_perfil w
   where w.perfil_id=(a->>'perfil')::uuid and w.ativo and w.timezone='America/Sao_Paulo'
    and w.tipo=case extract(isodow from local_brt)::integer when 6 then 'sabado' when 7 then 'domingo' else 'seg_sex' end
    and local_brt::time>=w.hora_inicio and local_brt::time<w.hora_fim order by w.id limit 1;
  origem:='perfil';
  if not found then
   select w.id,w.hora_inicio,w.hora_fim into janela from public.app_janelas_acesso_usuario w
    where w.usuario_id=(a->>'ator')::uuid and w.ativo and w.revogado_em is null and w.timezone='America/Sao_Paulo'
     and w.vigencia_inicio is not null and w.vigencia_fim is not null and w.autorizado_por is not null and w.autorizado_em is not null
     and w.autorizado_em<=instante and local_brt::date between w.vigencia_inicio and w.vigencia_fim
     and extract(dow from local_brt)::smallint=any(w.dias_semana) and local_brt::time>=w.hora_inicio and local_brt::time<w.hora_fim order by w.id limit 1;
   origem:='ampliacao';
   if not found then raise sqlstate 'PT403' using message='inicio_fora_da_janela';end if;
  end if;
  insert into recebimento_continuidade_privado.operacoes(id,ator_id,auth_user_id,sessao_id,perfil_id,recebimento_id,etapa,epoch,inicio_comando_id,iniciado_em,origem_tipo,origem_id,data_brt,hora_inicio,hora_fim,timezone)
   values(ctx::uuid,(a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid,(a->>'perfil')::uuid,r.recebimento_id,'conferencia_delta_normal',(a->>'epoch')::bigint,cmd::uuid,instante,origem,janela.id,local_brt::date,janela.hora_inicio,janela.hora_fim,'America/Sao_Paulo');
 end if;
 select coalesce(sum(v.qtd_recebida),0),jsonb_agg(jsonb_build_object('id',v.id,'volume_numero',v.volume_numero,'qtd_prevista',v.qtd_prevista,'qtd_recebida',v.qtd_recebida) order by v.volume_numero)
  into recebido,volumes from public.recebimento_item_volumes v where v.recebimento_item_id=new.recebimento_item_id;
 resultado:=jsonb_build_object('volumes',volumes,'item_total_recebido',recebido,'item_total_previsto',r.volumes_previstos_total,'item_status',case when recebido>=r.volumes_previstos_total and r.volumes_previstos_total>0 then 'concluido' when recebido>0 then 'parcial' else 'pendente' end);
 insert into recebimento_continuidade_privado.comandos values(cmd::uuid,ctx::uuid,r.recebimento_id,new.recebimento_item_id,new.volume_numero,d,instante,md5(jsonb_build_array(ctx,cmd,a->>'ator',a->>'auth',a->>'sessao',r.recebimento_id,new.recebimento_item_id,new.volume_numero,d)::text),resultado);
 insert into recebimento_continuidade_privado.auditoria(contexto_id,comando_id,acao,criado_em) values(ctx::uuid,cmd::uuid,'delta_aceito',instante);
 return new;
exception when unique_violation then raise sqlstate 'PT409' using message='identificador_ocupado';
end$$;
create trigger recebimento_continuidade_capturar_delta after update of qtd_recebida on public.recebimento_item_volumes for each row execute function recebimento_continuidade_privado.capturar_delta();

create function recebimento_continuidade_privado.validar_agregado() returns trigger
language plpgsql security definer set search_path='' as $$declare total bigint;atual bigint;begin
 select i.volumes_recebidos_total into atual from public.recebimento_itens i where i.id=new.item_id;
 if not found then raise sqlstate 'PT409' using message='agregado_nao_confirmado';end if;
 select coalesce(sum(v.qtd_recebida),0) into total from public.recebimento_item_volumes v where v.recebimento_item_id=new.item_id;
 if atual is distinct from total then raise sqlstate 'PT409' using message='agregado_nao_confirmado';end if;
 return null;end$$;
create constraint trigger continuidade_agregado after insert on recebimento_continuidade_privado.comandos deferrable initially deferred for each row execute function recebimento_continuidade_privado.validar_agregado();

create function recebimento_continuidade_privado.encerrar_operacoes() returns trigger
language plpgsql security definer set search_path='' as $$begin
 -- Leitura MVCC sem lockconfig: pai já travado pelo writer, evitando inversão.
 if new.status not in('fechado','cancelado') or not (select habilitado from recebimento_continuidade_privado.configuracao where id) then return new;end if;
 with encerradas as (update recebimento_continuidade_privado.operacoes set encerrado_em=recebimento_continuidade_privado.agora() where recebimento_id=new.id and encerrado_em is null returning id,encerrado_em)
 insert into recebimento_continuidade_privado.auditoria(contexto_id,acao,criado_em) select id,'contexto_encerrado',encerrado_em from encerradas;
 return new;end$$;
create trigger recebimento_continuidade_encerrar_operacoes after update of status on public.recebimentos for each row execute function recebimento_continuidade_privado.encerrar_operacoes();
create function recebimento_continuidade_privado.impedir_mutacao_historico() returns trigger language plpgsql set search_path='' as $$begin
 if tg_table_name='operacoes' and tg_op='UPDATE' then
  if (to_jsonb(new)-'encerrado_em'-'revogado_em')=(to_jsonb(old)-'encerrado_em'-'revogado_em')
   and (old.encerrado_em is null or old.encerrado_em is not distinct from new.encerrado_em)
   and (old.revogado_em is null or old.revogado_em is not distinct from new.revogado_em) then return new;end if;
 end if;
 raise sqlstate 'PT403' using message='historico_imutavel';end$$;
create trigger operacao_imutavel before update or delete on recebimento_continuidade_privado.operacoes for each row execute function recebimento_continuidade_privado.impedir_mutacao_historico();
create trigger comando_imutavel before update or delete on recebimento_continuidade_privado.comandos for each row execute function recebimento_continuidade_privado.impedir_mutacao_historico();
create trigger auditoria_imutavel before update or delete on recebimento_continuidade_privado.auditoria for each row execute function recebimento_continuidade_privado.impedir_mutacao_historico();

create function public.consultar_comando_delta_recebimento(p_contexto uuid,p_comando uuid,p_recebimento uuid,p_item uuid,p_volume integer,p_delta integer) returns jsonb
language sql volatile security invoker set search_path='' as $$select recebimento_continuidade_privado.ler_comando(p_contexto,p_comando,p_recebimento,p_item,p_volume,p_delta)$$;
create function public.conferir_delta_recebimento_com_continuidade(p_contexto uuid,p_comando uuid,p_recebimento uuid,p_item uuid,p_volume integer,p_delta integer) returns jsonb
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
 ctx_anterior:=current_setting('recebimento_continuidade.contexto',true);cmd_anterior:=current_setting('recebimento_continuidade.comando',true);
 perform set_config('recebimento_continuidade.contexto',p_contexto::text,true);perform set_config('recebimento_continuidade.comando',p_comando::text,true);
 resultado:=public.conferir_recebimento_item(p_recebimento,p_item,p_volume,p_delta);
 perform set_config('recebimento_continuidade.contexto',coalesce(ctx_anterior,''),true);perform set_config('recebimento_continuidade.comando',coalesce(cmd_anterior,''),true);
 existente:=recebimento_continuidade_privado.ler_comando(p_contexto,p_comando,p_recebimento,p_item,p_volume,p_delta);
 if existente->>'status' is distinct from 'confirmado' or existente->'resultado' is distinct from resultado then raise sqlstate 'PT409' using message='efeito_nao_confirmado';end if;
 return existente || '{"efeito_novo":true}'::jsonb;
end$$;

revoke all on all functions in schema recebimento_continuidade_privado from public,anon,authenticated,service_role;
grant execute on function recebimento_continuidade_privado.ator_atual(),recebimento_continuidade_privado.ler_comando(uuid,uuid,uuid,uuid,integer,integer) to authenticated;
revoke all on function public.conferir_delta_recebimento_com_continuidade(uuid,uuid,uuid,uuid,integer,integer),public.consultar_comando_delta_recebimento(uuid,uuid,uuid,uuid,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.conferir_delta_recebimento_com_continuidade(uuid,uuid,uuid,uuid,integer,integer),public.consultar_comando_delta_recebimento(uuid,uuid,uuid,uuid,integer,integer) to authenticated;

do $poscheck$ begin
 if exists(select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
  where (n.nspname='recebimento_continuidade_privado' or (n.nspname='public' and p.proname in('conferir_delta_recebimento_com_continuidade','consultar_comando_delta_recebimento')))
   and (has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('service_role',p.oid,'EXECUTE'))) then
  raise exception 'ACL efetiva inesperada no núcleo de continuidade';end if;
 if exists(select 1 from recebimento_continuidade_privado.configuracao where habilitado or epoch<>1) then raise exception 'Configuração inicial não está OFF';end if;
end $poscheck$;
