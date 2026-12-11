-- EXCLUSIVO DEV lwsahhiivxewvwlctppx. Preparado localmente; execução remota só pelo agente principal.
-- Fixtures sem Auth/convite. Não altera conta real, modo funcional, módulo ou schema.
-- Somente após ambos os writers terminarem e a revisão de 04. Cleanup atômico dirigido.
-- NÃO promover/desbloquear outro usuário para permitir limpeza. Se faltar baseline,
-- abortar, manter fixtures identificadas e pedir decisão; triggers reais permanecem ativos.
begin;
set local statement_timeout='12s';set local lock_timeout='3s';set local role service_role;
do $limpeza$
declare
  v_a constant uuid := 'c54c03d4-a734-4828-a2c7-2b7eef48bac3';
  v_b constant uuid := 'b2f0ec01-0219-475d-9978-1c0c5fa2c5c9';
  v_p constant uuid := '79b05c36-4e7f-4739-839e-474f29e6cc5b';
  v_meta jsonb; v_modulo uuid;
begin
  if not exists(select 1 from public.usuarios_permitidos where ativo and role='superadmin' and id not in(v_a,v_b)) then raise exception 'CON001 lock: cleanup bloqueado; não existe outro superadmin ativo'; end if;
  select descricao::jsonb into v_meta from public.app_perfis_acesso where id=v_p and chave='con001_lock_79b05c36' and nome='Fixture CON001 lock DEV' and ativo for update;
  if not found or v_meta->>'ensaio' is distinct from 'con001_lock_dev_79b05c36' or v_meta->>'destino' is distinct from 'lwsahhiivxewvwlctppx'
    or v_meta->>'ator_a' is distinct from 'c54c03d4-a734-4828-a2c7-2b7eef48bac3' or v_meta->>'ator_b' is distinct from 'b2f0ec01-0219-475d-9978-1c0c5fa2c5c9' then raise exception 'CON001 lock: perfil/recibo divergente; não limpar'; end if;
  if (select count(*) from public.usuarios_permitidos where (id=v_a and email='con001-lock-a-c54c03d4@example.invalid' or id=v_b and email='con001-lock-b-b2f0ec01@example.invalid') and role='superadmin' and ativo)<>2 then raise exception 'CON001 lock: atores divergentes; não limpar'; end if;
  v_modulo := (v_meta->>'modulo')::uuid;
  if exists(select 1 from public.app_permissoes_perfil where perfil_id=v_p and modulo_id<>v_modulo)
    or exists(select 1 from public.app_janelas_acesso_perfil where perfil_id=v_p)
    or (select count(*) from public.app_auditoria_permissoes where entidade_id=v_p)>1
    or exists(select 1 from public.app_auditoria_permissoes where (entidade_id=v_p or ator_usuario_id in(v_a,v_b)) and (entidade_id is distinct from v_p or ator_usuario_id is null or ator_usuario_id not in(v_a,v_b) or entidade<>'app_permissoes_perfil' or acao<>'atualizar_permissoes_perfil')) then
    raise exception 'CON001 lock: dados inesperados associados às fixtures; não limpar';
  end if;
  if (select to_jsonb(m) from public.app_modulos m where id=v_modulo) is distinct from v_meta->'modulo_antes' then raise exception 'CON001 lock: módulo alterado durante ensaio; revisar antes da limpeza'; end if;
  delete from public.app_auditoria_permissoes where entidade_id=v_p and ator_usuario_id in(v_a,v_b);
  delete from public.app_permissoes_perfil where perfil_id=v_p and modulo_id=v_modulo;
  delete from public.app_perfis_acesso where id=v_p and chave='con001_lock_79b05c36';
  delete from public.usuarios_permitidos where id in(v_a,v_b);
end $limpeza$;
commit;
select jsonb_build_object(
 'atores',(select count(*) from public.usuarios_permitidos where id in('c54c03d4-a734-4828-a2c7-2b7eef48bac3','b2f0ec01-0219-475d-9978-1c0c5fa2c5c9')),
 'perfil',(select count(*) from public.app_perfis_acesso where id='79b05c36-4e7f-4739-839e-474f29e6cc5b'),
 'permissoes',(select count(*) from public.app_permissoes_perfil where perfil_id='79b05c36-4e7f-4739-839e-474f29e6cc5b'),
 'auditoria',(select count(*) from public.app_auditoria_permissoes where entidade_id='79b05c36-4e7f-4739-839e-474f29e6cc5b' or ator_usuario_id in('c54c03d4-a734-4828-a2c7-2b7eef48bac3','b2f0ec01-0219-475d-9978-1c0c5fa2c5c9')),
 'outros_superadmins_ativos',(select count(*) from public.usuarios_permitidos where ativo and role='superadmin' and id not in('c54c03d4-a734-4828-a2c7-2b7eef48bac3','b2f0ec01-0219-475d-9978-1c0c5fa2c5c9'))
) as residuos;
