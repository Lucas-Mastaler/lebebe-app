-- Origem factual de conferência por OS/bulk/item, sem fingir delta.
-- Somente DEV sob gates de homologação. Não ativa flags nem identidades.
-- A capacidade ordinária ainda não é início: apenas AFTER de efeito de domínio
-- real aceito pode emitir operação+recibo na mesma TX. Poll/recalc/no-op não emitem.
-- CHECK de etapa é ampliado por nova migration; dados e contratos anteriores ficam.
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$begin
 if current_user<>'postgres'or not exists(select 1 from recebimento_continuidade_privado.configuracao where id and not habilitado)
 or to_regclass('recebimento_fronteira_privado.auxiliares_tx')is null
 or to_regclass('recebimento_continuidade_privado.comandos_auxiliares')is not null
 or to_regprocedure('recebimento_leitura_privado.ator_atual()')is null
 or to_regprocedure('recebimento_leitura_privado.ler_retomada_recebimento(uuid)')is null
 or exists(select 1 from recebimento_fronteira_privado.auxiliares_tx)
 then raise exception'Origem auxiliar: OFF/dependencias/ausencia divergentes';end if;
 if not exists(select 1 from pg_constraint where conrelid='recebimento_continuidade_privado.operacoes'::regclass and conname='operacoes_etapa_check'and convalidated and pg_get_constraintdef(oid)='CHECK ((etapa = ''conferencia_delta_normal''::text))')then raise exception'Etapa canonica divergente';end if;
 if(select md5(replace(prosrc,chr(13),''))from pg_proc where oid=to_regprocedure('recebimento_continuidade_privado.capturar_delta()'))is distinct from'c95e332dfd8b8fdc7af7f7d556132ffa'
 or(select md5(replace(prosrc,chr(13),''))from pg_proc where oid=to_regprocedure('recebimento_continuidade_privado.ler_retomada_recebimento(uuid)'))is distinct from'57a7188286543a239075a69e431b3626'
 then raise exception'Core delta/reader divergente';end if;
 if(select md5(replace(prosrc,chr(13),''))from pg_proc where oid=to_regprocedure('recebimento_fronteira_privado.proteger_dml()'))is distinct from'c46cdd3d83f2ec2ac2c389a6b0d6cd0f'then raise exception'Dependencia auxiliar divergente: recebimento_fronteira_privado.proteger_dml()';end if;
 if(select md5(replace(prosrc,chr(13),''))from pg_proc where oid=to_regprocedure('recebimento_fronteira_privado.preparar_auxiliar(uuid,text,uuid,text,jsonb)'))is distinct from'2df307858536c883f64707ad1495963d'then raise exception'Dependencia auxiliar divergente: recebimento_fronteira_privado.preparar_auxiliar(uuid,text,uuid,text,jsonb)';end if;
 if(select md5(replace(prosrc,chr(13),''))from pg_proc where oid=to_regprocedure('recebimento_fronteira_privado.auxiliar_efeito()'))is distinct from'b13350a0a05b4b817816fa12505db7e2'then raise exception'Dependencia auxiliar divergente: recebimento_fronteira_privado.auxiliar_efeito()';end if;
 if(select md5(replace(prosrc,chr(13),''))from pg_proc where oid=to_regprocedure('recebimento_fronteira_privado.auxiliar_commit()'))is distinct from'd85d9804fae11585baa82cf1fe106b89'then raise exception'Dependencia auxiliar divergente: recebimento_fronteira_privado.auxiliar_commit()';end if;
 if(select md5(replace(prosrc,chr(13),''))from pg_proc where oid=to_regprocedure('recebimento_fronteira_privado.contexto_auxiliar(uuid)'))is distinct from'32aa5f3266b2b2a4621959b537619bd2'then raise exception'Dependencia origem divergente: recebimento_fronteira_privado.contexto_auxiliar(uuid)';end if;
 if(select md5(replace(prosrc,chr(13),''))from pg_proc where oid=to_regprocedure('recebimento_fronteira_privado.preparar_finalizacao(uuid,timestamp with time zone,integer,boolean,timestamp with time zone,timestamp with time zone,text,jsonb,jsonb)'))is distinct from'a463807a1d85b1853c406e664887de83'then raise exception'Dependencia origem divergente: recebimento_fronteira_privado.preparar_finalizacao(uuid,timestamp with time zone,integer,boolean,timestamp with time zone,timestamp with time zone,text,jsonb,jsonb)';end if;
 if(select md5(replace(prosrc,chr(13),''))from pg_proc where oid=to_regprocedure('recebimento_leitura_privado.ator_atual()'))is distinct from'72ba7c3146b13499fc0c278d4473b580'then raise exception'Dependencia origem divergente: recebimento_leitura_privado.ator_atual()';end if;
 if(select md5(replace(prosrc,chr(13),''))from pg_proc where oid=to_regprocedure('recebimento_leitura_privado.ler_retomada_recebimento(uuid)'))is distinct from'0f338f6abd442f6c90739701b397bf33'then raise exception'Dependencia origem divergente: recebimento_leitura_privado.ler_retomada_recebimento(uuid)';end if;
