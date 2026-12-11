-- D-020: modos somente para identidades sintéticas com vínculo confirmado.
-- A constraint global que proíbe aplicação permanece intacta.
create table public.app_permissoes_homologacao (
  usuario_id uuid not null references public.usuarios_permitidos(id) on delete cascade,
  auth_id uuid not null references auth.users(id) on delete cascade,
  perfil_id uuid not null references public.app_perfis_acesso(id) on delete restrict,
  modulo_id uuid not null references public.app_modulos(id) on delete restrict,
  modo text not null check (modo in ('comparacao','aplicacao')),
  expira_em timestamptz not null,
  primary key(usuario_id,modulo_id)
);
create index app_permissoes_homologacao_auth_idx on public.app_permissoes_homologacao(auth_id);
create index app_permissoes_homologacao_perfil_idx on public.app_permissoes_homologacao(perfil_id);
create index app_permissoes_homologacao_modulo_idx on public.app_permissoes_homologacao(modulo_id);
alter table public.app_permissoes_homologacao enable row level security;
revoke all on public.app_permissoes_homologacao from public,anon,authenticated,service_role;
grant select on public.app_permissoes_homologacao to service_role;

create function permissoes_privado.validar_alvo_homologacao() returns trigger
language plpgsql security definer set search_path='' as $f$
begin
  if new.expira_em <= now() or new.expira_em > now()+interval '1 hour' or not exists (
    select 1 from public.usuarios_permitidos u
    join auth.users a on a.id=new.auth_id and a.email=u.email
    join public.app_usuarios_perfis up on up.usuario_id=u.id and up.perfil_id=new.perfil_id
    join public.app_perfis_acesso p on p.id=up.perfil_id and p.ativo
    where u.id=new.usuario_id and u.ativo and u.role='user'
      and u.email ~ '^permissoes-[0-9a-f-]+@example\.invalid$'
      and p.chave ~ '^teste_permissoes_[0-9a-f_]+$'
  ) then raise exception using errcode='42501',message='alvo_homologacao_invalido'; end if;
  return new;
end $f$;
revoke all on function permissoes_privado.validar_alvo_homologacao() from public,anon,authenticated,service_role;
create trigger validar_alvo_homologacao before insert or update on public.app_permissoes_homologacao
for each row execute function permissoes_privado.validar_alvo_homologacao();

create function permissoes_privado.modos_homologacao(p_usuario uuid)
returns table(modulo_id uuid,modo text) language sql stable security definer set search_path='' as $f$
  select h.modulo_id,h.modo from public.app_permissoes_homologacao h
  join public.usuarios_permitidos u on u.id=h.usuario_id and u.ativo and u.role='user'
  join auth.users a on a.id=h.auth_id and a.email=u.email
  join public.app_usuarios_perfis up on up.usuario_id=u.id and up.perfil_id=h.perfil_id
  join public.app_perfis_acesso p on p.id=up.perfil_id and p.ativo
  where u.id=p_usuario and h.expira_em>now()
    and u.email ~ '^permissoes-[0-9a-f-]+@example\.invalid$'
    and p.chave ~ '^teste_permissoes_[0-9a-f_]+$';
$f$;
revoke all on function permissoes_privado.modos_homologacao(uuid) from public,anon,authenticated;
grant execute on function permissoes_privado.modos_homologacao(uuid) to service_role;

