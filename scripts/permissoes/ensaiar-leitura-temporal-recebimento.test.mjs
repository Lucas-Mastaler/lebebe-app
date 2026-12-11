// PG17.5 descartável: claims/Matic/clock são fixtures, nunca Auth real.
import { before,after,beforeEach,afterEach,describe,it } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const read=p=>readFileSync(p,'utf8').replaceAll('\r\n','\n');
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const rec=id(6),item=id(7),ctx=id(8),cmd=id(9),otherRec=id(80),otherNfe=id(81),otherNi=id(82),otherItem=id(83);
const beforeCut='2026-12-09T20:59:59Z',afterCut='2026-12-09T21:00:00Z';
const jwt=JSON.stringify({role:'authenticated',sub:id(2),session_id:id(3),email:'ator@example.invalid',exp:2208988800});
const base=execFileSync(process.execPath,['scripts/permissoes/ensaiar-finalizacao-continuada.test.mjs','--emit-fixture'],{encoding:'utf8',maxBuffer:4_000_000});
const tables=['recebimentos','recebimento_nfes','recebimento_itens','recebimento_item_volumes','recebimento_os','recebimento_pausas','recebimento_problemas_pendentes','nfe','nfe_itens','nfe_assistencias','matic_sku'];
const permissions=tables.map(t=>`alter table public.${t} enable row level security;create policy fixture_leitura_matic on public.${t} for select to authenticated using(public.is_matic_user());grant select on public.${t} to authenticated;`).join('\n');
const foreign=`insert into public.recebimentos(id,periodo_inicio,periodo_fim,criado_por,numero_recebimento)values('${otherRec}','2026-12-09','2026-12-09','${id(2)}',80);
insert into public.nfe(id,is_os)values('${otherNfe}',false);
insert into public.nfe_itens(id,nfe_id,codigo_produto,descricao,quantidade)values('${otherNi}','${otherNfe}','999','OUTRA ENTIDADE',1);
insert into public.recebimento_nfes(recebimento_id,nfe_id)values('${otherRec}','${otherNfe}');
insert into public.recebimento_itens(id,recebimento_id,nfe_item_id,volumes_previstos_total)values('${otherItem}','${otherRec}','${otherNi}',1);
insert into public.recebimento_item_volumes(id,recebimento_item_id,volume_numero,qtd_prevista,qtd_recebida)values('${id(84)}','${otherItem}',1,1,0);
insert into public.nfe_assistencias values('${id(85)}','${otherNfe}','FOREIGN');
insert into public.recebimento_os(id,recebimento_id,os_numero,volumes_previstos,volumes_recebidos)values('${id(86)}','${otherRec}','FOREIGN',1,0);
insert into public.recebimento_problemas_pendentes(id,recebimento_id,descricao)values('${id(87)}','${otherRec}','FOREIGN'),('${id(88)}',null,'SEM ENTIDADE');
insert into public.matic_sku(codigo_produto,ref_meia,ref_inteira)values('CATALOGO_GLOBAL','00042','GLOBAL_INTEIRA');`;
const migration=read('supabase/migrations/20261210222131_recebimento_leitura_temporal_entidade.sql');
const fixture=base+permissions+foreign+'begin;'+migration+'commit;';
if(process.argv.includes('--emit-fixture'))process.stdout.write(fixture);
else describe('R03 SELECT temporal por entidade, Snapshot e catálogo',()=>{
 let db;
 const rows=async(s,p=[])=>(await db.query(s,p)).rows;
 const owner=async s=>{await db.exec('reset role');await db.exec(s);await db.exec('set role authenticated');};
 const clock=async t=>owner(`select set_config('fixture.agora','${t}',true)`);
 const delta=()=>rows('select public.conferir_delta_recebimento_com_continuidade($1,$2,$3,$4,1,1)',[ctx,cmd,rec,item]);
 const start=async()=>{await delta();await db.exec('set constraints all immediate;set constraints all deferred');await clock(afterCut);};
 const count=async t=>(await rows(`select count(*)::integer n from public.${t}`))[0].n;
 const deny=async(fn,code)=>{await db.exec('savepoint denied');await assert.rejects(fn,e=>e.code===code);await db.exec('rollback to denied;release denied');};
 const semLinhasOuRecusado=async()=>{
  await db.exec('savepoint leitura_negada');let resultado;
  try{resultado=await rows('select * from public.recebimentos');}catch(e){assert.equal(e.code,'PT403');await db.exec('rollback to leitura_negada;release leitura_negada');return;}
  assert.equal(resultado.length,0);await db.exec('release leitura_negada');
 };
 const snapshot=async()=>{const s={};for(const k of['recebimento','links','itens','mapeamento_os','volumes','os','classificacao_itens','classificacao_sku','pausas','aprendizado','divergencias','codigos_divergencias','nfes','totais']){
  s[k]=(await rows('select public.ler_dados_finalizacao_recebimento($1,$2,$3)r',[rec,k,k==='volumes'?item:null]))[0].r;
 }return s;};
 before(async()=>{const{PGlite}=await import(pathToFileURL(process.env.PRANCHETA_PGLITE_RUNTIME).href);db=new PGlite();assert.equal((await rows("select current_setting('server_version_num')v"))[0].v,'170005');await db.exec(fixture);});
 after(async()=>db?.close());
 beforeEach(async()=>db.exec(`reset session authorization;reset role;begin;select set_config('fixture.agora','${beforeCut}',true);select set_config('laboratorio.matic','true',true);select set_config('request.jwt.claims','${jwt}',true);update recebimento_continuidade_privado.configuracao set habilitado=true;set role authenticated;`));
 afterEach(async()=>db.exec('rollback;reset session authorization;reset role'));

 it('janela atual preserva listagem original inclusive notas não iniciadas',async()=>{assert.equal(await count('recebimentos'),2);assert.equal(await count('nfe'),2);assert.equal(await count('matic_sku'),1);});
 it('fora janela sem início não vê pais, filhos, notas ou catálogo bruto',async()=>{await clock(afterCut);for(const t of tables)assert.equal(await count(t),0,t);});
 it('contexto próprio filtra somente recebimento, itens, volumes e notas vinculadas',async()=>{await start();assert.deepEqual(await rows('select id from public.recebimentos'),[{id:rec}]);assert.deepEqual(await rows('select id from public.recebimento_itens'),[{id:item}]);assert.deepEqual(await rows('select id from public.nfe'),[{id:id(12)}]);assert.equal(await count('recebimento_item_volumes'),1);assert.equal(await count('recebimento_os'),0);assert.equal(await count('nfe_assistencias'),0);assert.equal(await count('recebimento_problemas_pendentes'),0);});
 it('contexto sozinho nunca libera catálogo bruto, mas leitor mantém só projeção canônica necessária',async()=>{await start();assert.equal(await count('matic_sku'),0);const s=await snapshot();assert.deepEqual(s.classificacao_sku,[{ref_meia:'00042',ref_inteira:'GLOBAL_INTEIRA'}]);});
 it('RPC de leitura nega outra entidade e não faz mint',async()=>{await start();await deny(()=>rows('select public.ler_dados_finalizacao_recebimento($1,$2,null)',[otherRec,'itens']),'PT403');assert.equal((await rows('select public.consultar_retomada_recebimento($1)r',[otherRec]))[0].r.permitido,false);});
 it('snapshot não aceita item de outra entidade em projeção volumes',async()=>{await start();assert.deepEqual((await rows('select public.ler_dados_finalizacao_recebimento($1,$2,$3)r',[rec,'volumes',otherItem]))[0].r,[]);});
 it('outra sessão do mesmo ator não herda leitura',async()=>{await start();await owner(`insert into auth.sessions values('${id(89)}','${id(2)}',null);select set_config('request.jwt.claims','${jwt.replace(id(3),id(89))}',true)`);assert.equal(await count('recebimentos'),0);await deny(()=>snapshot(),'PT403');});
 for(const patch of["update public.app_janelas_acesso_perfil set ativo=false","update public.usuarios_permitidos set ativo=false","update public.app_permissoes_perfil set permitido=false","delete from auth.sessions"])
 it(`revogação respeitada na leitura: ${patch}`,async()=>{await start();await owner(patch);await semLinhasOuRecusado();});
 it('outro ator legítimo com perfil/módulo iguais não herda entidade',async()=>{
  await start();await owner(`insert into auth.users(id,email)values('${id(700)}','outro@example.invalid');insert into auth.sessions values('${id(701)}','${id(700)}',null);insert into public.usuarios_permitidos(id,email,ativo,role)values('${id(702)}','outro@example.invalid',true,'user');insert into public.app_usuarios_perfis(usuario_id,perfil_id)values('${id(702)}','${id(4)}');select set_config('request.jwt.claims','${jwt.replace(id(2),id(700)).replace(id(3),id(701)).replace('ator@example.invalid','outro@example.invalid')}',true)`);
  assert.equal(await count('recebimentos'),0);assert.equal(await count('nfe'),0);await deny(()=>snapshot(),'PT403');
 });
 it('GUC com entidade forjada não cria capacidade de leitura',async()=>{await start();await rows("select set_config('recebimento_leitura.recebimento',$1,true)",[otherRec]);assert.deepEqual(await rows('select id from public.recebimentos'),[{id:rec}]);assert.equal(await count('matic_sku'),0);});
 it('contexto explicitamente encerrado deixa de liberar leitura completa; getter factual não cria contexto',async()=>{await start();await owner(`update recebimento_continuidade_privado.operacoes set encerrado_em='${afterCut}'`);assert.equal(await count('recebimentos'),0);assert.equal((await rows('select public.consultar_finalizacao_recebimento($1)r',[rec]))[0].r.confirmado,false);});
 it('OFF restaura exatamente leituras legadas sem restaurar dados',async()=>{await start();await owner('update recebimento_continuidade_privado.configuracao set habilitado=false');assert.equal(await count('recebimentos'),2);assert.equal(await count('matic_sku'),1);assert.equal((await snapshot()).itens.length,1);});
 it('private owner não concede SELECT de Auth/contexto/capacidade a authenticated',async()=>{for(const sql of['select * from auth.sessions','select * from recebimento_fronteira_privado.finalizacoes_tx','select recebimento_leitura_privado.finalizacao_da_transacao()'])await deny(()=>rows(sql),'42501');});
 it('GRANT/EXECUTE dos helpers permanece negado a anon e service_role',async()=>{const r=await rows("select p.proname,has_function_privilege('anon',p.oid,'execute')anon,has_function_privilege('service_role',p.oid,'execute')service from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='recebimento_leitura_privado'");assert.ok(r.length>=7);for(const p of r){assert.equal(p.anon,false);assert.equal(p.service,false);}});
 it('cópia canônica INVOKER conserva corpo e wrapper público não ganha SECURITY DEFINER',async()=>{
  const r=await rows("select n.nspname,p.proname,p.prosecdef,p.proconfig,md5(replace(prosrc,chr(13),''))md5 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where(n.nspname='recebimento_leitura_privado'and p.proname='leitura_canonica')or(n.nspname='public'and p.proname='ler_dados_finalizacao_recebimento')order by n.nspname");
  assert.equal(r.length,2);for(const p of r)assert.equal(p.prosecdef,false);assert.equal(r.find(p=>p.proname==='leitura_canonica').md5,'97be3423f52629a96918ec7c0b1c7d60');
 });
 it('projeção não ignora uma policy SELECT restritiva original de itens',async()=>{
  await start();await owner('create policy fixture_item_select_deny on public.recebimento_itens as restrictive for select to authenticated using(false)');
  assert.equal(await count('recebimento_itens'),0);assert.deepEqual((await rows("select public.ler_dados_finalizacao_recebimento($1,'itens',null)r",[rec]))[0].r,[]);
 });
 it('projeção não ignora uma policy SELECT restritiva original do catálogo',async()=>{
  await start();await owner('create policy fixture_sku_select_deny on public.matic_sku as restrictive for select to authenticated using(false)');
  assert.equal(await count('matic_sku'),0);assert.deepEqual((await rows("select public.ler_dados_finalizacao_recebimento($1,'classificacao_sku',null)r",[rec]))[0].r,[]);
 });
 it('role da projeção é NOLOGIN/NOBYPASSRLS e authenticated não pode assumir sua identidade SQL',async()=>{
  const r=(await rows("select rolcanlogin,rolbypassrls,rolsuper,rolcreaterole from pg_roles where rolname='recebimento_projecao_leitura'"))[0];assert.deepEqual(r,{rolcanlogin:false,rolbypassrls:false,rolsuper:false,rolcreaterole:false});
  assert.equal((await rows("select pg_has_role('authenticated','recebimento_projecao_leitura','member')member"))[0].member,false);
  assert.equal((await rows("select pg_has_role('recebimento_projecao_leitura','authenticated','usage')member"))[0].member,true);
  // O session_user da conexão de fixtures é superuser e pode SET ROLE por
  // essa condição. Aqui validar o direito do papel cliente; a tentativa SQL
  // real com session_user não privilegiado está no ensaio nativo separado.
  assert.equal((await rows("select pg_has_role('authenticated','recebimento_projecao_leitura','set')permitido"))[0].permitido,false);
 });
 it('Snapshot INVOKER fecha após corte sem perder LOOP SKU nem leitura transacional do pai',async()=>{
  await owner(`update public.recebimento_item_volumes set qtd_recebida=9 where recebimento_item_id='${item}';update public.recebimento_itens set volumes_recebidos_total=9 where id='${item}';update public.recebimento_pausas set status='revisado',decisao='trabalhando'`);
  await start();const s=await snapshot();
  const result=(await rows('select public.finalizar_recebimento_com_continuidade($1,$2,120,false,null,null,null,$3::jsonb,null)r',[rec,afterCut,JSON.stringify(s)]))[0].r;
  assert.deepEqual(result,{status:'fechado',efeito_novo:true});await db.exec('set constraints all immediate');
  assert.equal(await count('recebimentos'),0);assert.equal(await count('matic_sku'),0);assert.equal((await rows('select public.consultar_finalizacao_recebimento($1)r',[rec]))[0].r.confirmado,true);
  await db.exec('reset role');assert.deepEqual(await rows('select codigo_produto,ref_meia from public.matic_sku'),[{codigo_produto:'CATALOGO_GLOBAL',ref_meia:'42'}]);await db.exec('set role authenticated');
 });
 it('SA legítimo sem perfil conserva leitura original sob ON',async()=>{await owner("update public.usuarios_permitidos set role='superadmin';delete from public.app_usuarios_perfis");await clock(afterCut);assert.equal(await count('recebimentos'),2);assert.equal(await count('matic_sku'),1);});
});
