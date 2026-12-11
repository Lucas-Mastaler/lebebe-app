-- EXCLUSIVAMENTE DEV lwsahhiivxewvwlctppx, MCP coordenado pelo Root.
-- Arquivo preparado, NUNCA executado pelo runner. Root confirma o project_id da conexÃƒÂ£o.
-- O PostgreSQL nÃƒÂ£o fornece aqui um identificador de projeto Supabase confiÃƒÂ¡vel;
-- o literal project do manifesto nÃƒÂ£o substitui essa confirmaÃƒÂ§ÃƒÂ£o externa do destino.
-- Executar inteiro em uma conexÃƒÂ£o; em erro/interrupÃƒÂ§ÃƒÂ£o, Root garante ROLLBACK.
-- Renderizar manifesto pÃƒÂºblico com --render-sql; nenhum secret/token entra neste SQL.
begin read only;
set local statement_timeout='5s';
set local lock_timeout='2s';
set local TimeZone='UTC';
do $scope$ begin perform set_config('lebebe.a7_scope','__A7_SCOPE_JSON__',true); end $scope$;
do $contract$
declare s jsonb:=current_setting('lebebe.a7_scope')::jsonb; actor jsonb; n integer; fingerprint text; fk record; refs bigint; ids uuid[];
begin
 if not coalesce(s->>'project'='lwsahhiivxewvwlctppx' and s->>'purpose'='a7-role-status-auth-http'
   and s->>'candidateCommit'='6c03686e7b8ff858fd560bd87573d8608519e37d'
   and s->>'candidateTree'='4445f418d4be6e5837430e26c7826e15e2f5ecb8'
   and s->>'moduleId'='ae8697dc-3732-41ac-8c52-88236078de1a'
   and jsonb_array_length(s->'actors')=3 and s->>'scopeHash'~'^[a-f0-9]{64}$'
   and (select count(distinct x->>'kind') from jsonb_array_elements(s->'actors')x)=3,false) then
   raise exception 'A7 escopo invalido'; end if;
 for actor in select value from jsonb_array_elements(s->'actors') loop
  if not coalesce(actor->>'kind' in ('sa','comum','alvo') and actor->>'operationalId'~'^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
   and actor->>'authId'~'^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
   and actor->>'email'='permissoes-'||(actor->>'operationalId')||'@example.invalid',false) then raise exception 'A7 ator invalido'; end if;
 end loop;
 if (select count(distinct x->>'operationalId') from jsonb_array_elements(s->'actors')x)<>3 then raise exception 'A7 atores duplicados'; end if;
 if to_regclass('public.app_permissoes_homologacao') is null or
  (select count(*) from pg_attribute where attrelid=to_regclass('public.app_permissoes_homologacao') and attnum>0 and not attisdropped
   and attname in ('usuario_id','auth_id','perfil_id') and atttypid='uuid'::regtype)<>3 then raise exception 'A7 reservas: estrutura exige preflight MCP'; end if;
 if not coalesce(s->>'profile'~'^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
  and s->>'profileKey'~'^teste_permissoes_[0-9a-f_]+$',false) then raise exception 'A7 perfil nonce invalido'; end if;
 if current_setting('server_version_num')::integer/10000<>17 then raise exception 'A7 engine diferente do DEV17'; end if;
 if not exists(select 1 from public.app_modulos where id=(s->>'moduleId')::uuid and chave='superadmin_usuarios' and ativo and not publico and not somente_superadmin) then raise exception 'A7 modulo mudou'; end if;
 select count(*) into n from pg_proc p join pg_namespace ns on ns.oid=p.pronamespace
  where ns.nspname='public' and p.oid in ('public.alterar_role_usuario_legado(uuid,text,uuid,text,text,text)'::regprocedure,'public.alterar_status_usuario_legado(uuid,text,uuid,boolean,text,text)'::regprocedure)
  and not p.prosecdef and pg_get_userbyid(p.proowner)='postgres'
  and p.proconfig @> array['search_path=pg_catalog, public, pg_temp']::text[]
  and has_function_privilege('service_role',p.oid,'EXECUTE')
  and not has_function_privilege('authenticated',p.oid,'EXECUTE') and not has_function_privilege('anon',p.oid,'EXECUTE');
 if n<>2 then raise exception 'A7 RPCs/ACL/config nao confirmadas'; end if;
 if exists(select 1 from pg_attribute a where a.attrelid='public.usuarios_permitidos'::regclass and a.attnum>0 and not a.attisdropped
  and a.attnotnull and a.attname not in ('id','email','role','ativo') and a.attidentity='' and a.attgenerated=''
  and not exists(select 1 from pg_attrdef d where d.adrelid=a.attrelid and d.adnum=a.attnum)) then raise exception 'A7 coluna obrigatoria sem default'; end if;
 -- Inclui colunas/defaults, constraints/FKs de entrada/saÃƒÂ­da, triggers e corpos/config/ACL das RPCs.
 select md5(coalesce(string_agg(v,E'\n' order by v),'')) into fingerprint from (
  select 'col:'||a.attrelid::regclass::text||':'||a.attname||':'||format_type(a.atttypid,a.atttypmod)||':'||a.attnotnull||':'||coalesce(pg_get_expr(d.adbin,d.adrelid),'') v
   from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
   where a.attrelid in ('public.usuarios_permitidos'::regclass,'public.auditoria_acessos'::regclass,'public.app_permissoes_homologacao'::regclass) and a.attnum>0 and not a.attisdropped
  union all select 'constraint:'||oid::text||':'||pg_get_constraintdef(oid) from pg_constraint
   where conrelid in ('public.usuarios_permitidos'::regclass,'public.auditoria_acessos'::regclass,'public.app_permissoes_homologacao'::regclass) or confrelid='public.usuarios_permitidos'::regclass
  union all select 'trigger:'||t.oid::text||':'||pg_get_triggerdef(t.oid)||':'||p.prosrc||':'||coalesce(p.proconfig::text,'')||':'||coalesce(p.proacl::text,'')
   from pg_trigger t join pg_proc p on p.oid=t.tgfoid where t.tgrelid='public.usuarios_permitidos'::regclass and not t.tgisinternal
  union all select 'rpc:'||oid::text||':'||prosrc||':'||coalesce(proconfig::text,'')||':'||coalesce(proacl::text,'') from pg_proc
   where oid in ('public.alterar_role_usuario_legado(uuid,text,uuid,text,text,text)'::regprocedure,'public.alterar_status_usuario_legado(uuid,text,uuid,boolean,text,text)'::regprocedure)
 ) metadata;
 -- Antes de setup, impedir dependÃƒÂªncia preexistente/nÃƒÂ£o validada nos UUIDs novos.
 if s->>'stage'='PREPARADO' then
  select array_agg((a->>'operationalId')::uuid) into ids from jsonb_array_elements(s->'actors')a;
  for fk in select c.conrelid,cardinality(c.conkey) keycount,cardinality(c.confkey) refcount,n.nspname,r.relname,a.attname,ra.attname referenced
   from pg_constraint c join pg_class r on r.oid=c.conrelid join pg_namespace n on n.oid=r.relnamespace
   join pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[1]
   join pg_attribute ra on ra.attrelid=c.confrelid and ra.attnum=c.confkey[1]
   where c.contype='f' and c.confrelid='public.usuarios_permitidos'::regclass loop
   if fk.keycount<>1 or fk.refcount<>1 or fk.referenced<>'id' then raise exception 'A7 FK exige revisao explicita antes de setup'; end if;
   execute format('select count(*) from %I.%I where %I=any($1)',fk.nspname,fk.relname,fk.attname) into refs using ids;
   if refs<>0 then raise exception 'A7 colisao em FK; setup recusado'; end if;
  end loop;
 end if;
 perform set_config('lebebe.a7_schema_hash',fingerprint,true);
