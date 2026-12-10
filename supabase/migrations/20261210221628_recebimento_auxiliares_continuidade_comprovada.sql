-- Continuidade dos auxiliares da entidade: nenhum início por GET/poll/recálculo.
-- Um comando por TX; somente efeitos calculados sob locks e confirmados AFTER
-- entram na capacidade. Domínio sempre INVOKER. OFF recusa wrappers novos.
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$begin
 if current_user<>'postgres' or not exists(select 1 from recebimento_continuidade_privado.configuracao where id and not habilitado)
 or to_regprocedure('recebimento_fronteira_privado.finalizacao_dml(text,text,jsonb,jsonb)')is null
 or to_regprocedure('public.editar_recebimento_item_atomico(uuid,uuid,jsonb)')is null
 or to_regclass('recebimento_fronteira_privado.auxiliares_tx')is not null then raise exception'Preflight auxiliares OFF/dependencias divergente';end if;
 if(select md5(replace(prosrc,chr(13),''))from pg_proc where oid=to_regprocedure('recebimento_fronteira_privado.proteger_dml()'))is distinct from'508708287eb02a2a6dd84db5c32e4fcf'then raise exception'Fronteira de finalizacao divergente';end if;
 if not exists(select 1 from pg_proc p where p.oid=to_regprocedure('recebimento_fronteira_privado.proteger_dml()')and p.prosecdef and pg_get_userbyid(p.proowner)='postgres'and p.proconfig=array['search_path=""','TimeZone=UTC']::text[])then raise exception'Metadados da fronteira divergentes';end if;
 if exists(select 1 from(values
  ('recebimento_escritas_privado.registrar_atividade(uuid)','d6d906373d9ca9c4cf92d582f735767d'),
  ('public.editar_recebimento_item_atomico(uuid,uuid,jsonb)','b65ff1362457e3ea36c1c17f5cc9d302'),
  ('public.salvar_recebimento_os(uuid,text,jsonb)','ab0395fce6e3ef8aef5a8db3f8142fa0'),
  ('public.verificar_inatividade_recebimento_atomica(uuid)','f5cdeea728c5309b5ad36d90186b8e4f'),
  ('public.recalcular_recebimento_atomico(uuid)','ce1896cf497930bfe470eba7ff15a88d')
 )v(assinatura,hash)left join pg_proc p on p.oid=to_regprocedure(v.assinatura)
 where p.oid is null or p.prosecdef or pg_get_userbyid(p.proowner)<>'postgres'or md5(replace(p.prosrc,chr(13),''))is distinct from v.hash)then raise exception'Writer canonico divergente';end if;
