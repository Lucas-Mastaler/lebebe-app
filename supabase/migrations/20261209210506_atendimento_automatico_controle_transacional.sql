-- Controle administrativo: bloqueio, estado e evento na mesma transação.
-- Não chama DigiSac/Sheets/Calendar e não muda os estados/24h do fluxo legado.
create table public.atendimento_automatico_controle_operacoes (
  operacao_id uuid primary key,
  sessao_id uuid not null references public.atendimento_automatico_sessoes(id) on delete cascade,
  executor_id uuid not null references public.usuarios_permitidos(id) on delete restrict,
  acao text not null check (acao in ('bloquear-24h','bloquear-cliente','desbloquear-cliente','parar')),
  resultado jsonb not null,
  criado_em timestamptz not null default now()
);
create index atendimento_automatico_controle_sessao_idx on public.atendimento_automatico_controle_operacoes(sessao_id);
create index atendimento_automatico_controle_executor_idx on public.atendimento_automatico_controle_operacoes(executor_id);
alter table public.atendimento_automatico_controle_operacoes enable row level security;
revoke all on public.atendimento_automatico_controle_operacoes from public,anon,authenticated;
grant select,insert on public.atendimento_automatico_controle_operacoes to service_role;

create function public.controlar_atendimento_automatico(
  p_sessao uuid, p_executor uuid, p_acao text, p_operacao uuid
) returns jsonb language plpgsql security invoker set search_path='' as $f$
declare
  v_sessao public.atendimento_automatico_sessoes%rowtype;
  v_operacao public.atendimento_automatico_controle_operacoes%rowtype;
  v_email text;
  v_agora timestamptz := now();
  v_ate timestamptz;
  v_tipo text;
  v_descricao text;
  v_resultado jsonb;
begin
  if p_sessao is null or p_executor is null or p_operacao is null or p_acao is null
    or p_acao not in ('bloquear-24h','bloquear-cliente','desbloquear-cliente','parar') then
    raise exception using errcode='22023',message='controle_parametros_invalidos';
  end if;
  select u.email into v_email from public.usuarios_permitidos u where u.id=p_executor and u.ativo;
  if not found then raise exception using errcode='42501',message='controle_executor_invalido'; end if;
  -- Requisição repetida usa a mesma operação. A trava serializa também antes
  -- da primeira inserção; o recibo nunca é retornado para outra ação/ator/alvo.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_operacao::text,0));
  select * into v_operacao from public.atendimento_automatico_controle_operacoes where operacao_id=p_operacao;
  if found then
    if v_operacao.sessao_id<>p_sessao or v_operacao.executor_id<>p_executor or v_operacao.acao<>p_acao then
      raise exception using errcode='22023',message='controle_operacao_incompativel';
    end if;
    return v_operacao.resultado || jsonb_build_object('reutilizado',true);
  end if;
  select * into v_sessao from public.atendimento_automatico_sessoes where id=p_sessao for update;
  if not found then raise exception using errcode='P0002',message='controle_sessao_nao_encontrada'; end if;

  if p_acao='bloquear-24h' then
    v_ate := v_agora + interval '24 hours';
    v_tipo := 'bloqueio'; v_descricao := 'Bloqueio temporario de 24h aplicado por administrador';
    insert into public.atendimento_automatico_bloqueios(digisac_contact_id,telefone,tipo,motivo,bloqueado_por,bloqueado_ate,ativo)
      values(v_sessao.digisac_contact_id,v_sessao.telefone,'temporario_24h',v_descricao,v_email,v_ate,true);
    update public.atendimento_automatico_sessoes set status='bloqueado_24h',estado='bloqueado_24h',pausa_ate=v_ate,updated_at=v_agora where id=p_sessao;
  elsif p_acao='bloquear-cliente' then
    v_tipo := 'bloqueio'; v_descricao := 'Bloqueio permanente aplicado por administrador';
    insert into public.atendimento_automatico_bloqueios(digisac_contact_id,telefone,tipo,motivo,bloqueado_por,ativo)
      values(v_sessao.digisac_contact_id,v_sessao.telefone,'permanente',v_descricao,v_email,true);
    update public.atendimento_automatico_sessoes set status='bloqueado_permanente',estado='bloqueado_permanente',bloqueio_permanente=true,updated_at=v_agora where id=p_sessao;
  elsif p_acao='desbloquear-cliente' then
    v_tipo := 'desbloqueio'; v_descricao := 'Cliente desbloqueado por administrador';
    if v_sessao.digisac_contact_id is not null then
      update public.atendimento_automatico_bloqueios set ativo=false,updated_at=v_agora
        where digisac_contact_id=v_sessao.digisac_contact_id and ativo;
    end if;
    update public.atendimento_automatico_sessoes set status='ativa',estado='inicio',bloqueio_permanente=false,pausa_ate=null,updated_at=v_agora where id=p_sessao;
  else
    if v_sessao.status='finalizado' then raise exception using errcode='22023',message='controle_sessao_ja_finalizada'; end if;
    v_tipo := 'finalizacao'; v_descricao := 'Atendimento parado manualmente por administrador';
    update public.atendimento_automatico_sessoes set status='finalizado',estado='finalizado',updated_at=v_agora where id=p_sessao;
  end if;
  insert into public.atendimento_automatico_eventos(sessao_id,tipo,descricao,metadata)
    values(p_sessao,v_tipo,v_descricao,jsonb_strip_nulls(jsonb_build_object('email',v_email,'bloqueado_ate',v_ate,'operacao_id',p_operacao)));
  v_resultado := jsonb_build_object('ok',true,'reutilizado',false);
  insert into public.atendimento_automatico_controle_operacoes(operacao_id,sessao_id,executor_id,acao,resultado)
    values(p_operacao,p_sessao,p_executor,p_acao,v_resultado);
  return v_resultado;
end $f$;
revoke all on function public.controlar_atendimento_automatico(uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.controlar_atendimento_automatico(uuid,uuid,text,uuid) to service_role;
