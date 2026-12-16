-- Destino EXCLUSIVO: Le Bébé DEV / lwsahhiivxewvwlctppx, via MCP do agente principal.
-- Preparado após a aplicação DEV 20261209220536. NÃO executar em produção.
-- Executar o arquivo inteiro em UMA conexão. Não remover BEGIN/ROLLBACK.
-- Se o cliente interromper em erro, garantir ROLLBACK antes de reutilizar a conexão.
-- Sem Auth, envio de convite, conta real, DDL, trigger de falha ou escrita em módulo.
-- Ator/perfil abaixo são fixtures novas, com colisão verificada ANTES das inserções.
-- PGlite valida asserts/rollback; não simula disputa de locks entre conexões reais.
begin;
set local statement_timeout='15s';
set local lock_timeout='3s';
set local role service_role;

do $ensaio$
declare
  v_ator constant uuid := '3894f6ab-9a7e-470b-bcbc-91c0e7ea3687';
  v_perfil constant uuid := '09f2d37f-aef8-4c6c-9480-e904cbae3626';
  v_email constant text := 'con001-dev-3894f6ab@example.invalid';
  v_chave constant text := 'con001_dev_09f2d37f';
  v_modulo uuid;
  v_modulo_antes jsonb;
  v_p0 jsonb;
  v_p1 jsonb;
  v_p2 jsonb;
  v_j0 jsonb;
  v_j1 jsonb;
  v_j2 jsonb;
  v_conflito boolean;
  v_total integer;
