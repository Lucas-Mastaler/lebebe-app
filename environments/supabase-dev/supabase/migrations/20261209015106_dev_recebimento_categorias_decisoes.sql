-- DEV ONLY: lwsahhiivxewvwlctppx. Never include this directory in a PROD push.
-- Incremental counterpart of the confirmed PROD table; no baseline replay or data.
-- Fail if a competing activity has created the table after the preflight.
create table public.recebimento_categorias_decisoes (
  descricao_normalizada text primary key,
  categoria text not null check (categoria in ('roupeiro','comoda','berco','cama','prateleira','mesa','painel','revisar')),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
alter table public.recebimento_categorias_decisoes enable row level security;
revoke all on public.recebimento_categorias_decisoes from public, anon, authenticated;
grant select, insert, update, delete on public.recebimento_categorias_decisoes to service_role;
