-- R03: PostgREST GET usa transação READ ONLY. Leitores consultam os mesmos
-- fatos/gates sem SELECT FOR locks; writers continuam usando os originais.
-- A revogação confirmada aparece no próximo statement/request. Nenhuma leitura
-- reserva autorização para uma escrita posterior: o writer revalida sob locks.
set local lock_timeout='5s';
set local statement_timeout='60s';
do $preflight$
begin
 if current_user<>'postgres' or not exists(select 1 from recebimento_continuidade_privado.configuracao where id and not habilitado)
 or to_regprocedure('recebimento_leitura_privado.recebimentos_permitidos()') is null
 or to_regprocedure('recebimento_leitura_privado.ator_atual()') is not null then
  raise exception 'Leitura GET: pré-requisitos OFF/leitura/ausência divergentes';
 end if;
end $preflight$;

-- Copiar a implementação revisada, não reconstruir parcialmente seus gates.
-- Hashes sem CR confirmados via MCP DEV antes da alteração. A transformação
-- aceita somente os locks esperados e o roteamento explícito entre os leitores.
do $copias$
declare alvo record; definicao text; corpo text; novo text;
begin
 for alvo in select * from (values
  ('recebimento_continuidade_privado','ator_atual','','7ad9d06e7385955fad38bbd16da47977',11),
  ('recebimento_fronteira_privado','inicio_permitido','','2cde18a11bacc48160dc569609441734',3),
  ('recebimento_continuidade_privado','ler_retomada_recebimento','uuid','57a7188286543a239075a69e431b3626',0)
 )t(esquema,nome,args,hash,locks)
 loop
  select replace(p.prosrc,chr(13),''),pg_get_functiondef(p.oid) into corpo,definicao
  from pg_proc p where p.oid=to_regprocedure(format('%I.%I(%s)',alvo.esquema,alvo.nome,alvo.args));
  if md5(corpo) is distinct from alvo.hash
    or (select count(*) from regexp_matches(corpo,' for (share|update)','gi'))<>alvo.locks then
   raise exception 'Leitura GET: origem/hash/locks divergentes %',alvo.nome;
  end if;
  novo:=replace(definicao,'CREATE OR REPLACE FUNCTION '||alvo.esquema||'.'||alvo.nome||'(',
    'CREATE FUNCTION recebimento_leitura_privado.'||alvo.nome||'(');
  novo:=regexp_replace(novo,' for (share|update)','','gi');
  novo:=replace(novo,'recebimento_continuidade_privado.ator_atual()','recebimento_leitura_privado.ator_atual()');
  if novo=definicao then raise exception 'Leitura GET: cópia não transformada';end if;
  execute novo;
 end loop;
end $copias$;

do $rotear$
declare nome text; definicao text;
begin
 foreach nome in array array['recebimentos_permitidos','finalizacao_da_transacao','catalogo_bruto_permitido'] loop
  select pg_get_functiondef(to_regprocedure('recebimento_leitura_privado.'||nome||'()')) into definicao;
  if definicao is null then raise exception 'Leitor temporal ausente';end if;
  definicao:=replace(definicao,'recebimento_fronteira_privado.inicio_permitido()', 'recebimento_leitura_privado.inicio_permitido()');
  definicao:=replace(definicao,'recebimento_continuidade_privado.ator_atual()', 'recebimento_leitura_privado.ator_atual()');
  definicao:=replace(definicao,'recebimento_continuidade_privado.ler_retomada_recebimento(', 'recebimento_leitura_privado.ler_retomada_recebimento(');
  execute definicao;
 end loop;
end $rotear$;

revoke all on function recebimento_leitura_privado.ator_atual(),recebimento_leitura_privado.inicio_permitido(),
 recebimento_leitura_privado.ler_retomada_recebimento(uuid) from public,anon,authenticated,service_role;
-- Sem grant dos novos helpers: somente os leitores fechados SECURITY DEFINER
-- já existentes chamam as cópias. A role de projeção também passa por eles.

