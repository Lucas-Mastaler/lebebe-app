-- R-02: fronteira transacional de escrita do Recebimento.
-- Instalar apenas com o piloto OFF; esta migration NAO ativa a continuidade.
-- SECDEF limita-se a validade, capacidades efemeras e comprovacao de efeitos.
-- Escritas de dominio mantem INVOKER, RLS e ACL. OFF preserva o legado.
-- Fora da janela somente a cadeia delta normal completa possui capacidade;
-- Snapshot, timer manual, OS e lote nao herdam essa capacidade.
-- Reversao operacional: OFF (configuracao + flags de consumidores); manter
-- objetos/historico e restaurar apenas wrapper anterior, se necessario.
set local lock_timeout='5s';
set local statement_timeout='60s';
do $preflight$
declare assinatura text;esperado text;obtido text;
begin
 if current_user<>'postgres' then raise exception 'Owner de implantacao nao confirmado';end if;
 if to_regnamespace('recebimento_fronteira_privado') is not null
  or to_regprocedure('public.consultar_janela_recebimento()') is not null then
  raise exception 'Fronteira ja instalada ou nome reservado em uso';end if;
 if not exists(select 1 from recebimento_continuidade_privado.configuracao where id and not habilitado)
  or exists(select 1 from recebimento_continuidade_privado.operacoes where encerrado_em is null) then
  raise exception 'Piloto deve estar OFF e sem operacoes ativas na implantacao';end if;
 for assinatura,esperado in select * from(values
  ('public.conferir_delta_recebimento_com_continuidade(uuid,uuid,uuid,uuid,integer,integer)','403feb6e462ba7b4b344d744bcaaef3e'),
  ('public.conferir_recebimento_item(uuid,uuid,integer,integer)','8f1deb18dcc24b6876a6eee2f3a3df4b'),
  ('recebimento_continuidade_privado.ator_atual()','7ad9d06e7385955fad38bbd16da47977')
 ) fontes(assinatura,esperado) loop
  select md5(replace(prosrc,chr(13),'')) into obtido from pg_proc where oid=to_regprocedure(assinatura);
  if obtido is distinct from esperado then raise exception 'Dependencia de fronteira divergente: %',assinatura;end if;
 end loop;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relname in('recebimentos','recebimento_itens','recebimento_item_volumes','recebimento_pausas') and not c.relrowsecurity)
  then raise exception 'RLS de dominio desabilitada';end if;
 if has_function_privilege('anon','public.conferir_delta_recebimento_com_continuidade(uuid,uuid,uuid,uuid,integer,integer)','EXECUTE')
  or has_function_privilege('service_role','public.conferir_delta_recebimento_com_continuidade(uuid,uuid,uuid,uuid,integer,integer)','EXECUTE')
  then raise exception 'ACL do wrapper inesperada';end if;
end $preflight$;
create schema recebimento_fronteira_privado;
revoke all on schema recebimento_fronteira_privado from public,anon,authenticated,service_role;
grant usage on schema recebimento_fronteira_privado to authenticated;
create table recebimento_fronteira_privado.intencoes(
 ordem bigint generated always as identity unique,tx xid8 not null,comando uuid not null,contexto uuid not null,
 recebimento uuid not null,item uuid not null,volume integer not null,delta integer not null check(delta in(-1,1)),
 ator uuid not null,auth_user uuid not null,sessao uuid not null,item_antes jsonb not null,
 volume_antes jsonb,volume_depois jsonb,item_esperado jsonb,item_depois jsonb,receipt jsonb,receipt_tx xid8,
 pai_antes jsonb not null,referencia timestamptz,pai_esperado jsonb,pai_tentado boolean not null default false,pai_depois jsonb,pausa_esperada jsonb,pausa_antes jsonb,pausa_depois jsonb,
 primary key(tx,comando)
);
alter table recebimento_fronteira_privado.intencoes enable row level security;
revoke all on all tables in schema recebimento_fronteira_privado from public,anon,authenticated,service_role;
revoke all on all sequences in schema recebimento_fronteira_privado from public,anon,authenticated,service_role;

