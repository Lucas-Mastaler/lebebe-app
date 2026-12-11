-- D-021: atualização absoluta de OS com precondição opcional para clientes novos.
-- Não altera tabela, quantidade prevista, whitelist ou políticas existentes.
create function public.salvar_recebimento_os(
  p_recebimento_id uuid,
  p_os_numero text,
  p_alteracao jsonb
) returns jsonb language plpgsql security invoker set search_path='' as $f$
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

  insert into public.recebimento_os(recebimento_id,os_numero,volumes_previstos,volumes_recebidos,updated_at,divergencia_tipo,divergencia_obs)
    values(p_recebimento_id,p_os_numero,v_previstos,v_recebidos,clock_timestamp(),
      nullif(p_alteracao->>'divergencia_tipo',''),nullif(p_alteracao->>'divergencia_obs',''))
    on conflict(recebimento_id,os_numero) do update set
      volumes_previstos=excluded.volumes_previstos,
      volumes_recebidos=excluded.volumes_recebidos,
      updated_at=excluded.updated_at,
      divergencia_tipo=case when p_alteracao ? 'divergencia_tipo' then excluded.divergencia_tipo else recebimento_os.divergencia_tipo end,
      divergencia_obs=case when p_alteracao ? 'divergencia_obs' then excluded.divergencia_obs else recebimento_os.divergencia_obs end
    returning * into v_os;
  return to_jsonb(v_os);
end $f$;
revoke all on function public.salvar_recebimento_os(uuid,text,jsonb) from public,anon,service_role;
grant execute on function public.salvar_recebimento_os(uuid,text,jsonb) to authenticated;
