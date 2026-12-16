-- EXCLUSIVO DEV lwsahhiivxewvwlctppx. Preparado localmente; execução remota só pelo agente principal.
-- Fixtures sem Auth/convite. Não altera conta real, modo funcional, módulo ou schema.
-- COMMIT intencional de DUAS identidades permitidas sintéticas e UM perfil fixture.
-- Pré-condição: 00 sem colisões e pelo menos um outro superadmin ativo.
-- A descrição é recibo técnico do perfil fixture; não participa do hash de estado.
begin;
set local statement_timeout='12s';set local lock_timeout='3s';set local role service_role;
do $setup$
declare
  v_a constant uuid := 'c54c03d4-a734-4828-a2c7-2b7eef48bac3';
  v_b constant uuid := 'b2f0ec01-0219-475d-9978-1c0c5fa2c5c9';
  v_p constant uuid := '79b05c36-4e7f-4739-839e-474f29e6cc5b';
  v_modulo uuid; v_modulo_antes jsonb; v_snapshot jsonb;
begin
  if current_user<>'service_role' then raise exception 'CON001 lock: papel inválido'; end if;
  if not exists(select 1 from public.usuarios_permitidos where ativo and role='superadmin' and id not in (v_a,v_b)) then
    raise exception 'CON001 lock: sem outro superadmin ativo; NÃO criar fixtures';
  end if;
  if exists(select 1 from public.usuarios_permitidos where id in (v_a,v_b) or lower(email) in ('con001-lock-a-c54c03d4@example.invalid','con001-lock-b-b2f0ec01@example.invalid'))
    or exists(select 1 from public.app_perfis_acesso where id=v_p or chave='con001_lock_79b05c36')
    or exists(select 1 from public.app_auditoria_permissoes where ator_usuario_id in (v_a,v_b) or entidade_id=v_p) then
    raise exception 'CON001 lock: colisão de fixture, nenhuma criação permitida';
  end if;
  select id,to_jsonb(m) into v_modulo,v_modulo_antes from public.app_modulos m where ativo and not publico and not somente_superadmin order by chave,id limit 1;
  if not found then raise exception 'CON001 lock: módulo controlável ausente'; end if;
  insert into public.usuarios_permitidos(id,email,role,ativo) values(v_a,'con001-lock-a-c54c03d4@example.invalid','superadmin',true),(v_b,'con001-lock-b-b2f0ec01@example.invalid','superadmin',true);
  insert into public.app_perfis_acesso(id,chave,nome,ativo) values(v_p,'con001_lock_79b05c36','Fixture CON001 lock DEV',true);
  v_snapshot := public.operar_perfil_legado(v_a,v_p,'permissoes',null,null);
  if coalesce(v_snapshot->>'revisao','') !~ '^[a-f0-9]{64}$' or (v_snapshot->'permissoes') is distinct from '[]'::jsonb then raise exception 'CON001 lock: snapshot inicial inválido'; end if;
  update public.app_perfis_acesso set descricao=jsonb_build_object('ensaio','con001_lock_dev_79b05c36','destino','lwsahhiivxewvwlctppx','ator_a',v_a,'ator_b',v_b,'modulo',v_modulo,'modulo_antes',v_modulo_antes,'revisao_inicial',v_snapshot->>'revisao','resultados','{}'::jsonb)::text where id=v_p;
end $setup$;
commit;
select jsonb_build_object('setup','confirmado','recibo',descricao::jsonb-'modulo_antes') as resultado from public.app_perfis_acesso where id='79b05c36-4e7f-4739-839e-474f29e6cc5b' and chave='con001_lock_79b05c36';
