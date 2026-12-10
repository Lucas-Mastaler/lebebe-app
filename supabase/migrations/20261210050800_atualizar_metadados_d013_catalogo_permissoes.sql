-- Metadata D-013/D-026: corrige somente o texto preservado de CAP-047.
-- Não concede acesso nem altera versões, ativação, rotas, dependências ou modos.
do $metadata_d013$
declare
  v_entradas jsonb;
  v_anterior constant text := 'Preservar workflow, idempotência, estados, unidade, tokens de worker, confidencialidade e gates de fornecedor; não ampliar direitos de edição por role. A definição da carga funcional deve resolver a diferença intencional UI/API, sem presumir que botão oculto já era proibição de backend.';
  v_atual constant text := 'D-026: vendedores autorizados preservam RASCUNHO para Venda fechada; avanços posteriores exigem Gestão, Pós-venda ou Superadmin. Manter módulo/capacidade, perfil ativo, unidade, estado, versão, idempotência, fornecedor, custos e demais regras. Cancelamento e fechamento Decorisi têm capacidades próprias.';
begin
  if (select count(*) from public.app_permissoes
      where chave = 'pedidos_personalizados.status_alterar') <> 1 then
    raise exception using errcode = '22023', message = 'catalogo_d013_cardinalidade_invalida';
  end if;

  select entradas into strict v_entradas
  from public.app_permissoes
  where chave = 'pedidos_personalizados.status_alterar'
  for update;

  if jsonb_typeof(v_entradas) is distinct from 'array'
     or jsonb_array_length(v_entradas) <> 1 then
    raise exception using errcode = '22023', message = 'catalogo_d013_entradas_invalidas';
  end if;
  if (v_entradas -> 0) - 'regrasPreservadas' is distinct from
       '{"id":"CAP-047","modulo":"pedidos_personalizados_gestao","rota":"/pedidos-personalizados","dependencias":["pedidos_personalizados_gestao.visualizar"]}'::jsonb
     or jsonb_typeof(v_entradas -> 0 -> 'regrasPreservadas') is distinct from 'string'
     or (v_entradas -> 0 ->> 'regrasPreservadas') not in (v_anterior, v_atual) then
    raise exception using errcode = '22023', message = 'catalogo_d013_estrutura_ou_texto_invalido';
  end if;

  update public.app_permissoes
  set entradas = jsonb_set(v_entradas, '{0,regrasPreservadas}', to_jsonb(v_atual), false)
  where chave = 'pedidos_personalizados.status_alterar'
    and entradas -> 0 ->> 'regrasPreservadas' is distinct from v_atual;
end
$metadata_d013$;