create or replace function public.consultar_contexto_permissoes(p_usuario uuid)
returns jsonb language sql stable security invoker set search_path='' as $funcao$
  with base as (
    select u.id, u.ativo, u.role, p.id perfil_id,p.chave perfil_chave,p.ativo perfil_ativo
    from public.usuarios_permitidos u
    left join public.app_usuarios_perfis up on up.usuario_id=u.id
    left join public.app_perfis_acesso p on p.id=up.perfil_id
    where u.id=p_usuario
  ), dados as (
    select jsonb_build_object(
      'usuario',jsonb_build_object('ativo',b.ativo,'superadmin',b.role='superadmin'),
      'perfil',case when b.perfil_id is not null then jsonb_build_object('chave',b.perfil_chave,'ativo',b.perfil_ativo) end,
      'registradas',coalesce((select jsonb_agg(chave order by chave) from public.app_permissoes where ativo),'[]'::jsonb),
      'perfilConcessoes',coalesce((select jsonb_object_agg(permissao_chave,permitido) from public.app_permissoes_funcionais_perfil where perfil_id=b.perfil_id),'{}'::jsonb),
      'excecoes',coalesce((select jsonb_object_agg(permissao_chave,permitido) from public.app_permissoes_funcionais_usuario where usuario_id=b.id),'{}'::jsonb),
      'modulos',coalesce((select jsonb_object_agg(m.chave,jsonb_build_object('ativo',m.ativo,'somenteSuperadmin',m.somente_superadmin,
        'modo',coalesce(h.modo,mig.modo,'legado'),
        'permitido',case when b.role='superadmin' then true when m.somente_superadmin then false when m.publico then true
          else coalesce(pu.permitido,coalesce(b.perfil_ativo,false) and coalesce(pp.permitido,false)) end))
        from public.app_modulos m
        left join permissoes_privado.modos_homologacao(b.id) h on h.modulo_id=m.id
        left join public.app_permissoes_migracao mig on mig.modulo_id=m.id
        left join public.app_permissoes_usuario pu on pu.modulo_id=m.id and pu.usuario_id=b.id
        left join public.app_permissoes_perfil pp on pp.modulo_id=m.id and pp.perfil_id=b.perfil_id),'{}'::jsonb),
      'versoes',jsonb_build_array(
        coalesce((select versao from public.app_permissoes_versoes where perfil_id=b.perfil_id),0),
        coalesce((select versao from public.app_permissoes_versoes where usuario_id=b.id),0))
    ) contexto from base b
  ) select contexto || jsonb_build_object('versao',md5(contexto::text)) from dados;
$funcao$;
revoke all on function public.consultar_contexto_permissoes(uuid) from public,anon,authenticated;
grant execute on function public.consultar_contexto_permissoes(uuid) to service_role;

-- Caminho direto de observações: política RESTRICTIVE soma-se às policies atuais.
-- Alvo sintético só acessa linhas sintéticas. Perfis operacionais conservam legado.
create function permissoes_privado.observacoes_homologacao_permitidas()
returns boolean language plpgsql stable security definer set search_path='' as $f$
declare v_usuario uuid; v_contexto jsonb; v_modulo jsonb; v_concessao boolean;
begin
  if not exists(select 1 from auth.users where id=auth.uid() and email ~ '^permissoes-[0-9a-f-]+@example\.invalid$') then return true; end if;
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
create function permissoes_privado.identidade_homologacao()
returns boolean language sql stable security definer set search_path='' as $f$
  select exists(select 1 from auth.users where id=auth.uid() and email ~ '^permissoes-[0-9a-f-]+@example\.invalid$');
$f$;
revoke all on function permissoes_privado.observacoes_homologacao_permitidas() from public,anon;
revoke all on function permissoes_privado.identidade_homologacao() from public,anon;
grant usage on schema permissoes_privado to authenticated;
grant execute on function permissoes_privado.observacoes_homologacao_permitidas() to authenticated;
grant execute on function permissoes_privado.identidade_homologacao() to authenticated;
create policy usuarios_info_homologacao on public.usuarios_info as restrictive for all to authenticated
using ((select permissoes_privado.observacoes_homologacao_permitidas()) and ((select not permissoes_privado.identidade_homologacao()) or contact_id like 'teste_permissoes:%'))
with check ((select permissoes_privado.observacoes_homologacao_permitidas()) and ((select not permissoes_privado.identidade_homologacao()) or contact_id like 'teste_permissoes:%'));
