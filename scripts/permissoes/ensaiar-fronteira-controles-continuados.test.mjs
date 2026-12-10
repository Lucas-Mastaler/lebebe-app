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
if(process.argv.includes('--emit-fixture'))process.stdout.write(baseline+augment+sources+'\nbegin;'+migration+'\n'+read('supabase/migrations/20261210214848_recebimento_controles_continuidade_entidade.sql')+'\ncommit;'+"create or replace function recebimento_continuidade_privado.agora()returns timestamptz language sql volatile set search_path=''as $$select current_setting('fixture.agora')::timestamptz$$;");
else describe('R03 controles por entidade e sessao',()=>{
 let db,Factory;
 const rows=async(s,p=[])=>(await db.query(s,p)).rows;
 const owner=async s=>{await db.exec('reset role');await db.exec(s);await db.exec('set role authenticated');};
 const clock=async t=>owner(`select set_config('fixture.agora','${t}',true)`);
 const delta=()=>rows('select public.conferir_delta_recebimento_com_continuidade($1,$2,$3,$4,1,1)',[ctx,cmd,rec,item]);
 const state=async()=>{await db.exec('reset role');const s=(await rows(`select jsonb_build_object('pai',(select to_jsonb(r)from public.recebimentos r where id='00000000-0000-4000-8000-000000000006'),'pais',(select jsonb_agg(to_jsonb(r)order by id)from public.recebimentos r),'itens',(select jsonb_agg(to_jsonb(i))from public.recebimento_itens i),'volumes',(select jsonb_agg(to_jsonb(v))from public.recebimento_item_volumes v),'pausas',(select jsonb_agg(to_jsonb(p))from public.recebimento_pausas p),'sku',(select jsonb_agg(to_jsonb(s))from public.matic_sku s),'pendencias',(select jsonb_agg(to_jsonb(p))from public.recebimento_problemas_pendentes p),'operacoes',(select jsonb_agg(to_jsonb(o))from recebimento_continuidade_privado.operacoes o),'comandos',(select jsonb_agg(to_jsonb(c))from recebimento_continuidade_privado.comandos c)) s`))[0].s;await db.exec('set role authenticated');return s;};
 before(async()=>{({PGlite:Factory}=await import(pathToFileURL(process.env.PRANCHETA_PGLITE_RUNTIME).href));db=new Factory();await db.exec(baseline+augment+sources+'\nbegin;'+migration+'\ncommit;');await db.exec('begin;'+read('supabase/migrations/20261210214848_recebimento_controles_continuidade_entidade.sql')+'\ncommit;');await db.exec("create or replace function recebimento_continuidade_privado.agora()returns timestamptz language sql volatile set search_path=''as $$select current_setting('fixture.agora')::timestamptz$$");});
 after(async()=>db?.close());
 beforeEach(async()=>db.exec(`begin;select set_config('fixture.agora','${beforeCut}',true);select set_config('laboratorio.matic','true',true);select set_config('request.jwt.claims','${jwt}',true);update recebimento_continuidade_privado.configuracao set habilitado=true;set role authenticated`));
 afterEach(async()=>db.exec('rollback;reset role'));

 const start=async()=>{await delta();await db.exec('set constraints all immediate;set constraints all deferred');await clock(afterCut);};
 const timer=running=>rows('select public.controlar_timer_recebimento_com_continuidade($1,$2) r',[rec,running]);
 const review=(decision='trabalhando',begin=null,end=null)=>rows('select public.revisar_pausa_recebimento_com_continuidade($1,$2,$3,$4,$5) r',[rec,pause,decision,begin,end]);
 const deny=async(fn,code='PT403')=>{const s=await state();await db.exec('savepoint denied');await assert.rejects(fn,e=>e.code===code);await db.exec('rollback to denied;release denied');assert.deepEqual(await state(),s);};
 for(const running of[true,false])it(`timer${running} continua somente entidade iniciada apos corte`,async()=>{await start();const r=(await timer(running))[0].r;assert.equal(r.timer_rodando,running);await db.exec('set constraints all immediate');await db.exec('reset role');assert.equal((await rows('select count(*)::int n from recebimento_fronteira_privado.controles'))[0].n,0);await db.exec('set role authenticated');});
 for(const decision of['trabalhando','pausado','editado'])it(`revisao${decision} usa mesma entidade sem criar contexto`,async()=>{await start();const before=await state();const r=(await review(decision,decision==='editado'?'2026-12-09T18:06:00.000Z':null,decision==='editado'?'2026-12-09T18:10:00.000Z':null))[0].r;assert.equal(r.decisao,decision);await db.exec('set constraints all immediate');assert.equal((await state()).comandos.length,before.comandos.length);});
 for(const which of['timer','pause'])it(`${which} fora horario sem efeito inicial negado`,async()=>{await clock(afterCut);await deny(which==='timer'?()=>timer(true):review);});
 for(const patch of[
  `update recebimento_continuidade_privado.operacoes set revogado_em='${afterCut}'`,
  `update public.app_janelas_acesso_perfil set ativo=false`,
  `update public.usuarios_permitidos set ativo=false`,
  `update public.app_permissoes_perfil set permitido=false`,
  `delete from auth.sessions`,
 ])it(`revogacao impede ambos controles: ${patch.split(' ').slice(0,3).join(' ')}`,async()=>{await start();await owner(patch);await deny(()=>timer(true));await deny(review);});
 it('outra sessao legitima nao herda contexto',async()=>{await start();await owner(`insert into auth.sessions values('${id(61)}','${id(2)}',null);select set_config('request.jwt.claims','${jwt.replace(id(3),id(61))}',true)`);await deny(()=>timer(true));await deny(review);});
 it('outra entidade aberta nao herda contexto',async()=>{await start();await owner(`insert into public.recebimentos(id,periodo_inicio,periodo_fim,criado_por,numero_recebimento)values('${id(62)}','2026-12-09','2026-12-09','${id(2)}',2)`);await deny(()=>rows('select public.controlar_timer_recebimento_com_continuidade($1,true)',[id(62)]));});
 it('GUCs e contexto delta nao autorizam timer direto',async()=>{await start();await rows("select set_config('recebimento_continuidade.contexto',$1,true),set_config('recebimento_continuidade.comando',$2,true)",[ctx,cmd]);await deny(()=>rows("update public.recebimentos set timer_rodando=false where id=$1",[rec]));});
 it('cap de timer nao autoriza metadados ou status arbitrarios',async()=>{await start();await rows("select recebimento_fronteira_privado.preparar_controle($1,'timer',true,null,null,null,null)",[rec]);await deny(()=>rows("update public.recebimentos set obs='tentativa' where id=$1",[rec]));});
 it('RETURN NULL posterior ao BEFORE nao fabrica efeito, COMMIT reverte tudo',async()=>{
  await db.exec('rollback;reset role');await db.exec(`create function public.fixture_controle_null()returns trigger language plpgsql as $$begin return null;end$$;create trigger zzz_fixture_controle_null before update on public.recebimentos for each row execute function public.fixture_controle_null()`);
  // Prepara contexto factual antes do trigger que simula falha do writer.
  await db.exec('drop trigger zzz_fixture_controle_null on public.recebimentos');
  await db.exec(`begin;select set_config('fixture.agora','${beforeCut}',true);select set_config('laboratorio.matic','true',true);select set_config('request.jwt.claims','${jwt}',true);update recebimento_continuidade_privado.configuracao set habilitado=true;set role authenticated`);await start();
  await owner('create trigger zzz_fixture_controle_null before update on public.recebimentos for each row execute function public.fixture_controle_null()');
  await deny(()=>timer(false),'PT503');
 });
 it('preparar sem efeito impede COMMIT real e remove toda capacidade por rollback',async()=>{await start();const initial=await state();await rows("select recebimento_fronteira_privado.preparar_controle($1,'timer',false,null,null,null,null)",[rec]);await assert.rejects(()=>db.exec('commit'),e=>e.code==='PT409');await db.exec('rollback');
  // O contexto/delta deste caso tambem estavam na TX abortada; nenhum efeito sobreviveu.
  await db.exec('begin;set role authenticated');const final=await state();assert.equal(final.comandos,null);assert.equal(initial.comandos.length,1);
 });
 it('compatibilidade dentro janela sem novo contexto',async()=>{await timer(true);await timer(false);await review();assert.equal((await state()).comandos,null);});
 it('coreOFF nega wrappers503 inclusive com callerHTTP ativado; canonica antiga preservada',async()=>{await owner('update recebimento_continuidade_privado.configuracao set habilitado=false');await deny(()=>timer(true),'PT503');await deny(review,'PT503');await clock(afterCut);await rows('select public.controlar_timer_recebimento($1,true)',[rec]);});
 it('sessao expira antes COMMIT e rollback completo',async()=>{await start();await timer(false);await owner(`update auth.sessions set not_after='${afterCut}'`);await assert.rejects(()=>db.exec('set constraints all immediate'),e=>e.code==='PT403');});

 it('SA ativo/Matic ON sem perfil preserva controle canonico fora corte',async()=>{await owner("update public.usuarios_permitidos set role='superadmin';delete from public.app_usuarios_perfis");await clock(afterCut);await timer(true);await review();assert.equal((await state()).comandos,null);});
 it('OFF recupera callers antigos sem restaurar dados nem conceder novos wrappers',async()=>{await start();const s=await state();await owner('update recebimento_continuidade_privado.configuracao set habilitado=false');await deny(()=>timer(true),'PT503');await deny(review,'PT503');await rows('select public.controlar_timer_recebimento($1,false)',[rec]);await rows("select public.revisar_pausa_recebimento($1,$2,'trabalhando',null,null)",[rec,pause]);assert.equal((await state()).comandos.length,s.comandos.length);});
 it('NOOP legitimo nao fabrica atividade nem contexto novo',async()=>{await start();await owner('update public.recebimentos set timer_rodando=false');const s=await state();await timer(false);await db.exec('set constraints all immediate');assert.deepEqual(await state(),s);});
 it('RLS de dominio continua autoridade e erro nao deixa cadeia parcial',async()=>{await start();await owner("create policy fixture_controle_deny on public.recebimentos as restrictive for update to authenticated using(false)");await deny(()=>timer(false),'PT404');});
 it('wrappers mantem corpos canonicos exceto referencia privada e delegacao',async()=>{for(const name of['controlar_timer_recebimento','revisar_pausa_recebimento']){
  const original=(await rows('select prosrc from pg_proc where proname=$1',[name]))[0].prosrc;
  let continued=(await rows('select prosrc from pg_proc where proname=$1',[name+'_com_continuidade']))[0].prosrc;
  continued=continued.replace('referencia_controle timestamptz;','').replace(/ referencia_controle:=recebimento_fronteira_privado\.preparar_controle\([^;]+;\n if referencia_controle is null then return public\.[^;]+;end if;\n/,'').replace('instante:=referencia_controle;',"instante:=pg_catalog.date_trunc('milliseconds',pg_catalog.clock_timestamp());");assert.equal(continued,original);
 }});
});
