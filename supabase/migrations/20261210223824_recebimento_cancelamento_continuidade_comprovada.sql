-- Cancelamento CAS da entidade com recibo factual próprio após resposta perdida.
-- Sem flags, concessões, reabertura, atividade ou efeitos externos.
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$begin
 if current_user<>'postgres'or not exists(select 1 from recebimento_continuidade_privado.configuracao where id and not habilitado)
 or to_regclass('recebimento_fronteira_privado.cancelamentos')is not null
 or to_regprocedure('recebimento_fronteira_privado.contexto_auxiliar(uuid)')is null
 or(select md5(replace(prosrc,chr(13),''))from pg_proc where oid=to_regprocedure('recebimento_fronteira_privado.proteger_dml()'))is distinct from'51539cd8a8f0e6f3b784c2bc8c566c19'then raise exception'Preflight cancelamento OFF/fronteira divergente';end if;
end $preflight$;
create table recebimento_fronteira_privado.cancelamentos(
 recebimento uuid primary key,ator uuid not null,auth_user uuid not null,sessao uuid not null,
 pai jsonb not null,contexto_original jsonb,confirmado_em timestamptz not null
);
create table recebimento_fronteira_privado.cancelamentos_tx(
 tx xid8 primary key,recebimento uuid not null unique,ator uuid not null,auth_user uuid not null,sessao uuid not null,
 pai_antes jsonb not null,pai_esperado jsonb not null,contexto_antes jsonb,
 tentado boolean not null default false,aplicado boolean not null default false,confirmado boolean not null default false
);
alter table recebimento_fronteira_privado.cancelamentos enable row level security;
alter table recebimento_fronteira_privado.cancelamentos_tx enable row level security;
revoke all on recebimento_fronteira_privado.cancelamentos,recebimento_fronteira_privado.cancelamentos_tx from public,anon,authenticated,service_role;