-- Sem locks de ator/perfil/modulo depois de o legado travar o dominio.
-- Apenas o proprio par Auth usa SHARE; nunca dados Auth retornados ao caller.
create function recebimento_fronteira_privado.inicio_permitido() returns boolean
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
 select jsonb_build_object('permitido',recebimento_fronteira_privado.inicio_permitido())
$$;

-- Prefixo mantem a ordem do wrapper. Chamavel diretamente nao e prova de
-- wrapper: o ticket e somente intencao, inutil sem efeito+receipt+cache.
create function recebimento_fronteira_privado.preparar_delta(p_contexto uuid,p_comando uuid,p_recebimento uuid,p_item uuid,p_volume integer,p_delta integer) returns void
language plpgsql volatile security definer set search_path='' set timezone='UTC' as $$
declare a jsonb;i public.recebimento_itens%rowtype;pai public.recebimentos%rowtype;
begin
 if p_contexto is null or p_comando is null or p_recebimento is null or p_item is null or p_volume is null or p_volume<1 or p_delta is null or p_delta not in(-1,1) then raise sqlstate 'PT400' using message='comando_invalido';end if;
 if not coalesce(public.is_matic_user(),false) then raise sqlstate 'PT403' using message='Acesso negado';end if;
 a:=recebimento_continuidade_privado.ator_atual();
 if not (a->>'habilitado')::boolean then raise sqlstate 'PT503' using message='piloto_desligado';end if;
 select * into pai from public.recebimentos where id=p_recebimento for update;
 if not found then raise sqlstate 'PT404' using message='recebimento_nao_encontrado';end if;
 if pai.status<>'aberto' then raise sqlstate 'PT409' using message='recebimento_nao_aberto';end if;
 select * into i from public.recebimento_itens where id=p_item and recebimento_id=p_recebimento for update;
 if not found then raise sqlstate 'PT404' using message='item_nao_encontrado';end if;
 perform 1 from public.recebimento_item_volumes where recebimento_item_id=p_item order by volume_numero for update;
 insert into recebimento_fronteira_privado.intencoes(tx,comando,contexto,recebimento,item,volume,delta,ator,auth_user,sessao,item_antes,pai_antes)
 values(pg_current_xact_id(),p_comando,p_contexto,p_recebimento,p_item,p_volume,p_delta,(a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid,to_jsonb(i),to_jsonb(pai));
exception when unique_violation then raise sqlstate 'PT409' using message='intencao_duplicada';end$$;

-- Cálculo privado independente para conferir o OLD/NEW literal do wrapper A.
-- Não concede escrita nem recebe referência do cliente: EXEC é somente owner.
create function recebimento_fronteira_privado.calcular_atividade(p_pai jsonb,p_ref timestamptz) returns jsonb
language plpgsql immutable security invoker set search_path='' set timezone='UTC' as $$
declare timer public.recebimentos%rowtype;inicio timestamptz;ultima timestamptz;limite timestamptz;fim timestamptz;
 total integer;rodando boolean;expirou boolean:=false;pausa jsonb:=null;
begin
 timer:=jsonb_populate_record(null::public.recebimentos,p_pai);
 total:=coalesce(timer.timer_segundos_totais,0);rodando:=coalesce(timer.timer_rodando,false);
 if rodando and timer.timer_ultima_acao is not null then
  inicio:=date_trunc('milliseconds',timer.timer_ultima_acao);
  ultima:=date_trunc('milliseconds',coalesce(timer.ultima_atividade_conferencia,timer.timer_ultima_acao));
  limite:=ultima+interval '5 minutes';
  if p_ref>=limite then
   fim:=greatest(limite,inicio);total:=total+greatest(0,floor(extract(epoch from(fim-inicio))))::integer;
   rodando:=false;expirou:=true;
  end if;
 end if;
 if timer.ultima_atividade_conferencia is not null then
  ultima:=date_trunc('milliseconds',timer.ultima_atividade_conferencia);
  if p_ref-ultima>interval '15 minutes' then
   pausa:=jsonb_build_object('recebimento_id',timer.id,'ultima_atividade',ultima,'inicio_pausa',ultima+interval '5 minutes','fim_pausa',p_ref,
    'duracao_pausa_segundos',floor(extract(epoch from(p_ref-(ultima+interval '5 minutes'))))::integer,
    'status','pendente','decisao',null,'periodo_trabalhado_inicio',null,'periodo_trabalhado_fim',null);
  end if;
 end if;
 return jsonb_build_object('pai',p_pai||jsonb_build_object('timer_segundos_totais',case when expirou then total else timer.timer_segundos_totais end,
  'timer_rodando',true,'timer_ultima_acao',case when not rodando then p_ref else timer.timer_ultima_acao end,'ultima_atividade_conferencia',p_ref),'pausa',pausa);
end$$;

-- Uma referência privada por intent XID+comando: não é relógio do body/GUC.
-- SECDEF só lê/checka domínio e escreve a cap privada; A mantém DML INVOKER.
create function recebimento_fronteira_privado.capturar_referencia(p_contexto uuid,p_comando uuid,p_recebimento uuid,p_item uuid,p_volume integer,p_delta integer) returns timestamptz
language plpgsql volatile security definer set search_path='' set timezone='UTC' as $$
declare c recebimento_fronteira_privado.intencoes%rowtype;identidade jsonb;pai jsonb;esperado jsonb;pausa jsonb;ref timestamptz;instante timestamptz;
begin
 select * into c from recebimento_fronteira_privado.intencoes where tx=pg_current_xact_id() and comando=p_comando
  and (contexto,recebimento,item,volume,delta)=(p_contexto,p_recebimento,p_item,p_volume,p_delta) for update;
 if not found or c.referencia is not null or c.receipt_tx is distinct from pg_current_xact_id() or c.receipt is null or c.item_depois is null
  or c.receipt is distinct from(select to_jsonb(x) from recebimento_continuidade_privado.comandos x where x.id=c.comando)
  then raise sqlstate 'PT403' using message='referencia_sem_efeito_proprio';end if;
 identidade:=recebimento_continuidade_privado.ator_atual();
 if (c.ator,c.auth_user,c.sessao) is distinct from((identidade->>'ator')::uuid,(identidade->>'auth')::uuid,(identidade->>'sessao')::uuid)
  then raise sqlstate 'PT403' using message='referencia_sem_efeito_proprio';end if;
 if not exists(select 1 from recebimento_continuidade_privado.auditoria a where a.comando_id=c.comando and a.contexto_id=c.contexto and a.acao='delta_aceito'
  and a.criado_em=(c.receipt->>'aceito_em')::timestamptz) then raise sqlstate 'PT409' using message='cadeia_incompleta';end if;
 if exists(select 1 from recebimento_fronteira_privado.intencoes x where x.tx=c.tx and x.recebimento=c.recebimento and x.comando<>c.comando and x.referencia is not null and x.pai_depois is null)
  then raise sqlstate 'PT403' using message='atividade_anterior_incompleta';end if;
 select to_jsonb(p) into pai from public.recebimentos p where p.id=c.recebimento for update;
 if pai is distinct from c.pai_antes then raise sqlstate 'PT403' using message='pai_divergente_antes_atividade';end if;
 instante:=recebimento_continuidade_privado.agora();
 -- Auth usa a mesma captura BRUTA; floor ms só rege a fórmula Date do timer.
 if (auth.jwt()->>'exp')::numeric<=extract(epoch from instante) or not exists(select 1 from auth.sessions s where s.id=c.sessao and s.user_id=c.auth_user and(s.not_after is null or s.not_after>instante))
  then raise sqlstate 'PT403' using message='sessao_nao_confirmada';end if;
 ref:=date_trunc('milliseconds',instante);
 esperado:=recebimento_fronteira_privado.calcular_atividade(c.pai_antes,ref);
 if esperado->'pausa'<>'null'::jsonb then
  select to_jsonb(p) into pausa from public.recebimento_pausas p where p.recebimento_id=c.recebimento and p.ultima_atividade=(esperado#>>'{pausa,ultima_atividade}')::timestamptz for update;
 end if;
 update recebimento_fronteira_privado.intencoes set referencia=ref,pai_esperado=esperado->'pai',pausa_esperada=nullif(esperado->'pausa','null'::jsonb),pausa_antes=pausa where tx=c.tx and comando=c.comando;
 return ref;
end$$;

create function recebimento_fronteira_privado.proteger_dml() returns trigger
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
 -- Nenhum contexto de delta concede status/timer/metadados/INSERT/DELETE.
 if not recebimento_fronteira_privado.inicio_permitido() then raise sqlstate 'PT403' using message='inicio_fora_da_janela';end if;
 if tg_op='DELETE' then return old;else return new;end if;
end$$;
create trigger fronteira_dml before insert or update or delete on public.recebimentos for each row execute function recebimento_fronteira_privado.proteger_dml();
create trigger fronteira_dml before insert or update or delete on public.recebimento_itens for each row execute function recebimento_fronteira_privado.proteger_dml();
create trigger fronteira_dml before insert or update or delete on public.recebimento_item_volumes for each row execute function recebimento_fronteira_privado.proteger_dml();
create trigger fronteira_dml before insert or update or delete on public.recebimento_pausas for each row execute function recebimento_fronteira_privado.proteger_dml();

-- BEFORE apenas valida/arma. Só AFTER comprova UPDATE real, inclusive OLD=NEW:
-- um trigger posterior RETURN NULL não pode fabricar cache/atividade na cap.
create function recebimento_fronteira_privado.registrar_atualizacao() returns trigger
language plpgsql volatile security definer set search_path='' set timezone='UTC' as $$
declare c recebimento_fronteira_privado.intencoes%rowtype;cmd text;ctx text;
begin
 if current_setting('role',true)is distinct from'authenticated' or not(select habilitado from recebimento_continuidade_privado.configuracao where id)then return new;end if;
 if tg_table_name='recebimento_itens' then
  cmd:=nullif(current_setting('recebimento_continuidade.comando',true),'');ctx:=nullif(current_setting('recebimento_continuidade.contexto',true),'');
  if cmd is null and ctx is null then return new;end if;
  select * into c from recebimento_fronteira_privado.intencoes where tx=pg_current_xact_id() and comando=cmd::uuid and contexto=ctx::uuid and item=new.id for update;
  if not found or c.item_esperado is null or c.item_depois is not null or to_jsonb(old)is distinct from c.item_antes or to_jsonb(new)is distinct from c.item_esperado
   then raise sqlstate'PT403'using message='cache_sem_update_real';end if;
 else
  select * into c from recebimento_fronteira_privado.intencoes where tx=pg_current_xact_id() and recebimento=new.id and referencia is not null and pai_tentado and pai_depois is null order by ordem limit 1 for update;
  if not found then return new;end if;
  if to_jsonb(old)is distinct from c.pai_antes or to_jsonb(new)is distinct from c.pai_esperado then raise sqlstate'PT403'using message='atividade_sem_update_real';end if;
 end if;
 if auth.uid()is distinct from c.auth_user or(auth.jwt()->>'session_id')::uuid is distinct from c.sessao then raise sqlstate'PT403'using message='cap_transacional_ausente';end if;
 if tg_table_name='recebimento_itens' then
  update recebimento_fronteira_privado.intencoes set item_depois=to_jsonb(new)where tx=c.tx and comando=c.comando;
 else
  update recebimento_fronteira_privado.intencoes set pai_depois=to_jsonb(new)where tx=c.tx and comando=c.comando;
 end if;
 return new;
end$$;
create trigger fronteira_item_efeito after update on public.recebimento_itens for each row execute function recebimento_fronteira_privado.registrar_atualizacao();
create trigger fronteira_pai_efeito after update on public.recebimentos for each row execute function recebimento_fronteira_privado.registrar_atualizacao();

create function recebimento_fronteira_privado.receber_pausa() returns trigger
language plpgsql volatile security definer set search_path='' set timezone='UTC' as $$
declare c recebimento_fronteira_privado.intencoes%rowtype;
begin
 if current_setting('role',true)is distinct from'authenticated' or not(select habilitado from recebimento_continuidade_privado.configuracao where id)then return new;end if;
 select * into c from recebimento_fronteira_privado.intencoes where tx=pg_current_xact_id() and recebimento=new.recebimento_id and referencia is not null and pai_depois is null order by ordem limit 1 for update;
 -- INSERT ordinário dentro da janela continua legado, sem fabricar cap.
 if not found then return new;end if;
 if c.pausa_antes is not null or c.pausa_depois is not null or auth.uid()is distinct from c.auth_user or(auth.jwt()->>'session_id')::uuid is distinct from c.sessao
  or(to_jsonb(new)-'id'-'created_at'-'updated_at')is distinct from c.pausa_esperada
  or new.id is null or(new.created_at,new.updated_at)is distinct from(transaction_timestamp(),transaction_timestamp())then raise sqlstate'PT403'using message='pausa_fora_cap';end if;
 update recebimento_fronteira_privado.intencoes set pausa_depois=to_jsonb(new)where tx=c.tx and comando=c.comando;
 return new;
end$$;
create trigger fronteira_pausa after insert on public.recebimento_pausas for each row execute function recebimento_fronteira_privado.receber_pausa();

create function recebimento_fronteira_privado.receber_comando() returns trigger
language plpgsql volatile security definer set search_path='' set timezone='UTC' as $$
declare c recebimento_fronteira_privado.intencoes%rowtype;v jsonb;volumes jsonb;total bigint;previsto bigint;esperado jsonb;
begin
 select * into c from recebimento_fronteira_privado.intencoes where tx=pg_current_xact_id() and comando=new.id for update;
 if not found or c.receipt_tx is not null or c.volume_depois is null or (new.contexto_id,new.recebimento_id,new.item_id,new.volume_numero,new.delta) is distinct from(c.contexto,c.recebimento,c.item,c.volume,c.delta) then raise sqlstate 'PT403' using message='receipt_sem_efeito_cap';end if;
 select x into v from jsonb_array_elements(new.resultado->'volumes') x where x->>'id'=c.volume_depois->>'id';
 if v is distinct from (c.volume_depois-'recebimento_item_id') then raise sqlstate 'PT409' using message='receipt_volume_divergente';end if;
 select coalesce(sum(qtd_recebida),0),coalesce(jsonb_agg(jsonb_build_object('id',id,'volume_numero',volume_numero,'qtd_prevista',qtd_prevista,'qtd_recebida',qtd_recebida) order by volume_numero),'[]'::jsonb)
  into total,volumes from public.recebimento_item_volumes where recebimento_item_id=c.item;
 previsto:=(c.item_antes->>'volumes_previstos_total')::bigint;
 esperado:=jsonb_build_object('volumes',volumes,'item_total_recebido',total,'item_total_previsto',previsto,'item_status',case when total>=previsto and previsto>0 then 'concluido' when total>0 then 'parcial' else 'pendente' end);
 if new.resultado is distinct from esperado then raise sqlstate 'PT409' using message='receipt_agregado_divergente';end if;
 update recebimento_fronteira_privado.intencoes set receipt=to_jsonb(new),receipt_tx=pg_current_xact_id() where tx=c.tx and comando=c.comando;
 return new;
end$$;
create trigger fronteira_receipt after insert on recebimento_continuidade_privado.comandos for each row execute function recebimento_fronteira_privado.receber_comando();

create function recebimento_fronteira_privado.validar_cadeia() returns trigger
language plpgsql volatile security definer set search_path='' set timezone='UTC' as $$
declare c recebimento_fronteira_privado.intencoes%rowtype;ultimo recebimento_fronteira_privado.intencoes%rowtype;anterior recebimento_fronteira_privado.intencoes%rowtype;atual jsonb;pausa jsonb;
begin
 if new.tx is distinct from pg_current_xact_id() then raise sqlstate 'PT403' using message='transacao_divergente';end if;
 -- Validar o conjunto antes de apagar qualquer ticket. Eventos ja enfileirados
 -- depois da limpeza privada nao encontram linhas; cliente nao tem DELETE.
 for c in select * from recebimento_fronteira_privado.intencoes where tx=new.tx order by ordem loop
 if c.receipt_tx is distinct from c.tx or c.volume_antes is null or c.volume_depois is null or c.item_depois is null or c.receipt is null
  or c.item_esperado is null or c.item_depois is distinct from c.item_esperado
  or c.referencia is null or c.pai_esperado is null or not c.pai_tentado or c.pai_depois is distinct from c.pai_esperado
  or c.receipt is distinct from (select to_jsonb(x) from recebimento_continuidade_privado.comandos x where x.id=c.comando)
  or not exists(select 1 from recebimento_continuidade_privado.auditoria a where a.comando_id=c.comando and a.contexto_id=c.contexto and a.acao='delta_aceito' and a.criado_em=(c.receipt->>'aceito_em')::timestamptz)
  then raise sqlstate 'PT409' using message='cadeia_incompleta';end if;
 if c.pausa_esperada is not null then
  if c.pausa_antes is not null then
   if c.pausa_depois is not null then raise sqlstate 'PT409' using message='pausa_duplicada';end if;
   pausa:=c.pausa_antes;
  else
   if c.pausa_depois is null then raise sqlstate 'PT409' using message='pausa_ausente';end if;
   pausa:=c.pausa_depois;
  end if;
  select to_jsonb(x) into atual from public.recebimento_pausas x where x.id=(pausa->>'id')::uuid;
  if atual is distinct from pausa then raise sqlstate 'PT409' using message='pausa_final_divergente';end if;
 elsif c.pausa_antes is not null or c.pausa_depois is not null then raise sqlstate 'PT409' using message='pausa_indevida';end if;
 select * into anterior from recebimento_fronteira_privado.intencoes where tx=c.tx and recebimento=c.recebimento and ordem<c.ordem order by ordem desc limit 1;
 if found and c.pai_antes is distinct from anterior.pai_depois then raise sqlstate 'PT409' using message='cadeia_pai_divergente';end if;
 select * into ultimo from recebimento_fronteira_privado.intencoes where tx=c.tx and recebimento=c.recebimento order by ordem desc limit 1;
 select to_jsonb(x) into atual from public.recebimentos x where x.id=c.recebimento;
 if atual is distinct from ultimo.pai_depois then raise sqlstate 'PT409' using message='pai_final_divergente';end if;
 select * into anterior from recebimento_fronteira_privado.intencoes where tx=c.tx and item=c.item and ordem<c.ordem order by ordem desc limit 1;
 if found and c.item_antes is distinct from anterior.item_depois then raise sqlstate 'PT409' using message='cadeia_item_divergente';end if;
 select * into anterior from recebimento_fronteira_privado.intencoes where tx=c.tx and volume_depois->>'id'=c.volume_depois->>'id' and ordem<c.ordem order by ordem desc limit 1;
 if found and c.volume_antes is distinct from anterior.volume_depois then raise sqlstate 'PT409' using message='cadeia_volume_divergente';end if;
 select * into ultimo from recebimento_fronteira_privado.intencoes where tx=c.tx and volume_depois->>'id'=c.volume_depois->>'id' order by ordem desc limit 1;
 select to_jsonb(x) into atual from public.recebimento_item_volumes x where x.id=(c.volume_depois->>'id')::uuid;
 if atual is distinct from ultimo.volume_depois then raise sqlstate 'PT409' using message='volume_final_divergente';end if;
 select * into ultimo from recebimento_fronteira_privado.intencoes where tx=c.tx and item=c.item order by ordem desc limit 1;
 select to_jsonb(x) into atual from public.recebimento_itens x where x.id=c.item;
 if atual is distinct from ultimo.item_depois then raise sqlstate 'PT409' using message='item_final_divergente';end if;
 end loop;
 delete from recebimento_fronteira_privado.intencoes where tx=new.tx;
 return null;
end$$;
create constraint trigger fronteira_commit after insert on recebimento_fronteira_privado.intencoes deferrable initially deferred for each row execute function recebimento_fronteira_privado.validar_cadeia();

-- Wrapper A literal: apenas preparar_delta e capturaRef privada substituem clock.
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
 perform recebimento_fronteira_privado.preparar_delta(p_contexto,p_comando,p_recebimento,p_item,p_volume,p_delta);
 ctx_anterior:=current_setting('recebimento_continuidade.contexto',true);cmd_anterior:=current_setting('recebimento_continuidade.comando',true);
 perform set_config('recebimento_continuidade.contexto',p_contexto::text,true);perform set_config('recebimento_continuidade.comando',p_comando::text,true);
 resultado:=public.conferir_recebimento_item(p_recebimento,p_item,p_volume,p_delta);
 perform set_config('recebimento_continuidade.contexto',coalesce(ctx_anterior,''),true);perform set_config('recebimento_continuidade.comando',coalesce(cmd_anterior,''),true);
 existente:=recebimento_continuidade_privado.ler_comando(p_contexto,p_comando,p_recebimento,p_item,p_volume,p_delta);
 if existente->>'status' is distinct from 'confirmado' or existente->'resultado' is distinct from resultado then raise sqlstate 'PT409' using message='efeito_nao_confirmado';end if;

 -- Date/Date.toISOString do helper legado operam em milissegundos. Truncar
 -- as entradas antes de subtrair preserva os floors nas fronteiras com micros.
 -- Só este instante rege TODA a atividade/pausa, inclusive depois de espera.
 instante:=recebimento_fronteira_privado.capturar_referencia(p_contexto,p_comando,p_recebimento,p_item,p_volume,p_delta);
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

revoke all on all functions in schema recebimento_fronteira_privado from public,anon,authenticated,service_role;
grant execute on function recebimento_fronteira_privado.inicio_permitido(),recebimento_fronteira_privado.preparar_delta(uuid,uuid,uuid,uuid,integer,integer),recebimento_fronteira_privado.capturar_referencia(uuid,uuid,uuid,uuid,integer,integer) to authenticated;
revoke all on function public.consultar_janela_recebimento() from public,anon,authenticated,service_role;
grant execute on function public.consultar_janela_recebimento() to authenticated;

-- ACL explicita tambem para o wrapper substituido (nao ampliar defaults).
revoke all on function public.conferir_delta_recebimento_com_continuidade(uuid,uuid,uuid,uuid,integer,integer) from public,anon,service_role;
grant execute on function public.conferir_delta_recebimento_com_continuidade(uuid,uuid,uuid,uuid,integer,integer) to authenticated;
comment on schema recebimento_fronteira_privado is 'Capacidades efemeras por transacao/comando; sem dados Auth de retorno e sem concessao operacional';
