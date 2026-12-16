// Fixture SQL/Auth/clock simulados em PG17.5, não login real.
import {before,after,it} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const jwt=JSON.stringify({role:'authenticated',sub:id(2),session_id:id(3),email:'ator@example.invalid',exp:2208988800});
const base=execFileSync(process.execPath,['scripts/permissoes/ensaiar-leitura-temporal-recebimento.test.mjs','--emit-fixture'],{encoding:'utf8',maxBuffer:6_000_000});
const migration=readFileSync('supabase/migrations/20261210225917_recebimento_leitura_get_somente_select.sql','utf8');
const fixture=base+'begin;'+migration+'commit;';
if(process.argv.includes('--emit-fixture'))process.stdout.write(fixture);
else{
 let db;const rows=async s=>(await db.query(s)).rows;
 const settings=t=>`select set_config('fixture.agora','${t}',true);select set_config('laboratorio.matic','true',true);select set_config('request.jwt.claims','${jwt}',true);set role authenticated;`;
 const read=async(sql,time='2026-12-09T21:00:00Z')=>{await db.exec('reset role;begin read only;'+settings(time));try{return await rows(sql);}finally{await db.exec('rollback;reset role');}};
 let originals;
 before(async()=>{
  const{PGlite}=await import(pathToFileURL(process.env.PRANCHETA_PGLITE_RUNTIME).href);db=new PGlite();await db.exec(base);
  originals=await rows("select oid::regprocedure::text signature,md5(prosrc)hash from pg_proc where oid in('recebimento_continuidade_privado.ator_atual()'::regprocedure,'recebimento_fronteira_privado.inicio_permitido()'::regprocedure,'recebimento_continuidade_privado.ler_retomada_recebimento(uuid)'::regprocedure)order by 1");
  await db.exec('begin;'+migration+'commit;');
  await db.exec(`begin;update recebimento_continuidade_privado.configuracao set habilitado=true;${settings('2026-12-09T20:59:59Z')}select public.conferir_delta_recebimento_com_continuidade('${id(8)}','${id(9)}','${id(6)}','${id(7)}',1,1);commit;reset role;`);
 });
 after(async()=>db?.close());
 it('GET READ ONLY fora janela só lê entidade própria e notas; catálogo bruto negado',async()=>{
  const r=await read("select (select count(*)::int from public.recebimentos)p,(select count(*)::int from public.nfe)n,(select count(*)::int from public.matic_sku)s");assert.deepEqual(r,[{p:1,n:1,s:0}]);
 });
 it('GET READ ONLY dentro janela preserva lista e catálogo',async()=>{const r=await read('select(select count(*)::int from public.recebimentos)p,(select count(*)::int from public.matic_sku)s','2026-12-09T20:59:59Z');assert.deepEqual(r,[{p:2,s:1}]);});
 it('Snapshot fechado canônico funciona em READ ONLY sem bypass da RLS original',async()=>{
  assert.equal((await read(`select jsonb_array_length(public.ler_dados_finalizacao_recebimento('${id(6)}','itens',null))n`))[0].n,1);
  await db.exec('create policy fixture_extra_deny on public.recebimento_itens as restrictive for select to authenticated using(false)');
  try{assert.equal((await read(`select jsonb_array_length(public.ler_dados_finalizacao_recebimento('${id(6)}','itens',null))n`))[0].n,0);}finally{await db.exec('drop policy fixture_extra_deny on public.recebimento_itens');}
 });
 it('nova sessão não herda contexto em READ ONLY',async()=>{
  await db.exec(`begin read only;${settings('2026-12-09T21:00:00Z')}select set_config('request.jwt.claims','${JSON.stringify({...JSON.parse(jwt),session_id:id(99)})}',true)`);
  try{await assert.rejects(()=>rows('select * from public.recebimentos'),e=>e.code==='PT403');}finally{await db.exec('rollback;reset role');}
 });
 it('revogação explícita aparece na próxima requisição READ ONLY',async()=>{
  await db.exec('update public.app_perfis_acesso set ativo=false');
  try{await assert.rejects(()=>read('select * from public.recebimentos'),e=>e.code==='PT403');}finally{await db.exec('update public.app_perfis_acesso set ativo=true');}
 });
 it('implementações originais dos writers permanecem byte idênticas',async()=>{
  assert.deepEqual(await rows("select oid::regprocedure::text signature,md5(prosrc)hash from pg_proc where oid in('recebimento_continuidade_privado.ator_atual()'::regprocedure,'recebimento_fronteira_privado.inicio_permitido()'::regprocedure,'recebimento_continuidade_privado.ler_retomada_recebimento(uuid)'::regprocedure)order by 1"),originals);
 });
 it('OFF restaura leitura original em READ ONLY e nenhum helper novo é concedido',async()=>{
  await db.exec('update recebimento_continuidade_privado.configuracao set habilitado=false');
  try{assert.equal((await read('select count(*)::int n from public.recebimentos'))[0].n,2);}finally{await db.exec('update recebimento_continuidade_privado.configuracao set habilitado=true');}
  assert.equal((await rows("select has_function_privilege('authenticated','recebimento_leitura_privado.ator_atual()','execute')p"))[0].p,false);
 });
}

