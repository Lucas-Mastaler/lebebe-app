-- Finalizacao continuada: mesma entidade/SAMEJWT, efeitos completos e recibo factual.
-- Nenhuma flag e ativada. Novas RPCs recusam coreOFF. Domínio permanece INVOKER.
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$begin
 if current_user<>'postgres'or not exists(select 1 from recebimento_continuidade_privado.configuracao where id and not habilitado)
 or to_regclass('recebimento_fronteira_privado.finalizacoes_tx')is not null then raise exception'Preflight finalizacao OFF/ausencia divergente';end if;
 if(select md5(replace(prosrc,chr(13),''))from pg_proc where oid=to_regprocedure('public.finalizar_recebimento_local_validado(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text,jsonb)'))is distinct from'9f0afd4dbafb826033c73ebf43512394'
 or(select md5(replace(prosrc,chr(13),''))from pg_proc where oid=to_regprocedure('public.finalizar_recebimento_com_integracoes(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text,jsonb,jsonb)'))is distinct from'cccd1706cefe01a25ea34b5f6f1b18f1'
 then raise exception'Snapshot/outbox canonicos divergentes';end if;
 if(select md5(replace(prosrc,chr(13),''))from pg_proc where oid=to_regprocedure('recebimento_fronteira_privado.proteger_dml()'))is distinct from'f42c0cfce4884578c62e705546f118fa'then raise exception'Fronteira anterior divergente';end if;
 if(select count(*)from pg_attribute where attrelid='public.matic_sku'::regclass and attnum>0 and not attisdropped)<>11 or(select count(*)from pg_attribute where attrelid='public.recebimento_problemas_pendentes'::regclass and attnum>0 and not attisdropped)<>7 then raise exception'Forma SKU/pendencia divergente';end if;
end $preflight$;
create table recebimento_fronteira_privado.finalizacoes(
 recebimento uuid primary key,ator uuid not null,auth_user uuid not null,sessao uuid not null,
 payload jsonb not null,resultado jsonb not null,pai jsonb not null,contexto_original jsonb,confirmado_em timestamptz not null
);
create table recebimento_fronteira_privado.finalizacoes_tx(
 tx xid8 primary key,recebimento uuid not null unique,ator uuid not null,auth_user uuid not null,sessao uuid not null,
 payload jsonb not null,pai_antes jsonb not null,pai_esperado jsonb not null,pai_efeito boolean not null default false,
 contexto_antes jsonb,cache_esperado jsonb not null,cache_efeitos jsonb not null default'[]',
 sku_linhas jsonb not null,sku_indice integer not null default 0,sku_tentado jsonb,sku_efeitos jsonb not null default'[]',
 problema text,problema_efeito jsonb,relogio_inicio timestamptz not null
);
alter table recebimento_fronteira_privado.finalizacoes enable row level security;
alter table recebimento_fronteira_privado.finalizacoes_tx enable row level security;
revoke all on recebimento_fronteira_privado.finalizacoes,recebimento_fronteira_privado.finalizacoes_tx from public,anon,authenticated,service_role;
create function recebimento_fronteira_privado.identidade_finalizacao()returns jsonb
language plpgsql volatile security definer set search_path='' set timezone='UTC'as $$
declare a jsonb;ator uuid;papel text;ordinario boolean;
begin
 if not coalesce((select habilitado from recebimento_continuidade_privado.configuracao where id),false)then raise sqlstate'PT503'using message='piloto_desligado';end if;
 ordinario:=recebimento_fronteira_privado.inicio_permitido();
 select u.id,u.role into ator,papel from public.usuarios_permitidos u where lower(u.email)=lower(auth.jwt()->>'email')and u.ativo;
 if papel='superadmin'and ordinario then
  perform 1 from public.usuarios_permitidos where id=ator for update;
  return jsonb_build_object('ator',ator,'auth',auth.uid(),'sessao',(auth.jwt()->>'session_id')::uuid,'ordinario',true);
 end if;
 a:=recebimento_continuidade_privado.ator_atual();return a||jsonb_build_object('ordinario',ordinario);
