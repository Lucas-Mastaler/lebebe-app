-- Unidade local consumida; migration-before-app. Rollback do app: leave-additive.

-- Não protege writes legados tardios nem fornece idempotência/outbox externa.

do $preflight$ begin

 if to_regprocedure('public.ler_dados_finalizacao_recebimento(uuid,text,uuid)') is not null then raise exception 'RPC de leitura de finalização já existe'; end if;
 if to_regprocedure('public.finalizar_recebimento_local_validado(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text,jsonb)') is not null then

  raise exception 'RPC de finalização snapshot já existe';

 end if;

 if to_regprocedure('public.fechar_recebimento_com_pendencia(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text)') is null then

  raise exception 'Pré-requisito fechamento local ausente';

 end if;

 if exists (
  select 1 from (values
   ('recebimentos','id','uuid'),('recebimentos','timer_ultima_acao','timestamp with time zone'),('recebimentos','timer_segundos_totais','integer'),
   ('recebimento_itens','recebimento_id','uuid'),('recebimento_itens','nfe_item_id','uuid'),('recebimento_itens','volumes_recebidos_total','integer'),
   ('recebimento_item_volumes','recebimento_item_id','uuid'),('recebimento_item_volumes','qtd_recebida','integer'),
   ('recebimento_nfes','recebimento_id','uuid'),('recebimento_nfes','nfe_id','uuid'),
   ('nfe','id','uuid'),('nfe','is_os','boolean'),('nfe_itens','codigo_produto','text'),('nfe_itens','id','uuid'),
   ('nfe_assistencias','nfe_id','uuid'),('recebimento_os','recebimento_id','uuid'),('recebimento_pausas','recebimento_id','uuid'),
   ('matic_sku','codigo_produto','text'),('matic_sku','ref_meia','text'),('matic_sku','ref_inteira','text'),('matic_sku','volumes_por_item','integer')
  ) esperado(tabela,coluna,tipo)
  where not exists(select 1 from pg_catalog.pg_attribute a where a.attrelid=pg_catalog.to_regclass('public.'||esperado.tabela) and a.attname=esperado.coluna and a.attnum>0 and not a.attisdropped and pg_catalog.format_type(a.atttypid,a.atttypmod)=esperado.tipo)
 ) then raise exception 'Estrutura necessária à finalização snapshot ausente'; end if;
end $preflight$;

