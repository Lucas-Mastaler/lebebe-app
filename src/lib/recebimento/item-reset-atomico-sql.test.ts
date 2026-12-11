import {afterAll,afterEach,beforeAll,beforeEach,describe,expect,it} from 'vitest'
import {existsSync,readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
const runtime=process.env.PRANCHETA_PGLITE_RUNTIME
type Row=Record<string,unknown>
type DB={exec:(s:string)=>Promise<unknown>;query:<T=Row>(s:string,a?:unknown[])=>Promise<{rows:T[]}>;close:()=>Promise<void>}
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`,rec=id(1),item=id(2),actor=id(9)
describe.skipIf(!runtime||!existsSync(runtime))('Reset item PG17.5: RLS/cap TX reais; identidade fixture',()=>{
 let db:DB
 const rows=async(s:string,a:unknown[]=[]) =>(await db.query(s,a)).rows
 const edit=(campos:unknown={volumes_por_item:3},r=rec,i=item)=>rows('select public.editar_recebimento_item_atomico($1,$2,$3) r',[r,i,campos])
 const owner=async(s:string)=>{await db.exec('reset role');try{await db.exec(s)}finally{await db.exec('set role authenticated')}}
 const snapshot=async()=>{await db.exec('reset role');const s:Row={};for(const t of ['recebimentos','recebimento_itens','recebimento_item_volumes','recebimento_pausas'])s[t]=await rows(`select * from public.${t} order by id`);s.caps=await rows('select * from recebimento_escritas_privado.resets order by item_id');await db.exec('set role authenticated');return s}
 const fail=async(fn:()=>Promise<unknown>,code:string)=>{await db.exec('savepoint falha');try{await expect(fn()).rejects.toMatchObject({code})}finally{await db.exec('rollback to falha;release falha')}}
 beforeAll(async()=>{
  const {PGlite}=await import(/* @vite-ignore */pathToFileURL(runtime!).href);db=await PGlite.create()
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
  grant usage on schema public,auth to authenticated,service_role,anon;
  create function auth.uid()returns uuid language sql as $$select current_setting('fixture.actor')::uuid$$;
  create function public.is_matic_user()returns boolean language sql as $$select coalesce(current_setting('fixture.allowed',true),'1')='1'$$;
  create table public.recebimentos(id uuid primary key,status text not null default 'aberto',timer_rodando boolean default false,timer_ultima_acao timestamptz,ultima_atividade_conferencia timestamptz,timer_segundos_totais integer default 120);
  create table public.recebimento_itens(id uuid primary key,recebimento_id uuid not null references public.recebimentos,volumes_por_item integer not null default 2,volumes_previstos_total integer not null default 6,volumes_recebidos_total integer not null default 2,corredor_final text,nivel_final text,prateleira_final text,divergencia_tipo text check(divergencia_tipo in('faltou','sobrou','avaria')or divergencia_tipo is null),divergencia_obs text,avaria_foto_url text);
  create table public.recebimento_item_volumes(id uuid primary key default gen_random_uuid(),recebimento_item_id uuid not null references public.recebimento_itens,volume_numero integer not null,qtd_prevista integer not null default 3,qtd_recebida integer not null default 1,unique(recebimento_item_id,volume_numero));
  create table public.recebimento_pausas(id uuid primary key default gen_random_uuid(),recebimento_id uuid not null references public.recebimentos,ultima_atividade timestamptz not null,inicio_pausa timestamptz not null,fim_pausa timestamptz not null,duracao_pausa_segundos integer not null,status text not null default 'pendente',decisao text,periodo_trabalhado_inicio timestamptz,periodo_trabalhado_fim timestamptz,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),constraint recebimento_pausas_gap_unico unique(recebimento_id,ultima_atividade));
  create function public.conferir_recebimento_item(uuid,uuid,integer,integer)returns jsonb language sql as $$select '{}'::jsonb$$;
  create function public.salvar_recebimento_os(uuid,text,jsonb)returns jsonb language sql as $$select '{}'::jsonb$$;`)
  for(const t of ['recebimentos','recebimento_itens','recebimento_item_volumes','recebimento_pausas']){
   await db.exec(`alter table public.${t} enable row level security;grant select,insert,update on public.${t} to authenticated;
    create policy ler on public.${t} for select to authenticated using(public.is_matic_user());
    create policy inserir on public.${t} for insert to authenticated with check(public.is_matic_user());
    create policy editar on public.${t} for update to authenticated using(public.is_matic_user()) with check(public.is_matic_user());
    create policy ativo on public.${t} as restrictive for all to authenticated using(coalesce(current_setting('fixture.active',true),'1')='1') with check(coalesce(current_setting('fixture.active',true),'1')='1');`)
  }
  await db.exec('grant delete on public.recebimento_item_volumes to authenticated') // ACL real DEV; sem policy DELETE inicial.
  await db.exec(readFileSync('supabase/migrations/20261210215358_recebimento_atividade_recalculo_atomicos.sql','utf8'))
  await db.exec(readFileSync('supabase/migrations/20261210220147_recebimento_item_reset_atomico.sql','utf8'))
 })
 afterAll(async()=>{await db?.close()})
 beforeEach(async()=>{await db.exec(`reset role;begin;truncate recebimento_escritas_privado.resets,public.recebimento_item_volumes,public.recebimento_itens,public.recebimento_pausas,public.recebimentos;set fixture.actor='${actor}';set fixture.allowed='1';set fixture.active='1';insert into public.recebimentos(id)values('${rec}'),('${id(7)}');insert into public.recebimento_itens(id,recebimento_id)values('${item}','${rec}');insert into public.recebimento_item_volumes(id,recebimento_item_id,volume_numero)values('${id(3)}','${item}',1),('${id(4)}','${item}',2);set role authenticated;`)})
 afterEach(async()=>{await db.exec('rollback')})
 it('reset3 reconstrói agrupamento real e zera cache/volumes/atividade na mesma TX',async()=>{
  expect((await edit())[0].r).toMatchObject({id:item,volumes_por_item:3,volumes_previstos_total:9,volumes_recebidos_total:0,pausa_criada:null})
  await db.exec('set constraints all immediate');const s=await snapshot();expect((s.recebimento_item_volumes as Row[]).sort((a,b)=>Number(a.volume_numero)-Number(b.volume_numero)).map(v=>[v.volume_numero,v.qtd_prevista,v.qtd_recebida])).toEqual([[1,3,0],[2,3,0],[3,3,0]])
  expect((s.recebimentos as Row[])[0].timer_rodando).toBe(true)
  expect(s.caps).toEqual([])
 })
 it('metadata sem reset preserva volumes e IDs existentes',async()=>{const a=await snapshot();expect((await edit({corredor_final:'C',divergencia_tipo:'faltou'}))[0].r).toMatchObject({corredor_final:'C',divergencia_tipo:'faltou'});const b=await snapshot();expect(b.recebimento_item_volumes).toEqual(a.recebimento_item_volumes);expect(b.caps).toEqual([])})
 it('vpi inalterado junto metadata não reseta contagens',async()=>{const a=await snapshot();await edit({volumes_por_item:2,nivel_final:'N'});expect((await snapshot()).recebimento_item_volumes).toEqual(a.recebimento_item_volumes)})
 it('vpi inalterado isolado mantém erro legado sem atividade',async()=>{const a=await snapshot();await fail(()=>edit({volumes_por_item:2}),'PT400');expect(await snapshot()).toEqual(a)})
 it('não altera item de outro recebimento',async()=>{const a=await snapshot();await fail(()=>edit({volumes_por_item:3},id(7)),'PT404');expect(await snapshot()).toEqual(a)})
 it.each(['fechado','cancelado'])('%s impede reset antes primeiro DELETE',async status=>{await owner(`update public.recebimentos set status='${status}' where id='${rec}'`);const a=await snapshot();await fail(()=>edit(),'PT409');expect(await snapshot()).toEqual(a)})
 for(const[tabela,evento]of [['recebimento_item_volumes','delete'],['recebimento_item_volumes','insert'],['recebimento_itens','update'],['recebimentos','update']] as const)it(`falha ${tabela}/${evento} reverte reset completo`,async()=>{
  await owner(`create function public.falhar()returns trigger language plpgsql as $$begin raise exception using errcode='23514',message='fixture';end$$;create trigger falhar before ${evento} on public.${tabela} for each row execute function public.falhar();`)
  const a=await snapshot();await fail(()=>edit(),'23514');expect(await snapshot()).toEqual(a)
 })
 for(const[tabela,evento]of [['recebimento_item_volumes','delete'],['recebimento_item_volumes','insert'],['recebimento_itens','update']] as const)it(`zero-row ${tabela}/${evento} não confirma sucesso`,async()=>{
  await owner(`create function public.ignorar()returns trigger language plpgsql as $$begin return null;end$$;create trigger ignorar before ${evento} on public.${tabela} for each row execute function public.ignorar();`)
  const a=await snapshot();await fail(()=>edit(),'PT503');expect(await snapshot()).toEqual(a)
 })
 it('DELETE sem cap própria continua negado mesmo com ACL DELETE',async()=>{const a=await snapshot();expect(await rows('delete from public.recebimento_item_volumes returning id')).toEqual([]);expect(await snapshot()).toEqual(a)})
 it('cap de outro ator não autoriza DELETE',async()=>{
  await rows('select recebimento_escritas_privado.abrir_reset($1,$2,3)',[rec,item]);await db.exec(`set fixture.actor='${id(8)}'`)
  expect(await rows('delete from public.recebimento_item_volumes returning id')).toEqual([])
 })
 it('restrição de usuário desativado continua acima da cap',async()=>{
  await rows('select recebimento_escritas_privado.abrir_reset($1,$2,3)',[rec,item]);await db.exec("set fixture.active='0'")
  expect(await rows('delete from public.recebimento_item_volumes returning id')).toEqual([])
 })
 it('prova diferida recusa cap sem rebuild completo e reverte efeitos',async()=>{
  const a=await snapshot();await fail(async()=>{await rows('select recebimento_escritas_privado.abrir_reset($1,$2,3)',[rec,item]);await db.exec('delete from public.recebimento_item_volumes;set constraints all immediate')},'PT409');expect(await snapshot()).toEqual(a)
 })
 it('prova diferida recusa alteração tardia após resultado da RPC',async()=>{
  const a=await snapshot();await fail(async()=>{await edit();await db.exec('update public.recebimento_item_volumes set qtd_recebida=1;set constraints all immediate')},'PT409');expect(await snapshot()).toEqual(a)
 })
 it('cap confirmada não autoriza DELETE numa transação seguinte',async()=>{
  await edit();await db.exec('commit;begin;set role authenticated');const a=await snapshot();expect(await rows('delete from public.recebimento_item_volumes returning id')).toEqual([]);expect(await snapshot()).toEqual(a)
 })
 it('Math.round agrupado é preservado na divisão não inteira',async()=>{await owner('update public.recebimento_itens set volumes_previstos_total=5');expect((await edit())[0].r).toMatchObject({volumes_previstos_total:9});await db.exec('set constraints all immediate')})
 it('cliente não injeta item/recebimento/totais através de campos',async()=>{const a=await snapshot();await fail(()=>edit({recebimento_id:id(7),volumes_recebidos_total:99}),'PT400');expect(await snapshot()).toEqual(a)})
 it.each(['anon','service_role'])('%s não usa mutator ou cria cap',async role=>{await db.exec(`set role ${role}`);await fail(()=>edit(),'42501');await fail(()=>rows('select recebimento_escritas_privado.abrir_reset($1,$2,3)',[rec,item]),'42501')})
})
