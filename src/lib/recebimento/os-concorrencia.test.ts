import { beforeAll, afterAll, beforeEach, afterEach, describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const runtime = process.env.PRANCHETA_PGLITE_RUNTIME
const rec = '00000000-0000-4000-8000-000000000001'
type Banco = { exec:(sql:string)=>Promise<unknown>;query:<T=Record<string,unknown>>(sql:string,args?:unknown[])=>Promise<{rows:T[]}>;close:()=>Promise<void> }
let db: Banco

describe.skipIf(!runtime || !existsSync(runtime))('OS: versão esperada, whitelist e transação SQL', () => {
  beforeAll(async () => {
    const { PGlite } = await import(/* @vite-ignore */ pathToFileURL(runtime!).href)
    db = new PGlite() as Banco
    // Contrato mínimo conferido no MCP DEV: mesmas chaves/tipos e RLS.
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create schema auth;
      create function auth.uid() returns uuid language sql stable as $$select '${rec}'::uuid$$;
      create function public.is_matic_user() returns boolean language sql stable as $$select current_setting('teste.matic',true)='sim'$$;
      grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;
      create table public.recebimentos(id uuid primary key,status text not null);
      create table public.recebimento_os(id uuid primary key default gen_random_uuid(),recebimento_id uuid not null references public.recebimentos(id),os_numero text not null,
        volumes_previstos integer not null,volumes_recebidos integer not null,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
        divergencia_tipo text check(divergencia_tipo in ('faltou','sobrou','avaria')),divergencia_obs text,unique(recebimento_id,os_numero));
      alter table public.recebimentos enable row level security;alter table public.recebimento_os enable row level security;
      create policy matic on public.recebimentos for all using(public.is_matic_user()) with check(public.is_matic_user());
      create policy matic on public.recebimento_os for all using(public.is_matic_user()) with check(public.is_matic_user());
      grant select,insert,update on public.recebimentos,public.recebimento_os to authenticated;
      insert into public.recebimentos values('${rec}','aberto');`)
    await db.exec(readFileSync('supabase/migrations/20261209205740_salvar_recebimento_os_com_versao.sql','utf8'))
  },30_000)
  afterAll(async () => { if (db) await db.close() })
  beforeEach(async () => { await db.exec("begin;set role authenticated;set teste.matic='sim'") })
  afterEach(async () => { await db.exec('rollback;reset role') })
  const salvar = async (dados: Record<string,unknown>, id=rec) => (await db.query<{ os:Record<string,unknown> }>(
    'select public.salvar_recebimento_os($1,$2,$3::jsonb) os',[id,'os-vol-sintetico',JSON.stringify(dados)],
  )).rows[0].os
  const novo = { volumes_previstos:5, volumes_recebidos:1, atualizado_em_esperado:null, volumes_recebidos_esperado:0 }

  it('nega execução anônima sem ampliar ACL de tabela ou função',async () => {
    await db.exec('set role anon')
    await expect(salvar(novo)).rejects.toMatchObject({code:'42501'})
  })
  it('preserva a whitelist mesmo para usuário autenticado',async () => {
    await db.exec("set teste.matic='nao'")
    await expect(salvar(novo)).rejects.toMatchObject({code:'PT403'})
  })
  it('não cria tracking em recebimento ausente',async () => {
    await expect(salvar(novo,'00000000-0000-4000-8000-000000000099')).rejects.toMatchObject({code:'PT404'})
  })
  it('não altera recebimento fechado',async () => {
    await db.exec(`update public.recebimentos set status='fechado' where id='${rec}'`)
    await expect(salvar(novo)).rejects.toMatchObject({code:'PT409'})
  })
  it('cria tracking e mantém absoluto, referências e timestamp confirmado',async () => {
    expect(await salvar(novo)).toMatchObject({recebimento_id:rec,os_numero:'os-vol-sintetico',volumes_previstos:5,volumes_recebidos:1,updated_at:expect.any(String)})
  })
  it('dois clientes com a mesma ausência esperada não sobrescrevem a criação',async () => {
    await salvar(novo)
    await expect(salvar({...novo,volumes_recebidos:2})).rejects.toMatchObject({code:'PT409'})
  })
  it('rejeita segunda gravação com a mesma versão após primeira confirmada',async () => {
    const atual = await salvar(novo)
    const payload={volumes_previstos:5,volumes_recebidos:2,volumes_recebidos_esperado:1,atualizado_em_esperado:atual.updated_at}
    const salvo=await salvar(payload)
    expect(salvo.volumes_recebidos).toBe(2)
    expect(salvo.updated_at).not.toEqual(atual.updated_at)
    await expect(salvar({...payload,volumes_recebidos:3})).rejects.toMatchObject({code:'PT409'})
  })
  it('recusa snapshot que esperava tracking excluído',async () => {
    await expect(salvar({...novo,atualizado_em_esperado:'2026-12-09T10:00:00Z'})).rejects.toMatchObject({code:'PT409'})
  })
  it('preserva divergência quando ausente do payload e permite limpar explicitamente',async () => {
    const atual=await salvar({...novo,divergencia_tipo:'faltou',divergencia_obs:'Sintético'})
    const salvo=await salvar({volumes_previstos:5,volumes_recebidos:2,atualizado_em_esperado:atual.updated_at})
    expect(salvo).toMatchObject({divergencia_tipo:'faltou',divergencia_obs:'Sintético'})
    expect(await salvar({volumes_previstos:5,volumes_recebidos:2,atualizado_em_esperado:salvo.updated_at,divergencia_tipo:null,divergencia_obs:null})).toMatchObject({divergencia_tipo:null,divergencia_obs:null})
  })
  it('mantém compatibilidade explícita dos clientes legados sem precondição',async () => {
    await salvar(novo)
    expect(await salvar({volumes_previstos:5,volumes_recebidos:3})).toMatchObject({volumes_recebidos:3})
  })
  it('permissão de divergência isolada não pode alterar a quantidade',async () => {
    const atual=await salvar(novo)
    await expect(salvar({volumes_previstos:5,volumes_recebidos:4,atualizado_em_esperado:atual.updated_at,somente_divergencia:true,divergencia_tipo:'faltou'})).rejects.toMatchObject({code:'PT403'})
  })
  it('permissão de divergência isolada preserva quantidade e pode anotar o problema',async () => {
    const atual=await salvar(novo)
    expect(await salvar({volumes_previstos:5,volumes_recebidos:1,atualizado_em_esperado:atual.updated_at,somente_divergencia:true,divergencia_tipo:'faltou'})).toMatchObject({volumes_recebidos:1,divergencia_tipo:'faltou'})
  })
  it('falha de constraint não deixa alteração parcial dos volumes',async () => {
    const atual=await salvar(novo)
    await db.exec('savepoint falha')
    await expect(salvar({volumes_previstos:5,volumes_recebidos:4,atualizado_em_esperado:atual.updated_at,divergencia_tipo:'invalido'})).rejects.toMatchObject({code:'23514'})
    await db.exec('rollback to savepoint falha')
    expect((await db.query('select volumes_recebidos from public.recebimento_os')).rows).toEqual([{volumes_recebidos:1}])
  })
})