-- JSONB escalar: coleções internas não são SETOF e não sofrem db_max_rows.
-- Mesma projeção literal usada pelo consumidor e pelo CAS, sem SQL do caller.
create function public.ler_dados_finalizacao_recebimento(p_recebimento uuid,p_leitura text,p_item uuid default null)
-- VOLATILE é intencional: o CAS precisa de snapshot fresco APÓS aguardar locks.
-- Continua somente SELECT, sem locks/DML na função leitora.
returns jsonb language plpgsql volatile security invoker set search_path='' as $reader$
declare consulta text; resultado jsonb;
begin
 if not coalesce(public.is_matic_user(),false) then raise exception using errcode='42501',message='Acesso negado à leitura de finalização'; end if;
 if p_recebimento is null or p_leitura is null or not(p_leitura=any(ARRAY['recebimento','links','itens','mapeamento_os','volumes','os','classificacao_itens','classificacao_sku','pausas','aprendizado','divergencias','codigos_divergencias','nfes','totais']::text[]))
  or (p_leitura='volumes' and p_item is null) or (p_leitura<>'volumes' and p_item is not null) then
  raise exception using errcode='22023',message='Projeção de finalização inválida';
 end if;
  consulta := case p_leitura

   when 'recebimento' then $query$select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (select data_inicio,status,timer_rodando,timer_segundos_totais,timer_ultima_acao,ultima_atividade_conferencia from public.recebimentos where id=$1) t$query$

   when 'links' then $query$select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (select l.nfe_id,(select jsonb_build_object('is_os',n.is_os,'numero_nf',n.numero_nf,'volumes_total',n.volumes_total,'nfe_assistencias',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'os_oc_numero',a.os_oc_numero)) from public.nfe_assistencias a where a.nfe_id=n.id),'[]'::jsonb)) from public.nfe n where n.id=l.nfe_id) nfe from public.recebimento_nfes l where l.recebimento_id=$1) t$query$

   when 'itens' then $query$select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (select id,nfe_item_id,volumes_previstos_total,volumes_recebidos_total,divergencia_tipo from public.recebimento_itens where recebimento_id=$1) t$query$

   when 'mapeamento_os' then $query$select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (select id,nfe_id from public.nfe_itens where id in(select nfe_item_id from public.recebimento_itens where recebimento_id=$1) and exists(select 1 from public.recebimento_nfes l join public.nfe n on n.id=l.nfe_id where l.recebimento_id=$1 and n.is_os)) t$query$

   when 'volumes' then $query$select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (select v.id,v.recebimento_item_id,v.volume_numero,v.qtd_prevista,v.qtd_recebida from public.recebimento_item_volumes v join public.recebimento_itens i on i.id=v.recebimento_item_id where i.recebimento_id=$1 and i.id=$2) t$query$

   when 'os' then $query$select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (select os_numero,volumes_previstos,volumes_recebidos,divergencia_tipo,divergencia_obs from public.recebimento_os where recebimento_id=$1) t$query$

   when 'classificacao_itens' then $query$select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (select id,nfe_id,codigo_produto,descricao,quantidade from public.nfe_itens where nfe_id in(select l.nfe_id from public.recebimento_nfes l left join public.nfe n on n.id=l.nfe_id where l.recebimento_id=$1 and not coalesce(n.is_os,false))) t$query$

   when 'classificacao_sku' then $query$select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (select ref_meia,ref_inteira from public.matic_sku where (ref_meia is not null or ref_inteira is not null) and exists(select 1 from public.recebimento_nfes l left join public.nfe n on n.id=l.nfe_id where l.recebimento_id=$1 and not coalesce(n.is_os,false))) t$query$

   when 'pausas' then $query$select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (select * from public.recebimento_pausas where recebimento_id=$1 order by inicio_pausa) t$query$

   when 'aprendizado' then $query$select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (select i.nfe_item_id,i.volumes_por_item,i.corredor_final,i.nivel_final,i.prateleira_final,jsonb_build_object('codigo_produto',ni.codigo_produto) nfe_itens from public.recebimento_itens i join public.nfe_itens ni on ni.id=i.nfe_item_id where i.recebimento_id=$1) t$query$

   when 'divergencias' then $query$select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (select divergencia_tipo,divergencia_obs,nfe_item_id from public.recebimento_itens where recebimento_id=$1 and divergencia_tipo is not null) t$query$

   when 'codigos_divergencias' then $query$select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (select id,codigo_produto from public.nfe_itens where id in(select nfe_item_id from public.recebimento_itens where recebimento_id=$1 and divergencia_tipo is not null)) t$query$

   when 'nfes' then $query$select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (select (select jsonb_build_object('numero_nf',n.numero_nf,'peso_total',n.peso_total,'volumes_total',n.volumes_total) from public.nfe n where n.id=l.nfe_id) nfe from public.recebimento_nfes l where l.recebimento_id=$1) t$query$

   when 'totais' then $query$select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (select volumes_recebidos_total from public.recebimento_itens where recebimento_id=$1) t$query$

  end;

 execute consulta into resultado using p_recebimento,p_item;
 return resultado;
end $reader$;
revoke all on function public.ler_dados_finalizacao_recebimento(uuid,text,uuid) from public,anon,service_role;
grant execute on function public.ler_dados_finalizacao_recebimento(uuid,text,uuid) to authenticated;

create function public.finalizar_recebimento_local_validado(

 p_recebimento uuid,p_data_fim timestamptz,p_duracao_segundos integer,p_correcao_manual boolean,

 p_manual_inicio timestamptz,p_manual_fim timestamptz,p_problema text,p_snapshot jsonb

) returns jsonb language plpgsql security invoker set search_path='' as $function$

declare

 estado text; chave text; atual jsonb; esperado jsonb; linha jsonb; normalizada jsonb; campo text;

 os_item_ids uuid[]; item_row record; sku_row record; sku_codigo text; codigo text; total integer; resultado jsonb;

 -- Lista ECMAScript String.trim(), não whitespace do locale PostgreSQL.

 espacos constant text := chr(9)||chr(10)||chr(11)||chr(12)||chr(13)||chr(32)||chr(160)||chr(5760)||chr(8192)||chr(8193)||chr(8194)||chr(8195)||chr(8196)||chr(8197)||chr(8198)||chr(8199)||chr(8200)||chr(8201)||chr(8202)||chr(8232)||chr(8233)||chr(8239)||chr(8287)||chr(12288)||chr(65279);