end $preflight$;
alter table recebimento_continuidade_privado.operacoes drop constraint operacoes_etapa_check;
alter table recebimento_continuidade_privado.operacoes add constraint operacoes_etapa_check check(etapa in('conferencia_delta_normal','conferencia_auxiliar'));
alter table recebimento_fronteira_privado.auxiliares_tx alter column contexto drop not null;
alter table recebimento_fronteira_privado.auxiliares_tx add column pai_snapshot jsonb not null;
create table recebimento_continuidade_privado.comandos_auxiliares(
 id uuid primary key,contexto_id uuid not null references recebimento_continuidade_privado.operacoes(id)on delete restrict,
 recebimento_id uuid not null,ator_id uuid not null,auth_user_id uuid not null,sessao_id uuid not null,
 operacao text not null check(operacao in('item','os','bulk')),tabela text not null,evento text not null,
 antes jsonb,depois jsonb,aceito_em timestamptz not null,transacao xid8 not null
);
alter table recebimento_continuidade_privado.comandos_auxiliares enable row level security;
revoke all on recebimento_continuidade_privado.comandos_auxiliares from public,anon,authenticated,service_role;
create trigger continuidade_auxiliar_historico before update or delete on recebimento_continuidade_privado.comandos_auxiliares for each row execute function recebimento_continuidade_privado.impedir_mutacao_historico();
-- Predicado único de origem: delta REAL continua comprovado pelos recibos antigos;
-- auxiliar REAL exige seu próprio recibo/auditoria imutável, nunca uma linha delta falsa.
create function recebimento_continuidade_privado.contexto_proprio(p_recebimento uuid,p_contexto uuid default null)returns jsonb
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
declare a jsonb;instante timestamptz;o jsonb;
begin
 if p_recebimento is null then raise sqlstate'PT400'using message='recebimento_invalido';end if;
 if not coalesce(public.is_matic_user(),false)then raise sqlstate'PT403'using message='acesso_negado';end if;
 a:=recebimento_continuidade_privado.ator_atual();
 if not(a->>'habilitado')::boolean then return null;end if;
 instante:=recebimento_continuidade_privado.agora();
 if(auth.jwt()->>'exp')::numeric<=extract(epoch from instante)or not exists(select 1 from auth.sessions s where s.id=(a->>'sessao')::uuid and s.user_id=(a->>'auth')::uuid and(s.not_after is null or s.not_after>instante))then raise sqlstate'PT403'using message='sessao_nao_confirmada';end if;
 select to_jsonb(op)into o from recebimento_continuidade_privado.operacoes op
 join public.recebimentos r on r.id=op.recebimento_id and r.status='aberto'
 where op.recebimento_id=p_recebimento and(p_contexto is null or op.id=p_contexto)
 and(op.ator_id,op.auth_user_id,op.sessao_id,op.perfil_id,op.epoch)=((a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid,(a->>'perfil')::uuid,(a->>'epoch')::bigint)
 and op.encerrado_em is null and op.revogado_em is null and op.iniciado_em<=instante
 and op.timezone='America/Sao_Paulo'and op.data_brt=(op.iniciado_em at time zone'America/Sao_Paulo')::date
 and(op.iniciado_em at time zone'America/Sao_Paulo')::time>=op.hora_inicio and(op.iniciado_em at time zone'America/Sao_Paulo')::time<op.hora_fim
 and((op.etapa='conferencia_delta_normal'and exists(select 1 from recebimento_continuidade_privado.comandos c join recebimento_continuidade_privado.auditoria au on au.contexto_id=op.id and au.comando_id=c.id and au.acao='delta_aceito'and au.criado_em=c.aceito_em where c.id=op.inicio_comando_id and c.contexto_id=op.id and c.recebimento_id=op.recebimento_id and c.aceito_em=op.iniciado_em))
 or(op.etapa='conferencia_auxiliar'and exists(select 1 from recebimento_continuidade_privado.comandos_auxiliares c where c.id=op.inicio_comando_id and c.contexto_id=op.id and c.recebimento_id=op.recebimento_id and(c.ator_id,c.auth_user_id,c.sessao_id)=(op.ator_id,op.auth_user_id,op.sessao_id)and c.aceito_em=op.iniciado_em)))
 and((op.origem_tipo='perfil'and exists(select 1 from public.app_janelas_acesso_perfil w where w.id=op.origem_id and w.perfil_id=op.perfil_id and w.ativo and w.timezone='America/Sao_Paulo'and w.tipo=case extract(isodow from op.iniciado_em at time zone'America/Sao_Paulo')::integer when 6 then'sabado'when 7 then'domingo'else'seg_sex'end))
 or(op.origem_tipo='ampliacao'and exists(select 1 from public.app_janelas_acesso_usuario w where w.id=op.origem_id and w.usuario_id=op.ator_id and w.ativo and w.revogado_em is null and w.timezone='America/Sao_Paulo')))
 order by op.iniciado_em desc,op.id limit 1 for share of op;
 return o;
end$$;
create or replace function recebimento_continuidade_privado.ler_retomada_recebimento(p_recebimento uuid)returns jsonb
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
begin
 return jsonb_build_object('recebimento_id',p_recebimento,'permitido',recebimento_continuidade_privado.contexto_proprio(p_recebimento)is not null);
end$$;
create function public.consultar_contexto_continuidade_recebimento(p_recebimento uuid)returns jsonb
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
declare o jsonb;
begin
 if not coalesce((select habilitado from recebimento_continuidade_privado.configuracao where id),false)then raise sqlstate'PT503'using message='piloto_desligado';end if;
 o:=recebimento_leitura_privado.contexto_proprio(p_recebimento);
 return jsonb_build_object('recebimento_id',p_recebimento,'contexto_id',o->>'id','permitido',o is not null);
end$$;
create or replace function recebimento_fronteira_privado.contexto_auxiliar(p_recebimento uuid)returns jsonb
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
declare o jsonb;
begin
 o:=recebimento_continuidade_privado.contexto_proprio(p_recebimento);
 if o is null then raise sqlstate'PT403'using message='continuidade_da_entidade_nao_confirmada';end if;
 return o;
end$$;
create function recebimento_fronteira_privado.registrar_origem_auxiliar(p_tx xid8,p_tabela text,p_evento text,p_antes jsonb,p_depois jsonb)returns void
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
declare c recebimento_fronteira_privado.auxiliares_tx%rowtype;a jsonb;o jsonb;instante timestamptz;local_brt timestamp;janela record;origem text;ctx uuid;
begin
 select * into c from recebimento_fronteira_privado.auxiliares_tx where tx=p_tx and tx=pg_current_xact_id()for update;
 if not found or c.operacao not in('item','os','bulk')then return;end if;
 if p_tabela not in('recebimento_itens','recebimento_item_volumes','recebimento_os')then return;end if;
 -- Atividade/timestamp e UPDATE sem alteração de domínio não são início.
 if p_evento='UPDATE'and(p_antes-'updated_at')is not distinct from(p_depois-'updated_at')then return;end if;
 if c.operacao='bulk'and(p_tabela<>'recebimento_item_volumes'or p_antes->'qtd_recebida'is not distinct from p_depois->'qtd_recebida')then return;end if;
 if not exists(select 1 from jsonb_array_elements(c.eventos)e where e->>'tabela'=p_tabela and e->>'operacao'=p_evento and e->>'aplicado'='true'and e->'efeito'=coalesce(p_depois,p_antes))then raise sqlstate'PT409'using message='origem_auxiliar_sem_efeito_real';end if;
 a:=recebimento_continuidade_privado.ator_atual();
 if(c.ator,c.auth_user,c.sessao)is distinct from((a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid)then raise sqlstate'PT403'using message='origem_auxiliar_sem_vinculo';end if;
 o:=recebimento_continuidade_privado.contexto_proprio(c.recebimento);
 if o is not null then
  if c.contexto is null then update recebimento_fronteira_privado.auxiliares_tx set contexto=o where tx=c.tx;end if;
  return;
 end if;
 instante:=recebimento_continuidade_privado.agora();local_brt:=instante at time zone'America/Sao_Paulo';
 if(auth.jwt()->>'exp')::numeric<=extract(epoch from instante)or not exists(select 1 from auth.sessions s where s.id=c.sessao and s.user_id=c.auth_user and(s.not_after is null or s.not_after>instante))then raise sqlstate'PT403'using message='sessao_nao_confirmada';end if;
 select w.id,w.hora_inicio,w.hora_fim into janela from public.app_janelas_acesso_perfil w where w.perfil_id=(a->>'perfil')::uuid and w.ativo and w.timezone='America/Sao_Paulo'
 and w.tipo=case extract(isodow from local_brt)::integer when 6 then'sabado'when 7 then'domingo'else'seg_sex'end and local_brt::time>=w.hora_inicio and local_brt::time<w.hora_fim order by w.id limit 1;
 origem:='perfil';
 if not found then
  select w.id,w.hora_inicio,w.hora_fim into janela from public.app_janelas_acesso_usuario w where w.usuario_id=c.ator and w.ativo and w.revogado_em is null and w.timezone='America/Sao_Paulo'
  and w.vigencia_inicio is not null and w.vigencia_fim is not null and w.autorizado_por is not null and w.autorizado_em is not null and w.autorizado_em<=instante
  and local_brt::date between w.vigencia_inicio and w.vigencia_fim and extract(dow from local_brt)::smallint=any(w.dias_semana)and local_brt::time>=w.hora_inicio and local_brt::time<w.hora_fim order by w.id limit 1;
  origem:='ampliacao';if not found then raise sqlstate'PT403'using message='inicio_fora_da_janela';end if;
 end if;
 ctx:=gen_random_uuid();
 insert into recebimento_continuidade_privado.operacoes(id,ator_id,auth_user_id,sessao_id,perfil_id,recebimento_id,etapa,epoch,inicio_comando_id,iniciado_em,origem_tipo,origem_id,data_brt,hora_inicio,hora_fim,timezone)
 values(ctx,c.ator,c.auth_user,c.sessao,(a->>'perfil')::uuid,c.recebimento,'conferencia_auxiliar',(a->>'epoch')::bigint,c.comando,instante,origem,janela.id,local_brt::date,janela.hora_inicio,janela.hora_fim,'America/Sao_Paulo');
 insert into recebimento_continuidade_privado.comandos_auxiliares(id,contexto_id,recebimento_id,ator_id,auth_user_id,sessao_id,operacao,tabela,evento,antes,depois,aceito_em,transacao)
 values(c.comando,ctx,c.recebimento,c.ator,c.auth_user,c.sessao,c.operacao,p_tabela,p_evento,p_antes,p_depois,instante,c.tx);
 select to_jsonb(op)into o from recebimento_continuidade_privado.operacoes op where id=ctx;
 update recebimento_fronteira_privado.auxiliares_tx set contexto=o where tx=c.tx;
end$$;

create or replace function recebimento_fronteira_privado.preparar_auxiliar(p_recebimento uuid,p_operacao text,p_item uuid,p_os text,p_campos jsonb)returns timestamptz
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
declare a jsonb;r public.recebimentos%rowtype;i public.recebimento_itens%rowtype;novo public.recebimento_itens%rowtype;
 o public.recebimento_os%rowtype;onovo public.recebimento_os%rowtype;v record;pausa public.recebimento_pausas%rowtype;
 instante timestamptz;ref timestamptz;inicio timestamptz;ultima timestamptz;limite timestamptz;fim timestamptz;
 eventos jsonb:='[]';antes jsonb;depois jsonb;contexto jsonb;total integer;rodando boolean;expirou boolean:=false;vpi integer;qtd integer;n integer;prev bigint;cfg boolean;existe boolean;
begin
 if not coalesce((select habilitado from recebimento_continuidade_privado.configuracao where id),false)then raise sqlstate'PT503'using message='piloto_desligado';end if;
 if recebimento_fronteira_privado.inicio_permitido()and exists(select 1 from public.usuarios_permitidos u where u.ativo and u.role='superadmin'and lower(u.email)=lower(auth.jwt()->>'email'))then return null;end if;
 if p_operacao is null or p_operacao not in('item','os','bulk','poll','recalc')or p_recebimento is null then raise sqlstate'PT400'using message='auxiliar_invalido';end if;
 if(p_operacao in('item','bulk'))is distinct from(p_item is not null)or(p_operacao='os')is distinct from(p_os is not null)
 or(p_operacao in('item','os'))is distinct from(p_campos is not null)then raise sqlstate'PT400'using message='argumentos_auxiliares_invalidos';end if;
 a:=recebimento_continuidade_privado.ator_atual();
 select * into r from public.recebimentos where id=p_recebimento for update;
 if not found then raise sqlstate'PT404'using message='recebimento_ausente';end if;
 if r.status<>'aberto'and p_operacao<>'recalc'then
  if p_operacao='poll'and recebimento_fronteira_privado.inicio_permitido()then return null;end if;
  raise sqlstate'PT409'using message='recebimento_fechado';end if;
 -- Todos os locks de domínio precedem o relógio bruto de aceite.
 perform x.id from public.recebimento_itens x where x.recebimento_id=p_recebimento order by x.id for update;
 perform x.id from public.recebimento_item_volumes x where x.recebimento_item_id in(select id from public.recebimento_itens where recebimento_id=p_recebimento)order by x.id for update;
 perform x.id from public.recebimento_os x where x.recebimento_id=p_recebimento order by x.id for update;
 perform x.id from public.recebimento_pausas x where x.recebimento_id=p_recebimento order by x.id for update;
 contexto:=recebimento_continuidade_privado.contexto_proprio(p_recebimento);
 if contexto is null and not recebimento_fronteira_privado.inicio_permitido()then raise sqlstate'PT403'using message='continuidade_da_entidade_nao_confirmada';end if;
 instante:=recebimento_continuidade_privado.agora();ref:=date_trunc('milliseconds',instante);
 if(auth.jwt()->>'exp')::numeric<=extract(epoch from instante)or not exists(select 1 from auth.sessions s where s.id=(a->>'sessao')::uuid and s.user_id=(a->>'auth')::uuid and(s.not_after is null or s.not_after>instante))then raise sqlstate'PT403'using message='sessao_nao_confirmada';end if;
 if exists(select 1 from recebimento_fronteira_privado.controles where tx=pg_current_xact_id())or exists(select 1 from recebimento_fronteira_privado.finalizacoes_tx where tx=pg_current_xact_id())or exists(select 1 from recebimento_fronteira_privado.intencoes where tx=pg_current_xact_id())then raise sqlstate'PT409'using message='outro_comando_na_transacao';end if;
 if p_operacao in('item','bulk')then
  select * into i from public.recebimento_itens where id=p_item and recebimento_id=p_recebimento;
  if not found then raise sqlstate'PT404'using message='item_nao_pertence';end if;
 end if;
 if p_operacao='item'then
  if jsonb_typeof(p_campos)is distinct from'object'or exists(select 1 from jsonb_object_keys(p_campos)k where k not in('corredor_final','nivel_final','prateleira_final','divergencia_tipo','divergencia_obs','avaria_foto_url','volumes_por_item'))then raise sqlstate'PT400'using message='campos_invalidos';end if;
  novo:=jsonb_populate_record(i,p_campos);
  if p_campos?'volumes_por_item'then
   vpi:=novo.volumes_por_item;if vpi is null or vpi<1 then raise sqlstate'PT400'using message='volumes_invalidos';end if;
   if vpi<>coalesce(nullif(i.volumes_por_item,0),1)then
    qtd:=case when coalesce(nullif(i.volumes_por_item,0),1)>0 then round(i.volumes_previstos_total::numeric/coalesce(nullif(i.volumes_por_item,0),1))::integer else 0 end;
    for v in select * from public.recebimento_item_volumes where recebimento_item_id=p_item order by id loop
     eventos:=eventos||jsonb_build_array(recebimento_fronteira_privado.evento_auxiliar('recebimento_item_volumes','DELETE',to_jsonb(v),null));
    end loop;
    for n in 1..vpi loop
     eventos:=eventos||jsonb_build_array(recebimento_fronteira_privado.evento_auxiliar('recebimento_item_volumes','INSERT',null,jsonb_build_object('recebimento_item_id',p_item,'volume_numero',n,'qtd_prevista',qtd,'qtd_recebida',0),true));
    end loop;
    novo.volumes_previstos_total:=qtd*vpi;novo.volumes_recebidos_total:=0;
   else novo.volumes_por_item:=i.volumes_por_item;end if;
  end if;
  if(p_campos-'volumes_por_item')='{}'::jsonb and coalesce(novo.volumes_por_item,1)=coalesce(nullif(i.volumes_por_item,0),1)then raise sqlstate'PT400'using message='nenhum_campo_para_atualizar';end if;
  eventos:=eventos||jsonb_build_array(recebimento_fronteira_privado.evento_auxiliar('recebimento_itens','UPDATE',to_jsonb(i),to_jsonb(novo)));
 elsif p_operacao='bulk'then
  select count(*)::integer,coalesce(sum(x.qtd_prevista),0),coalesce(bool_and(x.volume_numero between 1 and i.volumes_por_item and x.qtd_prevista>0 and x.qtd_recebida between 0 and x.qtd_prevista and x.qtd_prevista::bigint*i.volumes_por_item=i.volumes_previstos_total),false)
  into n,prev,cfg from public.recebimento_item_volumes x where x.recebimento_item_id=p_item;
  if i.volumes_por_item<1 or i.volumes_previstos_total<1 or n<>i.volumes_por_item or prev<>i.volumes_previstos_total or not cfg then raise sqlstate'PT422'using message='configuracao_volumes_invalida';end if;
  for v in select * from public.recebimento_item_volumes where recebimento_item_id=p_item order by id loop
   eventos:=eventos||jsonb_build_array(recebimento_fronteira_privado.evento_auxiliar('recebimento_item_volumes','UPDATE',to_jsonb(v),to_jsonb(v)||jsonb_build_object('qtd_recebida',v.qtd_prevista)));
  end loop;
  eventos:=eventos||jsonb_build_array(recebimento_fronteira_privado.evento_auxiliar('recebimento_itens','UPDATE',to_jsonb(i),to_jsonb(i)||jsonb_build_object('volumes_recebidos_total',prev::integer)));
 elsif p_operacao='os'then
  -- Mesmas validações/CAS da canônica; nenhuma conferência nova por contexto alheio.
  if p_os is null or btrim(p_os)=''or jsonb_typeof(p_campos)is distinct from'object'or jsonb_typeof(p_campos->'volumes_recebidos')is distinct from'number'or(p_campos->>'volumes_recebidos')!~'^[0-9]+$'then raise sqlstate'PT400'using message='quantidade_invalida';end if;
  total:=(p_campos->>'volumes_recebidos')::integer;prev:=coalesce((p_campos->>'volumes_previstos')::integer,0);if prev<0 then raise sqlstate'PT400'using message='quantidade_invalida';end if;
  select * into o from public.recebimento_os where recebimento_id=p_recebimento and os_numero=p_os;existe:=found;
  if p_campos?'atualizado_em_esperado'and((not existe and p_campos->>'atualizado_em_esperado'is not null)or(existe and(p_campos->>'atualizado_em_esperado')::timestamptz is distinct from o.updated_at))then raise sqlstate'PT409'using message='os_alterada';end if;
  if p_campos?'volumes_recebidos_esperado'and(p_campos->>'volumes_recebidos_esperado')::integer is distinct from coalesce(o.volumes_recebidos,0)then raise sqlstate'PT409'using message='os_alterada';end if;
  if p_campos->>'somente_divergencia'='true'and(total<>coalesce(o.volumes_recebidos,0)or(existe and prev<>o.volumes_previstos))then raise sqlstate'PT403'using message='conferencia_nao_autorizada';end if;
  if existe then
   onovo:=o;onovo.volumes_previstos:=prev::integer;onovo.volumes_recebidos:=total;onovo.updated_at:=ref;
   if p_campos?'divergencia_tipo'then onovo.divergencia_tipo:=nullif(p_campos->>'divergencia_tipo','');end if;
   if p_campos?'divergencia_obs'then onovo.divergencia_obs:=nullif(p_campos->>'divergencia_obs','');end if;
   eventos:=eventos||jsonb_build_array(recebimento_fronteira_privado.evento_auxiliar('recebimento_os','UPDATE',to_jsonb(o),to_jsonb(onovo)));
  else
   depois:=jsonb_build_object('recebimento_id',p_recebimento,'os_numero',p_os,'volumes_previstos',prev::integer,'volumes_recebidos',total,'updated_at',ref,'created_at',transaction_timestamp(),'divergencia_tipo',nullif(p_campos->>'divergencia_tipo',''),'divergencia_obs',nullif(p_campos->>'divergencia_obs',''));
   eventos:=eventos||jsonb_build_array(recebimento_fronteira_privado.evento_auxiliar('recebimento_os','INSERT',null,depois,true));
  end if;
 elsif p_operacao='recalc'then
  for v in select * from public.recebimento_itens where recebimento_id=p_recebimento order by id loop
   select coalesce(sum(x.qtd_recebida),0)::integer into total from public.recebimento_item_volumes x where x.recebimento_item_id=v.id;
   eventos:=eventos||jsonb_build_array(recebimento_fronteira_privado.evento_auxiliar('recebimento_itens','UPDATE',to_jsonb(v),to_jsonb(v)||jsonb_build_object('volumes_recebidos_total',total)));
  end loop;
 end if;
 -- Atividade apenas acompanha comando deliberado de domínio. Poll/recalc não
 -- renovam atividade, não criam pausa revisável e nunca iniciam contexto.
 antes:=to_jsonb(r);depois:=antes;total:=coalesce(r.timer_segundos_totais,0);rodando:=coalesce(r.timer_rodando,false);
 if rodando and r.timer_ultima_acao is not null then
  inicio:=date_trunc('milliseconds',r.timer_ultima_acao);ultima:=date_trunc('milliseconds',coalesce(r.ultima_atividade_conferencia,r.timer_ultima_acao));limite:=ultima+interval'5 minutes';
  if ref>=limite then fim:=greatest(limite,inicio);total:=total+greatest(0,floor(extract(epoch from(fim-inicio))))::integer;rodando:=false;expirou:=true;end if;
 end if;
 if p_operacao in('item','os','bulk')then
  if r.ultima_atividade_conferencia is not null then
   ultima:=date_trunc('milliseconds',r.ultima_atividade_conferencia);
   if ref-ultima>interval'15 minutes'then
    select * into pausa from public.recebimento_pausas where recebimento_id=p_recebimento and ultima_atividade=ultima;
    if not found then
     depois:=jsonb_build_object('recebimento_id',p_recebimento,'ultima_atividade',ultima,'inicio_pausa',ultima+interval'5 minutes','fim_pausa',ref,'duracao_pausa_segundos',floor(extract(epoch from(ref-(ultima+interval'5 minutes'))))::integer,'status','pendente','decisao',null,'periodo_trabalhado_inicio',null,'periodo_trabalhado_fim',null,'created_at',transaction_timestamp(),'updated_at',transaction_timestamp());
     eventos:=eventos||jsonb_build_array(recebimento_fronteira_privado.evento_auxiliar('recebimento_pausas','INSERT',null,depois,true));
    end if;
   end if;
  end if;
  depois:=antes||jsonb_build_object('timer_segundos_totais',case when expirou then total else r.timer_segundos_totais end,'timer_rodando',true,'timer_ultima_acao',case when not rodando then ref else r.timer_ultima_acao end,'ultima_atividade_conferencia',ref);
  eventos:=eventos||jsonb_build_array(recebimento_fronteira_privado.evento_auxiliar('recebimentos','UPDATE',antes,depois));
 elsif p_operacao='poll'and expirou then
  depois:=antes||jsonb_build_object('timer_rodando',false,'timer_segundos_totais',total,'timer_ultima_acao',fim);
  eventos:=eventos||jsonb_build_array(recebimento_fronteira_privado.evento_auxiliar('recebimentos','UPDATE',antes,depois));
 end if;
 insert into recebimento_fronteira_privado.auxiliares_tx(tx,comando,recebimento,operacao,ator,auth_user,sessao,referencia,contexto,eventos,pai_snapshot)
 values(pg_current_xact_id(),gen_random_uuid(),p_recebimento,p_operacao,(a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid,ref,contexto,eventos,to_jsonb(r));
 return ref;
exception when unique_violation then raise sqlstate'PT409'using message='auxiliar_concorrente_na_transacao';end$$;

create or replace function recebimento_fronteira_privado.auxiliar_efeito()returns trigger
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
declare c recebimento_fronteira_privado.auxiliares_tx%rowtype;e record;a jsonb;d jsonb;normalizado jsonb;
begin
 select * into c from recebimento_fronteira_privado.auxiliares_tx where tx=pg_current_xact_id()for update;
 if not found then if tg_op='DELETE'then return old;else return new;end if;end if;
 a:=case when tg_op='INSERT'then null else to_jsonb(old)end;d:=case when tg_op='DELETE'then null else to_jsonb(new)end;
 for e in select value,ordinality from jsonb_array_elements(c.eventos)with ordinality loop
  normalizado:=case when e.value->>'sem_id'='true'then d-'id'else d end;
  if e.value->>'tabela'=tg_table_name and e.value->>'operacao'=tg_op and e.value->>'tentado'='true'and e.value->>'aplicado'='false'
   and e.value->'antes'is not distinct from coalesce(a,'null'::jsonb)and e.value->'depois'is not distinct from coalesce(normalizado,'null'::jsonb)then
   update recebimento_fronteira_privado.auxiliares_tx set eventos=jsonb_set(jsonb_set(eventos,array[(e.ordinality-1)::text,'aplicado'],'true'),array[(e.ordinality-1)::text,'efeito'],coalesce(d,a))where tx=c.tx;
   perform recebimento_fronteira_privado.registrar_origem_auxiliar(c.tx,tg_table_name,tg_op,a,d);
   if tg_op='DELETE'then return old;else return new;end if;
  end if;
 end loop;
 raise sqlstate'PT409'using message='auxiliar_efeito_nao_comprovado';
end$$;

create or replace function recebimento_fronteira_privado.auxiliar_commit()returns trigger
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
declare c recebimento_fronteira_privado.auxiliares_tx%rowtype;e jsonb;a jsonb;atual jsonb;linha_id uuid;
begin
 select * into c from recebimento_fronteira_privado.auxiliares_tx where tx=new.tx;
 if not found then return null;end if;
 if c.tx<>pg_current_xact_id()or not c.concluido or exists(select 1 from jsonb_array_elements(c.eventos)x where x->>'aplicado'is distinct from'true')then raise sqlstate'PT409'using message='auxiliar_sem_efeitos_completos';end if;
 a:=recebimento_continuidade_privado.ator_atual();
 if(a->>'ator',a->>'auth',a->>'sessao')is distinct from(c.ator::text,c.auth_user::text,c.sessao::text)then raise sqlstate'PT403'using message='continuidade_da_entidade_nao_confirmada';end if;
 if c.contexto is null then
  if not recebimento_fronteira_privado.inicio_permitido()then raise sqlstate'PT403'using message='novo_inicio_fora_da_janela';end if;
 else
  if recebimento_continuidade_privado.contexto_proprio(c.recebimento,(c.contexto->>'id')::uuid)is distinct from c.contexto then raise sqlstate'PT403'using message='contexto_auxiliar_divergente';end if;
 end if;
 if c.operacao='recalc'then
  select to_jsonb(r)into atual from public.recebimentos r where id=c.recebimento;
  if(atual->'status',atual->'data_fim')is distinct from(c.pai_snapshot->'status',c.pai_snapshot->'data_fim')then raise sqlstate'PT409'using message='pai_do_recalculo_alterado';end if;
 end if;
 for e in select value from jsonb_array_elements(c.eventos)loop
  linha_id:=(e->'efeito'->>'id')::uuid;atual:=null;
  case e->>'tabela'
   when'recebimentos'then select to_jsonb(x)into atual from public.recebimentos x where id=linha_id;
   when'recebimento_itens'then select to_jsonb(x)into atual from public.recebimento_itens x where id=linha_id;
   when'recebimento_item_volumes'then select to_jsonb(x)into atual from public.recebimento_item_volumes x where id=linha_id;
   when'recebimento_os'then select to_jsonb(x)into atual from public.recebimento_os x where id=linha_id;
   when'recebimento_pausas'then select to_jsonb(x)into atual from public.recebimento_pausas x where id=linha_id;
   else raise sqlstate'PT409'using message='tabela_auxiliar_invalida';
  end case;
  if(e->>'operacao'='DELETE'and atual is not null)or(e->>'operacao'<>'DELETE'and atual is distinct from e->'efeito')then raise sqlstate'PT409'using message='auxiliar_estado_final_divergente';end if;
 end loop;
 delete from recebimento_fronteira_privado.auxiliares_tx where tx=c.tx;return null;
end$$;

create or replace function recebimento_continuidade_privado.capturar_delta() returns trigger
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
  if (o.ator_id,o.auth_user_id,o.sessao_id,o.recebimento_id) is distinct from ((a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid,r.recebimento_id)or o.etapa not in('conferencia_delta_normal','conferencia_auxiliar')
   then raise sqlstate 'PT403' using message='contexto_nao_autorizado';end if;
  -- Só o contexto próprio pode produzir410. A tentativa é recusada com
  -- rollback, sem gravar tombstone adicional nesta transação abortada.
  if (o.perfil_id,o.epoch) is distinct from ((a->>'perfil')::uuid,(a->>'epoch')::bigint)
   or o.encerrado_em is not null or o.revogado_em is not null then raise sqlstate 'PT410' using message='contexto_obsoleto';end if;
  if o.etapa='conferencia_auxiliar'and recebimento_continuidade_privado.contexto_proprio(r.recebimento_id,o.id)is null then raise sqlstate'PT410'using message='origem_auxiliar_nao_confirmada';end if;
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

create or replace function recebimento_fronteira_privado.preparar_finalizacao(

 p_recebimento uuid,p_data_fim timestamptz,p_duracao_segundos integer,p_correcao_manual boolean,

 p_manual_inicio timestamptz,p_manual_fim timestamptz,p_problema text,p_snapshot jsonb,p_integracoes jsonb

) returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $function$

declare
 a jsonb;r public.recebimentos%rowtype;antigo recebimento_fronteira_privado.finalizacoes%rowtype;payload jsonb;cache jsonb;ctx jsonb;skus jsonb;

 estado text; chave text; atual jsonb; esperado jsonb; linha jsonb; normalizada jsonb; campo text;

 os_item_ids uuid[]; item_row record; sku_row record; sku_codigo text; codigo text; total integer; resultado jsonb;

 -- Lista ECMAScript String.trim(), não whitespace do locale PostgreSQL.

 espacos constant text := chr(9)||chr(10)||chr(11)||chr(12)||chr(13)||chr(32)||chr(160)||chr(5760)||chr(8192)||chr(8193)||chr(8194)||chr(8195)||chr(8196)||chr(8197)||chr(8198)||chr(8199)||chr(8200)||chr(8201)||chr(8202)||chr(8232)||chr(8233)||chr(8239)||chr(8287)||chr(12288)||chr(65279);

begin

 a:=recebimento_fronteira_privado.identidade_finalizacao();
 if p_recebimento is null or p_data_fim is null or not isfinite(p_data_fim)or p_duracao_segundos is null or p_duracao_segundos<0 or p_correcao_manual is null then raise sqlstate'22023'using message='Estado final invalido';end if;
 payload:=jsonb_build_object('data_fim',p_data_fim,'duracao',p_duracao_segundos,'manual',p_correcao_manual,'manual_inicio',p_manual_inicio,'manual_fim',p_manual_fim,'problema',p_problema,'snapshot',p_snapshot,'integracoes',p_integracoes);
 select * into r from public.recebimentos where id=p_recebimento for update;
 if not found then raise sqlstate'PT404'using message='recebimento_ausente';end if;
 select * into antigo from recebimento_fronteira_privado.finalizacoes where recebimento=p_recebimento;
 if found then
  if(antigo.ator,antigo.auth_user,antigo.sessao)is distinct from((a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid)then raise sqlstate'PT409'using message='finalizacao_nao_propria';end if;
  if(recebimento_fronteira_privado.ler_finalizacao(p_recebimento)->>'confirmado')is distinct from'true'then raise sqlstate'PT403'using message='recibo_sem_gates_atuais';end if;
  if antigo.payload is distinct from payload or r.status<>'fechado'or r.data_fim is distinct from(antigo.pai->>'data_fim')::timestamptz then raise sqlstate'PT409'using message='finalizacao_ja_confirmada_consultar_fato';end if;
  return jsonb_build_object('status','fechado','efeito_novo',false);
 end if;
 if r.status<>'aberto'then raise sqlstate'PT409'using message='finalizacao_sem_recibo_proprio';end if;

 if not coalesce(public.is_matic_user(),false) then raise exception using errcode='42501',message='Acesso negado à finalização local'; end if;

 if jsonb_typeof(p_snapshot) is distinct from 'object' then raise exception using errcode='22023',message='Snapshot inválido'; end if;

 if (select array_agg(k order by k) from jsonb_object_keys(p_snapshot) k) is distinct from ARRAY['aprendizado','classificacao_itens','classificacao_sku','codigos_divergencias','divergencias','itens','links','mapeamento_os','nfes','os','pausas','recebimento','totais','volumes']::text[] then raise exception using errcode='22023',message='Contrato de snapshot inválido'; end if;

 select rec_atual.status into estado from public.recebimentos rec_atual where rec_atual.id=p_recebimento for update;

 if not found then return '{"status":"ausente"}'::jsonb; end if;

 if estado<>'aberto' then return '{"status":"ja_fechado"}'::jsonb; end if;

 -- Ordem pai→filhos compatível com a conferência. FOR UPDATE também impede

 -- novos filhos via FK durante o commit. Conjuntos são conferidos após esperar.

 perform i.id from public.recebimento_itens i where i.recebimento_id=p_recebimento order by i.id for update;

 perform v.id from public.recebimento_item_volumes v where v.recebimento_item_id in(select id from public.recebimento_itens where recebimento_id=p_recebimento) order by v.id for update;

 perform l.nfe_id from public.recebimento_nfes l where l.recebimento_id=p_recebimento order by l.nfe_id for update;

 perform n.id from public.nfe n where n.id in(select nfe_id from public.recebimento_nfes where recebimento_id=p_recebimento) order by n.id for update;

 perform ni.id from public.nfe_itens ni where ni.id in(select nfe_item_id from public.recebimento_itens where recebimento_id=p_recebimento) or ni.nfe_id in(select nfe_id from public.recebimento_nfes where recebimento_id=p_recebimento) order by ni.id for update;

 perform a.id from public.nfe_assistencias a where a.nfe_id in(select nfe_id from public.recebimento_nfes where recebimento_id=p_recebimento) order by a.id for update;

 -- O legado marca só o PRIMEIRO recebimento_item para um nfe_item OS;

 -- não inventar UNIQUE nem excluir os demais registros antigos duplicados.

 select coalesce(array_agg(id),'{}'::uuid[]) into os_item_ids from (

  select distinct on (ni.id) (v.value->>'id')::uuid id

  from jsonb_array_elements(p_snapshot->'itens') with ordinality v(value,ord)

  join public.nfe_itens ni on ni.id=(v.value->>'nfe_item_id')::uuid

  join public.recebimento_nfes l on l.nfe_id=ni.nfe_id

  join public.nfe n on n.id=l.nfe_id

  where l.recebimento_id=p_recebimento and n.is_os order by ni.id,v.ord

 ) marcados;

 perform o.id from public.recebimento_os o where o.recebimento_id=p_recebimento order by o.id for update;

 perform p.id from public.recebimento_pausas p where p.recebimento_id=p_recebimento order by p.id for update;

 -- Não há UNIQUE nas referências normalizadas e os writers antigos não

 -- participam de advisory locks. Este lock impede INSERT/UPDATE/DELETE fantasma.

 -- Nenhum lock sobrevive ao commit nem abrange integrações externas.

 lock table public.matic_sku in share row exclusive mode;

 for chave in select jsonb_object_keys(p_snapshot) loop

  if jsonb_typeof(p_snapshot->chave) is distinct from 'array' then raise exception using errcode='22023',message='Leitura de snapshot inválida'; end if;

  if chave='volumes' then
   atual := '[]'::jsonb;
   for item_row in select i.id from public.recebimento_itens i where i.recebimento_id=p_recebimento and not(i.id=any(os_item_ids)) loop
    atual := atual || public.ler_dados_finalizacao_recebimento(p_recebimento,'volumes',item_row.id);
   end loop;
  else
   atual := public.ler_dados_finalizacao_recebimento(p_recebimento,chave);
  end if;
  if jsonb_typeof(atual) is distinct from 'array' then raise exception using errcode='22023',message='Leitura de snapshot não confirmada'; end if;
  if chave='links' then
   -- Canonicalização só do snapshot: não ordenar o processamento operacional.
   select coalesce(jsonb_agg(case when x.value->'nfe' <> 'null'::jsonb then
    jsonb_set(x.value,'{nfe,nfe_assistencias}',coalesce((select jsonb_agg(a.value order by a.value->>'id') from jsonb_array_elements(x.value->'nfe'->'nfe_assistencias')a),'[]'::jsonb))
    else x.value end),'[]'::jsonb) into atual from jsonb_array_elements(atual)x;
  end if;

  esperado := '[]'::jsonb;

  for linha in select value from jsonb_array_elements(p_snapshot->chave) loop

   if jsonb_typeof(linha) is distinct from 'object' then raise exception using errcode='22023',message='Linha de snapshot inválida'; end if;

   normalizada := linha;

   -- Somente campos timestamptz reais das duas projeções com datas. Cast

   -- preserva microssegundos e aceita a serialização PostgREST, sem hash JS/PG.

   if chave in('recebimento','pausas') then

    foreach campo in array ARRAY['data_inicio','timer_ultima_acao','ultima_atividade_conferencia','ultima_atividade','inicio_pausa','fim_pausa','periodo_trabalhado_inicio','periodo_trabalhado_fim','created_at','updated_at'] loop

     if normalizada ? campo and normalizada->campo <> 'null'::jsonb then

      normalizada := jsonb_set(normalizada,ARRAY[campo],to_jsonb((normalizada->>campo)::timestamptz));

     end if;

    end loop;

   end if;

   esperado := esperado || jsonb_build_array(normalizada);

  end loop;

  if exists((select value from jsonb_array_elements(esperado) except all select value from jsonb_array_elements(atual)) union all (select value from jsonb_array_elements(atual) except all select value from jsonb_array_elements(esperado))) then

   raise exception using errcode='40001',message='Snapshot de finalização alterado';

  end if;

 end loop;


 -- Reavaliar o instante DEPOIS de todos os locks/snapshot, nunca do preflight HTTP.
 if a->>'perfil'is not null then ctx:=recebimento_continuidade_privado.contexto_proprio(p_recebimento);end if;
 if ctx is null and not recebimento_fronteira_privado.inicio_permitido()then raise sqlstate'PT403'using message='continuidade_da_entidade_nao_confirmada';end if;
 select coalesce(jsonb_object_agg(i.id::text,jsonb_build_object('antes',to_jsonb(i),'depois',to_jsonb(i)||jsonb_build_object('volumes_recebidos_total',(select coalesce(sum(v.qtd_recebida),0)::integer from public.recebimento_item_volumes v where v.recebimento_item_id=i.id)))),'{}')into cache
 from public.recebimento_itens i where i.recebimento_id=p_recebimento and not(i.id=any(os_item_ids))
 and i.volumes_recebidos_total is distinct from(select coalesce(sum(v.qtd_recebida),0)::integer from public.recebimento_item_volumes v where v.recebimento_item_id=i.id);
 select coalesce(jsonb_agg(x.value order by x.ord),'[]')into skus from jsonb_array_elements(p_snapshot->'aprendizado')with ordinality x(value,ord)where x.value->'nfe_itens'->>'codigo_produto' is not null and x.value->'nfe_itens'->>'codigo_produto'<>'';
 insert into recebimento_fronteira_privado.finalizacoes_tx(tx,recebimento,ator,auth_user,sessao,payload,pai_antes,pai_esperado,contexto_antes,cache_esperado,sku_linhas,problema,relogio_inicio)
 values(pg_current_xact_id(),p_recebimento,(a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid,payload,to_jsonb(r),to_jsonb(r)||jsonb_build_object('status','fechado','data_fim',p_data_fim,'timer_rodando',false,'timer_segundos_totais',p_duracao_segundos,'timer_ultima_acao',p_data_fim,'tempo_correcao_manual',p_correcao_manual,'tempo_manual_inicio',p_manual_inicio,'tempo_manual_fim',p_manual_fim),ctx,cache,skus,nullif(p_problema,''),clock_timestamp());
 return jsonb_build_object('status','preparado');
exception when unique_violation then raise sqlstate'PT409'using message='finalizacao_concorrente_na_transacao';
end $function$;

revoke all on function recebimento_continuidade_privado.contexto_proprio(uuid,uuid),recebimento_fronteira_privado.registrar_origem_auxiliar(xid8,text,text,jsonb,jsonb)from public,anon,authenticated,service_role;
revoke all on function public.consultar_contexto_continuidade_recebimento(uuid)from public,anon,service_role;
grant execute on function public.consultar_contexto_continuidade_recebimento(uuid)to authenticated;
-- Guard de writers ordinários tardios: as capacidades verificadas acima são
-- a única exceção de manutenção (recalc exato, sem início/atividade).
create function recebimento_fronteira_privado.validar_pais_abertos(p_tabela text,p_operacao text,p_antes jsonb,p_depois jsonb)returns void
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
declare pais uuid[];itens uuid[];n integer;abertos boolean;
begin
 if p_tabela in('recebimento_itens','recebimento_os','recebimento_pausas')then
  select array_agg(distinct v)into pais from unnest(array[(p_antes->>'recebimento_id')::uuid,(p_depois->>'recebimento_id')::uuid])v where v is not null;
 elsif p_tabela='recebimento_item_volumes'then
  select array_agg(distinct v)into itens from unnest(array[(p_antes->>'recebimento_item_id')::uuid,(p_depois->>'recebimento_item_id')::uuid])v where v is not null;
  -- Fixar também o vínculo do item: reatribuição concorrente não pode trocar
  -- o pai depois da decisão. RPCs cooperantes já possuem pai→item sob lock.
  perform i.id from public.recebimento_itens i where id=any(itens)order by id for share nowait;
  select array_agg(distinct i.recebimento_id)into pais from public.recebimento_itens i where id=any(itens);
 else return;end if;
 if coalesce(cardinality(pais),0)=0 then raise sqlstate'PT404'using message='pai_da_gravacao_ausente';end if;
 perform r.id from public.recebimentos r where id=any(pais)order by id for update nowait;
 select count(*)::integer,bool_and(r.status='aberto')into n,abertos from public.recebimentos r where id=any(pais);
 if n<>cardinality(pais)or not coalesce(abertos,false)then raise sqlstate'PT409'using message='gravacao_tardia_recebimento_encerrado';end if;
exception when lock_not_available then raise sqlstate'PT409'using message='pai_em_operacao_reconciliar';
end$$;
revoke all on function recebimento_fronteira_privado.validar_pais_abertos(text,text,jsonb,jsonb)from public,anon,authenticated,service_role;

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
 if tg_table_name='recebimentos'and tg_op='UPDATE'then
  -- Metadata ordinária permanece editável; estado/timer/fecho terminal não
  -- podem ser sobrescritos por resposta ou gravação funcional tardia.
  if old.status<>'aberto'and(new.status,new.data_inicio,new.criado_por,new.data_fim,new.timer_rodando,new.timer_segundos_totais,new.timer_ultima_acao,new.ultima_atividade_conferencia,new.tempo_correcao_manual,new.tempo_manual_inicio,new.tempo_manual_fim)is distinct from(old.status,old.data_inicio,old.criado_por,old.data_fim,old.timer_rodando,old.timer_segundos_totais,old.timer_ultima_acao,old.ultima_atividade_conferencia,old.tempo_correcao_manual,old.tempo_manual_inicio,old.tempo_manual_fim)then raise sqlstate'PT409'using message='estado_terminal_imutavel';end if;
 end if;
 perform recebimento_fronteira_privado.validar_pais_abertos(tg_table_name,tg_op,case when tg_op='INSERT'then null else to_jsonb(old)end,case when tg_op='DELETE'then null else to_jsonb(new)end);
 if tg_op='DELETE' then return old;else return new;end if;
end$$;

-- Cópia somente leitura: GET/RLS nunca adquire locks nem reserva autorização.
create function recebimento_leitura_privado.contexto_proprio(p_recebimento uuid,p_contexto uuid default null)returns jsonb
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
declare a jsonb;instante timestamptz;o jsonb;
begin
 if p_recebimento is null then raise sqlstate'PT400'using message='recebimento_invalido';end if;
 if not coalesce(public.is_matic_user(),false)then raise sqlstate'PT403'using message='acesso_negado';end if;
 a:=recebimento_leitura_privado.ator_atual();
 if not(a->>'habilitado')::boolean then return null;end if;
 instante:=recebimento_continuidade_privado.agora();
 if(auth.jwt()->>'exp')::numeric<=extract(epoch from instante)or not exists(select 1 from auth.sessions s where s.id=(a->>'sessao')::uuid and s.user_id=(a->>'auth')::uuid and(s.not_after is null or s.not_after>instante))then raise sqlstate'PT403'using message='sessao_nao_confirmada';end if;
 select to_jsonb(op)into o from recebimento_continuidade_privado.operacoes op
 join public.recebimentos r on r.id=op.recebimento_id and r.status='aberto'
 where op.recebimento_id=p_recebimento and(p_contexto is null or op.id=p_contexto)
 and(op.ator_id,op.auth_user_id,op.sessao_id,op.perfil_id,op.epoch)=((a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid,(a->>'perfil')::uuid,(a->>'epoch')::bigint)
 and op.encerrado_em is null and op.revogado_em is null and op.iniciado_em<=instante
 and op.timezone='America/Sao_Paulo'and op.data_brt=(op.iniciado_em at time zone'America/Sao_Paulo')::date
 and(op.iniciado_em at time zone'America/Sao_Paulo')::time>=op.hora_inicio and(op.iniciado_em at time zone'America/Sao_Paulo')::time<op.hora_fim
 and((op.etapa='conferencia_delta_normal'and exists(select 1 from recebimento_continuidade_privado.comandos c join recebimento_continuidade_privado.auditoria au on au.contexto_id=op.id and au.comando_id=c.id and au.acao='delta_aceito'and au.criado_em=c.aceito_em where c.id=op.inicio_comando_id and c.contexto_id=op.id and c.recebimento_id=op.recebimento_id and c.aceito_em=op.iniciado_em))
 or(op.etapa='conferencia_auxiliar'and exists(select 1 from recebimento_continuidade_privado.comandos_auxiliares c where c.id=op.inicio_comando_id and c.contexto_id=op.id and c.recebimento_id=op.recebimento_id and(c.ator_id,c.auth_user_id,c.sessao_id)=(op.ator_id,op.auth_user_id,op.sessao_id)and c.aceito_em=op.iniciado_em)))
 and((op.origem_tipo='perfil'and exists(select 1 from public.app_janelas_acesso_perfil w where w.id=op.origem_id and w.perfil_id=op.perfil_id and w.ativo and w.timezone='America/Sao_Paulo'and w.tipo=case extract(isodow from op.iniciado_em at time zone'America/Sao_Paulo')::integer when 6 then'sabado'when 7 then'domingo'else'seg_sex'end))
 or(op.origem_tipo='ampliacao'and exists(select 1 from public.app_janelas_acesso_usuario w where w.id=op.origem_id and w.usuario_id=op.ator_id and w.ativo and w.revogado_em is null and w.timezone='America/Sao_Paulo')))
 order by op.iniciado_em desc,op.id limit 1;
 return o;
end$$;

create or replace function recebimento_leitura_privado.ler_retomada_recebimento(p_recebimento uuid)returns jsonb
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
begin
 return jsonb_build_object('recebimento_id',p_recebimento,'permitido',recebimento_leitura_privado.contexto_proprio(p_recebimento)is not null);
end$$;
revoke all on function recebimento_leitura_privado.contexto_proprio(uuid,uuid)from public,anon,authenticated,service_role;
