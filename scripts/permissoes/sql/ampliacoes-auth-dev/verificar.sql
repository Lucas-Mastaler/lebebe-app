-- DEV EXCLUSIVO lwsahhiivxewvwlctppx. PREPARACAO: somente Root executa MCP.
-- Project_id da conexao e responsabilidade externa; literal SQL nao autentica destino.
-- Executar inteiro, mesma conexao; em erro garantir ROLLBACK. Sem Auth/provider/DDL.
begin read only;
set local statement_timeout='5s';
set local lock_timeout='2s';
set local TimeZone='UTC';
do $scope$ begin perform set_config('lebebe.ampliacoes_scope','__AMPLIACOES_SCOPE_JSON__',true);end $scope$;
do $contract$
declare s jsonb:=current_setting('lebebe.ampliacoes_scope')::jsonb; actor jsonb; n integer; h text;
begin
 if current_user<>'postgres' then raise exception 'ampliacoes_executor_invalido';end if;
 if not coalesce(s->>'version'='1' and s->>'purpose'='d026-ampliacoes-horario-auth-http' and s->>'project'='lwsahhiivxewvwlctppx'
  and s->>'candidateCommit'='87f53b9e20bfe5b69875fe962d11306b58c44238' and s->>'candidateTree'='af8e20bd845429e65d4246c9efab4da243a0acbc'
  and s->>'scopeHash'~'^[a-f0-9]{64}$' and s->>'profile'~'^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
  and s->>'windowId'~'^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' and s->>'profileKey'~'^teste_permissoes_[0-9a-f_]+$'
  and jsonb_array_length(s->'actors')=2 and (select count(distinct x->>'kind') from jsonb_array_elements(s->'actors')x)=2,false) then raise exception 'ampliacoes_escopo_invalido';end if;
 for actor in select value from jsonb_array_elements(s->'actors') loop
  if not coalesce(actor->>'kind' in('sa','alvo') and actor->>'operationalId'~'^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
   and actor->>'authId'~'^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' and actor->>'email'='permissoes-'||(actor->>'operationalId')||'@example.invalid',false) then raise exception 'ampliacoes_ator_invalido';end if;
 end loop;
 if (select count(distinct v) from(select x->>'operationalId' v from jsonb_array_elements(s->'actors')x union all select x->>'authId' from jsonb_array_elements(s->'actors')x union all select s->>'profile' union all select s->>'windowId')t)<>6 then raise exception 'ampliacoes_ids_duplicados';end if;
 if current_setting('server_version_num')::integer/10000<>17 then raise exception 'ampliacoes_engine_incompativel';end if;
 if to_regclass('public.app_permissoes_homologacao') is null or (select count(*) from pg_attribute where attrelid=to_regclass('public.app_permissoes_homologacao') and attnum>0 and not attisdropped and attname in('usuario_id','auth_id','perfil_id') and atttypid='uuid'::regtype)<>3 then raise exception 'ampliacoes_reservas_schema_invalido';end if;
 select count(*) into n from pg_proc p where p.oid in('public.consultar_ampliacoes_horario_usuario(uuid,uuid)'::regprocedure,'public.operar_ampliacao_horario_usuario(uuid,uuid,text,uuid,jsonb,text)'::regprocedure)
  and not p.prosecdef and pg_get_userbyid(p.proowner)='postgres' and p.proconfig @> array['search_path=""','TimeZone=UTC']::text[] and cardinality(p.proconfig)=2
  and has_function_privilege('service_role',p.oid,'EXECUTE') and not has_function_privilege('anon',p.oid,'EXECUTE') and not has_function_privilege('authenticated',p.oid,'EXECUTE')
  and not exists(select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) acl where acl.grantee not in(p.proowner,(select oid from pg_roles where rolname='service_role')) or acl.privilege_type<>'EXECUTE' or acl.is_grantable)
  and md5(replace(p.prosrc,E'\r\n',E'\n'))=case p.proname when 'consultar_ampliacoes_horario_usuario' then 'a642420115e342459b97c897f0793190' else '540c83a0759c984ff9e4ce3f9e927acb' end;
 if n<>2 then raise exception 'ampliacoes_rpc_corpo_acl_config_divergente';end if;
 select md5(coalesce(string_agg(v,E'\n' order by v),'')) into h from(
  select 'relation:'||c.oid||':'||c.relowner||':'||c.relrowsecurity||':'||c.relforcerowsecurity||':'||coalesce(c.relacl::text,'') v from pg_class c where c.oid in('public.usuarios_permitidos'::regclass,'public.app_perfis_acesso'::regclass,'public.app_usuarios_perfis'::regclass,'public.app_janelas_acesso_usuario'::regclass,'public.app_janelas_acesso_perfil'::regclass,'public.app_auditoria_permissoes'::regclass,'public.app_permissoes_homologacao'::regclass)
  union all select 'policy:'||p.oid||':'||p.polcmd::text||':'||p.polroles::text||':'||p.polpermissive||':'||coalesce(pg_get_expr(p.polqual,p.polrelid),'')||':'||coalesce(pg_get_expr(p.polwithcheck,p.polrelid),'') from pg_policy p where p.polrelid in('public.usuarios_permitidos'::regclass,'public.app_perfis_acesso'::regclass,'public.app_usuarios_perfis'::regclass,'public.app_janelas_acesso_usuario'::regclass,'public.app_janelas_acesso_perfil'::regclass,'public.app_auditoria_permissoes'::regclass,'public.app_permissoes_homologacao'::regclass)
  union all select 'index:'||i.indexrelid||':'||pg_get_indexdef(i.indexrelid)||':'||i.indisvalid from pg_index i where i.indrelid in('public.usuarios_permitidos'::regclass,'public.app_perfis_acesso'::regclass,'public.app_usuarios_perfis'::regclass,'public.app_janelas_acesso_usuario'::regclass,'public.app_janelas_acesso_perfil'::regclass,'public.app_auditoria_permissoes'::regclass,'public.app_permissoes_homologacao'::regclass)
  union all select 'col:'||a.attrelid::regclass::text||':'||a.attname||':'||format_type(a.atttypid,a.atttypmod)||':'||a.attnotnull||':'||coalesce(pg_get_expr(d.adbin,d.adrelid),'') v from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum where a.attrelid in('public.usuarios_permitidos'::regclass,'public.app_perfis_acesso'::regclass,'public.app_usuarios_perfis'::regclass,'public.app_janelas_acesso_usuario'::regclass,'public.app_auditoria_permissoes'::regclass,'public.app_permissoes_homologacao'::regclass) and a.attnum>0 and not a.attisdropped
  union all select 'fk:'||c.oid||':'||pg_get_constraintdef(c.oid) from pg_constraint c where c.conrelid in('public.usuarios_permitidos'::regclass,'public.app_perfis_acesso'::regclass,'public.app_usuarios_perfis'::regclass,'public.app_janelas_acesso_usuario'::regclass,'public.app_auditoria_permissoes'::regclass,'public.app_permissoes_homologacao'::regclass) or c.confrelid in('public.app_usuarios_perfis'::regclass,'public.usuarios_permitidos'::regclass,'public.app_perfis_acesso'::regclass,'public.app_janelas_acesso_usuario'::regclass,'public.app_auditoria_permissoes'::regclass)
  union all select 'trigger:'||t.oid||':'||pg_get_triggerdef(t.oid)||':'||md5(replace(p.prosrc,E'\r\n',E'\n'))||':'||coalesce(p.proconfig::text,'') from pg_trigger t join pg_proc p on p.oid=t.tgfoid where not t.tgisinternal and t.tgrelid in('public.usuarios_permitidos'::regclass,'public.app_perfis_acesso'::regclass,'public.app_usuarios_perfis'::regclass,'public.app_janelas_acesso_usuario'::regclass,'public.app_auditoria_permissoes'::regclass)
  union all select 'rpc:'||p.oid||':'||md5(replace(p.prosrc,E'\r\n',E'\n'))||':'||p.proconfig::text||':'||p.proacl::text from pg_proc p where p.oid in('public.consultar_ampliacoes_horario_usuario(uuid,uuid)'::regprocedure,'public.operar_ampliacao_horario_usuario(uuid,uuid,text,uuid,jsonb,text)'::regprocedure)
 )m;
 perform set_config('lebebe.ampliacoes_schema_hash',h,true);
