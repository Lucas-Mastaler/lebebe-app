// Ensaio SQL LOCAL, sem HTTP/Auth/issuer reais. Nenhuma dependencia do app.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL, fileURLToPath } from 'node:url';
import http from 'node:http';
import https from 'node:https';

const root=fileURLToPath(new URL('../../',import.meta.url));
const runtime=process.argv[2]??'C:/workspace/permissoes-pg17-d026/runtime/package/dist/index.js';
assert.equal(fs.realpathSync(runtime).replaceAll('\\','/').toLowerCase(),'c:/workspace/permissoes-pg17-d026/runtime/package/dist/index.js');
const sha=buffer=>createHash('sha256').update(buffer).digest('hex');
assert.equal(sha(fs.readFileSync(runtime)),'a68b156366361ff971db4776f8ef3bb1904ca91b4f2a0c1a378fec319ad9208c');
globalThis.fetch=()=>{throw Error('rede_proibida_no_ensaio');};
for(const transport of [http,https])for(const name of ['get','request'])transport[name]=()=>{throw Error('rede_proibida_no_ensaio');};
const read=relative=>fs.readFileSync(path.join(root,relative),'utf8').replaceAll('\r\n','\n');
const base=read('scripts/permissoes/sql/continuidade-recebimento-dev/base-sintetica.sql');
const prototype=read('scripts/permissoes/sql/continuidade-recebimento-dev/prototipo.sql');
const legacy=read('supabase/migrations/20261103125021_recebimento_conferir_todos.sql');
const legacyBody=legacy.match(/as \$\$([\s\S]*?)\$\$/i)[1];
assert.equal(createHash('md5').update(legacyBody).digest('hex'),'8f1deb18dcc24b6876a6eee2f3a3df4b');
const {PGlite}=await import(pathToFileURL(runtime).href);
const db=new PGlite();const results=[];
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [auth,actor,profile,session,receipt,item]=[1,2,3,4,5,6].map(id);
const command=id(30),now='2026-12-09T14:00:00.000Z';
const claims=(patch={})=>({sub:auth,session_id:session,role:'authenticated',exp:2_000_000_000,email:'fixture@example.invalid',...patch});
const rows=async(sql,args=[]) => (await db.query(sql,args)).rows;
async function authenticate(patch={}){
 await db.exec('set local role authenticated');
 await db.query("select set_config('request.jwt.claims',$1,true),set_config('request.jwt.claim','',true),set_config('request.jwt.claim.sub','',true),set_config('laboratorio.matic','true',true),set_config('laboratorio.comando_id','',true)",[JSON.stringify(claims(patch))]);
}
const call=(cmd=command,delta=1,number=1,rec=receipt,product=item)=>rows('select public.laboratorio_conferir_delta_com_recibo($1,$2,$3,$4,$5) resultado',[cmd,rec,product,number,delta]);
async function asOwner(fn){await db.exec('reset role');try{return await fn();}finally{await db.exec('set local role authenticated');}}
async function snapshot(){return asOwner(async()=>({volumes:await rows('select id,qtd_recebida from public.recebimento_item_volumes order by id'),items:await rows('select volumes_recebidos_total from public.recebimento_itens order by id'),ledger:await rows('select * from public.app_recibos_comandos_recebimento order by comando_id'),audit:await rows('select * from continuidade_privado.auditoria_recibos order by comando_id')}));}
async function rejects(fn,code){await db.exec('savepoint negacao');try{await assert.rejects(fn,e=>e.code===code,`esperado SQLSTATE ${code}`);}finally{await db.exec('rollback to savepoint negacao;release savepoint negacao');}}
async function test(name,fn){await db.exec('begin');try{await authenticate();await fn();await db.exec('set constraints all immediate');results.push({name,status:'pass'});}finally{await db.exec('rollback;reset role');}}
async function mark(){await db.query("select set_config('laboratorio.comando_id',$1,true)",[command]);}
try{
 const version=(await rows("select version() version,current_setting('server_version_num') number"))[0];assert.equal(version.number,'170005');
 await db.exec(base);await db.exec(legacy);
 const before=(await rows("select prosrc,proconfig,proacl::text from pg_proc where oid='public.conferir_recebimento_item(uuid,uuid,integer,integer)'::regprocedure"))[0];
 await db.query("select set_config('laboratorio.continuidade','pglite-descartavel',false)");await db.exec(prototype);
 assert.deepEqual((await rows("select prosrc,proconfig,proacl::text from pg_proc where oid='public.conferir_recebimento_item(uuid,uuid,integer,integer)'::regprocedure"))[0],before);
 // SOMENTE fixture do relogio: autenticado nao pode alterar a funcao/tabela.
 await db.exec("create or replace function continuidade_privado.agora() returns timestamptz language sql volatile set search_path='' as $$select agora from laboratorio.relogio$$");
 await db.query('insert into auth.users values($1,$2),($3,$4)',[auth,'fixture@example.invalid',id(10),'outro@example.invalid']);
 await db.query('insert into auth.sessions values($1,$2,null),($3,$4,null)',[session,auth,id(11),id(10)]);
 await db.query('insert into public.usuarios_permitidos values($1,$2,$3,true),($4,$5,$3,true)',[actor,'fixture@example.invalid','user',id(12),'outro@example.invalid']);
 await db.query("insert into public.app_perfis_acesso values($1,'fixture',true)",[profile]);
 await db.query('insert into public.app_usuarios_perfis values($1,$2),($3,$2)',[actor,profile,id(12)]);
 await db.query("insert into public.app_janelas_acesso_perfil values($1,$2,'seg_sex',true,'10:00','12:00','America/Sao_Paulo')",[id(20),profile]);
 await db.query("insert into public.recebimentos values($1,'aberto'),($2,'fechado')",[receipt,id(15)]);
 await db.query('insert into public.recebimento_itens values($1,$2,3,30,0)',[item,receipt]);
 for(let n=1;n<=3;n++)await db.query('insert into public.recebimento_item_volumes values($1,$2,$3,10,0)',[id(6+n),item,n]);

 await test('wrapper INVOKER preserva efeito/retorno da RPC e cria recibo+audit',async()=>{const r=(await call())[0].resultado;const s=await snapshot();assert.equal(r.item_total_recebido,1);assert.equal(s.ledger.length,1);assert.equal(s.audit.length,1);assert.equal(s.ledger[0].ator_id,actor);assert.equal(s.ledger[0].auth_user_id,auth);assert.equal(s.ledger[0].sessao_id,session);assert.deepEqual(s.ledger[0].resultado,r);});
 await test('delta -1 preservado sem alterar calculos',async()=>{await call();await call(id(31),-1);assert.equal((await snapshot()).items[0].volumes_recebidos_total,0);});
 await test('replay mesmo comando retorna resultado sem repetir delta/instante',async()=>{const a=await call();const before=await snapshot();assert.deepEqual(await call(),a);assert.deepEqual(await snapshot(),before);});
 await test('resposta perdida reconciliada mesmo fora da janela sem novo inicio',async()=>{await call();const before=await snapshot();await asOwner(()=>db.query('update laboratorio.relogio set agora=$1',['2026-12-09T16:00:00Z']));assert.deepEqual((await call())[0].resultado,before.ledger[0].resultado);assert.deepEqual(await snapshot(),before);});
 await test('mesma chave com delta conflitante reverte sem segundo efeito',async()=>{await call();const before=await snapshot();await rejects(()=>call(command,-1),'PT409');assert.deepEqual(await snapshot(),before);});
 for(const patch of [{sub:id(10)},{session_id:id(11)},{session_id:'invalido'},{sub:'invalido'},{exp:0},{exp:1.5},{exp:'2000000000'},{role:'service_role'}])await test('own JWT pair rejeita '+JSON.stringify(patch),async()=>{await authenticate(patch);await rejects(()=>call(),'PT403');assert.equal((await snapshot()).ledger.length,0);});
 await test('auth.uid singular diverge de jwt.sub: nega',async()=>{await db.query("select set_config('request.jwt.claim.sub',$1,true)",[id(10)]);await rejects(()=>call(),'PT403');});
 await test('claim singular/plural ambiguos negam mesmo com sub igual',async()=>{await db.query("select set_config('request.jwt.claim',$1,true)",[JSON.stringify(claims({session_id:id(11)}))]);await rejects(()=>call(),'PT403');});
 await test('claims iguais nas duas GUCs mantem binding',async()=>{await db.query("select set_config('request.jwt.claim',$1,true)",[JSON.stringify(claims())]);await call();assert.equal((await snapshot()).ledger.length,1);});
 await test('claims ausentes ou JSON invalido falham fechadas',async()=>{await db.query("select set_config('request.jwt.claims','',true)");await rejects(()=>call(),'PT403');await db.query("select set_config('request.jwt.claims','{',true)");await rejects(()=>call(),'PT403');});
 await test('exp no instante exato de aceite ja nega',async()=>{await authenticate({exp:Date.parse(now)/1000});await rejects(()=>call(),'PT403');});
 await test('email/metadata do JWT nao trocam ator publico autenticado',async()=>{await authenticate({email:'outro@example.invalid',user_metadata:{ator:id(12)}});await call();assert.equal((await snapshot()).ledger[0].ator_id,actor);});
 for(const change of ['ausente','outro_usuario','not_after'])await test('sessao '+change+' nao cria recibo',async()=>{await asOwner(async()=>{if(change==='ausente')await db.query('delete from auth.sessions where id=$1',[session]);if(change==='outro_usuario')await db.query('update auth.sessions set user_id=$1 where id=$2',[id(10),session]);if(change==='not_after')await db.query('update auth.sessions set not_after=$1 where id=$2',[now,session]);});await rejects(()=>call(),'PT403');assert.equal((await snapshot()).ledger.length,0);});
 await test('outro ator/sessao nao herda replay',async()=>{await call();await authenticate({sub:id(10),session_id:id(11)});await rejects(()=>call(),'PT409');assert.equal((await snapshot()).ledger.length,1);assert.equal((await snapshot()).items[0].volumes_recebidos_total,1);});
 await test('mesmo usuario em outra sessao nao herda replay',async()=>{await call();await asOwner(()=>db.query('insert into auth.sessions values($1,$2,null)',[id(13),auth]));await authenticate({session_id:id(13)});const before=await snapshot();await rejects(()=>call(),'PT409');assert.deepEqual(await snapshot(),before);});
 await test('chave de outro recebimento nao transfere etapa/entidade',async()=>{await call();await asOwner(async()=>{await db.query("insert into public.recebimentos values($1,'aberto')",[id(16)]);await db.query('insert into public.recebimento_itens values($1,$2,1,10,0)',[id(17),id(16)]);await db.query('insert into public.recebimento_item_volumes values($1,$2,1,10,0)',[id(18),id(17)]);});const before=await snapshot();await rejects(()=>call(command,1,1,id(16),id(17)),'PT409');assert.deepEqual(await snapshot(),before);await asOwner(()=>db.query('update laboratorio.relogio set agora=$1',['2026-12-09T16:00:00Z']));await rejects(()=>call(id(32),1,1,id(16),id(17)),'PT403');assert.deepEqual(await snapshot(),before);});
 for(const target of ['usuario','perfil','vinculo'])await test(target+' ausente/inativo nao e criado por inferencia',async()=>{await asOwner(()=>target==='usuario'?db.query('update public.usuarios_permitidos set ativo=false where id=$1',[actor]):target==='perfil'?db.query('update public.app_perfis_acesso set ativo=false where id=$1',[profile]):db.query('delete from public.app_usuarios_perfis where usuario_id=$1',[actor]));await rejects(()=>call(),'PT403');});
 await test('whitelist/RLS negada mantem dominio e ledger intactos',async()=>{await db.query("select set_config('laboratorio.matic','false',true)");const before=await snapshot();await rejects(()=>call(),'PT403');assert.deepEqual(await snapshot(),before);await mark();const r=await db.query('update public.recebimento_item_volumes set qtd_recebida=1 where id=$1',[id(7)]);assert.equal(r.affectedRows,0);});
 await test('fluxo fechado nao autoriza inicio',async()=>{await asOwner(()=>db.query("update public.recebimentos set status='fechado' where id=$1",[receipt]));await rejects(()=>call(),'PT409');});
 await test('item de outro recebimento nao autoriza',async()=>{await rejects(()=>call(command,1,1,id(15)),'PT409');});
 await test('limite exclusivo da janela nao aceita comando novo',async()=>{await asOwner(()=>db.query('update laboratorio.relogio set agora=$1',['2026-12-09T15:00:00Z']));await rejects(()=>call(),'PT403');assert.equal((await snapshot()).ledger.length,0);});
 await test('relogio avanca entre preleitura e efeito: nao e teste de concorrencia nativa',async()=>{await asOwner(()=>db.exec("create table laboratorio.chamadas(n integer);insert into laboratorio.chamadas values(0);create or replace function continuidade_privado.agora() returns timestamptz language plpgsql volatile set search_path='' as $$declare k integer;begin update laboratorio.chamadas set n=n+1 returning n into k;return case when k<4 then '2026-12-09T14:59:59Z'::timestamptz else '2026-12-09T15:00:00Z'::timestamptz end;end$$"));const before=await snapshot();await rejects(()=>call(),'PT403');assert.deepEqual(await snapshot(),before);});
 await test('GUC comando sozinho nao e prova',async()=>{await mark();assert.equal((await snapshot()).ledger.length,0);});
 await test('write direto no ledger e no audit sao negados',async()=>{await rejects(()=>db.exec('insert into public.app_recibos_comandos_recebimento(comando_id) values(gen_random_uuid())'),'42501');await rejects(()=>db.exec('insert into continuidade_privado.auditoria_recibos(comando_id) values(gen_random_uuid())'),'42501');});
 await test('helper escritor nao possui EXECUTE para chamada direta',async()=>{await rejects(()=>db.exec('select continuidade_privado.capturar_efeito()'),'42501');});
 await test('no-op0 no wrapper ou DML marcado nao recebe recibo',async()=>{await rejects(()=>call(command,0),'PT400');await mark();await rejects(()=>db.exec('update public.recebimento_item_volumes set qtd_recebida=qtd_recebida'),'PT400');assert.equal((await snapshot()).ledger.length,0);});
 await test('uma chave nao representa dois efeitos em volumes diferentes',async()=>{const before=await snapshot();await rejects(async()=>{await mark();await db.exec('update public.recebimento_item_volumes set qtd_recebida=1');},'PT409');assert.deepEqual(await snapshot(),before);});
 await test('linhagem/configuracao marcada nao pode ser forjada',async()=>{await mark();await rejects(()=>db.query('update public.recebimento_item_volumes set qtd_recebida=1,qtd_prevista=11 where id=$1',[id(7)]),'PT400');});
 await test('INSERT real OLD=0 +1 consistente pode ser testemunhado, sem provar wrapper',async()=>{await asOwner(()=>db.query('delete from public.recebimento_item_volumes where id=$1',[id(7)]));await mark();await db.query('insert into public.recebimento_item_volumes values($1,$2,1,10,1)',[id(7),item]);await db.query('update public.recebimento_itens set volumes_recebidos_total=1 where id=$1',[item]);assert.equal((await snapshot()).ledger[0].delta,1);});
 await test('DML marcado sem agregado consistente reverte dominio/recibo/audit',async()=>{const before=await snapshot();await rejects(async()=>{await mark();await db.query('update public.recebimento_item_volumes set qtd_recebida=1 where id=$1',[id(7)]);await db.exec('set constraints all immediate');},'PT409');assert.deepEqual(await snapshot(),before);});
 await test('falha no sink audit reverte delta e recibo',async()=>{await asOwner(()=>db.exec("create function laboratorio.falhar() returns trigger language plpgsql as $$begin raise sqlstate 'P0098' using message='audit_fixture';end$$;create trigger falha before insert on continuidade_privado.auditoria_recibos for each row execute function laboratorio.falhar()"));const before=await snapshot();await rejects(()=>call(),'P0098');assert.deepEqual(await snapshot(),before);});
 await test('falha no ledger reverte dominio sem audit',async()=>{await asOwner(()=>db.exec("create function laboratorio.falhar() returns trigger language plpgsql as $$begin raise sqlstate 'P0097' using message='ledger_fixture';end$$;create trigger falha before insert on public.app_recibos_comandos_recebimento for each row execute function laboratorio.falhar()"));const before=await snapshot();await rejects(()=>call(),'P0097');assert.deepEqual(await snapshot(),before);});
 await test('limites originais do delta permanecem sem recibo em falha',async()=>{await rejects(()=>call(command,-1),'PT400');await rejects(()=>call(command,1,99),'PT404');assert.equal((await snapshot()).ledger.length,0);});
 await test('delta nao inventa validacao de configuracao que o canonico so aplica em conferir-todos',async()=>{await asOwner(()=>db.query('update public.recebimento_itens set volumes_por_item=1 where id=$1',[item]));const r=(await call(command,1,2))[0].resultado;assert.equal(r.item_total_recebido,1);assert.equal((await snapshot()).ledger.length,1);});
 await test('historico nao admite UPDATE/DELETE nem pelo owner ordinario',async()=>{await call();await asOwner(async()=>{await rejects(()=>db.exec('update public.app_recibos_comandos_recebimento set delta=-1'),'PT403');await rejects(()=>db.exec('delete from continuidade_privado.auditoria_recibos'),'PT403');});});
 await test('logout/remocao Auth nao bloqueia nem apaga recibo historico',async()=>{await call();await asOwner(()=>db.query('delete from auth.users where id=$1',[auth]));assert.equal((await snapshot()).ledger.length,1);await rejects(()=>call(),'PT403');});
 await test('leave-additive: RPC antiga funciona sem marcador e nao cria contexto',async()=>{await rows('select public.conferir_recebimento_item($1,$2,1,1)',[receipt,item]);assert.equal((await snapshot()).items[0].volumes_recebidos_total,1);assert.equal((await snapshot()).ledger.length,0);});
 await test('whitelisted sem cadastro publico conserva caminho antigo, nao ganha recibo',async()=>{await asOwner(async()=>{await db.query('delete from public.app_usuarios_perfis where usuario_id=$1',[actor]);await db.query('delete from public.usuarios_permitidos where id=$1',[actor]);});await rows('select public.conferir_recebimento_item($1,$2,1,1)',[receipt,item]);await rejects(()=>call(),'PT403');assert.equal((await snapshot()).ledger.length,0);assert.equal((await snapshot()).items[0].volumes_recebidos_total,1);});
 await test('remocao do dominio antigo deixa historico aditivo retido',async()=>{await call();await db.exec('set constraints all immediate');await asOwner(()=>db.exec('delete from public.recebimento_item_volumes;delete from public.recebimento_itens;delete from public.recebimentos'));assert.equal((await snapshot()).ledger.length,1);});
 await test('schema privado nao concede SELECT Auth nem escrita de ledger',async()=>{const perms=await rows("select has_table_privilege(current_user,'auth.sessions','SELECT') sess,has_table_privilege(current_user,'auth.users','SELECT') usr,has_table_privilege(current_user,'public.app_recibos_comandos_recebimento','INSERT') ledger");assert.deepEqual(perms[0],{sess:false,usr:false,ledger:false});});
 await test('anon/service nao recebem o novo wrapper',async()=>{for(const role of ['anon','service_role']){await db.exec('set local role '+role);await rejects(()=>call(),'42501');}await db.exec('set local role authenticated');});
 await test('UTC/BRT aceito e historico nao mudam pelo timezone da conexao',async()=>{await db.exec("set local timezone='America/Sao_Paulo'");const a=await call();await db.exec("set local timezone='UTC'");assert.deepEqual(await call(),a);assert.equal((await snapshot()).ledger[0].data_brt.toISOString().slice(0,10),'2026-12-09');});

 const proof={engine:version,runtime,legacyBodyMd5:'8f1deb18dcc24b6876a6eee2f3a3df4b',legacyFunctionUnchanged:true,passed:results.length,failed:0,cases:results,sourceHashes:{base:sha(base),prototype:sha(prototype)},externalNotProven:['JWT assinatura/issuer/audience/ambiente e gateway servidor','getUser fresco e transporte preso ao mesmo JWT','whitelist real e gates modulo/capacidade/unidade/autoria/prazo HTTP','Auth refresh/inactivity/single-session e atomicidade com logout real','concorrencia nativa de duas sessoes: PGlite usa uma conexao','schema completo de PROD/DEV: fixture minima, sem provedores','trigger LAB nao prova que o DML chamou o wrapper; GUC so identifica comando','origem inicial apenas perfil; ampliacoes/retomada entre sessoes/dias nao implementadas','owner PGlite postgres superuser; destino real postgres BYPASSRLS nao-super conferido Root'],deployment:'NAO PUBLICAVEL; zero migrations/consumidores/cron/requests externos'};
 fs.writeFileSync(path.join(root,'.env.continuidade-recebimento-proof.json'),JSON.stringify(proof,null,2)+'\n');console.log(JSON.stringify({passed:results.length,failed:0,engine:version.number,proof:'.env.continuidade-recebimento-proof.json'}));
}finally{await db.close();}