end $contract$;
-- Digest apenas; nÃƒÂ£o retorna usuÃƒÂ¡rios, emails, mensagens ou IDs operacionais alheios.
select set_config('lebebe.a7_users_hash',(select md5(coalesce(string_agg(to_jsonb(u)::text,E'\n' order by u.id),''))
 from public.usuarios_permitidos u where u.id not in(select (a->>'operationalId')::uuid from jsonb_array_elements(current_setting('lebebe.a7_scope')::jsonb->'actors')a)),true);
do $refs$
declare s jsonb:=current_setting('lebebe.a7_scope')::jsonb; ids uuid[]; fk record; n bigint; total bigint:=0;
begin
 select array_agg((a->>'operationalId')::uuid) into ids from jsonb_array_elements(s->'actors')a;
 for fk in select cardinality(c.conkey) keycount,cardinality(c.confkey) refcount,n.nspname,r.relname,a.attname,ra.attname referenced
  from pg_constraint c join pg_class r on r.oid=c.conrelid join pg_namespace n on n.oid=r.relnamespace
  join pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[1]
  join pg_attribute ra on ra.attrelid=c.confrelid and ra.attnum=c.confkey[1]
  where c.contype='f' and c.confrelid='public.usuarios_permitidos'::regclass loop
  if fk.keycount<>1 or fk.refcount<>1 or fk.referenced<>'id' then raise exception 'A7 FK independente exige revisao'; end if;
  execute format('select count(*) from %I.%I where %I=any($1)',fk.nspname,fk.relname,fk.attname) into n using ids;
  total:=total+n;
 end loop;
 perform set_config('lebebe.a7_fk_residual',total::text,true);
