-- R-03: SELECT continua sujeito às policies existentes e ganha fronteira temporal.
-- OFF é compatível com o contrato anterior; não ativa configuração nem identidades.
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $preflight$
begin
 if current_user <> 'postgres' or to_regnamespace('recebimento_leitura_privado') is not null
   or exists(select 1 from pg_roles where rolname='recebimento_projecao_leitura')
   or not exists(select 1 from recebimento_continuidade_privado.configuracao where id and not habilitado)
   or to_regclass('recebimento_fronteira_privado.finalizacoes_tx') is null then
  raise exception 'Leitura temporal: pré-requisitos OFF/ausência/finalização divergentes';
 end if;
 if (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid=to_regprocedure('public.ler_dados_finalizacao_recebimento(uuid,text,uuid)'))
   is distinct from '97be3423f52629a96918ec7c0b1c7d60' then
  raise exception 'Leitura canônica de Snapshot divergente';
 end if;
 if exists(select 1 from (values ('recebimentos'),('recebimento_nfes'),('recebimento_itens'),('recebimento_item_volumes'),('recebimento_os'),('recebimento_pausas'),('recebimento_problemas_pendentes'),('nfe'),('nfe_itens'),('nfe_assistencias'),('matic_sku')) t(nome)
   where not exists(select 1 from pg_class c where c.oid=to_regclass('public.'||t.nome) and c.relrowsecurity and not c.relforcerowsecurity and c.relowner=(select oid from pg_roles where rolname='postgres'))) then
  raise exception 'Tabelas/RLS/owner da leitura divergentes';
 end if;
end $preflight$;

create schema recebimento_leitura_privado;
revoke all on schema recebimento_leitura_privado from public,anon,authenticated,service_role;
grant usage on schema recebimento_leitura_privado to authenticated;
-- Esta role só possui o nível authenticated e não pode fazer login ou ignorar
-- RLS. O cliente NÃO é seu membro; apenas a projeção fechada executa como ela.
create role recebimento_projecao_leitura nologin inherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant authenticated to recebimento_projecao_leitura;
grant recebimento_projecao_leitura to postgres;

-- Cópia exata INVOKER do leitor anterior. OFF conserva inclusive a RLS e ACL
-- efetivas do chamador, sem transformar o caminho legado em leitura de owner.
do $copy$
declare definicao text;
begin
 select pg_get_functiondef('public.ler_dados_finalizacao_recebimento(uuid,text,uuid)'::regprocedure) into definicao;
 if position('CREATE OR REPLACE FUNCTION public.ler_dados_finalizacao_recebimento(' in definicao) <> 1 then
  raise exception 'Definição canônica não reconhecida';
 end if;
 execute replace(definicao,'CREATE OR REPLACE FUNCTION public.ler_dados_finalizacao_recebimento(',
   'CREATE FUNCTION recebimento_leitura_privado.leitura_canonica(');
end $copy$;

create function recebimento_leitura_privado.piloto_ligado() returns boolean
language plpgsql volatile security definer set search_path='' as $$
declare ligado boolean;
begin
 select habilitado into ligado from recebimento_continuidade_privado.configuracao where id;
 if not found then raise sqlstate 'PT503' using message='configuracao_ausente'; end if;
 return ligado;
end $$;