end $preflight$;
create table recebimento_fronteira_privado.auxiliares_tx(
 tx xid8 primary key,comando uuid not null unique,recebimento uuid not null,operacao text not null,
 ator uuid not null,auth_user uuid not null,sessao uuid not null,
 referencia timestamptz not null,contexto jsonb not null,eventos jsonb not null,concluido boolean not null default false
);
alter table recebimento_fronteira_privado.auxiliares_tx enable row level security;
revoke all on recebimento_fronteira_privado.auxiliares_tx from public,anon,authenticated,service_role;
create function recebimento_fronteira_privado.evento_auxiliar(t text,op text,a jsonb,d jsonb,sem_id boolean default false)returns jsonb
language sql immutable security definer set search_path=''as $$select jsonb_build_object('tabela',t,'operacao',op,'antes',a,'depois',d,'sem_id',sem_id,'tentado',false,'aplicado',false)$$;
-- Mesmo predicate factual do reader canônico, agora com binding ao contexto
-- exato. Não basta existir algum contexto elegível da mesma entidade.
create function recebimento_fronteira_privado.contexto_auxiliar(p_recebimento uuid)returns jsonb
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
declare a jsonb;instante timestamptz;contexto jsonb;
begin
 if not coalesce(public.is_matic_user(),false)then raise sqlstate'PT403'using message='acesso_negado';end if;
 a:=recebimento_continuidade_privado.ator_atual();instante:=recebimento_continuidade_privado.agora();
 if not(a->>'habilitado')::boolean then raise sqlstate'PT503'using message='piloto_desligado';end if;
 select to_jsonb(o)into contexto from recebimento_continuidade_privado.operacoes o
 join public.recebimentos r on r.id=o.recebimento_id and r.status='aberto'
 join recebimento_continuidade_privado.comandos c on c.id=o.inicio_comando_id and c.contexto_id=o.id and c.recebimento_id=o.recebimento_id and c.aceito_em=o.iniciado_em
 join recebimento_continuidade_privado.auditoria aud on aud.contexto_id=o.id and aud.comando_id=c.id and aud.acao='delta_aceito'and aud.criado_em=c.aceito_em
 where o.recebimento_id=p_recebimento and(o.ator_id,o.auth_user_id,o.sessao_id,o.perfil_id)=((a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid,(a->>'perfil')::uuid)
 and o.etapa='conferencia_delta_normal'and o.epoch=(a->>'epoch')::bigint and o.encerrado_em is null and o.revogado_em is null and o.iniciado_em<=instante
 and o.timezone='America/Sao_Paulo'and o.data_brt=(o.iniciado_em at time zone'America/Sao_Paulo')::date
 and(o.iniciado_em at time zone'America/Sao_Paulo')::time>=o.hora_inicio and(o.iniciado_em at time zone'America/Sao_Paulo')::time<o.hora_fim
 and((o.origem_tipo='perfil'and exists(select 1 from public.app_janelas_acesso_perfil w where w.id=o.origem_id and w.perfil_id=o.perfil_id and w.ativo and w.timezone='America/Sao_Paulo'and w.tipo=case extract(isodow from o.iniciado_em at time zone'America/Sao_Paulo')::integer when 6 then'sabado'when 7 then'domingo'else'seg_sex'end))
 or(o.origem_tipo='ampliacao'and exists(select 1 from public.app_janelas_acesso_usuario w where w.id=o.origem_id and w.usuario_id=o.ator_id and w.ativo and w.revogado_em is null and w.timezone='America/Sao_Paulo')))
 order by o.iniciado_em desc,o.id limit 1 for update of o;
 if contexto is null then raise sqlstate'PT403'using message='continuidade_da_entidade_nao_confirmada';end if;
 return contexto;
end$$;
create function recebimento_fronteira_privado.preparar_auxiliar(p_recebimento uuid,p_operacao text,p_item uuid,p_os text,p_campos jsonb)returns timestamptz
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
declare a jsonb;r public.recebimentos%rowtype;i public.recebimento_itens%rowtype;novo public.recebimento_itens%rowtype;
 o public.recebimento_os%rowtype;onovo public.recebimento_os%rowtype;v record;pausa public.recebimento_pausas%rowtype;
 instante timestamptz;ref timestamptz;inicio timestamptz;ultima timestamptz;limite timestamptz;fim timestamptz;
 eventos jsonb:='[]';antes jsonb;depois jsonb;contexto jsonb;total integer;rodando boolean;expirou boolean:=false;vpi integer;qtd integer;n integer;prev bigint;cfg boolean;existe boolean;
begin
 if not coalesce((select habilitado from recebimento_continuidade_privado.configuracao where id),false)then raise sqlstate'PT503'using message='piloto_desligado';end if;
 if recebimento_fronteira_privado.inicio_permitido()then return null;end if;
 if p_operacao is null or p_operacao not in('item','os','bulk','poll','recalc')or p_recebimento is null then raise sqlstate'PT400'using message='auxiliar_invalido';end if;
 if(p_operacao in('item','bulk'))is distinct from(p_item is not null)or(p_operacao='os')is distinct from(p_os is not null)
 or(p_operacao in('item','os'))is distinct from(p_campos is not null)then raise sqlstate'PT400'using message='argumentos_auxiliares_invalidos';end if;
 a:=recebimento_continuidade_privado.ator_atual();
 select * into r from public.recebimentos where id=p_recebimento for update;
 if not found then raise sqlstate'PT404'using message='recebimento_ausente';end if;
 if r.status<>'aberto'then raise sqlstate'PT409'using message='recebimento_fechado';end if;
 -- Todos os locks de domínio precedem o relógio bruto de aceite.
 perform x.id from public.recebimento_itens x where x.recebimento_id=p_recebimento order by x.id for update;
 perform x.id from public.recebimento_item_volumes x where x.recebimento_item_id in(select id from public.recebimento_itens where recebimento_id=p_recebimento)order by x.id for update;
 perform x.id from public.recebimento_os x where x.recebimento_id=p_recebimento order by x.id for update;
 perform x.id from public.recebimento_pausas x where x.recebimento_id=p_recebimento order by x.id for update;
 if(recebimento_continuidade_privado.ler_retomada_recebimento(p_recebimento)->>'permitido')is distinct from'true'then raise sqlstate'PT403'using message='continuidade_da_entidade_nao_confirmada';end if;
 contexto:=recebimento_fronteira_privado.contexto_auxiliar(p_recebimento);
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
 insert into recebimento_fronteira_privado.auxiliares_tx(tx,comando,recebimento,operacao,ator,auth_user,sessao,referencia,contexto,eventos)
 values(pg_current_xact_id(),gen_random_uuid(),p_recebimento,p_operacao,(a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid,ref,contexto,eventos);
 return ref;
exception when unique_violation then raise sqlstate'PT409'using message='auxiliar_concorrente_na_transacao';end$$;
create function recebimento_fronteira_privado.auxiliar_dml(p_tabela text,p_operacao text,p_antes jsonb,p_depois jsonb)returns boolean
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
declare c recebimento_fronteira_privado.auxiliares_tx%rowtype;e record;d jsonb;
begin
 select * into c from recebimento_fronteira_privado.auxiliares_tx where tx=pg_current_xact_id()for update;
 if not found then return false;end if;
 if c.concluido or auth.uid()is distinct from c.auth_user or(auth.jwt()->>'session_id')::uuid is distinct from c.sessao then raise sqlstate'PT403'using message='auxiliar_identidade_divergente';end if;
 for e in select value,ordinality from jsonb_array_elements(c.eventos)with ordinality loop
  d:=case when e.value->>'sem_id'='true'then p_depois-'id'else p_depois end;
  if e.value->>'tabela'=p_tabela and e.value->>'operacao'=p_operacao and e.value->>'tentado'='false'
   and e.value->'antes'is not distinct from coalesce(p_antes,'null'::jsonb)and e.value->'depois'is not distinct from coalesce(d,'null'::jsonb)then
   if p_operacao='INSERT'and p_depois->>'id'is null then raise sqlstate'PT403'using message='auxiliar_id_ausente';end if;
   update recebimento_fronteira_privado.auxiliares_tx set eventos=jsonb_set(eventos,array[(e.ordinality-1)::text,'tentado'],'true')where tx=c.tx;
   return true;
  end if;
 end loop;
 raise sqlstate'PT403'using message='auxiliar_fora_capacidade';
end$$;
create function recebimento_fronteira_privado.auxiliar_efeito()returns trigger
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
   if tg_op='DELETE'then return old;else return new;end if;
  end if;
 end loop;
 raise sqlstate'PT409'using message='auxiliar_efeito_nao_comprovado';
end$$;
create trigger fronteira_auxiliar_efeito after update on public.recebimentos for each row execute function recebimento_fronteira_privado.auxiliar_efeito();
create trigger fronteira_auxiliar_efeito after insert or update or delete on public.recebimento_itens for each row execute function recebimento_fronteira_privado.auxiliar_efeito();
create trigger fronteira_auxiliar_efeito after insert or update or delete on public.recebimento_item_volumes for each row execute function recebimento_fronteira_privado.auxiliar_efeito();
create trigger fronteira_auxiliar_efeito after insert or update or delete on public.recebimento_os for each row execute function recebimento_fronteira_privado.auxiliar_efeito();
create trigger fronteira_auxiliar_efeito after insert or update or delete on public.recebimento_pausas for each row execute function recebimento_fronteira_privado.auxiliar_efeito();
create function recebimento_fronteira_privado.auxiliar_commit()returns trigger
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
declare c recebimento_fronteira_privado.auxiliares_tx%rowtype;e jsonb;a jsonb;atual jsonb;linha_id uuid;
begin
 select * into c from recebimento_fronteira_privado.auxiliares_tx where tx=new.tx;
 if not found then return null;end if;
 if c.tx<>pg_current_xact_id()or not c.concluido or exists(select 1 from jsonb_array_elements(c.eventos)x where x->>'aplicado'is distinct from'true')then raise sqlstate'PT409'using message='auxiliar_sem_efeitos_completos';end if;
 a:=recebimento_continuidade_privado.ator_atual();
 if(a->>'ator',a->>'auth',a->>'sessao')is distinct from(c.ator::text,c.auth_user::text,c.sessao::text)or(recebimento_continuidade_privado.ler_retomada_recebimento(c.recebimento)->>'permitido')is distinct from'true'then raise sqlstate'PT403'using message='continuidade_da_entidade_nao_confirmada';end if;
 if recebimento_fronteira_privado.contexto_auxiliar(c.recebimento)is distinct from c.contexto then raise sqlstate'PT403'using message='contexto_auxiliar_divergente';end if;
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
create constraint trigger fronteira_auxiliar_commit after insert on recebimento_fronteira_privado.auxiliares_tx deferrable initially deferred for each row execute function recebimento_fronteira_privado.auxiliar_commit();
create function recebimento_fronteira_privado.referencia_auxiliar(p_recebimento uuid)returns timestamptz
language plpgsql volatile security definer set search_path=''as $$
declare c recebimento_fronteira_privado.auxiliares_tx%rowtype;
begin
 select * into c from recebimento_fronteira_privado.auxiliares_tx where tx=pg_current_xact_id()and recebimento=p_recebimento;
 if not found or auth.uid()is distinct from c.auth_user or(auth.jwt()->>'session_id')::uuid is distinct from c.sessao then raise sqlstate'PT403'using message='cap_auxiliar_ausente';end if;
 return c.referencia;
end$$;
create function recebimento_fronteira_privado.concluir_auxiliar(p_recebimento uuid)returns void
language plpgsql volatile security definer set search_path=''as $$
begin
 perform recebimento_fronteira_privado.referencia_auxiliar(p_recebimento);
 update recebimento_fronteira_privado.auxiliares_tx set concluido=true where tx=pg_current_xact_id()and recebimento=p_recebimento;
end$$;
-- Variantes INVOKER: clock próprio da capacidade, sem parâmetro temporal do cliente.
create function recebimento_fronteira_privado.atividade_auxiliar(p_recebimento uuid) returns jsonb
language plpgsql security invoker set search_path='' set timezone='UTC' as $$
declare timer public.recebimentos%rowtype;pausa public.recebimento_pausas%rowtype;
 instante timestamptz;inicio timestamptz;ultima timestamptz;limite timestamptz;fim timestamptz;
 total integer;rodando boolean;expirou boolean:=false;pausa_dto jsonb:=null;
begin
 if auth.uid() is null or not coalesce(public.is_matic_user(),false) then raise sqlstate 'PT403' using message='acesso_negado';end if;
 select * into timer from public.recebimentos where id=p_recebimento for update;
 if not found then raise sqlstate 'PT404' using message='recebimento_ausente';end if;
 if timer.status<>'aberto' then raise sqlstate 'PT409' using message='recebimento_fechado';end if;
 instante:=recebimento_fronteira_privado.referencia_auxiliar(p_recebimento);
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
   select * into pausa from public.recebimento_pausas where recebimento_id=p_recebimento and ultima_atividade=ultima for update;
   if not found then
    insert into public.recebimento_pausas(recebimento_id,ultima_atividade,inicio_pausa,fim_pausa,duracao_pausa_segundos,status)
     values(p_recebimento,ultima,ultima+interval '5 minutes',instante,floor(extract(epoch from(instante-(ultima+interval '5 minutes'))))::integer,'pendente') returning * into pausa;
    if not found then raise sqlstate 'PT503' using message='pausa_nao_confirmada';end if;
   end if;
   pausa_dto:=to_jsonb(pausa);
  end if;
 end if;
 update public.recebimentos set timer_segundos_totais=case when expirou then total else timer_segundos_totais end,
  timer_rodando=true,timer_ultima_acao=case when not rodando then instante else timer_ultima_acao end,
  ultima_atividade_conferencia=instante where id=p_recebimento and status='aberto';
 if not found then raise sqlstate 'PT503' using message='atividade_nao_confirmada';end if;
 return pausa_dto;
end $$;
create function recebimento_fronteira_privado.editar_item_auxiliar(p_recebimento uuid,p_item uuid,p_campos jsonb) returns jsonb
language plpgsql security invoker set search_path='' set timezone='UTC' as $$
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
 pausa:=recebimento_fronteira_privado.atividade_auxiliar(p_recebimento);
 return to_jsonb(novo)||jsonb_build_object('pausa_criada',pausa);
end $$;
create function recebimento_fronteira_privado.poll_auxiliar(p_recebimento uuid) returns boolean
language plpgsql security invoker set search_path='' set timezone='UTC' as $$
declare r public.recebimentos%rowtype;instante timestamptz;inicio timestamptz;ultima timestamptz;limite timestamptz;fim timestamptz;total integer;
begin
 if auth.uid() is null or not coalesce(public.is_matic_user(),false) then raise sqlstate 'PT403' using message='acesso_negado';end if;
 select * into r from public.recebimentos where id=p_recebimento for update;
 if not found then raise sqlstate 'PT404' using message='recebimento_ausente';end if;
 if r.status<>'aberto' or not coalesce(r.timer_rodando,false) or r.timer_ultima_acao is null then return false;end if;
 instante:=recebimento_fronteira_privado.referencia_auxiliar(p_recebimento);
 inicio:=pg_catalog.date_trunc('milliseconds',r.timer_ultima_acao);
 ultima:=pg_catalog.date_trunc('milliseconds',coalesce(r.ultima_atividade_conferencia,r.timer_ultima_acao));limite:=ultima+interval '5 minutes';
 if instante<limite then return false;end if;
 fim:=greatest(limite,inicio);total:=coalesce(r.timer_segundos_totais,0)+greatest(0,floor(extract(epoch from(fim-inicio))))::integer;
 update public.recebimentos set timer_rodando=false,timer_segundos_totais=total,timer_ultima_acao=fim where id=p_recebimento and status='aberto';
 if not found then raise sqlstate 'PT503' using message='inatividade_nao_confirmada';end if;
 return true;
end $$;
create function recebimento_fronteira_privado.salvar_os_auxiliar(
  p_recebimento_id uuid,
  p_os_numero text,
  p_alteracao jsonb
) returns jsonb language plpgsql security invoker set search_path='' set timezone='UTC' as $f$
declare
  v_status text;
  v_os public.recebimento_os%rowtype;
  v_existe boolean;
  v_recebidos integer;
  v_previstos integer;
begin
  if auth.uid() is null or not coalesce(public.is_matic_user(),false) then
    raise exception using errcode='PT403',message='Acesso negado';
  end if;
  if p_os_numero is null or btrim(p_os_numero)='' or jsonb_typeof(p_alteracao)<>'object'
    or jsonb_typeof(p_alteracao->'volumes_recebidos') is distinct from 'number'
    or (p_alteracao->>'volumes_recebidos') !~ '^[0-9]+$' then
    raise exception using errcode='PT400',message='Quantidade inválida';
  end if;
  v_recebidos := (p_alteracao->>'volumes_recebidos')::integer;
  v_previstos := coalesce((p_alteracao->>'volumes_previstos')::integer,0);
  if v_previstos < 0 then raise exception using errcode='PT400',message='Quantidade inválida'; end if;
  -- Mesmo pai e ordem de locks em todas as atualizações de OS. Uma mudança
  -- de status que já detenha este lock termina antes da nova conferência.
  select status into v_status from public.recebimentos where id=p_recebimento_id for update;
  if not found then raise exception using errcode='PT404',message='Recebimento não encontrado'; end if;
  if v_status<>'aberto' then raise exception using errcode='PT409',message='Recebimento não está aberto'; end if;
  select * into v_os from public.recebimento_os
    where recebimento_id=p_recebimento_id and os_numero=p_os_numero for update;
  v_existe := found;
  -- Campo ausente preserva o contrato legado. Null explícito significa
  -- que o cliente carregou uma OS ainda sem tracking e espera criá-la.
  if p_alteracao ? 'atualizado_em_esperado' then
    if (not v_existe and p_alteracao->>'atualizado_em_esperado' is not null)
      or (v_existe and (p_alteracao->>'atualizado_em_esperado')::timestamptz is distinct from v_os.updated_at) then
      raise exception using errcode='PT409',message='OS alterada por outra operação';
    end if;
  end if;
  if p_alteracao ? 'volumes_recebidos_esperado'
    and (p_alteracao->>'volumes_recebidos_esperado')::integer is distinct from coalesce(v_os.volumes_recebidos,0) then
    raise exception using errcode='PT409',message='OS alterada por outra operação';
  end if;
  if p_alteracao->>'somente_divergencia'='true' and
    (v_recebidos<>coalesce(v_os.volumes_recebidos,0) or (v_existe and v_previstos<>v_os.volumes_previstos)) then
    raise exception using errcode='PT403',message='Conferência não autorizada';
  end if;
  if v_existe then
   update public.recebimento_os set volumes_previstos=v_previstos,volumes_recebidos=v_recebidos,
    updated_at=recebimento_fronteira_privado.referencia_auxiliar(p_recebimento_id),
    divergencia_tipo=case when p_alteracao?'divergencia_tipo'then nullif(p_alteracao->>'divergencia_tipo','')else divergencia_tipo end,
    divergencia_obs=case when p_alteracao?'divergencia_obs'then nullif(p_alteracao->>'divergencia_obs','')else divergencia_obs end
    where id=v_os.id and recebimento_id=p_recebimento_id returning * into v_os;
  else
   insert into public.recebimento_os(recebimento_id,os_numero,volumes_previstos,volumes_recebidos,updated_at,divergencia_tipo,divergencia_obs)
   values(p_recebimento_id,p_os_numero,v_previstos,v_recebidos,recebimento_fronteira_privado.referencia_auxiliar(p_recebimento_id),nullif(p_alteracao->>'divergencia_tipo',''),nullif(p_alteracao->>'divergencia_obs','')) returning * into v_os;
  end if;
  if not found then raise sqlstate 'PT503'using message='os_nao_confirmada';end if;
  return to_jsonb(v_os);
end $f$;
create function public.editar_recebimento_item_com_continuidade(p_recebimento uuid,p_item uuid,p_campos jsonb)returns jsonb
language plpgsql volatile security invoker set search_path=''set timezone='UTC'as $$
declare ref timestamptz;r jsonb;
begin
 ref:=recebimento_fronteira_privado.preparar_auxiliar(p_recebimento,'item',p_item,null,p_campos);
 if ref is null then return public.editar_recebimento_item_atomico(p_recebimento,p_item,p_campos);end if;
 r:=recebimento_fronteira_privado.editar_item_auxiliar(p_recebimento,p_item,p_campos);
 perform recebimento_fronteira_privado.concluir_auxiliar(p_recebimento);return r;
end$$;
create function public.salvar_recebimento_os_com_continuidade(p_recebimento_id uuid,p_os_numero text,p_alteracao jsonb)returns jsonb
language plpgsql volatile security invoker set search_path=''set timezone='UTC'as $$
declare ref timestamptz;r jsonb;pausa jsonb;
begin
 ref:=recebimento_fronteira_privado.preparar_auxiliar(p_recebimento_id,'os',null,p_os_numero,p_alteracao);
 if ref is null then return public.salvar_recebimento_os_com_atividade(p_recebimento_id,p_os_numero,p_alteracao);end if;
 r:=recebimento_fronteira_privado.salvar_os_auxiliar(p_recebimento_id,p_os_numero,p_alteracao);
 pausa:=recebimento_fronteira_privado.atividade_auxiliar(p_recebimento_id);
 perform recebimento_fronteira_privado.concluir_auxiliar(p_recebimento_id);return r||jsonb_build_object('pausa_criada',pausa);
end$$;
create function public.conferir_todos_recebimento_com_continuidade(p_recebimento uuid,p_item uuid)returns jsonb
language plpgsql volatile security invoker set search_path=''set timezone='UTC'as $$
declare ref timestamptz;r jsonb;pausa jsonb;
begin
 ref:=recebimento_fronteira_privado.preparar_auxiliar(p_recebimento,'bulk',p_item,null,null);
 if ref is null then return public.conferir_recebimento_item_com_atividade(p_recebimento,p_item,null,null);end if;
 r:=public.conferir_recebimento_item(p_recebimento,p_item,null,null);
 pausa:=recebimento_fronteira_privado.atividade_auxiliar(p_recebimento);
 perform recebimento_fronteira_privado.concluir_auxiliar(p_recebimento);return r||jsonb_build_object('pausa_criada',pausa);
end$$;
create function public.recalcular_recebimento_com_continuidade(p_recebimento uuid)returns jsonb
language plpgsql volatile security invoker set search_path=''set timezone='UTC'as $$
declare ref timestamptz;r jsonb;
begin
 ref:=recebimento_fronteira_privado.preparar_auxiliar(p_recebimento,'recalc',null,null,null);
 r:=public.recalcular_recebimento_atomico(p_recebimento);
 if ref is not null then perform recebimento_fronteira_privado.concluir_auxiliar(p_recebimento);end if;return r;
end$$;
create function public.verificar_inatividade_recebimento_com_continuidade(p_recebimento uuid)returns boolean
language plpgsql volatile security invoker set search_path=''set timezone='UTC'as $$
declare ref timestamptz;r boolean;
begin
 ref:=recebimento_fronteira_privado.preparar_auxiliar(p_recebimento,'poll',null,null,null);
 if ref is null then return public.verificar_inatividade_recebimento_atomica(p_recebimento);end if;
 r:=recebimento_fronteira_privado.poll_auxiliar(p_recebimento);
 perform recebimento_fronteira_privado.concluir_auxiliar(p_recebimento);return r;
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
 -- Nenhum contexto de delta concede status/timer/metadados/INSERT/DELETE.
 if not recebimento_fronteira_privado.inicio_permitido() then raise sqlstate 'PT403' using message='inicio_fora_da_janela';end if;
 if tg_op='DELETE' then return old;else return new;end if;
end$$;
create trigger fronteira_auxiliar_os_dml before insert or update or delete on public.recebimento_os for each row execute function recebimento_fronteira_privado.proteger_dml();
revoke all on function recebimento_fronteira_privado.evento_auxiliar(text,text,jsonb,jsonb,boolean),recebimento_fronteira_privado.contexto_auxiliar(uuid),recebimento_fronteira_privado.preparar_auxiliar(uuid,text,uuid,text,jsonb),recebimento_fronteira_privado.auxiliar_dml(text,text,jsonb,jsonb),recebimento_fronteira_privado.auxiliar_efeito(),recebimento_fronteira_privado.auxiliar_commit(),recebimento_fronteira_privado.referencia_auxiliar(uuid),recebimento_fronteira_privado.concluir_auxiliar(uuid),recebimento_fronteira_privado.atividade_auxiliar(uuid),recebimento_fronteira_privado.editar_item_auxiliar(uuid,uuid,jsonb),recebimento_fronteira_privado.poll_auxiliar(uuid),recebimento_fronteira_privado.salvar_os_auxiliar(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function recebimento_fronteira_privado.preparar_auxiliar(uuid,text,uuid,text,jsonb),recebimento_fronteira_privado.referencia_auxiliar(uuid),recebimento_fronteira_privado.concluir_auxiliar(uuid),recebimento_fronteira_privado.atividade_auxiliar(uuid),recebimento_fronteira_privado.editar_item_auxiliar(uuid,uuid,jsonb),recebimento_fronteira_privado.poll_auxiliar(uuid),recebimento_fronteira_privado.salvar_os_auxiliar(uuid,text,jsonb) to authenticated;
revoke all on function public.editar_recebimento_item_com_continuidade(uuid,uuid,jsonb),public.salvar_recebimento_os_com_continuidade(uuid,text,jsonb),public.conferir_todos_recebimento_com_continuidade(uuid,uuid),public.recalcular_recebimento_com_continuidade(uuid),public.verificar_inatividade_recebimento_com_continuidade(uuid) from public,anon,authenticated,service_role;
grant execute on function public.editar_recebimento_item_com_continuidade(uuid,uuid,jsonb),public.salvar_recebimento_os_com_continuidade(uuid,text,jsonb),public.conferir_todos_recebimento_com_continuidade(uuid,uuid),public.recalcular_recebimento_com_continuidade(uuid),public.verificar_inatividade_recebimento_com_continuidade(uuid) to authenticated;
