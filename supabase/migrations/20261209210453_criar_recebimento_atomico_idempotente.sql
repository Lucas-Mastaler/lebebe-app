-- D-021: persistência única do agrupamento calculado pelo servidor legado.
-- Quantidades/referências não são recalculadas pela RPC.
create schema recebimento_privado;
revoke all on schema recebimento_privado from public,anon,service_role;
grant usage on schema recebimento_privado to authenticated;
create table recebimento_privado.criacoes (
  chave uuid primary key,
  ator_id uuid not null references auth.users(id),
  fingerprint text not null,
  recebimento_id uuid references public.recebimentos(id),
  created_at timestamptz not null default now()
);
create index recebimento_criacoes_ator_idx on recebimento_privado.criacoes(ator_id);
create index recebimento_criacoes_recebimento_idx on recebimento_privado.criacoes(recebimento_id);
alter table recebimento_privado.criacoes enable row level security;
revoke all on recebimento_privado.criacoes from public,anon,service_role,authenticated;
grant select,insert,update on recebimento_privado.criacoes to authenticated;
create policy criacoes_ler on recebimento_privado.criacoes for select to authenticated
  using (ator_id=(select auth.uid()) and public.is_matic_user());
create policy criacoes_inserir on recebimento_privado.criacoes for insert to authenticated
  with check (ator_id=(select auth.uid()) and public.is_matic_user() and recebimento_id is null);
create policy criacoes_concluir on recebimento_privado.criacoes for update to authenticated
  using (ator_id=(select auth.uid()) and public.is_matic_user())
  with check (ator_id=(select auth.uid()) and public.is_matic_user() and
    (recebimento_id is null or exists(select 1 from public.recebimentos r where r.id=recebimento_id and r.criado_por=(select auth.uid()))));

create function public.criar_recebimento_atomico(
  p_dados jsonb,
  p_nfe_ids uuid[],
  p_itens jsonb,
  p_operacao uuid default null
) returns jsonb language plpgsql security invoker set search_path='' as $f$
declare
  v_chave uuid := coalesce(p_operacao,gen_random_uuid());
  v_hash text;
  v_reserva recebimento_privado.criacoes%rowtype;
  v_recebimento uuid;
  v_item uuid;
  v_dados_item jsonb;
  v_nf uuid;
  v_por_item integer;
  v_quantidade integer;
  v_previstos integer;
begin
  if auth.uid() is null or not coalesce(public.is_matic_user(),false) then
    raise exception using errcode='PT403',message='Acesso negado';
  end if;
  if jsonb_typeof(p_dados) is distinct from 'object' or jsonb_typeof(p_itens) is distinct from 'array'
    or coalesce(cardinality(p_nfe_ids),0)=0 then
    raise exception using errcode='PT400',message='Dados de criação inválidos';
  end if;
  if (select count(*)<>count(distinct i->>'nfe_item_id') from jsonb_array_elements(p_itens) i) then
    raise exception using errcode='PT400',message='Itens agrupados repetidos ou sem referência';
  end if;
  v_hash := encode(sha256(convert_to(jsonb_build_object('dados',p_dados,'nfes',
    (select jsonb_agg(n order by n) from unnest(p_nfe_ids) n),'itens',
    (select coalesce(jsonb_agg(i order by i->>'nfe_item_id'),'[]'::jsonb) from jsonb_array_elements(p_itens) i))::text,'UTF8')),'hex');
  insert into recebimento_privado.criacoes(chave,ator_id,fingerprint)
    values(v_chave,auth.uid(),v_hash) on conflict(chave) do nothing;
  select * into v_reserva from recebimento_privado.criacoes where chave=v_chave for update;
  if not found or v_reserva.ator_id<>auth.uid() or v_reserva.fingerprint<>v_hash then
    raise exception using errcode='PT409',message='Chave de criação já utilizada com outros dados';
  end if;
  if v_reserva.recebimento_id is not null then
    return jsonb_build_object('id',v_reserva.recebimento_id,'repetida',true);
  end if;

  insert into public.recebimentos(periodo_inicio,periodo_fim,motorista,quantos_chapas,obs,status,criado_por)
    values((p_dados->>'periodo_inicio')::date,(p_dados->>'periodo_fim')::date,
      nullif(p_dados->>'motorista',''),(p_dados->>'quantos_chapas')::integer,nullif(p_dados->>'obs',''),'aberto',auth.uid())
    returning id into v_recebimento;
  foreach v_nf in array p_nfe_ids loop
    insert into public.recebimento_nfes(recebimento_id,nfe_id) values(v_recebimento,v_nf);
  end loop;
  for v_dados_item in select * from jsonb_array_elements(p_itens) loop
    if jsonb_typeof(v_dados_item->'volumes_por_item') is distinct from 'number'
      or jsonb_typeof(v_dados_item->'quantidade_total') is distinct from 'number'
      or jsonb_typeof(v_dados_item->'volumes_previstos_total') is distinct from 'number'
      or v_dados_item->>'volumes_por_item' !~ '^[0-9]+$'
      or v_dados_item->>'quantidade_total' !~ '^[0-9]+$'
      or v_dados_item->>'volumes_previstos_total' !~ '^[0-9]+$' then
      raise exception using errcode='PT400',message='Configuração de volumes inválida';
    end if;
    v_por_item := (v_dados_item->>'volumes_por_item')::integer;
    v_quantidade := (v_dados_item->>'quantidade_total')::integer;
    v_previstos := (v_dados_item->>'volumes_previstos_total')::integer;
    -- Mesma relação usada no agrupamento existente. Quantidade zero continua
    -- admitida; tipo de volume zero/negativo não pode gerar item sem volumes.
    if v_por_item<1 or v_previstos<>v_quantidade::bigint*v_por_item then
      raise exception using errcode='PT400',message='Configuração de volumes inconsistente';
    end if;
    -- Impede que a chamada direta associe um item de fora das NFes reservadas.
    if not exists(select 1 from public.nfe_itens ni where ni.id=(v_dados_item->>'nfe_item_id')::uuid and ni.nfe_id=any(p_nfe_ids)) then
      raise exception using errcode='PT400',message='Item fora das notas selecionadas';
    end if;
    insert into public.recebimento_itens(recebimento_id,nfe_item_id,volumes_previstos_total,volumes_recebidos_total,volumes_por_item,corredor_final,nivel_final,refs_display)
      values(v_recebimento,(v_dados_item->>'nfe_item_id')::uuid,v_previstos,0,
        v_por_item,v_dados_item->>'corredor_final',v_dados_item->>'nivel_final',v_dados_item->>'refs_display')
      returning id into v_item;
    insert into public.recebimento_item_volumes(recebimento_item_id,volume_numero,qtd_prevista,qtd_recebida)
      select v_item,numero,v_quantidade,0 from generate_series(1,v_por_item) numero;
  end loop;
  update recebimento_privado.criacoes set recebimento_id=v_recebimento where chave=v_chave;
  return jsonb_build_object('id',v_recebimento,'repetida',false);
end $f$;
revoke all on function public.criar_recebimento_atomico(jsonb,uuid[],jsonb,uuid) from public,anon,service_role;
grant execute on function public.criar_recebimento_atomico(jsonb,uuid[],jsonb,uuid) to authenticated;