begin

 if not coalesce(public.is_matic_user(),false) then raise exception using errcode='42501',message='Acesso negado à finalização local'; end if;

 if jsonb_typeof(p_snapshot) is distinct from 'object' then raise exception using errcode='22023',message='Snapshot inválido'; end if;

 if (select array_agg(k order by k) from jsonb_object_keys(p_snapshot) k) is distinct from ARRAY['aprendizado','classificacao_itens','classificacao_sku','codigos_divergencias','divergencias','itens','links','mapeamento_os','nfes','os','pausas','recebimento','totais','volumes']::text[] then raise exception using errcode='22023',message='Contrato de snapshot inválido'; end if;

 select r.status into estado from public.recebimentos r where r.id=p_recebimento for update;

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

 -- PRIMEIRO DML: todos os dados já foram bloqueados e comparados.

 for item_row in select i.* from public.recebimento_itens i where i.recebimento_id=p_recebimento and not (i.id=any(os_item_ids)) order by i.id loop

  select coalesce(sum(v.qtd_recebida),0)::integer into total from public.recebimento_item_volumes v where v.recebimento_item_id=item_row.id;

  if total is distinct from item_row.volumes_recebidos_total then

   update public.recebimento_itens set volumes_recebidos_total=total where id=item_row.id;

   if not found then raise exception using errcode='42501',message='Cache não persistido'; end if;

  end if;

 end loop;

 -- Ordem de itens observada pelo consumidor; sem ORDER/desempate de SKU novo.

 -- Relê a mesma projeção após CADA upsert, em vez de congelar todos os alvos.

 for linha in select value from jsonb_array_elements(p_snapshot->'aprendizado') loop

  codigo := linha->'nfe_itens'->>'codigo_produto';

  if codigo is null or codigo='' then continue; end if;

  codigo := coalesce(nullif(regexp_replace(btrim(codigo,espacos),'^0+',''),''),'0');

  sku_codigo := null;

  for sku_row in select s.codigo_produto,s.ref_meia from public.matic_sku s where s.ref_meia is not null loop

   if coalesce(nullif(regexp_replace(btrim(sku_row.ref_meia,espacos),'^0+',''),''),'0')=codigo then sku_codigo:=sku_row.codigo_produto;exit;end if;

  end loop;

  insert into public.matic_sku as s(codigo_produto,ref_meia,ativo,updated_at,volumes_por_item,corredor_sugerido,nivel_sugerido,prateleira_sugerida)

   values(coalesce(sku_codigo,codigo),codigo,true,clock_timestamp(),coalesce(nullif((linha->>'volumes_por_item')::integer,0),1),nullif(linha->>'corredor_final',''),nullif(linha->>'nivel_final',''),nullif(linha->>'prateleira_final',''))

   on conflict(codigo_produto) do update set ref_meia=excluded.ref_meia,ativo=true,updated_at=excluded.updated_at,

    volumes_por_item=case when coalesce((linha->>'volumes_por_item')::integer,0)<>0 then excluded.volumes_por_item else s.volumes_por_item end,

    corredor_sugerido=coalesce(excluded.corredor_sugerido,s.corredor_sugerido),nivel_sugerido=coalesce(excluded.nivel_sugerido,s.nivel_sugerido),prateleira_sugerida=coalesce(excluded.prateleira_sugerida,s.prateleira_sugerida);

  if not found then raise exception using errcode='42501',message='Aprendizado não persistido'; end if;

 end loop;

 resultado := public.fechar_recebimento_com_pendencia(p_recebimento,p_data_fim,p_duracao_segundos,p_correcao_manual,p_manual_inicio,p_manual_fim,p_problema);

 if resultado is distinct from '{"status":"fechado"}'::jsonb then raise exception using errcode='42501',message='Fechamento não persistido'; end if;

 return resultado;

end $function$;

revoke all on function public.finalizar_recebimento_local_validado(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text,jsonb) from public,anon,service_role;

grant execute on function public.finalizar_recebimento_local_validado(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text,jsonb) to authenticated;
