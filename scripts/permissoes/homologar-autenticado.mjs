// Homologação HTTP real no DEV, sem emails, credenciais em disco ou conta operacional.
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { reserveSyntheticAuthHash } from '../dev-safety/synthetic-policy.mjs';
const file = '.env.permissoes-escopo.json';
if (process.argv.includes('--preparar')) {
  if (fs.existsSync(file)) throw Error('Escopo já existe: revisar antes de reutilizar');
  const scope = { version:1, project:'lwsahhiivxewvwlctppx', expires:Date.now()+3_600_000,
    profile:randomUUID(),profileKey:'teste_permissoes_'+randomUUID().replaceAll('-','_'),
    actors:Array.from({length:3},()=>({operationalId:randomUUID(),authId:randomUUID(),email:'permissoes-'+randomUUID()+'@example.invalid'})) };
  fs.writeFileSync(file,JSON.stringify(scope,null,2)); console.log(JSON.stringify(scope));
} else {
  process.env.NODE_ENV='development'; process.env.LEBEBE_PERMISSOES_ESCOPO=file;
  await import('../dev-safety/register.mjs');
  const scope=JSON.parse(fs.readFileSync(file,'utf8'));
  const admin=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  if(process.argv.includes('--limpar-auth')) {
    for(const actor of scope.actors){const {error}=await admin.auth.admin.deleteUser(actor.authId);if(error)throw Error('Falha ao excluir identidade sintética: '+error.status);}
    console.log('Identidades Auth sintéticas excluídas');
  } else {
    const base='http://127.0.0.1:3104';
    const sessions=[], clients=[];
    for (const actor of scope.actors) {
      const {data,error}=await admin.auth.admin.generateLink({type:'magiclink',email:actor.email});
      if(error)throw Error('Falha ao gerar sessão sintética: '+error.status);
      actor.authId=data.user.id; fs.writeFileSync(file,JSON.stringify(scope,null,2));
      reserveSyntheticAuthHash(scope,actor.email,data.properties.hashed_token);
      const jar=new Map();
      const client=createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth:{autoRefreshToken:false},cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:values=>values.forEach(c=>jar.set(c.name,c.value))}});
      const result=await client.auth.verifyOtp({type:'email',token_hash:data.properties.hashed_token});
      if(result.error||result.data.user?.id!==actor.authId)throw Error('Sessão sintética não confirmada');
      sessions.push([...jar].map(([k,v])=>`${k}=${v}`).join('; '));
      clients.push(client);
    }
    const call=async(session,method,path,payload)=>{
      const res=await fetch(base+path,{method,headers:{...(session?{cookie:session}:{}),'Content-Type':'application/json'},...(payload?{body:JSON.stringify(payload)}:{})});
      return {status:res.status,body:await res.json()};
    };
    if(process.argv.includes('--browser')) {
      if(!process.env.LEBEBE_PLAYWRIGHT_RUNTIME)throw Error('Informar runtime Playwright oficial disponível');
      const {chromium}=await import(pathToFileURL(process.env.LEBEBE_PLAYWRIGHT_RUNTIME).href);
      const browser=await chromium.launch({headless:true,channel:'msedge'});
      try {
        const context=await browser.newContext({viewport:{width:1365,height:900}});
        await context.route('**/*',route=>{
          const u=new URL(route.request().url());
          if(u.origin===base||(u.hostname===scope.project+'.supabase.co'&&route.request().method()==='GET'))return route.continue();
          return route.abort('blockedbyclient');
        });
        await context.addCookies(sessions[2].split('; ').map(c=>{const i=c.indexOf('=');return {name:c.slice(0,i),value:c.slice(i+1),domain:'127.0.0.1',path:'/',httpOnly:false,sameSite:'Lax'};}));
        const page=await context.newPage();let permissionsRequests=0;const errors=[];
        page.on('request',r=>{if(new URL(r.url()).pathname==='/api/me/permissoes')permissionsRequests++;});
        page.on('pageerror',error=>errors.push(error.message));
        const ready=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/me/permissoes'&&r.status()===200);
        await page.goto(base+'/inicio');await ready;
        assert.equal(permissionsRequests,1,'Sidebar e Início precisam compartilhar um único GET inicial');
        const requestsInitial=permissionsRequests;
        await page.goto(base+'/promocoes-do-mes');
        await page.getByText('Homologação sintética D-020',{exact:true}).first().waitFor();
        await page.waitForFunction(()=>!document.body.innerText.includes('Carregando...'));
        assert.equal(await page.getByRole('button',{name:'Adicionar',exact:true}).count(),0);
        assert.equal(await page.getByRole('button',{name:/Editar|Excluir/}).count(),0);
        for(const viewport of [{width:1365,height:900},{width:390,height:844}]){
          await page.setViewportSize(viewport);
          if(viewport.width<768){
            await page.getByRole('button',{name:'Recolher menu',exact:true}).click();
            await page.waitForFunction(()=>document.querySelector('aside').getBoundingClientRect().width<=1&&getComputedStyle(document.querySelector('main')).paddingLeft==='0px');
          }
          await page.screenshot({path:`docs/projetos/auditoria-geral-permissoes/capturas/d020-promocoes-${viewport.width}.png`,fullPage:true});
          const layout=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>innerWidth+1&&getComputedStyle(e).position!=='fixed';}).slice(0,8).map(e=>({tag:e.tagName,classes:e.className,right:e.getBoundingClientRect().right}))}));
          console.log(JSON.stringify({layout}));
          assert.equal(layout.scroll<=layout.width,true);
        }
        await page.goto(base+'/promocoes-mes/view');await page.getByRole('heading',{name:'Homologação sintética D-020',exact:true}).waitFor();
        assert.equal(errors.length,0,errors.join('\n'));
        console.log(JSON.stringify({browser:'Edge headless, Auth DEV real/cookies em RAM',permissionsRequestsInitial:requestsInitial,crudHidden:true,desktopMobile:true,view:true,consoleErrors:errors.length,storageUpload:false}));
        await context.close();
      } finally { await browser.close(); }
    } else if(process.argv.includes('--hub-digisac')) {
      const endpoints = [
        ['GET','/api/hub-vendas/alertas'],
        ['POST','/api/hub-vendas/alertas/teste'],
        ['POST','/api/hub-vendas/filas/00000000-0000-4000-8000-000000000001/acao'],
        ['GET','/api/hub-vendas/filas/00000000-0000-4000-8000-000000000001'],
        ['GET','/api/hub-vendas/filas'],
        ['PATCH','/api/hub-vendas/limite'],
        ['GET','/api/hub-vendas/limite'],
        ['POST','/api/hub-vendas/pausar'],
        ['POST','/api/hub-vendas/reativar'],
        ['GET','/api/hub-vendas/resumo'],
        ['GET','/api/hub-vendas/status'],
        ['POST','/api/digisac/finalizacoes-automaticas/00000000-0000-4000-8000-000000000001/fechar'],
        ['POST','/api/digisac/finalizacoes-automaticas/00000000-0000-4000-8000-000000000001/verificar-status'],
        ['POST','/api/digisac/finalizacoes-automaticas/conexoes'],
        ['GET','/api/digisac/finalizacoes-automaticas/conexoes'],
        ['GET','/api/digisac/finalizacoes-automaticas/diagnostico'],
        ['GET','/api/digisac/finalizacoes-automaticas/execucoes'],
        ['POST','/api/digisac/finalizacoes-automaticas/executar'],
        ['POST','/api/digisac/finalizacoes-automaticas/fechar-selecionados'],
        ['POST','/api/digisac/finalizacoes-automaticas/registrar-pendentes'],
        ['GET','/api/digisac/finalizacoes-automaticas/resumo'],
        ['GET','/api/digisac/finalizacoes-automaticas'],
      ];
      const results=[];
      for(const [method,path] of endpoints){const r=await call(sessions[2],method,path,['POST','PATCH'].includes(method)?{}:null);assert.equal(r.status,403,path);results.push({path,status:r.status});}
      console.log(JSON.stringify({results,realAuth:true,externalEffects:false}));
    } else if(process.argv.includes('--lote-inicial')) {
      const expected=Number(process.argv[process.argv.indexOf('--lote-inicial')+1]);
      const endpoints=[['POST','/api/agendamentos/pesquisar'],['POST','/api/dashboard/pesquisar'],['POST','/api/dashboard/estatisticas'],['POST','/api/dashboard/vacuo-ativo'],['GET','/api/dashboard/estatisticas/servicos'],['POST','/api/chamados-finalizados/pesquisar'],['GET','/api/chamados-finalizados/agendamentos'],['GET','/api/digisac/schedule']];
      const results=[];
      for(const [method,path] of endpoints){const r=await call(sessions[2],method,path,method==='POST'?{}:null);assert.equal(r.status,expected,`${path}: esperado ${expected}, recebido ${r.status}`);results.push({path,status:r.status});}
      const dto=await call(sessions[2],'GET','/api/me/permissoes');assert.equal(dto.status,200);
      if(expected===403)for(const key of ['agendamentos','horarios_agendamentos','dashboard','chamados_finalizados'])assert.equal(dto.body.chavesPermitidas.includes(key),false);
      console.log(JSON.stringify({results,menuFiltered:expected===403,realAuth:true,externalEffects:false}));
      const direct=await clients[2].from('usuarios_info').select('contact_id,observacao');
      assert.equal(direct.error,null);assert.equal(direct.data.length,0);
      if(process.argv.includes('--acompanhar')) {
        const continuar=()=>new Promise(resolve=>process.stdin.once('data',resolve));
        console.log('AGUARDANDO_CONCESSAO_SINTETICA');await continuar();
        const allow=await call(sessions[2],'GET','/api/me/permissoes');
        for(const key of ['agendamentos','horarios_agendamentos','dashboard','chamados_finalizados'])assert.equal(allow.body.chavesPermitidas.includes(key),true);
        assert.equal((await call(sessions[2],'POST','/api/dashboard/pesquisar',{})).status,400);
        const rows=await clients[2].from('usuarios_info').select('contact_id,observacao');
        assert.equal(rows.error,null);assert.equal(rows.data.length,1);assert.equal(rows.data[0].contact_id.startsWith('teste_permissoes:'),true);
        console.log('CONCESSAO_CONFIRMADA_MESMA_SESSAO; AGUARDANDO_REVOGACAO_SINTETICA');await continuar();
        assert.equal((await call(sessions[2],'POST','/api/dashboard/pesquisar',{})).status,403);
        const denied=await clients[2].from('usuarios_info').select('contact_id,observacao');assert.equal(denied.error,null);assert.equal(denied.data.length,0);
        console.log(JSON.stringify({sameSession:true,grantReflected:true,revocationReflected:true,directRls:{deniedBefore:0,allowedSynthetic:1,deniedAfter:0},externalEffects:false}));
        process.stdin.pause();
      }
    } else {
    const path=`/api/superadmin/perfis/${scope.profile}/capacidades`;
    assert.equal((await call(null,'GET',path)).status,401);
    assert.equal((await call(sessions[2],'GET',path)).status,403);
    const before=await call(sessions[0],'GET',path);assert.equal(before.status,200);
    const version=before.body.snapshot.versao;
    assert.equal((await call(sessions[0],'PUT',path,{versaoEsperada:version,concessoes:{'pedidos_personalizados.criar':true}})).status,422);
    const results=await Promise.all(sessions.slice(0,2).map(session=>call(session,'PUT',path,{versaoEsperada:version,concessoes:{'dashboard.visualizar':true}})));
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
    const after=await call(sessions[1],'GET',path);assert.equal(after.status,200);
    assert.equal(after.body.snapshot.versao,version+1);assert.equal(after.body.snapshot.concessoes['dashboard.visualizar'],true);
    assert.equal(after.body.snapshot.auditoria.length,Math.min(20,before.body.snapshot.auditoria.length+1));
    assert.equal((await call(sessions[0],'PUT',path,{versaoEsperada:version+1,concessoes:{}})).status,200);
    const final=await call(sessions[0],'GET',path);assert.deepEqual(final.body.snapshot.concessoes,{});assert.equal(final.body.snapshot.auditoria.length,Math.min(20,before.body.snapshot.auditoria.length+2));
    console.log(JSON.stringify({auth:'Supabase DEV real, cookies SSR em memória',anonymous:401,nonAdmin:403,dependency:422,concurrent:results.map(r=>r.status).sort(),persisted:true,revoked:true,auditEvents:2,version:final.body.snapshot.versao,externalEffects:false}));
    }
  }
}
