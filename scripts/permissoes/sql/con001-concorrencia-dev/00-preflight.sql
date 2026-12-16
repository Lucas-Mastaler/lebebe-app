-- EXCLUSIVO DEV lwsahhiivxewvwlctppx. Preparado localmente; execução remota só pelo agente principal.
-- Fixtures sem Auth/convite. Não altera conta real, modo funcional, módulo ou schema.
-- Ordem: 00 RO; 01 setup COMMIT; 02 A e 03 B em requests MCP concorrentes;
-- 04 verificação RO; aguardar AMBOS os requests encerrarem; 05 cleanup COMMIT.
-- Preferir disparar A e B ~300ms depois, sem aguardar A. A mantém parent lock 2s.
-- Executar cada fase integralmente numa conexão; pool pode trocar entre fases.
-- Não repetir writers no mesmo setup. Resultado serial/mesmo PID NÃO comprova lock.
-- Se phase falhar antes do COMMIT, garantir ROLLBACK na conexão; depois inspecionar.
-- Setup exige outro superadmin ativo excluindo OS DOIS atores; sem isso NÃO criar.
select jsonb_build_object(
 'destino_esperado','DEV lwsahhiivxewvwlctppx',
 'outros_superadmins_ativos',(select count(*) from public.usuarios_permitidos where ativo and role='superadmin' and id not in ('c54c03d4-a734-4828-a2c7-2b7eef48bac3','b2f0ec01-0219-475d-9978-1c0c5fa2c5c9')),
 'atores_colidentes',(select count(*) from public.usuarios_permitidos where id in ('c54c03d4-a734-4828-a2c7-2b7eef48bac3','b2f0ec01-0219-475d-9978-1c0c5fa2c5c9') or lower(email) in ('con001-lock-a-c54c03d4@example.invalid','con001-lock-b-b2f0ec01@example.invalid')),
 'perfil_colidente',(select count(*) from public.app_perfis_acesso where id='79b05c36-4e7f-4739-839e-474f29e6cc5b' or chave='con001_lock_79b05c36'),
 'rpc',to_regprocedure('public.operar_perfil_legado(uuid,uuid,text,jsonb,text)')::text
) as preflight;
