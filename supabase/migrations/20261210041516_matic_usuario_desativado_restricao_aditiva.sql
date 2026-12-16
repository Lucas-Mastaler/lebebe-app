-- AUT-002 / D-026: somente a negação de cadastro explicitamente desativado.
-- Ausência de cadastro não cria exigência nova; TRUE não autentica nem concede
-- acesso. A whitelist e as policies permissivas existentes continuam exigidas.
-- Nenhuma identidade, concessão funcional ou policy legada é alterada.
create schema recebimento_autorizacao_privado;
revoke all on schema recebimento_autorizacao_privado from public,anon,authenticated,service_role;

-- Lookup paramétrico só para serviço. Não expor emails arbitrários a clientes.
create function recebimento_autorizacao_privado.usuario_nao_desativado(p_email text)
returns boolean language sql stable security definer set search_path='' as $f$
  select not exists (
    select 1 from public.usuarios_permitidos u
    where pg_catalog.lower(u.email)=pg_catalog.lower(p_email) and u.ativo is false
  );
$f$;
revoke all on function recebimento_autorizacao_privado.usuario_nao_desativado(text) from public,anon,authenticated,service_role;
grant execute on function recebimento_autorizacao_privado.usuario_nao_desativado(text) to service_role;

-- A policy lê a identidade JWT já usada pelo legado; sem parâmetro de alvo,
-- nova exigência de UID, perfil, módulo ou cópia da whitelist operacional.
create function recebimento_autorizacao_privado.usuario_matic_nao_desativado()
returns boolean language sql stable security definer set search_path='' as $f$
  select recebimento_autorizacao_privado.usuario_nao_desativado(auth.jwt()->>'email');
$f$;
revoke all on function recebimento_autorizacao_privado.usuario_matic_nao_desativado() from public,anon,authenticated,service_role;
grant execute on function recebimento_autorizacao_privado.usuario_matic_nao_desativado() to authenticated;

-- O adapter de API fornece somente email fresco de getUser, após a whitelist.
-- Resultado inválido/erro deve negar no adapter, sem fallback permissivo.
create function public.verificar_usuario_matic_nao_desativado(p_email text)
returns boolean language sql stable security invoker set search_path='' as $f$
  select recebimento_autorizacao_privado.usuario_nao_desativado(p_email);
$f$;
revoke all on function public.verificar_usuario_matic_nao_desativado(text) from public,anon,authenticated,service_role;
grant execute on function public.verificar_usuario_matic_nao_desativado(text) to service_role;
grant usage on schema recebimento_autorizacao_privado to authenticated,service_role;

-- AND adicional: não concede operações sem policy permissiva correspondente.
-- Service/admin com BYPASSRLS continua fora deste protocolo de RLS.
create policy matic_usuario_nao_desativado on public.matic_sku as restrictive for all to authenticated
  using ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()))
  with check ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()));
create policy matic_usuario_nao_desativado on public.nfe as restrictive for all to authenticated
  using ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()))
  with check ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()));
create policy matic_usuario_nao_desativado on public.nfe_itens as restrictive for all to authenticated
  using ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()))
  with check ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()));
create policy matic_usuario_nao_desativado on public.nfe_assistencias as restrictive for all to authenticated
  using ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()))
  with check ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()));
create policy matic_usuario_nao_desativado on public.recebimentos as restrictive for all to authenticated
  using ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()))
  with check ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()));
create policy matic_usuario_nao_desativado on public.recebimento_nfes as restrictive for all to authenticated
  using ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()))
  with check ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()));
create policy matic_usuario_nao_desativado on public.recebimento_itens as restrictive for all to authenticated
  using ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()))
  with check ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()));
create policy matic_usuario_nao_desativado on public.recebimento_item_volumes as restrictive for all to authenticated
  using ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()))
  with check ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()));
create policy matic_usuario_nao_desativado on public.recebimento_os as restrictive for all to authenticated
  using ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()))
  with check ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()));
create policy matic_usuario_nao_desativado on public.recebimento_problemas_pendentes as restrictive for all to authenticated
  using ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()))
  with check ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()));
create policy matic_usuario_nao_desativado on public.recebimento_pausas as restrictive for all to authenticated
  using ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()))
  with check ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()));
create policy matic_usuario_nao_desativado on public.nfe_email_anexos as restrictive for all to authenticated
  using ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()))
  with check ((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()));
