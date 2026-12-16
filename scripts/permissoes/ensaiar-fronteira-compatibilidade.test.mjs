// Compatibilidade da migration R02 com RPCs canonicas ja implantadas no DEV.
// PostgreSQL efemero, Auth/Matic/relogio sinteticos; nenhum efeito externo.
import { before, after, beforeEach, afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const read=p=>readFileSync(p,'utf8').replaceAll('\r\n','\n');
const migration=read('supabase/migrations/20261210213858_recebimento_fronteira_transacional.sql');
const fixture=execFileSync(process.execPath,['scripts/permissoes/ensaiar-fronteira-definitiva-recebimento.test.mjs','--emit-fixture'],{encoding:'utf8',maxBuffer:2_000_000});
const baseline=fixture.slice(0,fixture.indexOf("select set_config('lebebe.laboratorio_descartavel'"));
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const rec=id(6),item=id(7),ctx=id(8),cmd=id(9),pause=id(60);
const jwt=JSON.stringify({role:'authenticated',sub:id(2),session_id:id(3),email:'ator@example.invalid',exp:2208988800});
const beforeCut='2026-12-09T20:59:59Z',afterCut='2026-12-09T21:00:00Z';
const augment=`alter table public.nfe add numero_nf text,add peso_total numeric,add volumes_total integer;
 alter table public.nfe_itens add quantidade integer;
 alter table public.matic_sku add descricao text default '',add ativo boolean default true,add volumes_por_item integer default 1,add corredor_sugerido text,add nivel_sugerido text,add prateleira_sugerida text,add created_at timestamptz default now(),add updated_at timestamptz default now();
 create table public.nfe_assistencias(id uuid primary key,nfe_id uuid references public.nfe,os_oc_numero text);
 create table public.recebimento_os(id uuid primary key,recebimento_id uuid references public.recebimentos,os_numero text,volumes_previstos integer,volumes_recebidos integer,divergencia_tipo text,divergencia_obs text);
 create table public.recebimento_problemas_pendentes(id uuid primary key default gen_random_uuid(),recebimento_id uuid references public.recebimentos,descricao text not null);
 alter table public.recebimento_problemas_pendentes enable row level security;
 create policy p on public.recebimento_problemas_pendentes to authenticated using(public.is_matic_user())with check(public.is_matic_user());
 grant select,insert on public.recebimento_problemas_pendentes to authenticated;
 grant select on public.nfe,public.nfe_itens,public.recebimento_nfes,public.nfe_assistencias,public.recebimento_os,public.matic_sku to authenticated;
 grant insert,update on public.matic_sku to authenticated;grant update on public.nfe,public.recebimento_nfes,public.nfe_itens,public.recebimento_os,public.nfe_assistencias to authenticated;
 insert into public.recebimento_pausas(id,recebimento_id,ultima_atividade,inicio_pausa,fim_pausa,duracao_pausa_segundos)values('${pause}','${rec}','2026-12-09T18:00Z','2026-12-09T18:05Z','2026-12-09T18:20Z',900);`;
const sources=[
 ['supabase/migrations/20261210124444_recebimento_fechamento_com_pendencia.sql','create function public.fechar_recebimento_com_pendencia'],
 ['supabase/migrations/20261210165622_recebimento_finalizacao_snapshot_local.sql','create function public.ler_dados_finalizacao_recebimento'],
 ['supabase/migrations/20261210191534_controles_timer_pausas_recebimento_transacionais.sql','create function public.controlar_timer_recebimento'],
].map(([p,marker])=>{const s=read(p);return s.slice(s.indexOf(marker));}).join('\n');
const keys=['recebimento','links','itens','mapeamento_os','volumes','os','classificacao_itens','classificacao_sku','pausas','aprendizado','divergencias','codigos_divergencias','nfes','totais'];
describe('R02 instalacao, Snapshot, controles e reversao',()=>{
 let db,Factory;
 const rows=async(s,p=[])=>(await db.query(s,p)).rows;
 const owner=async s=>{await db.exec('reset role');await db.exec(s);await db.exec('set role authenticated');};
 const clock=async t=>owner(`select set_config('fixture.agora','${t}',true)`);
 const delta=()=>rows('select public.conferir_delta_recebimento_com_continuidade($1,$2,$3,$4,1,1)',[ctx,cmd,rec,item]);
 const state=async()=>{await db.exec('reset role');const s=(await rows(`select jsonb_build_object('pai',(select to_jsonb(r)from public.recebimentos r),'itens',(select jsonb_agg(to_jsonb(i))from public.recebimento_itens i),'volumes',(select jsonb_agg(to_jsonb(v))from public.recebimento_item_volumes v),'pausas',(select jsonb_agg(to_jsonb(p))from public.recebimento_pausas p),'sku',(select jsonb_agg(to_jsonb(s))from public.matic_sku s),'pendencias',(select jsonb_agg(to_jsonb(p))from public.recebimento_problemas_pendentes p),'operacoes',(select jsonb_agg(to_jsonb(o))from recebimento_continuidade_privado.operacoes o),'comandos',(select jsonb_agg(to_jsonb(c))from recebimento_continuidade_privado.comandos c)) s`))[0].s;await db.exec('set role authenticated');return s;};
 const snapshot=async()=>{const s={};for(const k of keys)s[k]=(await rows('select public.ler_dados_finalizacao_recebimento($1,$2,$3) r',[rec,k,k==='volumes'?item:null]))[0].r;return s;};
 const finish=async()=>rows('select public.finalizar_recebimento_local_validado($1,$2,120,false,null,null,null,$3::jsonb) r',[rec,beforeCut,JSON.stringify(await snapshot())]);
 before(async()=>{({PGlite:Factory}=await import(pathToFileURL(process.env.PRANCHETA_PGLITE_RUNTIME).href));db=new Factory();await db.exec(baseline+augment+sources+'\nbegin;'+migration+'\ncommit;');await db.exec("create or replace function recebimento_continuidade_privado.agora()returns timestamptz language sql volatile set search_path=''as $$select current_setting('fixture.agora')::timestamptz$$");});
 after(async()=>db?.close());
 beforeEach(async()=>db.exec(`begin;select set_config('fixture.agora','${beforeCut}',true);select set_config('laboratorio.matic','true',true);select set_config('request.jwt.claims','${jwt}',true);update recebimento_continuidade_privado.configuracao set habilitado=true;set role authenticated`));
 afterEach(async()=>db.exec('rollback;reset role'));
 for(const on of[false,true])it(`Snapshot e controles canonicos compativeis ${on?'ON dentro janela':'OFF'}`,async()=>{
  if(!on)await owner('update recebimento_continuidade_privado.configuracao set habilitado=false');
  await rows('select public.controlar_timer_recebimento($1,true)',[rec]);await rows('select public.controlar_timer_recebimento($1,false)',[rec]);
  await rows("select public.revisar_pausa_recebimento($1,$2,'trabalhando',null,null)",[rec,pause]);
  assert.deepEqual((await finish())[0].r,{status:'fechado'});assert.equal((await state()).pai.status,'fechado');
 });
 for(const op of['timer','pause','snapshot'])it(`${op} fora janela nao herda contexto delta e rollback integral`,async()=>{
  await delta();await db.exec('set constraints all immediate;set constraints all deferred');await clock(afterCut);const s=await state();await db.exec('savepoint deny');
  const action=op==='timer'?()=>rows('select public.controlar_timer_recebimento($1,true)',[rec]):op==='pause'?()=>rows("select public.revisar_pausa_recebimento($1,$2,'trabalhando',null,null)",[rec,pause]):finish;
  await assert.rejects(action,e=>e.code==='PT403');await db.exec('rollback to deny;release deny');assert.deepEqual(await state(),s);
 });
 it('reversao OFF conserva dados e caller4; wrapper anterior pode ser restaurado sem DROP',async()=>{
  await delta();await db.exec('set constraints all immediate;set constraints all deferred');await owner('update recebimento_continuidade_privado.configuracao set habilitado=false');const s=await state();
  const old=read('supabase/migrations/20261210184430_recebimento_timer_pausa_delta_atomicos.sql');await owner(old.slice(old.indexOf('create or replace function public.conferir_delta_recebimento_com_continuidade')));
  assert.deepEqual(await state(),s);await clock(afterCut);await rows('select public.conferir_recebimento_item($1,$2,1,1)',[rec,item]);assert.equal((await state()).volumes[0].qtd_recebida,2);
  await assert.rejects(delta,e=>e.code==='PT503');
 });
 for(const patch of["update recebimento_continuidade_privado.configuracao set habilitado=true",'alter table public.recebimentos disable row level security',"grant execute on function public.conferir_delta_recebimento_com_continuidade(uuid,uuid,uuid,uuid,integer,integer) to anon"])
 it(`preflight recusa drift sem instalar objetos: ${patch.split(' ').slice(0,4).join(' ')}`,async()=>{const d=new Factory();try{await d.exec(baseline);await d.exec('begin;'+patch);await assert.rejects(()=>d.exec(migration),e=>e.code==='P0001');await d.exec('rollback');assert.equal((await d.query("select to_regnamespace('recebimento_fronteira_privado') n")).rows[0].n,null);}finally{await d.close();}});
});