create function recebimento_fronteira_privado.ler_cancelamento(p_recebimento uuid)returns jsonb
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
declare a jsonb;ok boolean;
begin
 if not coalesce(public.is_matic_user(),false)then raise sqlstate'PT403'using message='acesso_negado';end if;
 a:=recebimento_fronteira_privado.identidade_finalizacao();
 select exists(select 1 from recebimento_fronteira_privado.cancelamentos f join public.recebimentos r on r.id=f.recebimento and r.status='cancelado'
 where f.recebimento=p_recebimento and(f.ator,f.auth_user,f.sessao)=((a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid)and r.data_fim=(f.pai->>'data_fim')::timestamptz
 and(f.contexto_original is null or exists(select 1 from recebimento_continuidade_privado.operacoes op where op.id=(f.contexto_original->>'id')::uuid and op.revogado_em is null and op.perfil_id=(a->>'perfil')::uuid
 and((op.origem_tipo='perfil'and exists(select 1 from public.app_janelas_acesso_perfil w where w.id=op.origem_id and w.ativo))or(op.origem_tipo='ampliacao'and exists(select 1 from public.app_janelas_acesso_usuario w where w.id=op.origem_id and w.ativo and w.revogado_em is null))))))into ok;
 return jsonb_build_object('recebimento_id',p_recebimento,'confirmado',ok);
end$$;
create function public.consultar_cancelamento_recebimento(p_recebimento uuid)returns jsonb
language sql volatile security invoker set search_path=''set timezone='UTC'as $$select recebimento_fronteira_privado.ler_cancelamento(p_recebimento)$$;

create function recebimento_fronteira_privado.preparar_cancelamento(p_recebimento uuid)returns jsonb
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
declare a jsonb;r public.recebimentos%rowtype;c recebimento_fronteira_privado.cancelamentos%rowtype;contexto jsonb;instante timestamptz;esperado jsonb;
begin
 if not coalesce(public.is_matic_user(),false)then raise sqlstate'PT403'using message='acesso_negado';end if;
 a:=recebimento_fronteira_privado.identidade_finalizacao();
 select * into r from public.recebimentos where id=p_recebimento for update;
 if not found then raise sqlstate'PT404'using message='recebimento_ausente';end if;
 select * into c from recebimento_fronteira_privado.cancelamentos where recebimento=p_recebimento;
 if found then
  if(recebimento_fronteira_privado.ler_cancelamento(p_recebimento)->>'confirmado')='true'then return jsonb_build_object('status','cancelado','efeito_novo',false);end if;
  raise sqlstate'PT409'using message='cancelamento_nao_proprio_ou_divergente';
 end if;
 if r.status<>'aberto'then raise sqlstate'PT409'using message='recebimento_nao_aberto';end if;
 if a->>'perfil'is not null and(recebimento_continuidade_privado.ler_retomada_recebimento(p_recebimento)->>'permitido')='true'then contexto:=recebimento_fronteira_privado.contexto_auxiliar(p_recebimento);end if;
 if contexto is null and not recebimento_fronteira_privado.inicio_permitido()then raise sqlstate'PT403'using message='continuidade_da_entidade_nao_confirmada';end if;
 if exists(select 1 from recebimento_fronteira_privado.auxiliares_tx where tx=pg_current_xact_id())or exists(select 1 from recebimento_fronteira_privado.controles where tx=pg_current_xact_id())or exists(select 1 from recebimento_fronteira_privado.finalizacoes_tx where tx=pg_current_xact_id())or exists(select 1 from recebimento_fronteira_privado.intencoes where tx=pg_current_xact_id())then raise sqlstate'PT409'using message='outro_comando_na_transacao';end if;
 instante:=date_trunc('milliseconds',recebimento_continuidade_privado.agora());
 esperado:=to_jsonb(r)||jsonb_build_object('status','cancelado','data_fim',instante);
 insert into recebimento_fronteira_privado.cancelamentos_tx(tx,recebimento,ator,auth_user,sessao,pai_antes,pai_esperado,contexto_antes)
 values(pg_current_xact_id(),p_recebimento,(a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid,to_jsonb(r),esperado,contexto);
 return jsonb_build_object('status','preparado','data_fim',instante);
end$$;

create function recebimento_fronteira_privado.cancelamento_dml(p_tabela text,p_operacao text,p_antes jsonb,p_depois jsonb)returns boolean
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
declare c recebimento_fronteira_privado.cancelamentos_tx%rowtype;
begin
 select * into c from recebimento_fronteira_privado.cancelamentos_tx where tx=pg_current_xact_id()for update;
 if not found then return false;end if;
 if c.tentado or c.aplicado or c.confirmado or auth.uid()is distinct from c.auth_user or(auth.jwt()->>'session_id')::uuid is distinct from c.sessao
 or p_tabela<>'recebimentos'or p_operacao<>'UPDATE'or p_antes is distinct from c.pai_antes or p_depois is distinct from c.pai_esperado then raise sqlstate'PT403'using message='cancelamento_fora_capacidade';end if;
 if c.contexto_antes is null and not recebimento_fronteira_privado.inicio_permitido()then raise sqlstate'PT403'using message='novo_inicio_fora_da_janela';end if;
 update recebimento_fronteira_privado.cancelamentos_tx set tentado=true where tx=c.tx;return true;
end$$;
create function recebimento_fronteira_privado.cancelamento_efeito()returns trigger
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
declare c recebimento_fronteira_privado.cancelamentos_tx%rowtype;
begin
 select * into c from recebimento_fronteira_privado.cancelamentos_tx where tx=pg_current_xact_id()for update;
 if not found then return new;end if;
 if not c.tentado or c.aplicado or to_jsonb(old)is distinct from c.pai_antes or to_jsonb(new)is distinct from c.pai_esperado then raise sqlstate'PT409'using message='cancelamento_efeito_nao_comprovado';end if;
 update recebimento_fronteira_privado.cancelamentos_tx set aplicado=true where tx=c.tx;return new;
end$$;
create trigger fronteira_cancelamento_efeito after update on public.recebimentos for each row execute function recebimento_fronteira_privado.cancelamento_efeito();

create function recebimento_fronteira_privado.validar_cancelamento()returns void
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
declare c recebimento_fronteira_privado.cancelamentos_tx%rowtype;a jsonb;o jsonb;atual jsonb;
begin
 select * into c from recebimento_fronteira_privado.cancelamentos_tx where tx=pg_current_xact_id();
 if not found or not c.aplicado then raise sqlstate'PT409'using message='cancelamento_sem_efeito_real';end if;
 a:=recebimento_fronteira_privado.identidade_finalizacao();
 if(a->>'ator',a->>'auth',a->>'sessao')is distinct from(c.ator::text,c.auth_user::text,c.sessao::text)then raise sqlstate'PT403'using message='cancelamento_identidade_divergente';end if;
 select to_jsonb(r)into atual from public.recebimentos r where id=c.recebimento;
 if atual is distinct from c.pai_esperado then raise sqlstate'PT409'using message='cancelamento_estado_final_divergente';end if;
 if c.contexto_antes is null then
  if not recebimento_fronteira_privado.inicio_permitido()then raise sqlstate'PT403'using message='novo_inicio_fora_da_janela';end if;
 else
  select to_jsonb(x)into o from recebimento_continuidade_privado.operacoes x where id=(c.contexto_antes->>'id')::uuid;
  if o is null or o->>'encerrado_em'is null or o->>'revogado_em'is not null or(o-'encerrado_em')is distinct from(c.contexto_antes-'encerrado_em')
  or(o->>'perfil_id')::uuid is distinct from(a->>'perfil')::uuid or(o->>'epoch')::bigint is distinct from(a->>'epoch')::bigint
  or not exists(select 1 from recebimento_continuidade_privado.auditoria aud where aud.contexto_id=(o->>'id')::uuid and aud.acao='contexto_encerrado'and aud.criado_em=(o->>'encerrado_em')::timestamptz)then raise sqlstate'PT409'using message='contexto_nao_encerrado_com_cancelamento';end if;
  if o->>'origem_tipo'='perfil'then
   if not exists(select 1 from public.app_janelas_acesso_perfil w where w.id=(o->>'origem_id')::uuid and w.ativo)then raise sqlstate'PT403'using message='origem_revogada';end if;
  else
   if not exists(select 1 from public.app_janelas_acesso_usuario w where w.id=(o->>'origem_id')::uuid and w.ativo and w.revogado_em is null)then raise sqlstate'PT403'using message='origem_revogada';end if;
  end if;
 end if;
end$$;
create function recebimento_fronteira_privado.confirmar_cancelamento()returns jsonb
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
declare c recebimento_fronteira_privado.cancelamentos_tx%rowtype;
begin
 perform recebimento_fronteira_privado.validar_cancelamento();
 select * into c from recebimento_fronteira_privado.cancelamentos_tx where tx=pg_current_xact_id();
 insert into recebimento_fronteira_privado.cancelamentos(recebimento,ator,auth_user,sessao,pai,contexto_original,confirmado_em)
 values(c.recebimento,c.ator,c.auth_user,c.sessao,c.pai_esperado,c.contexto_antes,clock_timestamp());
 update recebimento_fronteira_privado.cancelamentos_tx set confirmado=true where tx=c.tx;
 return jsonb_build_object('status','cancelado','efeito_novo',true);
end$$;
create function recebimento_fronteira_privado.cancelamento_commit()returns trigger
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
declare c recebimento_fronteira_privado.cancelamentos_tx%rowtype;
begin
 select * into c from recebimento_fronteira_privado.cancelamentos_tx where tx=new.tx;
 if not found then return null;end if;
 perform recebimento_fronteira_privado.validar_cancelamento();
 if c.tx<>pg_current_xact_id()or not c.confirmado or not exists(select 1 from recebimento_fronteira_privado.cancelamentos f where f.recebimento=c.recebimento
 and(f.ator,f.auth_user,f.sessao)=(c.ator,c.auth_user,c.sessao)and f.pai=c.pai_esperado and f.contexto_original is not distinct from c.contexto_antes)then raise sqlstate'PT409'using message='cancelamento_sem_recibo_real';end if;
 delete from recebimento_fronteira_privado.cancelamentos_tx where tx=c.tx;return null;
end$$;
create constraint trigger fronteira_cancelamento_commit after insert on recebimento_fronteira_privado.cancelamentos_tx deferrable initially deferred for each row execute function recebimento_fronteira_privado.cancelamento_commit();

create function public.cancelar_recebimento_com_continuidade(p_recebimento uuid)returns jsonb
language plpgsql volatile security invoker set search_path=''set timezone='UTC'as $$
declare r jsonb;
begin
 r:=recebimento_fronteira_privado.preparar_cancelamento(p_recebimento);
 if r->>'status'='cancelado'then return r;end if;
 update public.recebimentos set status='cancelado',data_fim=(r->>'data_fim')::timestamptz where id=p_recebimento and status='aberto';
 if not found then raise sqlstate'PT409'using message='cancelamento_nao_confirmado';end if;
 return recebimento_fronteira_privado.confirmar_cancelamento();
end$$;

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
 if recebimento_fronteira_privado.finalizacao_dml(tg_table_name,tg_op,case when tg_op='INSERT'then null else to_jsonb(old)end,case when tg_op='DELETE'then null else to_jsonb(new)end)then return new;end if;
 if recebimento_fronteira_privado.auxiliar_dml(tg_table_name,tg_op,case when tg_op='INSERT'then null else to_jsonb(old)end,case when tg_op='DELETE'then null else to_jsonb(new)end)then if tg_op='DELETE'then return old;else return new;end if;end if;
 if recebimento_fronteira_privado.cancelamento_dml(tg_table_name,tg_op,case when tg_op='INSERT'then null else to_jsonb(old)end,case when tg_op='DELETE'then null else to_jsonb(new)end)then return new;end if;
 -- Nenhum contexto de delta concede status/timer/metadados/INSERT/DELETE.
 if not recebimento_fronteira_privado.inicio_permitido() then raise sqlstate 'PT403' using message='inicio_fora_da_janela';end if;
 if tg_op='DELETE' then return old;else return new;end if;
end$$;
revoke all on function recebimento_fronteira_privado.ler_cancelamento(uuid),recebimento_fronteira_privado.preparar_cancelamento(uuid),recebimento_fronteira_privado.cancelamento_dml(text,text,jsonb,jsonb),recebimento_fronteira_privado.cancelamento_efeito(),recebimento_fronteira_privado.validar_cancelamento(),recebimento_fronteira_privado.confirmar_cancelamento(),recebimento_fronteira_privado.cancelamento_commit() from public,anon,authenticated,service_role;
grant execute on function recebimento_fronteira_privado.ler_cancelamento(uuid),recebimento_fronteira_privado.preparar_cancelamento(uuid),recebimento_fronteira_privado.confirmar_cancelamento() to authenticated;
revoke all on function public.consultar_cancelamento_recebimento(uuid),public.cancelar_recebimento_com_continuidade(uuid) from public,anon,authenticated,service_role;
grant execute on function public.consultar_cancelamento_recebimento(uuid),public.cancelar_recebimento_com_continuidade(uuid) to authenticated;