begin
  if current_user<>'service_role' then raise exception 'CON001: executar como service_role'; end if;
  if has_function_privilege('anon','public.operar_perfil_legado(uuid,uuid,text,jsonb,text)','EXECUTE')
    or has_function_privilege('authenticated','public.operar_perfil_legado(uuid,uuid,text,jsonb,text)','EXECUTE') then
    raise exception 'CON001: RPC indevidamente executável por cliente direto';
  end if;
  if exists(select 1 from public.usuarios_permitidos where id=v_ator or lower(email)=lower(v_email))
    or exists(select 1 from public.app_perfis_acesso where id=v_perfil or chave=v_chave)
    or exists(select 1 from public.app_auditoria_permissoes where ator_usuario_id=v_ator or alvo_usuario_id=v_ator or entidade_id=v_perfil) then
    raise exception 'CON001: colisão de fixture; abortado antes de qualquer escrita';
  end if;
  -- Somente LEITURA do catálogo existente; a concessão será do perfil sintético.
  select id,to_jsonb(m) into v_modulo,v_modulo_antes from public.app_modulos m
    where ativo and not publico and not somente_superadmin order by chave,id limit 1;
  if not found then raise exception 'CON001: nenhum módulo controlável disponível'; end if;

  insert into public.usuarios_permitidos(id,email,role,ativo) values(v_ator,v_email,'superadmin',true);
  insert into public.app_perfis_acesso(id,chave,nome,ativo) values(v_perfil,v_chave,'Fixture CON001 DEV transacional',true);

  -- GET: estado e revisão na mesma RPC, sem gerar auditoria.
  v_p0 := public.operar_perfil_legado(v_ator,v_perfil,'permissoes',null,null);
  v_j0 := public.operar_perfil_legado(v_ator,v_perfil,'janelas',null,null);
  if coalesce(v_p0->>'revisao','') !~ '^[a-f0-9]{64}$' or coalesce(v_j0->>'revisao','') !~ '^[a-f0-9]{64}$'
    or v_p0->>'revisao'=v_j0->>'revisao' or (v_p0->'permissoes') is distinct from '[]'::jsonb or (v_j0->'janelas') is distinct from '[]'::jsonb then
    raise exception 'CON001: snapshots iniciais/revisões inválidos';
  end if;
  if exists(select 1 from public.app_auditoria_permissoes where entidade_id=v_perfil) then raise exception 'CON001: GET gerou auditoria'; end if;

  -- PUT moderno de permissões e rejeição da revisão anterior (40001 → HTTP 409).
  v_p1 := public.operar_perfil_legado(v_ator,v_perfil,'permissoes',jsonb_build_array(jsonb_build_object('moduloId',v_modulo,'permitido',true)),v_p0->>'revisao');
  if coalesce(v_p1->>'revisao','') !~ '^[a-f0-9]{64}$' or v_p1->>'revisao'=v_p0->>'revisao'
    or not exists(select 1 from public.app_permissoes_perfil where perfil_id=v_perfil and modulo_id=v_modulo and permitido) then
    raise exception 'CON001: concessão moderna não confirmada';
  end if;
  v_conflito := false;
  begin
    perform public.operar_perfil_legado(v_ator,v_perfil,'permissoes',jsonb_build_array(jsonb_build_object('moduloId',v_modulo,'permitido',false)),v_p0->>'revisao');
  exception when serialization_failure then v_conflito := true;
  end;
  select count(*) into v_total from public.app_auditoria_permissoes where entidade_id=v_perfil;
  if not v_conflito or v_total<>1 or public.operar_perfil_legado(v_ator,v_perfil,'permissoes',null,null)<>v_p1 then
    raise exception 'CON001: revisão obsoleta alterou permissões/auditoria';
  end if;

  -- A revisão de janelas independe da escrita de permissões do mesmo perfil.
  if public.operar_perfil_legado(v_ator,v_perfil,'janelas',null,null)<>v_j0 then raise exception 'CON001: revisão cruzada indevida'; end if;
  v_j1 := public.operar_perfil_legado(v_ator,v_perfil,'janelas',
    '[{"tipo":"seg_sex","ativo":true,"horaInicio":"07:00","horaFim":"20:00"}]'::jsonb,v_j0->>'revisao');
  if coalesce(v_j1->>'revisao','') !~ '^[a-f0-9]{64}$' or v_j1->>'revisao'=v_j0->>'revisao' or not exists(select 1 from public.app_janelas_acesso_perfil
    where perfil_id=v_perfil and tipo='seg_sex' and ativo and hora_inicio=time '07:00' and hora_fim=time '20:00' and timezone='America/Sao_Paulo') then
    raise exception 'CON001: janela moderna não confirmada';
  end if;
  v_conflito := false;
  begin
    perform public.operar_perfil_legado(v_ator,v_perfil,'janelas','[{"tipo":"seg_sex","ativo":false}]'::jsonb,v_j0->>'revisao');
  exception when serialization_failure then v_conflito := true;
  end;
  select count(*) into v_total from public.app_auditoria_permissoes where entidade_id=v_perfil;
  if not v_conflito or v_total<>2 or public.operar_perfil_legado(v_ator,v_perfil,'janelas',null,null)<>v_j1 then
    raise exception 'CON001: revisão obsoleta alterou janela/auditoria';
  end if;

  -- Compatibilidade antiga explícita: mesmo upsert atômico, sem CAS quando ausente.
  v_p2 := public.operar_perfil_legado(v_ator,v_perfil,'permissoes',jsonb_build_array(jsonb_build_object('moduloId',v_modulo,'permitido',false)),null);
  v_j2 := public.operar_perfil_legado(v_ator,v_perfil,'janelas','[{"tipo":"seg_sex","ativo":false}]'::jsonb,null);
  if coalesce(v_p2->>'revisao','') !~ '^[a-f0-9]{64}$' or coalesce(v_j2->>'revisao','') !~ '^[a-f0-9]{64}$'
    or v_p2->>'revisao'=v_p1->>'revisao' or v_j2->>'revisao'=v_j1->>'revisao'
    or not exists(select 1 from public.app_permissoes_perfil where perfil_id=v_perfil and modulo_id=v_modulo and not permitido)
    or not exists(select 1 from public.app_janelas_acesso_perfil where perfil_id=v_perfil and tipo='seg_sex' and not ativo and hora_inicio is null and hora_fim is null) then
    raise exception 'CON001: compatibilidade antiga não confirmada';
  end if;
  select count(*) into v_total from public.app_auditoria_permissoes where entidade_id=v_perfil and ator_usuario_id=v_ator;
  if v_total<>4 then raise exception 'CON001: quantidade/autoria da auditoria divergente'; end if;
  select count(*) into v_total from public.app_auditoria_permissoes where entidade_id=v_perfil and metadata->>'controle_concorrencia'='revisao_esperada';
  if v_total<>2 then raise exception 'CON001: auditoria moderna incompleta'; end if;
  select count(*) into v_total from public.app_auditoria_permissoes where entidade_id=v_perfil and metadata->>'controle_concorrencia'='legado_sem_revisao';
  if v_total<>2 then raise exception 'CON001: limite concorrente legado não registrado'; end if;
  if exists(select 1 from public.app_auditoria_permissoes where entidade_id=v_perfil and
    (antes is null or depois is null or coalesce(metadata->>'revisao_antes','') !~ '^[a-f0-9]{64}$' or coalesce(metadata->>'revisao_depois','') !~ '^[a-f0-9]{64}$')) then
    raise exception 'CON001: auditoria sem snapshots/revisões';
  end if;
  if (select to_jsonb(m) from public.app_modulos m where id=v_modulo) is distinct from v_modulo_antes then
    raise exception 'CON001: módulo real foi alterado';
  end if;
end $ensaio$;

-- Nada persiste: ator/perfil/concessão/janela e quatro audits pertencem à transação.
rollback;

-- Apenas leitura após rollback. Todos os contadores devem ser zero.
select jsonb_build_object(
  'destino_esperado','DEV lwsahhiivxewvwlctppx',
  'ator',(select count(*) from public.usuarios_permitidos where id='3894f6ab-9a7e-470b-bcbc-91c0e7ea3687' or lower(email)='con001-dev-3894f6ab@example.invalid'),
  'perfil',(select count(*) from public.app_perfis_acesso where id='09f2d37f-aef8-4c6c-9480-e904cbae3626' or chave='con001_dev_09f2d37f'),
  'permissoes',(select count(*) from public.app_permissoes_perfil where perfil_id='09f2d37f-aef8-4c6c-9480-e904cbae3626'),
  'janelas',(select count(*) from public.app_janelas_acesso_perfil where perfil_id='09f2d37f-aef8-4c6c-9480-e904cbae3626'),
  'auditoria',(select count(*) from public.app_auditoria_permissoes where ator_usuario_id='3894f6ab-9a7e-470b-bcbc-91c0e7ea3687' or entidade_id='09f2d37f-aef8-4c6c-9480-e904cbae3626')
) as residuos_apos_rollback;
