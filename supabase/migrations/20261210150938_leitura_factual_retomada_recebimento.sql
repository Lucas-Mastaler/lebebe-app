-- Leitura factual apenas. Não ativa configuração, não altera core aplicado,
-- tabelas/ACLs anteriores, Auth ou domínio. Sem mint/renovação/atividade.
-- Snapshot de leitura não reserva direito: o mutador revalida no seu commit.
do $preflight$ begin
 if current_user<>'postgres' or to_regprocedure('public.consultar_retomada_recebimento(uuid)') is not null
  or to_regprocedure('recebimento_continuidade_privado.ler_retomada_recebimento(uuid)') is not null then
  raise exception 'Owner/ausência da leitura de retomada não confirmado';end if;
 if exists(select 1 from(values('configuracao'),('operacoes'),('comandos'),('auditoria')) t(nome)
  where not exists(select 1 from pg_catalog.pg_class c where c.oid=to_regclass('recebimento_continuidade_privado.'||t.nome) and c.relrowsecurity and c.relowner=(select oid from pg_catalog.pg_roles where rolname='postgres'))) then
  raise exception 'Núcleo de continuidade ausente ou divergente';end if;
 if not exists(select 1 from pg_catalog.pg_proc p where p.oid=to_regprocedure('recebimento_continuidade_privado.ator_atual()')
  and p.prosecdef and md5(replace(p.prosrc,chr(13),''))='6744a6d7f51f69f749f8f9e79062b520'
  and pg_catalog.pg_get_userbyid(p.proowner)='postgres' and coalesce('search_path=""'=any(p.proconfig),false))
  or not has_schema_privilege('authenticated','recebimento_continuidade_privado','USAGE') then
  raise exception 'Own bridge canônico não confirmado';end if;
end $preflight$;

create function recebimento_continuidade_privado.ler_retomada_recebimento(p_recebimento uuid) returns jsonb
language plpgsql volatile security definer set search_path='' set timezone='UTC' as $$
declare a jsonb;instante timestamptz;permitido boolean:=false;
begin
 if p_recebimento is null then raise sqlstate 'PT400' using message='recebimento_invalido';end if;
 if not coalesce(public.is_matic_user(),false) then raise sqlstate 'PT403' using message='Acesso negado';end if;
 a:=recebimento_continuidade_privado.ator_atual();
 instante:=recebimento_continuidade_privado.agora();
 -- O bridge já travou o par próprio. A passagem do tempo ainda pode vencer
 -- exp/not_after antes da decisão; revalidar no mesmo instante, sem novo lock.
 if (auth.jwt()->>'exp')::numeric<=extract(epoch from instante) or not exists(
  select 1 from auth.sessions s where s.id=(a->>'sessao')::uuid and s.user_id=(a->>'auth')::uuid and (s.not_after is null or s.not_after>instante)
 ) then raise sqlstate 'PT403' using message='sessao_nao_confirmada';end if;
 if not (a->>'habilitado')::boolean then return jsonb_build_object('recebimento_id',p_recebimento,'permitido',false);end if;
 -- Somente SELECT sobre domínio/contexto/origem. Não adicionar locks aqui.
 -- ator_atual mantém seu próprio contrato de locks/identidade/gates existentes.
 select exists(
  select 1 from recebimento_continuidade_privado.operacoes o
  join public.recebimentos r on r.id=o.recebimento_id and r.status='aberto'
  join recebimento_continuidade_privado.comandos c on c.id=o.inicio_comando_id
   and c.contexto_id=o.id and c.recebimento_id=o.recebimento_id and c.aceito_em=o.iniciado_em
  join recebimento_continuidade_privado.auditoria aud on aud.contexto_id=o.id
   and aud.comando_id=c.id and aud.acao='delta_aceito' and aud.criado_em=c.aceito_em
  where o.recebimento_id=p_recebimento and o.ator_id=(a->>'ator')::uuid and o.auth_user_id=(a->>'auth')::uuid
   and o.sessao_id=(a->>'sessao')::uuid and o.perfil_id=(a->>'perfil')::uuid
   and o.etapa='conferencia_delta_normal' and o.epoch=(a->>'epoch')::bigint
   and o.encerrado_em is null and o.revogado_em is null and o.iniciado_em<=instante
   and o.timezone='America/Sao_Paulo' and o.data_brt=(o.iniciado_em at time zone 'America/Sao_Paulo')::date
   and (o.iniciado_em at time zone 'America/Sao_Paulo')::time>=o.hora_inicio
   and (o.iniciado_em at time zone 'America/Sao_Paulo')::time<o.hora_fim
   and ((o.origem_tipo='perfil' and exists(select 1 from public.app_janelas_acesso_perfil w
    where w.id=o.origem_id and w.perfil_id=o.perfil_id and w.ativo and w.timezone='America/Sao_Paulo'
     and w.tipo=case extract(isodow from o.iniciado_em at time zone 'America/Sao_Paulo')::integer when 6 then 'sabado' when 7 then 'domingo' else 'seg_sex' end))
    or(o.origem_tipo='ampliacao' and exists(select 1 from public.app_janelas_acesso_usuario w
     where w.id=o.origem_id and w.usuario_id=o.ator_id and w.ativo and w.revogado_em is null and w.timezone='America/Sao_Paulo')))
 ) into permitido;
 return jsonb_build_object('recebimento_id',p_recebimento,'permitido',permitido);
end$$;

create function public.consultar_retomada_recebimento(p_recebimento uuid) returns jsonb
language sql volatile security invoker set search_path='' as $$
 select recebimento_continuidade_privado.ler_retomada_recebimento(p_recebimento)
$$;
revoke all on function public.consultar_retomada_recebimento(uuid),recebimento_continuidade_privado.ler_retomada_recebimento(uuid) from public,anon,authenticated,service_role;
grant execute on function public.consultar_retomada_recebimento(uuid),recebimento_continuidade_privado.ler_retomada_recebimento(uuid) to authenticated;

do $poscheck$ begin
 if exists(select 1 from pg_catalog.pg_proc p where p.oid in('public.consultar_retomada_recebimento(uuid)'::regprocedure,'recebimento_continuidade_privado.ler_retomada_recebimento(uuid)'::regprocedure)
  and(has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('service_role',p.oid,'EXECUTE') or not has_function_privilege('authenticated',p.oid,'EXECUTE'))) then
  raise exception 'ACL efetiva da retomada divergente';end if;
end $poscheck$;