end $contract$;
-- Apenas digests de heranca, nunca linhas de pessoas/negocio no retorno.
with s as(select current_setting('lebebe.ampliacoes_scope')::jsonb j), own as(select (a->>'operationalId')::uuid id from s,jsonb_array_elements(j->'actors')a), sa as(select a from s,jsonb_array_elements(j->'actors')a where a->>'kind'='sa'), alvo as(select a from s,jsonb_array_elements(j->'actors')a where a->>'kind'='alvo'), dados as(
 select 'users:'||coalesce(string_agg(to_jsonb(u)::text,E'\n' order by u.id),'') v from public.usuarios_permitidos u where u.id not in(select id from own)
 union all select 'perfis:'||coalesce(string_agg(to_jsonb(p)::text,E'\n' order by p.id),'') from public.app_perfis_acesso p,s where p.id<>(j->>'profile')::uuid
 union all select 'links:'||coalesce(string_agg(to_jsonb(x)::text,E'\n' order by x.id),'') from public.app_usuarios_perfis x,s,alvo where not(x.usuario_id=(alvo.a->>'operationalId')::uuid and x.perfil_id=(j->>'profile')::uuid)
 union all select 'janelas:'||coalesce(string_agg(to_jsonb(x)::text,E'\n' order by x.id),'') from public.app_janelas_acesso_usuario x,s where x.id<>(j->>'windowId')::uuid
 union all select 'janelasperfil:'||coalesce(string_agg(to_jsonb(x)::text,E'\n' order by x.id),'') from public.app_janelas_acesso_perfil x
 union all select 'audit:'||coalesce(string_agg(to_jsonb(x)::text,E'\n' order by x.id),'') from public.app_auditoria_permissoes x,s,sa,alvo where not coalesce(x.ator_usuario_id=(sa.a->>'operationalId')::uuid and x.alvo_usuario_id=(alvo.a->>'operationalId')::uuid and x.entidade='app_janelas_acesso_usuario' and x.entidade_id=(j->>'windowId')::uuid and x.acao in('criar_ampliacao_horario','alterar_ampliacao_horario','revogar_ampliacao_horario'),false)
 union all select 'permissoesperfil:'||coalesce(string_agg(to_jsonb(x)::text,E'\n' order by to_jsonb(x)::text),'') from public.app_permissoes_perfil x
 union all select 'permissoesusuario:'||coalesce(string_agg(to_jsonb(x)::text,E'\n' order by to_jsonb(x)::text),'') from public.app_permissoes_usuario x
 union all select 'reservas:'||coalesce(string_agg(to_jsonb(x)::text,E'\n' order by to_jsonb(x)::text),'') from public.app_permissoes_homologacao x
 union all select 'modulos:'||coalesce(string_agg(to_jsonb(x)::text,E'\n' order by x.id),'') from public.app_modulos x
) select set_config('lebebe.ampliacoes_baseline_hash',(select md5(string_agg(v,E'\n' order by v)) from dados),true);
do $verify$
declare s jsonb:=current_setting('lebebe.ampliacoes_scope')::jsonb; actor jsonb; ids uuid[]; audit_ids uuid[]; sa uuid; alvo uuid; fk record; n bigint;
begin
 select array_agg((a->>'operationalId')::uuid) into ids from jsonb_array_elements(s->'actors')a;
 select (a->>'operationalId')::uuid into sa from jsonb_array_elements(s->'actors')a where a->>'kind'='sa';
 select (a->>'operationalId')::uuid into alvo from jsonb_array_elements(s->'actors')a where a->>'kind'='alvo';

 perform set_config('lebebe.ampliacoes_output',(jsonb_build_object('scopeHash',s->>'scopeHash','checkedAt',floor(extract(epoch from clock_timestamp())*1000)::bigint,'schemaHash',current_setting('lebebe.ampliacoes_schema_hash'),'baselineHash',current_setting('lebebe.ampliacoes_baseline_hash'),'otherActiveSuperadmins',(select count(*) from public.usuarios_permitidos u where u.role='superadmin' and u.ativo and u.id<>all(ids)),'schemaUnchanged',s->'preflight'->>'schemaHash'=current_setting('lebebe.ampliacoes_schema_hash'),'outsideUnchanged',s->'preflight'->>'baselineHash'=current_setting('lebebe.ampliacoes_baseline_hash'),'ownAuditReferences',(select count(*) from public.app_auditoria_permissoes x where x.ator_usuario_id=any(ids) or x.alvo_usuario_id=any(ids) or x.entidade_id in((s->>'windowId')::uuid,(s->>'profile')::uuid)),'auditSummary',(select jsonb_agg(jsonb_build_object('acao',x.acao,'atorExato',x.ator_usuario_id=sa,'alvoExato',x.alvo_usuario_id=alvo,'entidadeExata',x.entidade='app_janelas_acesso_usuario' and x.entidade_id=(s->>'windowId')::uuid,'revisaoValida',jsonb_typeof(x.metadata->'revisao_antes')='string' and x.metadata->>'revisao_antes'~'^[a-f0-9]{64}$') order by x.created_at,x.id) from public.app_auditoria_permissoes x where x.ator_usuario_id=any(ids) or x.alvo_usuario_id=any(ids) or x.entidade_id in((s->>'windowId')::uuid,(s->>'profile')::uuid)),'window',(select jsonb_build_object('idExato',j.id=(s->>'windowId')::uuid,'usuarioExato',j.usuario_id=alvo,'autorExato',j.autorizado_por=sa,'ativo',j.ativo,'revogado',j.revogado_em is not null,'vigenciaInicio',j.vigencia_inicio,'vigenciaFim',j.vigencia_fim) from public.app_janelas_acesso_usuario j where j.id=(s->>'windowId')::uuid),'profileWindows',(select count(*) from public.app_janelas_acesso_perfil j where j.perfil_id=(s->>'profile')::uuid),'reservas',(select count(*) from public.app_permissoes_homologacao r where r.usuario_id=any(ids) or r.auth_id in(select (a->>'authId')::uuid from jsonb_array_elements(s->'actors')a) or r.perfil_id=(s->>'profile')::uuid)))::text,false);
end $verify$;
commit;
-- Recibo devolvido APOS commit; GUC de metadata (sem credenciais) limpa no ultimo statement.
with outcome as materialized(select current_setting('lebebe.ampliacoes_output')::jsonb result),cleared as materialized(select set_config('lebebe.ampliacoes_output','',false) from outcome) select outcome.result as verificar_http_auditoria from outcome cross join cleared;