create function recebimento_leitura_privado.finalizacao_da_transacao() returns uuid
language plpgsql volatile security definer set search_path='' set timezone='UTC' as $$
declare a jsonb; recebimento uuid;
begin
 -- Uma intenção privada factual, nunca GUC, cookie ou contexto genérico.
 a := recebimento_continuidade_privado.ator_atual();
 select c.recebimento into recebimento
 from recebimento_fronteira_privado.finalizacoes_tx c
 join recebimento_continuidade_privado.operacoes o on o.id=(c.contexto_antes->>'id')::uuid
 where c.tx=pg_current_xact_id_if_assigned()
   and (c.ator,c.auth_user,c.sessao)=((a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid)
   and (o.ator_id,o.auth_user_id,o.sessao_id,o.recebimento_id,o.perfil_id,o.epoch)=
     (c.ator,c.auth_user,c.sessao,c.recebimento,(a->>'perfil')::uuid,(a->>'epoch')::bigint)
   and o.revogado_em is null
   and (o.encerrado_em is null or c.pai_efeito)
   and ((o.origem_tipo='perfil' and exists(select 1 from public.app_janelas_acesso_perfil w where w.id=o.origem_id and w.perfil_id=o.perfil_id and w.ativo))
     or (o.origem_tipo='ampliacao' and exists(select 1 from public.app_janelas_acesso_usuario w where w.id=o.origem_id and w.usuario_id=o.ator_id and w.ativo and w.revogado_em is null)));
 return recebimento;
end $$;

-- NULL significa janela atual legítima/OFF; {} significa nenhum recebimento.
-- O InitPlan das policies calcula a lista uma vez por statement, sem cache
-- entre requests e sem conceder qualquer autorização a outra entidade.
create function recebimento_leitura_privado.recebimentos_permitidos() returns uuid[]
language plpgsql volatile security definer set search_path='' set timezone='UTC' as $$
declare ligado boolean; a jsonb; candidato uuid; permitidos uuid[]:='{}'; finalizando uuid;
begin
 select habilitado into ligado from recebimento_continuidade_privado.configuracao where id;
 if not found then raise sqlstate 'PT503' using message='configuracao_ausente'; end if;
 if not ligado then return null; end if;
 if recebimento_fronteira_privado.inicio_permitido() then return null; end if;
 a := recebimento_continuidade_privado.ator_atual();
 for candidato in select distinct o.recebimento_id from recebimento_continuidade_privado.operacoes o
   where (o.ator_id,o.auth_user_id,o.sessao_id,o.perfil_id,o.epoch)=
     ((a->>'ator')::uuid,(a->>'auth')::uuid,(a->>'sessao')::uuid,(a->>'perfil')::uuid,(a->>'epoch')::bigint)
     and o.encerrado_em is null and o.revogado_em is null
 loop
  if (recebimento_continuidade_privado.ler_retomada_recebimento(candidato)->>'permitido')='true' then
   permitidos := array_append(permitidos,candidato);
  end if;
 end loop;
 finalizando := recebimento_leitura_privado.finalizacao_da_transacao();
 if finalizando is not null and not(finalizando=any(permitidos)) then permitidos:=array_append(permitidos,finalizando); end if;
 return permitidos;
end $$;

create function recebimento_leitura_privado.itens_permitidos() returns uuid[]
language plpgsql volatile security definer set search_path='' as $$
declare recebimentos uuid[]; itens uuid[];
begin
 recebimentos:=recebimento_leitura_privado.recebimentos_permitidos();
 if recebimentos is null then return null; end if;
 select coalesce(array_agg(i.id order by i.id),'{}'::uuid[]) into itens from public.recebimento_itens i where i.recebimento_id=any(recebimentos);
 return itens;
end $$;

create function recebimento_leitura_privado.notas_permitidas() returns uuid[]
language plpgsql volatile security definer set search_path='' as $$
declare recebimentos uuid[]; notas uuid[];
begin
 recebimentos:=recebimento_leitura_privado.recebimentos_permitidos();
 if recebimentos is null then return null; end if;
 select coalesce(array_agg(distinct n.nfe_id order by n.nfe_id),'{}'::uuid[]) into notas from (
  select l.nfe_id from public.recebimento_nfes l where l.recebimento_id=any(recebimentos)
  union select ni.nfe_id from public.recebimento_itens i join public.nfe_itens ni on ni.id=i.nfe_item_id where i.recebimento_id=any(recebimentos)
 ) n;
 return notas;
end $$;

create function recebimento_leitura_privado.catalogo_bruto_permitido() returns boolean
language plpgsql volatile security definer set search_path='' as $$
declare ligado boolean;
begin
 select habilitado into ligado from recebimento_continuidade_privado.configuracao where id;
 if not found then raise sqlstate 'PT503' using message='configuracao_ausente'; end if;
 if not ligado then return true; end if;
 if recebimento_fronteira_privado.inicio_permitido() then return true; end if;
 -- O LOOP canônico de aprendizado precisa do catálogo na TX de Snapshot
 -- comprovada. Um contexto sozinho não libera SELECT bruto de matic_sku.
 return recebimento_leitura_privado.finalizacao_da_transacao() is not null;
end $$;

create function recebimento_leitura_privado.ler_snapshot_na_entidade(p_recebimento uuid,p_leitura text,p_item uuid) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare permitidos uuid[];
begin
 if not recebimento_leitura_privado.piloto_ligado() then
  raise sqlstate 'PT503' using message='piloto_desligado';
 end if;
 permitidos:=recebimento_leitura_privado.recebimentos_permitidos();
 if p_recebimento is null or (permitidos is not null and not(p_recebimento=any(permitidos))) then
  raise sqlstate 'PT403' using message='leitura_fora_da_entidade';
 end if;
 -- Projeção fechada já canônica, inclusive as duas referências globais
 -- necessárias à classificação. Não aceita SQL, tabela ou colunas do caller.
 return recebimento_leitura_privado.leitura_canonica(p_recebimento,p_leitura,p_item);
end $$;

create or replace function public.ler_dados_finalizacao_recebimento(p_recebimento uuid,p_leitura text,p_item uuid default null)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare ligado boolean;
begin
 ligado:=recebimento_leitura_privado.piloto_ligado();
 if not ligado then return recebimento_leitura_privado.leitura_canonica(p_recebimento,p_leitura,p_item); end if;
 return recebimento_leitura_privado.ler_snapshot_na_entidade(p_recebimento,p_leitura,p_item);
end $$;

do $policies$
declare alvo record;
begin
 for alvo in select * from (values
  ('recebimentos','id','recebimentos_permitidos'),
  ('recebimento_nfes','recebimento_id','recebimentos_permitidos'),
  ('recebimento_itens','recebimento_id','recebimentos_permitidos'),
  ('recebimento_os','recebimento_id','recebimentos_permitidos'),
  ('recebimento_pausas','recebimento_id','recebimentos_permitidos'),
  ('recebimento_problemas_pendentes','recebimento_id','recebimentos_permitidos'),
  ('recebimento_item_volumes','recebimento_item_id','itens_permitidos'),
  ('nfe','id','notas_permitidas'),('nfe_itens','nfe_id','notas_permitidas'),('nfe_assistencias','nfe_id','notas_permitidas')
 ) t(tabela,coluna,funcao)
 loop
  execute format('create policy recebimento_leitura_temporal on public.%I as restrictive for select to authenticated using(coalesce((select recebimento_leitura_privado.%I()) @> array[%I],true))',alvo.tabela,alvo.funcao,alvo.coluna);
 end loop;
end $policies$;
create policy recebimento_leitura_temporal on public.matic_sku as restrictive for select to authenticated
 using(current_user='recebimento_projecao_leitura' or (select recebimento_leitura_privado.catalogo_bruto_permitido()));

-- Trocar apenas o owner da projeção: as policies originais continuam valendo
-- durante suas leituras. Não usar owner postgres/BYPASSRLS para ler domínio.
grant create on schema recebimento_leitura_privado to recebimento_projecao_leitura;
alter function recebimento_leitura_privado.ler_snapshot_na_entidade(uuid,text,uuid) owner to recebimento_projecao_leitura;
revoke create on schema recebimento_leitura_privado from recebimento_projecao_leitura;

revoke all on all functions in schema recebimento_leitura_privado from public,anon,authenticated,service_role;
grant execute on function recebimento_leitura_privado.leitura_canonica(uuid,text,uuid),
 recebimento_leitura_privado.piloto_ligado(),
 recebimento_leitura_privado.recebimentos_permitidos(),recebimento_leitura_privado.itens_permitidos(),
 recebimento_leitura_privado.notas_permitidas(),recebimento_leitura_privado.catalogo_bruto_permitido(),
 recebimento_leitura_privado.ler_snapshot_na_entidade(uuid,text,uuid) to authenticated;
-- finalizacao_da_transacao permanece somente owner; nenhum cliente recebe
-- SELECT de intenções/contextos/Auth, nem permissão nova de escrita.
