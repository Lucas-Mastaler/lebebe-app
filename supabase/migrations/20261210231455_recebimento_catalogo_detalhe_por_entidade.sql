-- R03: catálogo fechado usado pelo detalhe; nunca libera SELECT bruto global.
-- Campos e normalização preservam o algoritmo legado de associação por refs.
set local lock_timeout='5s';
set local statement_timeout='60s';
do $preflight$
begin
 if current_user<>'postgres' or not exists(select 1 from recebimento_continuidade_privado.configuracao where id and not habilitado)
  or to_regprocedure('recebimento_leitura_privado.ator_atual()') is null
  or to_regprocedure('public.consultar_catalogo_detalhe_recebimento(uuid)') is not null
  or not exists(select 1 from pg_roles where rolname='recebimento_projecao_leitura' and not rolcanlogin and not rolbypassrls and not rolsuper) then
  raise exception 'Catálogo detalhe: pré-requisitos OFF/GET/role divergentes';
 end if;
end $preflight$;

create function recebimento_leitura_privado.normalizar_codigo_detalhe(p_codigo text) returns text
language sql immutable security invoker set search_path='' as $$
 -- Conjunto de whitespace do String.trim do JavaScript (inclui NBSP e BOM).
 select coalesce(nullif(regexp_replace(btrim(coalesce(p_codigo,''),U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'),'^0+',''),''),'0')
$$;

create function recebimento_leitura_privado.catalogo_detalhe_na_entidade(p_recebimento uuid) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare permitidos uuid[]; resultado jsonb;
begin
 if not recebimento_leitura_privado.piloto_ligado() then raise sqlstate 'PT503' using message='piloto_desligado';end if;
 if p_recebimento is null then raise sqlstate 'PT400' using message='recebimento_invalido';end if;
 permitidos:=recebimento_leitura_privado.recebimentos_permitidos();
 if (permitidos is not null and not(p_recebimento=any(permitidos)))
  or not exists(select 1 from public.recebimentos r where r.id=p_recebimento) then
  raise sqlstate 'PT403' using message='leitura_fora_da_entidade';
 end if;
 -- Executa como NOLOGIN/NOBYPASSRLS: AND de todas as policies originais.
 -- Referências só das notas vinculadas ou dos itens desta entidade visível.
 select coalesce(jsonb_agg(jsonb_build_object(
  'codigo_produto',s.codigo_produto,'ref_meia',s.ref_meia,'ref_inteira',s.ref_inteira,
  'descricao',s.descricao,'corredor_sugerido',s.corredor_sugerido,'nivel_sugerido',s.nivel_sugerido,
  'prateleira_sugerida',s.prateleira_sugerida,'volumes_por_item',s.volumes_por_item)),'[]'::jsonb)
 into resultado from public.matic_sku s
 where exists(select 1 from public.nfe_itens ni
  where (exists(select 1 from public.recebimento_nfes l where l.recebimento_id=p_recebimento and l.nfe_id=ni.nfe_id)
    or exists(select 1 from public.recebimento_itens i where i.recebimento_id=p_recebimento and i.nfe_item_id=ni.id))
   and ((s.ref_meia is not null and s.ref_meia<>'' and recebimento_leitura_privado.normalizar_codigo_detalhe(s.ref_meia)=recebimento_leitura_privado.normalizar_codigo_detalhe(ni.codigo_produto))
     or(s.ref_inteira is not null and s.ref_inteira<>'' and recebimento_leitura_privado.normalizar_codigo_detalhe(s.ref_inteira)=recebimento_leitura_privado.normalizar_codigo_detalhe(ni.codigo_produto))));
 return resultado;
end $$;

grant create on schema recebimento_leitura_privado to recebimento_projecao_leitura;
alter function recebimento_leitura_privado.catalogo_detalhe_na_entidade(uuid) owner to recebimento_projecao_leitura;
revoke create on schema recebimento_leitura_privado from recebimento_projecao_leitura;
revoke all on function recebimento_leitura_privado.normalizar_codigo_detalhe(text),recebimento_leitura_privado.catalogo_detalhe_na_entidade(uuid) from public,anon,authenticated,service_role;
grant execute on function recebimento_leitura_privado.normalizar_codigo_detalhe(text) to recebimento_projecao_leitura;
grant execute on function recebimento_leitura_privado.catalogo_detalhe_na_entidade(uuid) to authenticated;

create function public.consultar_catalogo_detalhe_recebimento(p_recebimento uuid) returns jsonb
language sql volatile security invoker set search_path='' as $$
 select recebimento_leitura_privado.catalogo_detalhe_na_entidade(p_recebimento)
$$;
revoke all on function public.consultar_catalogo_detalhe_recebimento(uuid) from public,anon,authenticated,service_role;
grant execute on function public.consultar_catalogo_detalhe_recebimento(uuid) to authenticated;