end $refs$;
do $receipt$ begin perform set_config('lebebe.a7_output',(
with s as(select current_setting('lebebe.a7_scope')::jsonb j)
select jsonb_build_object('publicUsers',(select count(*) from public.usuarios_permitidos u,s,jsonb_array_elements(j->'actors')a where u.id=(a->>'operationalId')::uuid or lower(u.email)=a->>'email'),
 'authUsers',(select count(*) from auth.users u,s,jsonb_array_elements(j->'actors')a where u.id=(a->>'authId')::uuid or lower(u.email)=a->>'email'),
 'authSessions',(select count(*) from auth.sessions x,s,jsonb_array_elements(j->'actors')a where x.user_id=(a->>'authId')::uuid),
 'audits',(select count(distinct x.id) from public.auditoria_acessos x,s,jsonb_array_elements(j->'actors')a where lower(x.email)=a->>'email' or x.metadata->>'usuario_alvo_id'=a->>'operationalId'),
 'profileResidual',(select count(*) from public.app_perfis_acesso p,s where p.id=(j->>'profile')::uuid or p.chave=j->>'profileKey'),
 'reservas',(select count(*) from public.app_permissoes_homologacao r,s where r.perfil_id=(j->>'profile')::uuid
  or r.usuario_id in(select (a->>'operationalId')::uuid from jsonb_array_elements(j->'actors')a)
  or r.auth_id in(select (a->>'authId')::uuid from jsonb_array_elements(j->'actors')a)),
 'fkResidual',(current_setting('lebebe.a7_fk_residual'))::bigint,
 'schemaUnchanged',current_setting('lebebe.a7_schema_hash')=(select j->'preflight'->>'schemaHash' from s),
 'outsideUsersUnchanged',current_setting('lebebe.a7_users_hash')=(select j->'preflight'->>'baselineUsersHash' from s)))::text,false); end $receipt$;
commit;
-- ÃƒÅ¡ltimo statement: recibo somente apÃƒÂ³s COMMIT; GUC sem credenciais ÃƒÂ© limpa.
with outcome as materialized (select current_setting('lebebe.a7_output')::jsonb result),
 cleared as materialized (select set_config('lebebe.a7_output','',false) from outcome)
select outcome.result as limpeza_independente from outcome cross join cleared;
-- Esperado: contagens prÃƒÂ³prias/FKs zero, dois digests iguais. Metadados de FK e zero linhas
-- prÃƒÂ³prias precisam ser conferidos pelo Root; nÃƒÂ£o declara limpeza se qualquer etapa falhar.
