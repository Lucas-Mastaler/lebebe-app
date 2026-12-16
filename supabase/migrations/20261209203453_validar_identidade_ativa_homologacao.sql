-- Correção D-020: JWT residual de identidade excluída nunca volta ao legado.
-- Preserva ACL, políticas e comportamento de usuários Auth existentes.
create or replace function permissoes_privado.observacoes_homologacao_permitidas()
returns boolean language plpgsql stable security definer set search_path='' as $f$
declare v_email text; v_usuario uuid; v_contexto jsonb; v_modulo jsonb; v_concessao boolean;
begin
  select email into v_email from auth.users where id=auth.uid();
  if not found then return false; end if;
  if v_email !~ '^permissoes-[0-9a-f-]+@example\.invalid$' then return true; end if;
  select u.id into v_usuario from public.usuarios_permitidos u join auth.users a on a.email=u.email where a.id=auth.uid() and u.ativo;
  if v_usuario is null then return false; end if;
  v_contexto := public.consultar_contexto_permissoes(v_usuario);
  v_modulo := v_contexto->'modulos'->'chamados_finalizados';
  if not exists(select 1 from permissoes_privado.modos_homologacao(v_usuario) h join public.app_modulos m on m.id=h.modulo_id where m.chave='chamados_finalizados') then return false; end if;
  if v_modulo->>'modo'='comparacao' then return true; end if;
  v_concessao := coalesce((v_contexto->'excecoes'->>'chamados_finalizados.visualizar')::boolean,
    (v_contexto->'perfilConcessoes'->>'chamados_finalizados.visualizar')::boolean,false);
  return coalesce((v_modulo->>'ativo')::boolean and (v_modulo->>'permitido')::boolean and not (v_modulo->>'somenteSuperadmin')::boolean and v_concessao,false);
end $f$;
