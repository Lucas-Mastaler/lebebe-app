-- D-028: somente locks de leitura compartilhados de perfil/modulo.
-- Nao altera identidade, autorizacao, estado, janela, contexto ou locks proprios.
-- Native PG17.12 mostrou atores/recebimentos distintos serializados nestas linhas.
-- FOR SHARE continua impedindo UPDATE/DELETE administrativo ate o comando terminar.
-- Apenas com core OFF e base conhecida. Reversao app mantem funcao compativel;
-- reversao SQL controlada pode restaurar os dois locks exclusivos, sem dados/DDL destrutivo.
do $preflight$ begin
 if current_user<>'postgres' or not exists(select 1 from recebimento_continuidade_privado.configuracao where id and not habilitado and epoch=1)
  or (select count(*) from recebimento_continuidade_privado.configuracao)<>1 then raise exception 'Core OFF/epoch1 e owner nao confirmados';end if;
 if not exists(select 1 from pg_proc p where p.oid='recebimento_continuidade_privado.ator_atual()'::regprocedure
  and md5(replace(p.prosrc,chr(13),''))='6744a6d7f51f69f749f8f9e79062b520' and p.prosecdef
  and pg_get_userbyid(p.proowner)='postgres' and p.proconfig=array['search_path=""','TimeZone=UTC']
  and p.proacl::text='{postgres=X/postgres,authenticated=X/postgres}') then raise exception 'Bridge anterior divergente';end if;
 if (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='public.conferir_recebimento_item(uuid,uuid,integer,integer)'::regprocedure)<>'8f1deb18dcc24b6876a6eee2f3a3df4b' then raise exception 'Canonica anterior divergente';end if;
end $preflight$;

create or replace function recebimento_continuidade_privado.ator_atual() returns jsonb
language plpgsql volatile security definer set search_path='' set timezone='UTC' as $$
declare j jsonb;singular jsonb;plural jsonb;u uuid;sid uuid;email_atual text;limite timestamptz;
 ator uuid;perfil uuid;chave text;ativo boolean;role_atual text;n integer;snapshot jsonb;c record;
