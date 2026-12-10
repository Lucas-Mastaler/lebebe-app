// PostgreSQL17.12 nativo em container próprio sem rede/portas/mounts.
// Auth, whitelist e relógio são fixtures explícitas; não acessa Supabase.
import {execFileSync,spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
const image='public.ecr.aws/supabase/postgres:17.12.0.002';
const nonce=randomUUID(),name='lebebe-r03-read-'+nonce.slice(0,8);
const readonly=process.argv.includes('--readonly');
const fixture=execFileSync(process.execPath,[readonly?'scripts/permissoes/ensaiar-leitura-get-readonly.test.mjs':'scripts/permissoes/ensaiar-leitura-temporal-recebimento.test.mjs','--emit-fixture'],{encoding:'utf8',maxBuffer:5_000_000});
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const rec=id(6),item=id(7),before='2026-12-09T20:59:59Z',after='2026-12-09T21:00:00Z';
const claims=JSON.stringify({role:'authenticated',sub:id(2),session_id:id(3),email:'ator@example.invalid',exp:2208988800});
const setting=t=>`select set_config('fixture.agora','${t}',false);select set_config('laboratorio.matic','true',false);select set_config('request.jwt.claims','${claims}',false);set role authenticated;`;
let container;
const docker=(args,input)=>execFileSync('docker',args,{encoding:'utf8',input,maxBuffer:6_000_000,windowsHide:true,stdio:['pipe','pipe','pipe']}).trim();
const sql=s=>docker(['exec','-i',container,'psql','-h','/tmp','-U','postgres','-d','postgres','-X','-qAt','-v','ON_ERROR_STOP=1'],s);
const result={environment:'native-local-disposable',image,auth:'fixture',clock:'fixture',cases:[],lockSamples:[],cleanup:false};
const check=(name,s)=>{sql(s);result.cases.push(name);};
const assertSql=(predicate,message)=>`do $check$begin if not(${predicate})then raise exception '${message}';end if;end$check$;`;
const asyncSql=s=>{const child=spawn('docker',['exec','-i',container,'psql','-h','/tmp','-U','postgres','-d','postgres','-X','-qAt','-v','ON_ERROR_STOP=1'],{windowsHide:true,stdio:['pipe','pipe','pipe']});let stdout='',stderr='';const promise=new Promise((resolve,reject)=>{child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);child.on('error',reject);child.on('close',code=>code===0?resolve(stdout):reject(Error('Native SQL failed: '+stderr)));});promise.catch(()=>{});child.stdin.end(s);return{promise,output:()=>stdout};};
try{
 container=docker(['run','-d','--name',name,'--label','lebebe.r03.read='+nonce,'--network','none','--user','postgres','--entrypoint','/bin/bash',image,'-lc',
  'initdb -D /tmp/rls-data -A trust --locale=C.UTF-8 >/tmp/rls-init.log && exec postgres -D /tmp/rls-data -k /tmp -c listen_addresses= -c shared_buffers=64MB']);
 if(!/^[a-f0-9]{64}$/.test(container))throw Error('Container own ID not confirmed');
 let ready=false;
 for(let i=0;i<80;i++){try{docker(['exec',container,'pg_isready','-h','/tmp','-U','postgres']);ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}
 if(!ready)throw Error('Native PG did not become ready');
 result.version=sql("select current_setting('server_version_num');");if(result.version!=='170012')throw Error('Expected PG17.12');
 sql(fixture);
 check('ordinary-before-cut',`begin;update recebimento_continuidade_privado.configuracao set habilitado=true;${setting(before)}${assertSql('(select count(*)from public.recebimentos)=2','ordinary parents changed')}${assertSql('(select count(*)from public.matic_sku)=1','ordinary sku changed')}rollback;`);
 check('after-cut-without-start',`begin;update recebimento_continuidade_privado.configuracao set habilitado=true;${setting(after)}${assertSql('(select count(*)from public.recebimentos)=0','parent leaked')}${assertSql('(select count(*)from public.nfe)=0','note leaked')}${assertSql('(select count(*)from public.matic_sku)=0','catalog leaked')}rollback;`);
 sql(`begin;update recebimento_continuidade_privado.configuracao set habilitado=true;${setting(before)}select public.conferir_delta_recebimento_com_continuidade('${id(8)}','${id(9)}','${rec}','${item}',1,1);commit;`);
 check('own-context-filters-all-entities',`begin;${setting(after)}${assertSql(`(select array_agg(id)from public.recebimentos)=array['${rec}'::uuid]`,'foreign parent leaked')}${assertSql('(select count(*)from public.nfe)=1','foreign note leaked')}${assertSql('(select count(*)from public.recebimento_problemas_pendentes)=0','unbound problem leaked')}${assertSql('(select count(*)from public.matic_sku)=0','context granted raw catalog')}rollback;`);
 check('projection-preserves-original-item-RLS',`begin;create policy fixture_native_item_deny on public.recebimento_itens as restrictive for select to authenticated using(false);${setting(after)}${assertSql(`public.ler_dados_finalizacao_recebimento('${rec}','itens',null)='[]'::jsonb`,'projection bypassed item RLS')}rollback;`);
 check('projection-preserves-original-catalog-RLS',`begin;create policy fixture_native_sku_deny on public.matic_sku as restrictive for select to authenticated using(false);${setting(after)}${assertSql(`public.ler_dados_finalizacao_recebimento('${rec}','classificacao_sku',null)='[]'::jsonb`,'projection bypassed sku RLS')}rollback;`);
 check('client-cannot-assume-projection-role',`begin;set session authorization authenticated;set role authenticated;do $deny$declare refused boolean:=false;begin begin execute 'set role recebimento_projecao_leitura';exception when insufficient_privilege then refused:=true;end;if not refused then raise exception 'projection role assumed';end if;end$deny$;rollback;`);
 if(readonly){
 check('GET-READ-ONLY-own-context-and-catalog-denied',`begin read only;${setting(after)}${assertSql('(select count(*)from public.recebimentos)=1','own parent missing')}${assertSql('(select count(*)from public.nfe)=1','linked note missing')}${assertSql('(select count(*)from public.matic_sku)=0','raw catalog leaked')}${assertSql(`jsonb_array_length(public.ler_dados_finalizacao_recebimento('${rec}','itens',null))=1`,'snapshot unavailable')}commit;`);
 check('GET-READ-ONLY-window-keeps-ordinary-list',`begin read only;${setting(before)}${assertSql('(select count(*)from public.recebimentos)=2','ordinary parents changed')}commit;`);
 sql('update public.app_perfis_acesso set ativo=false;');
 check('GET-READ-ONLY-revocation-fresh',`begin read only;${setting(after)}do $deny$declare refused boolean:=false;begin begin perform count(*)from public.recebimentos;exception when sqlstate 'PT403'then refused:=true;end;if not refused then raise exception 'revocation not enforced';end if;end$deny$;commit;`);
 }else{
 // As locks observadas vêm do bridge de identidade, não de timers artificiais
 // usados como evidência de contenção. A espera mantém a TX aberta para medir.
 const reader=asyncSql(`set application_name='r03_read_active';begin;${setting(after)}select count(*)from public.recebimentos;select pg_sleep(15);commit;`);
 let readerReady=false;
 for(let i=0;i<20;i++){if(Number(sql("select count(*)from pg_stat_activity where application_name='r03_read_active'and wait_event='PgSleep';"))===1){readerReady=true;break;}await new Promise(r=>setTimeout(r,100));}
 if(!readerReady)throw Error('Reader readiness not observed on server');
 const writer=asyncSql("set application_name='r03_read_revoke';update public.app_perfis_acesso set ativo=false;");
 for(let i=0;i<20&&result.lockSamples.length<3;i++){await new Promise(r=>setTimeout(r,80));const n=Number(sql("select coalesce(max(cardinality(pg_blocking_pids(pid))),0)from pg_stat_activity where application_name='r03_read_revoke';"));if(n>=1)result.lockSamples.push(n);}
 if(result.lockSamples.length<3)throw Error('Three native blocking observations not confirmed');
 await Promise.all([reader.promise,writer.promise]);
 check('revocation-after-wait-denies-next-read',`${setting(after)}do $deny$declare refused boolean:=false;begin begin perform count(*)from public.recebimentos;exception when sqlstate 'PT403'then refused:=true;end;if not refused then raise exception 'revocation not enforced';end if;end$deny$;`);
 }
 sql('update public.app_perfis_acesso set ativo=true;');
 // Completar a fixture já iniciada. Nenhum relógio/data de cliente serve
 // como início; o delta acima é o efeito factual confirmado na própria TX.
 sql(`update public.recebimento_item_volumes set qtd_recebida=10 where recebimento_item_id='${item}';update public.recebimento_itens set volumes_recebidos_total=10 where id='${item}';update public.recebimento_pausas set status='revisado',decisao='trabalhando';`);
 check('snapshot-native-real-commit-and-natural-receipt',`begin;${setting(after)}do $final$declare snapshot jsonb:='{}';k text;value jsonb;r jsonb;begin
 foreach k in array array['recebimento','links','itens','mapeamento_os','volumes','os','classificacao_itens','classificacao_sku','pausas','aprendizado','divergencias','codigos_divergencias','nfes','totais']loop
 value:=public.ler_dados_finalizacao_recebimento('${rec}',k,case when k='volumes'then'${item}'::uuid else null end);snapshot:=snapshot||jsonb_build_object(k,value);end loop;
 r:=public.finalizar_recebimento_com_continuidade('${rec}','${after}',120,false,null,null,null,snapshot,null);if r<>'{"status":"fechado","efeito_novo":true}'::jsonb then raise exception 'finalization not confirmed';end if;end$final$;commit;
 ${setting(after)}${assertSql('(select count(*)from public.recebimentos)=0','closed context retained full read')}${assertSql('(select count(*)from public.matic_sku)=0','finalization cap survived commit')}${assertSql(`(public.consultar_finalizacao_recebimento('${rec}')->>'confirmado')='true'`,'own factual receipt missing')}
 reset role;${assertSql("(select count(*)from public.matic_sku)=1 and exists(select 1 from public.matic_sku where codigo_produto='CATALOGO_GLOBAL'and ref_meia='42')",'canonical SKU target changed')}`);
 check('OFF-rollback-preserves-data-and-legacy',`update recebimento_continuidade_privado.configuracao set habilitado=false;${setting(after)}${assertSql('(select count(*)from public.recebimentos)=2','OFF changed parents')}${assertSql('(select count(*)from public.matic_sku)=1','OFF changed catalog')}`);
}catch(error){result.failure=error instanceof Error?error.message:'native-failure';throw error;}finally{
 if(container){const owner=docker(['inspect','-f','{{index .Config.Labels "lebebe.r03.read"}}',container]);if(owner!==nonce)throw Error('Cleanup ownership not confirmed');docker(['rm','-f',container]);result.cleanup=true;}
 console.log(JSON.stringify(result,null,2));
}
