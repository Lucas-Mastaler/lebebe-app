import { afterAll,afterEach,beforeAll,beforeEach,describe,expect,it } from 'vitest'
import { existsSync,readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { calcularEncerramentoPorInatividade } from './timer-activity'
const runtime=process.env.PRANCHETA_PGLITE_RUNTIME
const source=readFileSync('supabase/migrations/20261210215358_recebimento_atividade_recalculo_atomicos.sql','utf8')
type Row=Record<string,unknown>
type Banco={exec:(s:string)=>Promise<unknown>;query:<T=Row>(s:string,args?:unknown[])=>Promise<{rows:T[]}>;close:()=>Promise<void>}
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`,rec=id(1),item=id(2),at='2026-12-10T21:20:00.123Z'
describe.skipIf(!runtime||!existsSync(runtime))('Writers ordinários PG17.5: RPCs domínio reais, Auth/clock fixtures',()=>{
 let db:Banco
 const rows=async(s:string,a:unknown[]=[]) =>(await db.query(s,a)).rows
 const asOwner=async(s:string)=>{await db.exec('reset role');try{await db.exec(s)}finally{await db.exec('set role authenticated')}}
 const conferir=async(delta:number|null=1)=>rows('select public.conferir_recebimento_item_com_atividade($1,$2,$3,$4) r',[rec,item,delta===null?null:1,delta])
 const os=()=>rows("select public.salvar_recebimento_os_com_atividade($1,'1234',$2) r",[rec,{volumes_previstos:3,volumes_recebidos:1}])
 const recalc=()=>rows('select public.recalcular_recebimento_atomico($1) r',[rec])
 const poll=()=>rows('select public.verificar_inatividade_recebimento_atomica($1) r',[rec])
 const snapshot=async()=>{await db.exec('reset role');const s:Row={};for(const t of ['recebimentos','recebimento_itens','recebimento_item_volumes','recebimento_pausas','recebimento_os'])s[t]=await rows(`select * from public.${t} order by id`);await db.exec('set role authenticated');return s}
 const fail=async(fn:()=>Promise<unknown>,code:string)=>{await db.exec('savepoint negativo');try{await expect(fn()).rejects.toMatchObject({code})}finally{await db.exec('rollback to negativo;release negativo')}}
 beforeAll(async()=>{
  const {PGlite}=await import(/* @vite-ignore */pathToFileURL(runtime!).href);db=await PGlite.create()
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
  grant usage on schema public,auth to authenticated,service_role,anon;
  create function auth.uid()returns uuid language sql as $$select '${id(9)}'::uuid$$;
  create function public.is_matic_user()returns boolean language sql as $$select coalesce(current_setting('fixture.denied',true),'0')<>'1'$$;
  create table public.recebimentos(id uuid primary key,status text not null default 'aberto',data_fim timestamptz,timer_rodando boolean default true,timer_ultima_acao timestamptz default '2026-12-10T21:00Z',ultima_atividade_conferencia timestamptz default '2026-12-10T21:00Z',timer_segundos_totais integer default 120);
  create table public.recebimento_itens(id uuid primary key,recebimento_id uuid not null references public.recebimentos,volumes_por_item integer not null default 2,volumes_previstos_total integer not null default 6,volumes_recebidos_total integer not null default 0);
  create table public.recebimento_item_volumes(id uuid primary key,recebimento_item_id uuid not null references public.recebimento_itens,volume_numero integer not null,qtd_prevista integer not null default 3,qtd_recebida integer not null default 0,unique(recebimento_item_id,volume_numero));
  create table public.recebimento_os(id uuid primary key default gen_random_uuid(),recebimento_id uuid not null references public.recebimentos,os_numero text not null,volumes_previstos integer not null default 0,volumes_recebidos integer not null default 0,updated_at timestamptz not null default now(),created_at timestamptz not null default now(),divergencia_tipo text,divergencia_obs text,unique(recebimento_id,os_numero));
  create table public.recebimento_pausas(id uuid primary key default gen_random_uuid(),recebimento_id uuid not null references public.recebimentos,ultima_atividade timestamptz not null,inicio_pausa timestamptz not null,fim_pausa timestamptz not null,duracao_pausa_segundos integer not null,status text not null default 'pendente',decisao text,periodo_trabalhado_inicio timestamptz,periodo_trabalhado_fim timestamptz,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),constraint recebimento_pausas_gap_unico unique(recebimento_id,ultima_atividade));`)
  for(const t of ['recebimentos','recebimento_itens','recebimento_item_volumes','recebimento_pausas','recebimento_os'])await db.exec(`alter table public.${t} enable row level security;grant select,insert,update on public.${t} to authenticated;create policy fixture on public.${t} to authenticated using(public.is_matic_user()) with check(public.is_matic_user());`)
  await db.exec(readFileSync('supabase/migrations/20261103125021_recebimento_conferir_todos.sql','utf8'))
  await db.exec(readFileSync('supabase/migrations/20261209205740_salvar_recebimento_os_com_versao.sql','utf8'))
  await db.exec(source)
  expect(source.match(/pg_catalog\.clock_timestamp\(\)/g)).toHaveLength(2)
  await db.exec("create function public.fixture_now()returns timestamptz language plpgsql volatile as $$begin if current_setting('fixture.revoke',true)='1' then perform set_config('fixture.late_deny','1',true);end if;return current_setting('fixture.now')::timestamptz;end$$")
  const deterministic=source.slice(source.indexOf('create function recebimento_escritas_privado.registrar_atividade')).replaceAll('create function ','create or replace function ').replaceAll('pg_catalog.clock_timestamp()','public.fixture_now()')
  await db.exec(deterministic)
 })
 afterAll(async()=>{await db?.close()})
 beforeEach(async()=>{await db.exec(`begin;set fixture.now='${at}';insert into public.recebimentos(id)values('${rec}');insert into public.recebimento_itens(id,recebimento_id)values('${item}','${rec}');insert into public.recebimento_item_volumes(id,recebimento_item_id,volume_numero)values('${id(3)}','${item}',1),('${id(4)}','${item}',2);set role authenticated;`)})
 afterEach(async()=>{await db.exec('rollback')})
 it('delta/cache/atividade/pausa reais são atômicos',async()=>{
  const r=(await conferir())[0].r as Row;expect(r.item_total_recebido).toBe(1);expect(r.pausa_criada).toMatchObject({duracao_pausa_segundos:900,status:'pendente'})
  const s=await snapshot();expect((s.recebimentos as Row[])[0]).toMatchObject({timer_segundos_totais:420,timer_rodando:true})
 })
 it('conferir todos mantém configuração e cache sob mesmo lock',async()=>{const r=(await conferir(null))[0].r as Row;expect(r.item_total_recebido).toBe(6);expect((r.volumes as Row[]).map(v=>v.qtd_recebida)).toEqual([3,3]);expect(r.pausa_criada).not.toBeNull()})
 it('OS CAS real e atividade compartilham a transação',async()=>{expect((await os())[0].r).toMatchObject({os_numero:'1234',volumes_recebidos:1,pausa_criada:{status:'pendente'}})})
 for(const comando of [conferir,os])for(const tabela of ['recebimentos','recebimento_pausas'])it(`falha ${tabela} reverte domínio ${comando.name}`,async()=>{
  await asOwner(`create function public.falhar()returns trigger language plpgsql as $$begin raise exception using errcode='23514',message='fixture';end$$;create trigger falhar before ${tabela==='recebimentos'?'update':'insert'} on public.${tabela} for each row execute function public.falhar();`)
  const s=await snapshot();await fail(comando,'23514');expect(await snapshot()).toEqual(s)
 })
 for(const status of ['fechado','cancelado'])it(`${status} recusa domínio antes atividade`,async()=>{
  await asOwner(`update public.recebimentos set status='${status}'`);const s=await snapshot();await fail(conferir,'PT409');await fail(os,'PT409');expect(await snapshot()).toEqual(s)
 })
 it('RLS UPDATEzero no timer reverte conferência e pausa',async()=>{
  await asOwner("create policy negar on public.recebimentos as restrictive for update to authenticated using(coalesce(current_setting('fixture.late_deny',true),'0')<>'1');set fixture.revoke='1'");const s=await snapshot();await fail(conferir,'PT503');expect(await snapshot()).toEqual(s)
 })
 it('recálculo usa volumes atuais numa TX sem atividade/contexto',async()=>{
  await asOwner('update public.recebimento_item_volumes set qtd_recebida=2');expect((await recalc())[0].r).toMatchObject({itens_atualizados:1,erros:0});const s=await snapshot();expect((s.recebimento_itens as Row[])[0].volumes_recebidos_total).toBe(4);expect(s.recebimento_pausas).toEqual([]);expect((s.recebimentos as Row[])[0].timer_segundos_totais).toBe(120)
 })
 it('recálculo fresco pós-fecho permanece permitido sem reabrir timer',async()=>{
  await asOwner("update public.recebimentos set status='fechado',timer_rodando=false;update public.recebimento_item_volumes set qtd_recebida=1")
  expect((await recalc())[0].r).toMatchObject({itens_atualizados:1});const s=await snapshot();expect((s.recebimentos as Row[])[0]).toMatchObject({status:'fechado',timer_rodando:false});expect((s.recebimento_itens as Row[])[0].volumes_recebidos_total).toBe(2)
 })
 it('falha em um item do recálculo reverte todos anteriores',async()=>{
  await asOwner(`insert into public.recebimento_itens(id,recebimento_id,volumes_recebidos_total)values('${id(8)}','${rec}',99);update public.recebimento_item_volumes set qtd_recebida=1;create function public.segundo()returns trigger language plpgsql as $$begin if new.id='${id(8)}' then raise exception using errcode='23514',message='fixture';end if;return new;end$$;create trigger segundo before update on public.recebimento_itens for each row execute function public.segundo();`)
  const s=await snapshot();await fail(recalc,'23514');expect(await snapshot()).toEqual(s)
 })
 it('polling pausa no limite de5min, não no horário da consulta; replay não soma',async()=>{expect((await poll())[0].r).toBe(true);const s=await snapshot();expect((s.recebimentos as Row[])[0]).toMatchObject({timer_rodando:false,timer_segundos_totais:420});expect((await poll())[0].r).toBe(false);expect(await snapshot()).toEqual(s)})
 it('polling não cria pausa revisável, atividade ou contexto',async()=>{await poll();const s=await snapshot();expect(s.recebimento_pausas).toEqual([]);expect(new Date((s.recebimentos as Row[])[0].ultima_atividade_conferencia as string).toISOString()).toBe('2026-12-10T21:00:00.000Z')})
 for(const[marca,ultima]of [
  ['2026-12-10T21:10:00.123999Z','2026-12-10T21:15:00.123999Z'],
  ['2026-12-10T21:10:00.123Z','2026-12-10T21:15:00.124Z'],
  ['2026-12-10T21:19:00Z','2026-12-10T21:00:00Z'],
 ])it(`polling diferencial com helper real ${marca}/${ultima}`,async()=>{
  await asOwner(`update public.recebimentos set timer_ultima_acao='${marca}',ultima_atividade_conferencia='${ultima}'`)
  const esperado=calcularEncerramentoPorInatividade({timer_rodando:true,timer_segundos_totais:120,timer_ultima_acao:marca,ultima_atividade_conferencia:ultima},new Date(at))
  expect((await poll())[0].r).toBe(esperado.expirou);const s=await snapshot();const r=(s.recebimentos as Row[])[0];expect(r.timer_segundos_totais).toBe(esperado.timer_segundos_totais);expect(new Date(r.timer_ultima_acao as string).toISOString()).toBe(new Date(esperado.timer_ultima_acao).toISOString())
 })
 it.each(['anon','service_role'])('%s não executa writers',async role=>{await db.exec(`set role ${role}`);for(const f of [conferir,os,recalc,poll])await fail(f,'42501')})
 it('funções novas INVOKER sem ACL pública, nenhum privilégio DELETE concedido',async()=>{
  await db.exec('reset role');const a=await rows("select prosecdef,has_function_privilege('anon',oid,'execute') anon,has_function_privilege('authenticated',oid,'execute') app,has_function_privilege('service_role',oid,'execute') service from pg_proc where proname in('conferir_recebimento_item_com_atividade','salvar_recebimento_os_com_atividade','recalcular_recebimento_atomico','verificar_inatividade_recebimento_atomica')")
  expect(a).toHaveLength(4);for(const f of a)expect(f).toEqual({prosecdef:false,anon:false,app:true,service:false});expect((await rows("select has_table_privilege('authenticated','public.recebimento_item_volumes','delete') permitido"))[0].permitido).toBe(false)
 })
})