begin
 select * into c from recebimento_continuidade_privado.configuracao where id for share;
 if not found then raise sqlstate 'PT503' using message='configuracao_ausente';end if;
 begin
  singular:=nullif(current_setting('request.jwt.claim',true),'')::jsonb;plural:=nullif(current_setting('request.jwt.claims',true),'')::jsonb;j:=auth.jwt();
  if singular is not null and plural is not null and singular<>plural then raise exception 'claims_ambiguos';end if;
  if jsonb_typeof(j) is distinct from 'object' or j->>'role' is distinct from 'authenticated'
   or coalesce(j->>'sub','') !~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$'
   or coalesce(j->>'session_id','') !~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$'
   or jsonb_typeof(j->'exp') is distinct from 'number' or (j->>'exp')::numeric<>trunc((j->>'exp')::numeric) then raise exception 'claims_invalidos';end if;
  u:=(j->>'sub')::uuid;sid:=(j->>'session_id')::uuid;if auth.uid() is distinct from u then raise exception 'uid_divergente';end if;
 exception when others then raise sqlstate 'PT403' using message='sessao_nao_confirmada';end;
 select a.email into email_atual from auth.users a where a.id=u for share;
 if not found or email_atual is null or lower(email_atual) is distinct from lower(j->>'email') then raise sqlstate 'PT403' using message='sessao_nao_confirmada';end if;
 select s.not_after into limite from auth.sessions s where s.id=sid and s.user_id=u for share;
 if not found or (limite is not null and limite<=recebimento_continuidade_privado.agora())
  or (j->>'exp')::numeric<=extract(epoch from recebimento_continuidade_privado.agora()) then raise sqlstate 'PT403' using message='sessao_nao_confirmada';end if;
 perform 1 from public.usuarios_permitidos a where lower(a.email)=lower(email_atual) order by a.id for update;
 select count(*) into n from public.usuarios_permitidos a where lower(a.email)=lower(email_atual);
 if n<>1 then raise sqlstate 'PT403' using message='ator_nao_confirmado';end if;
 select a.id,a.ativo,a.role into ator,ativo,role_atual from public.usuarios_permitidos a where lower(a.email)=lower(email_atual);
 if not ativo then raise sqlstate 'PT403' using message='ator_nao_confirmado';end if;
 -- SA já tem bypass de horário no legado; não inventar origem temporal/perfil
 -- para ele. O cliente preserva o protocolo antigo; envelope manual não minta.
 if role_atual='superadmin' then raise sqlstate 'PT503' using message='piloto_nao_aplicavel';end if;
 perform 1 from public.app_usuarios_perfis x where x.usuario_id=ator for update;
 select x.perfil_id into perfil from public.app_usuarios_perfis x where x.usuario_id=ator;
 select p.chave,p.ativo into chave,ativo from public.app_perfis_acesso p where p.id=perfil for share;
 if not found or not ativo then raise sqlstate 'PT403' using message='perfil_nao_confirmado';end if;
 perform 1 from public.app_modulos m where m.chave='recebimento' order by m.id for share;
 perform 1 from public.app_permissoes_usuario p where p.usuario_id=ator order by p.id for share;
 perform 1 from public.app_permissoes_perfil p where p.perfil_id=perfil order by p.id for share;
 begin select public.consultar_contexto_permissoes(ator) into snapshot;
 exception when others then raise sqlstate 'PT503' using message='snapshot_nao_confirmado';end;
 if snapshot#>>'{modulos,recebimento,modo}' is distinct from 'legado' then raise sqlstate 'PT503' using message='modo_nao_suportado';end if;
 if snapshot#>>'{perfil,chave}' is distinct from chave or snapshot#>'{perfil,ativo}' is distinct from 'true'::jsonb
  or snapshot#>'{usuario,ativo}' is distinct from 'true'::jsonb
  or snapshot#>'{modulos,recebimento,ativo}' is distinct from 'true'::jsonb
  or snapshot#>'{modulos,recebimento,permitido}' is distinct from 'true'::jsonb then raise sqlstate 'PT403' using message='acesso_modulo_nao_confirmado';end if;
 perform 1 from public.app_janelas_acesso_perfil w where w.perfil_id=perfil order by w.id for share;
 perform 1 from public.app_janelas_acesso_usuario w where w.usuario_id=ator order by w.id for share;
 if (limite is not null and limite<=recebimento_continuidade_privado.agora()) or (j->>'exp')::numeric<=extract(epoch from recebimento_continuidade_privado.agora()) then raise sqlstate 'PT403' using message='sessao_nao_confirmada';end if;
 return jsonb_build_object('ator',ator,'auth',u,'sessao',sid,'perfil',perfil,'epoch',c.epoch,'habilitado',c.habilitado);
end$$;

do $poscheck$ begin
 if not exists(select 1 from pg_proc p where p.oid='recebimento_continuidade_privado.ator_atual()'::regprocedure
  and md5(replace(p.prosrc,chr(13),''))='7ad9d06e7385955fad38bbd16da47977' and p.prosecdef
  and pg_get_userbyid(p.proowner)='postgres' and p.proconfig=array['search_path=""','TimeZone=UTC']
  and p.proacl::text='{postgres=X/postgres,authenticated=X/postgres}') then raise exception 'Bridge compartilhado divergente';end if;
 if not exists(select 1 from recebimento_continuidade_privado.configuracao where id and not habilitado and epoch=1)
  or has_function_privilege('anon','recebimento_continuidade_privado.ator_atual()','EXECUTE')
  or has_function_privilege('service_role','recebimento_continuidade_privado.ator_atual()','EXECUTE')
  or not has_function_privilege('authenticated','recebimento_continuidade_privado.ator_atual()','EXECUTE') then raise exception 'Config/ACL alterada';end if;
end $poscheck$;
