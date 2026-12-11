// Componente legado real, transporte fixture local. EditorCapacidades aprovado intocado.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium }=await import(pathToFileURL(process.env.LEBEBE_PLAYWRIGHT_RUNTIME).href);
const root=fileURLToPath(new URL('../../',import.meta.url));
const server=await createServer({configFile:false,root,cacheDir:'node_modules/.cache/permissoes-d021-admin',esbuild:{jsx:'automatic'},optimizeDeps:{entries:[],include:['react','react-dom/client','lucide-react']},resolve:{alias:{'@':root+'src'}},server:{host:'127.0.0.1',port:3231,strictPort:true,watch:null},plugins:[{name:'admin-legado-fixture',configureServer(s){s.middlewares.use(async(req,res,next)=>{
 if(req.url!=='/')return next();
 const html=`<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/src/app/globals.css"></head><body><div id="root"></div><script type="module">import React from 'react';import{createRoot}from'react-dom/client';import PerfilEditor from '/src/app/superadmin/_components/PerfilEditor.tsx';createRoot(document.getElementById('root')).render(React.createElement(PerfilEditor));</script></body></html>`;
 res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/',html));
});}}]});
await server.listen();const browser=await chromium.launch({headless:true,channel:'msedge'});
try{
 for(const viewport of [{width:1365,height:900},{width:390,height:844}]){
  let erroCatalogo=true,solicitacoesA=0,concluidasA=0;const erros=[],salvos=[];
  let permitido=false,horaInicio='07:00',revisaoPerm='1'.repeat(64),revisaoJanelas='4'.repeat(64);
  let conflitoPerm=true,conflitoJanelas=true,leiturasB=0;
  let liberarA,notificarA,notificarConclusao;
  const bloqueioA=new Promise(r=>{liberarA=r}),duasA=new Promise(r=>{notificarA=r}),finalA=new Promise(r=>{notificarConclusao=r});
  const context=await browser.newContext({viewport});
  await context.route('**/*',async route=>{
   const url=new URL(route.request().url());if(url.origin!=='http://127.0.0.1:3231')return route.abort('blockedbyclient');
   if(!url.pathname.startsWith('/api/superadmin/'))return route.continue();
   if(url.pathname==='/api/superadmin/perfis')return route.fulfill({status:erroCatalogo?500:200,contentType:'application/json',body:JSON.stringify(erroCatalogo?{ok:false}:{ok:true,perfis:['a','b'].map(id=>({id,chave:'teste_'+id,nome:'Perfil '+id,ativo:true,descricao:null}))})});
   const [,id,tipo]=url.pathname.match(/perfis\/([ab])\/(permissoes|janelas)/)??[];
   assert.ok(id&&tipo,'Rota inesperada '+url.pathname);
   if(route.request().method()==='PUT'){
    const body=route.request().postDataJSON();salvos.push({id,tipo,body});
    assert.equal(body.revisaoEsperada,tipo==='permissoes'?revisaoPerm:revisaoJanelas);
    if(tipo==='permissoes'&&conflitoPerm){conflitoPerm=false;revisaoPerm='2'.repeat(64);return route.fulfill({status:409,contentType:'application/json',body:'{"ok":false,"message":"Conflito: alterações mantidas."}'});}
    if(tipo==='janelas'&&conflitoJanelas){conflitoJanelas=false;horaInicio='09:00';revisaoJanelas='5'.repeat(64);return route.fulfill({status:409,contentType:'application/json',body:'{"ok":false,"message":"Conflito: horários mantidos."}'});}
    if(tipo==='permissoes'){permitido=body.permissoes[0].permitido;revisaoPerm='3'.repeat(64);}else{horaInicio=body.janelas[0].horaInicio;revisaoJanelas='6'.repeat(64);}
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,revisao:tipo==='permissoes'?revisaoPerm:revisaoJanelas})});
   }
   if(id==='a'){solicitacoesA++;if(solicitacoesA===2)notificarA();await bloqueioA;}
   else leiturasB++;
   const body=tipo==='permissoes'?{ok:true,revisao:revisaoPerm,permissoes:[{moduloId:'mod-'+id,chave:'mod_'+id,nome:'Permissão '+id,grupo:'Teste',permitido}]}:{ok:true,revisao:revisaoJanelas,janelas:[{tipo:'seg_sex',ativo:true,horaInicio,horaFim:'20:00'}]};
   await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
   if(id==='a'){concluidasA++;if(concluidasA===2)notificarConclusao();}
  });
  const page=await context.newPage();page.on('pageerror',e=>erros.push(e.message));await page.goto('http://127.0.0.1:3231');
  await page.getByRole('alert').filter({hasText:'Não foi possível carregar os perfis'}).waitFor();
  assert.equal(await page.getByRole('combobox').isDisabled(),true);
  erroCatalogo=false;await page.getByRole('button',{name:'Tentar novamente',exact:true}).click();await page.locator('select option[value="b"]').waitFor({state:'attached'});
  await page.getByRole('combobox').selectOption('a');await duasA;
  assert.equal(await page.getByRole('button',{name:'Salvar permissões',exact:true}).isDisabled(),true);
  await page.getByRole('combobox').selectOption('b');await page.getByText('Permissão b',{exact:true}).waitFor();
  liberarA();await finalA;await page.evaluate(()=>new Promise(requestAnimationFrame));
  assert.equal(await page.getByText('Permissão a',{exact:true}).count(),0);assert.equal(await page.getByText('Permissão b',{exact:true}).count(),1);
  await page.getByRole('switch',{name:'Permissão b Bloqueado'}).click();await page.getByRole('button',{name:'Salvar permissões',exact:true}).click();
  await page.getByText('Conflito: alterações mantidas.').waitFor();
  assert.equal(await page.getByRole('switch',{name:'Permissão b Liberado'}).getAttribute('aria-checked'),'true');
  assert.equal(await page.getByRole('button',{name:'Salvar permissões',exact:true}).isDisabled(),true);
  assert.equal(leiturasB,2,'409 não recarrega e apaga edição automaticamente');
  await page.getByRole('switch',{name:'Permissão b Liberado'}).click();
  await page.getByRole('button',{name:'Recarregar e descartar alterações',exact:true}).waitFor();
  await page.getByRole('button',{name:'Recarregar e descartar alterações',exact:true}).click();
  await page.getByRole('switch',{name:'Permissão b Bloqueado'}).waitFor();
  await page.getByRole('switch',{name:'Permissão b Bloqueado'}).click();await page.getByRole('button',{name:'Salvar permissões',exact:true}).click();
  await page.getByText('Alterações não salvas',{exact:true}).waitFor({state:'hidden'});
  assert.deepEqual(salvos.slice(0,2),['1','2'].map(digito=>({id:'b',tipo:'permissoes',body:{revisaoEsperada:digito.repeat(64),permissoes:[{moduloId:'mod-b',permitido:true}]}})));
  await page.locator('input[type="time"]').first().fill('08:00');
  const leiturasAntes=leiturasB;await page.getByRole('button',{name:'Salvar horários',exact:true}).click();
  await page.getByText('Conflito: horários mantidos.').waitFor();
  assert.equal(await page.locator('input[type="time"]').first().inputValue(),'08:00');
  assert.equal(await page.getByRole('button',{name:'Salvar horários',exact:true}).isDisabled(),true);
  assert.equal(leiturasB,leiturasAntes);
  await page.locator('input[type="time"]').first().fill('08:30');
  await page.getByRole('button',{name:'Recarregar e descartar alterações',exact:true}).waitFor();
  await page.screenshot({path:`docs/projetos/auditoria-geral-permissoes/capturas/d022-admin-legado-conflito-${viewport.width}.png`,fullPage:true});
  await page.getByRole('button',{name:'Recarregar e descartar alterações',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('input[type="time"]')?.value==='09:00');
  await page.locator('input[type="time"]').first().fill('08:00');
  const confirmado=page.waitForResponse(r=>r.url().endsWith('/janelas')&&r.request().method()==='GET');
  await page.getByRole('button',{name:'Salvar horários',exact:true}).click();await confirmado;
  await page.getByRole('button',{name:'Salvar horários',exact:true}).waitFor();
  assert.equal(salvos.length,4);assert.deepEqual(salvos.slice(2).map(s=>s.body.revisaoEsperada),['4'.repeat(64),'5'.repeat(64)]);
  assert.equal(erros.length,0,erros.join('\n'));await context.close();
 }
 console.log(JSON.stringify({componente:'PerfilEditor legado real',transporte:'fixture local',desktopMobile:true,catalogoFalhaExplicita:true,recuperacaoManual:true,respostaAntigaDescartada:true,saveSomentePerfilAtual:true,conflitoPreservaPermissoesEJanelas:true,revisaoEsperadaNosQuatroSaves:true,reloadSomenteManual:true,pageerrors:0}));
}finally{await browser.close();await server.close();}
