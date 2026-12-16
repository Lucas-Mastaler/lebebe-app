-- EXCLUSIVO DEV lwsahhiivxewvwlctppx. Preparado localmente; execução remota só pelo agente principal.
-- Fixtures sem Auth/convite. Não altera conta real, modo funcional, módulo ou schema.
-- RO após AMBOS os requests encerrarem. Não concluir concorrência só por 200/409.
with meta as(select descricao::jsonb m from public.app_perfis_acesso where id='79b05c36-4e7f-4739-839e-474f29e6cc5b' and chave='con001_lock_79b05c36'),
relatos as(select m,m#>'{resultados,a}' a,m#>'{resultados,b}' b from meta),
medidas as(select *,
  (a->>'pid')::int<>(b->>'pid')::int pids_distintos,
  (a->>'inicio_sql')::timestamptz<(b->>'fim_sql')::timestamptz and (b->>'inicio_sql')::timestamptz<(a->>'fim_sql')::timestamptz overlap_sql,
  (b->>'rpc_inicio')::timestamptz>(a->>'lock_pai_obtido')::timestamptz and (b->>'rpc_inicio')::timestamptz<(a->>'rpc_inicio')::timestamptz b_entrou_durante_hold_a,
  (select count(*) from public.app_permissoes_perfil where perfil_id='79b05c36-4e7f-4739-839e-474f29e6cc5b') escritas,
  (select count(*) from public.app_auditoria_permissoes where entidade_id='79b05c36-4e7f-4739-839e-474f29e6cc5b') audits,
  (select count(*) from public.app_auditoria_permissoes where entidade_id='79b05c36-4e7f-4739-839e-474f29e6cc5b' and ator_usuario_id in ('c54c03d4-a734-4828-a2c7-2b7eef48bac3','b2f0ec01-0219-475d-9978-1c0c5fa2c5c9') and acao='atualizar_permissoes_perfil' and metadata->>'revisao_antes'=m->>'revisao_inicial') audits_validos
from relatos)
select jsonb_build_object('resultado_a',a,'resultado_b',b,'pids_distintos',coalesce(pids_distintos,false),'overlap_sql',coalesce(overlap_sql,false),
 'b_entrou_durante_hold_a',coalesce(b_entrou_durante_hold_a,false),'escritas',escritas,'audits',audits,
 'cas_coerente',coalesce(escritas=1 and audits=1 and audits_validos=1 and ((a->>'http_equivalente'='200' and b->>'http_equivalente'='409') or (a->>'http_equivalente'='409' and b->>'http_equivalente'='200')),false),
 'lock_concorrente_demonstrado',coalesce(escritas=1 and audits=1 and audits_validos=1 and pids_distintos and overlap_sql and b_entrou_durante_hold_a and a->>'http_equivalente'='200' and b->>'http_equivalente'='409' and (b->>'duracao_rpc_ms')::numeric>=500 and (b->>'rpc_fim')::timestamptz>(a->>'rpc_fim')::timestamptz,false),
 'limite','Sem PIDs distintos, overlap e espera medida: apenas CAS serial/inconclusivo; não alegar row lock concorrente.') as verificacao from medidas;
