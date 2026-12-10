// PostgreSQL17.12 nativo em container próprio sem rede/portas/mounts.
// Auth, whitelist e relógio são fixtures explícitas; não acessa Supabase.
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
const image='public.ecr.aws/supabase/postgres:17.12.0.002';
const nonce=randomUUID(),name='lebebe-r03-read-'+nonce.slice(0,8);
const fixture=execFileSync(process.execPath,['scripts/permissoes/ensaiar-catalogo-detalhe-entidade.test.mjs','--emit-fixture'],{encoding:'utf8',maxBuffer:5_000_000});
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

try{
 container=docker(['run','-d','--name',name,'--label','lebebe.r03.read='+nonce,'--network','none','--user','postgres','--entrypoint','/bin/bash',image,'-lc',
  'initdb -D /tmp/rls-data -A trust --locale=C.UTF-8 >/tmp/rls-init.log && exec postgres -D /tmp/rls-data -k /tmp -c listen_addresses= -c shared_buffers=64MB']);
 if(!/^[a-f0-9]{64}$/.test(container))throw Error('Container own ID not confirmed');
 let ready=false;
 for(let i=0;i<80;i++){try{docker(['exec',container,'pg_isready','-h','/tmp','-U','postgres']);ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}
 if(!ready)throw Error('Native PG did not become ready');
 result.version=sql("select current_setting('server_version_num');");if(result.version!=='170012')throw Error('Expected PG17.12');
 sql(fixture);
 const get=`public.consultar_catalogo_detalhe_recebimento('${rec}')`;
 check('READONLY-matched-SKU-only-original-eight-fields',`begin read only;${setting(after)}${assertSql(`jsonb_array_length(${get})=1 and ${get}->0->>'codigo_produto'='CATALOGO_GLOBAL'and ${get}->0->>'corredor_sugerido'='A'and not(${get}::text like '%FOREIGN%')`,'catalog boundary changed')}${assertSql('(select count(*)from public.matic_sku)=0','raw catalog leaked')}commit;`);
 sql('create policy catalog_native_sku_deny on public.matic_sku as restrictive for select to authenticated using(false)');
 check('READONLY-original-SKU-RLS-preserved',`begin read only;${setting(after)}${assertSql(`${get}='[]'::jsonb`,'SKU RLS bypassed')}commit;`);
 sql('drop policy catalog_native_sku_deny on public.matic_sku;create policy catalog_native_parent_deny on public.recebimentos as restrictive for select to authenticated using(false)');
 const deny=`do $deny$declare refused boolean:=false;begin begin perform ${get};exception when sqlstate 'PT403't hen refused:=true;end;if not refused then raise exception 'not denied';end if;end$deny$;`.replace('t hen','then');
 check('READONLY-original-parent-RLS-preserved',`begin read only;${setting(after)}${deny}commit;`);
 sql('drop policy catalog_native_parent_deny on public.recebimentos;update public.app_perfis_acesso set ativo=false');
 check('READONLY-revocation-fresh',`begin read only;${setting(after)}${deny}commit;`);
 sql('update public.app_perfis_acesso set ativo=true;update recebimento_continuidade_privado.configuracao set habilitado=false');
 check('OFF-raw-legacy-preserved-getter-closed',`begin read only;${setting(after)}${assertSql('(select count(*)from public.matic_sku)=2','legacy lost rows')}do $deny$declare refused boolean:=false;begin begin perform ${get};exception when sqlstate 'PT503'then refused:=true;end;if not refused then raise exception 'OFF getter open';end if;end$deny$;commit;`);
}catch(error){result.failure=error instanceof Error?error.message:'native-failure';throw error;}finally{
 if(container){const owner=docker(['inspect','-f','{{index .Config.Labels "lebebe.r03.read"}}',container]);if(owner!==nonce)throw Error('Cleanup ownership not confirmed');docker(['rm','-f',container]);result.cleanup=true;}
 console.log(JSON.stringify(result,null,2));
}