end$$;
create function recebimento_fronteira_privado.ler_finalizacao(p_recebimento uuid)returns jsonb
language plpgsql volatile security definer set search_path='' set timezone='UTC'as $$
declare a jsonb;ok boolean;
begin
 a:=recebimento_fronteira_privado.identidade_finalizacao();
 select exists(select 1 from recebimento_fronteira_privado.finalizacoes f join public.recebimentos r on r.id=f.recebimento and r.status='fechado'
 where f.recebimento=p_recebimento and(f.ator,f.auth_user,f.sessao)=((a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid)and r.data_fim=(f.pai->>'data_fim')::timestamptz
 and(f.contexto_original is null or exists(select 1 from recebimento_continuidade_privado.operacoes op where op.id=(f.contexto_original->>'id')::uuid and op.revogado_em is null and op.perfil_id=(a->>'perfil')::uuid
 and((op.origem_tipo='perfil'and exists(select 1 from public.app_janelas_acesso_perfil w where w.id=op.origem_id and w.ativo))or(op.origem_tipo='ampliacao'and exists(select 1 from public.app_janelas_acesso_usuario w where w.id=op.origem_id and w.ativo and w.revogado_em is null))))))into ok;
 return jsonb_build_object('recebimento_id',p_recebimento,'confirmado',ok);
end$$;
create function public.consultar_finalizacao_recebimento(p_recebimento uuid)returns jsonb
language sql volatile security invoker set search_path='' set timezone='UTC'as $$select recebimento_fronteira_privado.ler_finalizacao(p_recebimento)$$;

create function recebimento_fronteira_privado.preparar_finalizacao(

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
 if a->>'perfil'is not null and(recebimento_continuidade_privado.ler_retomada_recebimento(p_recebimento)->>'permitido')='true'then
  select to_jsonb(o)into ctx from recebimento_continuidade_privado.operacoes o where o.recebimento_id=p_recebimento
   and(o.ator_id,o.auth_user_id,o.sessao_id)=((a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid)
   and o.encerrado_em is null and o.revogado_em is null order by o.iniciado_em desc limit 1 for update;
 end if;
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
create function recebimento_fronteira_privado.finalizacao_dml(p_tabela text,p_operacao text,p_antes jsonb,p_depois jsonb)returns boolean
language plpgsql volatile security definer set search_path='' set timezone='UTC'as $$
declare c recebimento_fronteira_privado.finalizacoes_tx%rowtype;e jsonb;
begin
 select * into c from recebimento_fronteira_privado.finalizacoes_tx where tx=pg_current_xact_id()for update;
 if not found or p_operacao<>'UPDATE'then return false;end if;
 if p_tabela='recebimentos'and p_antes->>'id'=c.recebimento::text then
  if jsonb_array_length(c.cache_efeitos)<>(select count(*)from jsonb_object_keys(c.cache_esperado))or c.sku_indice<>jsonb_array_length(c.sku_linhas)or c.pai_efeito or p_antes is distinct from c.pai_antes or p_depois is distinct from c.pai_esperado then raise sqlstate'PT403'using message='fechamento_fora_capacidade';end if;
 elsif p_tabela='recebimento_itens'and c.cache_esperado ?(p_antes->>'id')then
  e:=c.cache_esperado->(p_antes->>'id');
  if c.pai_efeito or c.sku_indice<>0 or c.cache_efeitos ?(p_antes->>'id')or p_antes is distinct from e->'antes'or p_depois is distinct from e->'depois'then raise sqlstate'PT403'using message='cache_fora_capacidade_finalizacao';end if;
 else return false;end if;
 if auth.uid()is distinct from c.auth_user or(auth.jwt()->>'session_id')::uuid is distinct from c.sessao then raise sqlstate'PT403'using message='finalizacao_sem_vinculo';end if;
 if c.contexto_antes is null and not recebimento_fronteira_privado.inicio_permitido()then raise sqlstate'PT403'using message='novo_inicio_fora_da_janela';end if;
 return true;
end$$;
create function recebimento_fronteira_privado.provar_finalizacao()returns trigger
language plpgsql volatile security definer set search_path=''set timezone='UTC'as $$
declare c recebimento_fronteira_privado.finalizacoes_tx%rowtype;linha jsonb;codigo text;alvo text;esperado jsonb;atual jsonb;sku_row record;
 espacos constant text:=chr(9)||chr(10)||chr(11)||chr(12)||chr(13)||chr(32)||chr(160)||chr(5760)||chr(8192)||chr(8193)||chr(8194)||chr(8195)||chr(8196)||chr(8197)||chr(8198)||chr(8199)||chr(8200)||chr(8201)||chr(8202)||chr(8232)||chr(8233)||chr(8239)||chr(8287)||chr(12288)||chr(65279);
begin
 if current_setting('role',true)is distinct from'authenticated'then if tg_op='DELETE'then return old;else return new;end if;end if;
 select * into c from recebimento_fronteira_privado.finalizacoes_tx where tx=pg_current_xact_id()for update;
 if not found then if tg_op='DELETE'then return old;else return new;end if;end if;
 if auth.uid()is distinct from c.auth_user or(auth.jwt()->>'session_id')::uuid is distinct from c.sessao then raise sqlstate'PT403'using message='finalizacao_sem_vinculo';end if;
 if c.contexto_antes is null and not recebimento_fronteira_privado.inicio_permitido()then raise sqlstate'PT403'using message='novo_inicio_fora_da_janela';end if;
 if tg_table_name in('recebimentos','recebimento_itens')then
  if not recebimento_fronteira_privado.finalizacao_dml(tg_table_name,tg_op,to_jsonb(old),to_jsonb(new))then raise sqlstate'PT403'using message='efeito_finalizacao_fora_capacidade';end if;
  if tg_when='AFTER'then
   if tg_table_name='recebimentos'then update recebimento_fronteira_privado.finalizacoes_tx set pai_efeito=true where tx=c.tx;
   else update recebimento_fronteira_privado.finalizacoes_tx set cache_efeitos=cache_efeitos||to_jsonb(new.id::text)where tx=c.tx;end if;
  end if;
 elsif tg_table_name='matic_sku'then
  if c.pai_efeito or jsonb_array_length(c.cache_efeitos)<>(select count(*)from jsonb_object_keys(c.cache_esperado))or tg_op not in('INSERT','UPDATE')or c.sku_indice>=jsonb_array_length(c.sku_linhas)then raise sqlstate'PT403'using message='sku_fora_capacidade_finalizacao';end if;
  if tg_when='BEFORE'then
   linha:=c.sku_linhas->c.sku_indice;codigo:=coalesce(nullif(regexp_replace(btrim(linha->'nfe_itens'->>'codigo_produto',espacos),'^0+',''),''),'0');
   alvo:=null;for sku_row in select s.codigo_produto,s.ref_meia from public.matic_sku s where s.ref_meia is not null loop
    if coalesce(nullif(regexp_replace(btrim(sku_row.ref_meia,espacos),'^0+',''),''),'0')=codigo then alvo:=sku_row.codigo_produto;exit;end if;
   end loop;
   if new.codigo_produto is distinct from coalesce(alvo,codigo)or new.updated_at<c.relogio_inicio or new.updated_at>clock_timestamp()then raise sqlstate'PT403'using message='sku_alvo_relogio_divergente';end if;
   if tg_op='INSERT'then
    esperado:=jsonb_build_object('codigo_produto',coalesce(alvo,codigo),'descricao','','ativo',true,'volumes_por_item',coalesce(nullif((linha->>'volumes_por_item')::integer,0),1),'corredor_sugerido',nullif(linha->>'corredor_final',''),'nivel_sugerido',nullif(linha->>'nivel_final',''),'prateleira_sugerida',nullif(linha->>'prateleira_final',''),'ref_meia',codigo,'ref_inteira',null,'created_at',transaction_timestamp(),'updated_at',new.updated_at);
   else
    esperado:=to_jsonb(old)||jsonb_build_object('ref_meia',codigo,'ativo',true,'updated_at',new.updated_at,'volumes_por_item',case when coalesce((linha->>'volumes_por_item')::integer,0)<>0 then coalesce(nullif((linha->>'volumes_por_item')::integer,0),1)else old.volumes_por_item end,'corredor_sugerido',coalesce(nullif(linha->>'corredor_final',''),old.corredor_sugerido),'nivel_sugerido',coalesce(nullif(linha->>'nivel_final',''),old.nivel_sugerido),'prateleira_sugerida',coalesce(nullif(linha->>'prateleira_final',''),old.prateleira_sugerida));
   end if;
   if to_jsonb(new)is distinct from esperado then raise sqlstate'PT403'using message='sku_campos_divergentes';end if;
   update recebimento_fronteira_privado.finalizacoes_tx set sku_tentado=esperado where tx=c.tx;
  else
   if c.sku_tentado is null or to_jsonb(new)is distinct from c.sku_tentado then raise sqlstate'PT409'using message='sku_sem_efeito_real';end if;
   update recebimento_fronteira_privado.finalizacoes_tx set sku_indice=sku_indice+1,sku_tentado=null,sku_efeitos=sku_efeitos||jsonb_build_array(to_jsonb(new))where tx=c.tx;
  end if;
 elsif tg_table_name='recebimento_problemas_pendentes'then
  if not c.pai_efeito or tg_op<>'INSERT'or c.problema is null or c.problema_efeito is not null or new.id is null or new.recebimento_id is distinct from c.recebimento or new.descricao is distinct from c.problema or new.resolvido is distinct from false or new.resolvido_em is not null or new.resolvido_por is not null or new.created_at is distinct from transaction_timestamp()then raise sqlstate'PT403'using message='pendencia_fora_capacidade';end if;
  if tg_when='AFTER'then update recebimento_fronteira_privado.finalizacoes_tx set problema_efeito=to_jsonb(new)where tx=c.tx;end if;
 end if;
 if tg_op='DELETE'then return old;else return new;end if;
end$$;
create trigger fronteira_finalizacao_antes before update on public.recebimentos for each row execute function recebimento_fronteira_privado.provar_finalizacao();
create trigger fronteira_finalizacao_apos after update on public.recebimentos for each row execute function recebimento_fronteira_privado.provar_finalizacao();
create trigger fronteira_finalizacao_antes before update on public.recebimento_itens for each row execute function recebimento_fronteira_privado.provar_finalizacao();
create trigger fronteira_finalizacao_apos after update on public.recebimento_itens for each row execute function recebimento_fronteira_privado.provar_finalizacao();
create trigger fronteira_finalizacao_antes before insert or update or delete on public.matic_sku for each row execute function recebimento_fronteira_privado.provar_finalizacao();
create trigger fronteira_finalizacao_apos after insert or update or delete on public.matic_sku for each row execute function recebimento_fronteira_privado.provar_finalizacao();
create trigger fronteira_finalizacao_antes before insert or update or delete on public.recebimento_problemas_pendentes for each row execute function recebimento_fronteira_privado.provar_finalizacao();
create trigger fronteira_finalizacao_apos after insert or update or delete on public.recebimento_problemas_pendentes for each row execute function recebimento_fronteira_privado.provar_finalizacao();
create function recebimento_fronteira_privado.validar_finalizacao()returns void
language plpgsql volatile security definer set search_path='' set timezone='UTC'as $$
declare c recebimento_fronteira_privado.finalizacoes_tx%rowtype;a jsonb;atual jsonb;e record;sk jsonb;o jsonb;ultimo jsonb;
begin
 select * into c from recebimento_fronteira_privado.finalizacoes_tx where tx=pg_current_xact_id();
 if not found then raise sqlstate'PT409'using message='finalizacao_sem_capacidade';end if;
 a:=recebimento_fronteira_privado.identidade_finalizacao();
 if c.contexto_antes is null and not recebimento_fronteira_privado.inicio_permitido()then raise sqlstate'PT403'using message='novo_inicio_fora_da_janela';end if;
 if((a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid)is distinct from(c.ator,c.auth_user,c.sessao)then raise sqlstate'PT403'using message='finalizacao_sem_vinculo';end if;
 if not c.pai_efeito or c.sku_indice<>jsonb_array_length(c.sku_linhas)or jsonb_array_length(c.cache_efeitos)<>(select count(*)from jsonb_object_keys(c.cache_esperado))or(c.problema is not null and c.problema_efeito is null)then raise sqlstate'PT409'using message='finalizacao_sem_cadeia_completa';end if;
 select to_jsonb(r)into atual from public.recebimentos r where id=c.recebimento;
 if atual is distinct from c.pai_esperado then raise sqlstate'PT409'using message='pai_final_divergente';end if;
 for e in select key,value from jsonb_each(c.cache_esperado)loop
  select to_jsonb(i)into atual from public.recebimento_itens i where id=e.key::uuid;
  if atual is distinct from e.value->'depois'then raise sqlstate'PT409'using message='cache_final_divergente';end if;
 end loop;
 for sk in select distinct on(x.value->>'codigo_produto')x.value from jsonb_array_elements(c.sku_efeitos)with ordinality x(value,ord)order by x.value->>'codigo_produto',x.ord desc loop
  select to_jsonb(s)into atual from public.matic_sku s where codigo_produto=sk->>'codigo_produto';
  if atual is distinct from sk then raise sqlstate'PT409'using message='sku_final_divergente';end if;
 end loop;
 if c.problema_efeito is not null then
  select to_jsonb(p)into atual from public.recebimento_problemas_pendentes p where id=(c.problema_efeito->>'id')::uuid;
  if atual is distinct from c.problema_efeito then raise sqlstate'PT409'using message='pendencia_final_divergente';end if;
 end if;
 if c.contexto_antes is not null then
  select to_jsonb(x)into o from recebimento_continuidade_privado.operacoes x where id=(c.contexto_antes->>'id')::uuid;
  if o is null or o->>'encerrado_em'is null or o->>'revogado_em'is not null or(o-'encerrado_em')is distinct from(c.contexto_antes-'encerrado_em')or not exists(select 1 from recebimento_continuidade_privado.auditoria aud where aud.contexto_id=(o->>'id')::uuid and aud.acao='contexto_encerrado'and aud.criado_em=(o->>'encerrado_em')::timestamptz)then raise sqlstate'PT409'using message='contexto_nao_encerrado_com_fechamento';end if;
  if c.contexto_antes->>'origem_tipo'='perfil'then
   if not exists(select 1 from public.app_janelas_acesso_perfil w where w.id=(o->>'origem_id')::uuid and w.ativo)then raise sqlstate'PT403'using message='origem_revogada';end if;
  else
   if not exists(select 1 from public.app_janelas_acesso_usuario w where w.id=(o->>'origem_id')::uuid and w.ativo and w.revogado_em is null)then raise sqlstate'PT403'using message='origem_revogada';end if;
  end if;
 end if;
 if c.payload->'integracoes'<>'null'::jsonb then
  if(select count(*)from recebimento_integracoes_privado.entregas ent where ent.recebimento_id=c.recebimento and ent.transacao=c.tx and ent.ator=c.auth_user and ent.estado='pendente'and ent.payload=c.payload->'integracoes'->ent.destino)<>3 then raise sqlstate'PT409'using message='integracoes_nao_comprovadas';end if;
 end if;
end$$;
create function recebimento_fronteira_privado.confirmar_finalizacao()returns jsonb
language plpgsql volatile security definer set search_path='' set timezone='UTC'as $$
declare c recebimento_fronteira_privado.finalizacoes_tx%rowtype;
begin
 perform recebimento_fronteira_privado.validar_finalizacao();select * into c from recebimento_fronteira_privado.finalizacoes_tx where tx=pg_current_xact_id();
 insert into recebimento_fronteira_privado.finalizacoes(recebimento,ator,auth_user,sessao,payload,resultado,pai,contexto_original,confirmado_em)values(c.recebimento,c.ator,c.auth_user,c.sessao,c.payload,'{"status":"fechado"}',c.pai_esperado,c.contexto_antes,clock_timestamp());
 return jsonb_build_object('status','fechado','efeito_novo',true);
end$$;
create function recebimento_fronteira_privado.finalizacao_commit()returns trigger
language plpgsql volatile security definer set search_path='' set timezone='UTC'as $$
begin
 if new.tx is distinct from pg_current_xact_id()then raise sqlstate'PT403'using message='transacao_divergente';end if;
 perform recebimento_fronteira_privado.validar_finalizacao();
 if not exists(select 1 from recebimento_fronteira_privado.finalizacoes f join recebimento_fronteira_privado.finalizacoes_tx c on c.recebimento=f.recebimento and c.tx=new.tx and(f.ator,f.auth_user,f.sessao,f.payload,f.pai)=(c.ator,c.auth_user,c.sessao,c.payload,c.pai_esperado))then raise sqlstate'PT409'using message='recibo_finalizacao_ausente';end if;
 delete from recebimento_fronteira_privado.finalizacoes_tx where tx=new.tx;return null;
end$$;
create constraint trigger fronteira_finalizacao_commit after insert on recebimento_fronteira_privado.finalizacoes_tx deferrable initially deferred for each row execute function recebimento_fronteira_privado.finalizacao_commit();
create function public.finalizar_recebimento_com_continuidade(p_recebimento uuid,p_data_fim timestamptz,p_duracao_segundos integer,p_correcao_manual boolean,p_manual_inicio timestamptz,p_manual_fim timestamptz,p_problema text,p_snapshot jsonb,p_integracoes jsonb default null)returns jsonb
language plpgsql volatile security invoker set search_path='' set timezone='UTC'as $$
declare r jsonb;
begin
 r:=recebimento_fronteira_privado.preparar_finalizacao(p_recebimento,p_data_fim,p_duracao_segundos,p_correcao_manual,p_manual_inicio,p_manual_fim,p_problema,p_snapshot,p_integracoes);
 if r->>'status'='fechado'then return r;end if;
 if r->>'status'is distinct from'preparado'then raise sqlstate'PT409'using message='finalizacao_nao_preparada';end if;
 if p_integracoes is null then r:=public.finalizar_recebimento_local_validado(p_recebimento,p_data_fim,p_duracao_segundos,p_correcao_manual,p_manual_inicio,p_manual_fim,p_problema,p_snapshot);
 else r:=public.finalizar_recebimento_com_integracoes(p_recebimento,p_data_fim,p_duracao_segundos,p_correcao_manual,p_manual_inicio,p_manual_fim,p_problema,p_snapshot,p_integracoes);end if;
 if r is distinct from'{"status":"fechado"}'::jsonb then raise sqlstate'PT409'using message='finalizacao_nao_confirmada';end if;
 return recebimento_fronteira_privado.confirmar_finalizacao();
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
 -- Nenhum contexto de delta concede status/timer/metadados/INSERT/DELETE.
 if not recebimento_fronteira_privado.inicio_permitido() then raise sqlstate 'PT403' using message='inicio_fora_da_janela';end if;
 if tg_op='DELETE' then return old;else return new;end if;
end$$;

revoke all on function recebimento_fronteira_privado.identidade_finalizacao(),recebimento_fronteira_privado.ler_finalizacao(uuid),recebimento_fronteira_privado.preparar_finalizacao(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text,jsonb,jsonb),recebimento_fronteira_privado.finalizacao_dml(text,text,jsonb,jsonb),recebimento_fronteira_privado.provar_finalizacao(),recebimento_fronteira_privado.validar_finalizacao(),recebimento_fronteira_privado.confirmar_finalizacao(),recebimento_fronteira_privado.finalizacao_commit()from public,anon,authenticated,service_role;
grant execute on function recebimento_fronteira_privado.ler_finalizacao(uuid),recebimento_fronteira_privado.preparar_finalizacao(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text,jsonb,jsonb),recebimento_fronteira_privado.confirmar_finalizacao()to authenticated;
revoke all on function public.consultar_finalizacao_recebimento(uuid),public.finalizar_recebimento_com_continuidade(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text,jsonb,jsonb)from public,anon,service_role;
grant execute on function public.consultar_finalizacao_recebimento(uuid),public.finalizar_recebimento_com_continuidade(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text,jsonb,jsonb)to authenticated;
