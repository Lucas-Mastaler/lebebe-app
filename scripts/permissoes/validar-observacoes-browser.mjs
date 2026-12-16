// Componente real, transporte sintético local. Não é integração operacional SGI.
import './carregar-modulo-ts.mjs';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.LEBEBE_PLAYWRIGHT_RUNTIME).href);
const root=fileURLToPath(new URL('../../',import.meta.url));
const server=await createServer({configFile:false,root,esbuild:{jsx:'automatic'},optimizeDeps:{entries:[],include:['react','react-dom/client','lucide-react']},resolve:{alias:{'@':root+'src'}},server:{host:'127.0.0.1',port:3227,strictPort:true,watch:null},plugins:[{name:'observacoes-fixture',configureServer(s){s.middlewares.use(async(req,res,next)=>{
  if(req.url!=='/')return next();
  const html=`<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/src/app/globals.css"></head><body><div id="root"></div><script type="module">import React from 'react';import{createRoot}from'react-dom/client';import{ModalObservacoes}from'/src/components/inteligencia-comercial/ModalObservacoes.tsx';createRoot(document.getElementById('root')).render(React.createElement(ModalObservacoes,{open:true,onOpenChange:()=>{},numeroLancamento:'SINTETICO',clienteNome:'Cliente sintético'}));</script></body></html>`;
  res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/',html));
});}}]});
await server.listen();const browser=await chromium.launch({headless:true,channel:'msedge'});
try{
  for(const viewport of [{width:1365,height:900},{width:390,height:844}]){
    let status=403,deletes=0;const errors=[];const context=await browser.newContext({viewport});
    await context.route('**/*',route=>{
      const u=new URL(route.request().url());if(u.origin!=='http://127.0.0.1:3227')return route.abort('blockedbyclient');
      if(u.pathname.startsWith('/api/sgi/observacoes')){
        if(route.request().method()==='DELETE'){deletes++;return route.fulfill({status,contentType:'application/json',body:'{}'});}
        const observacoes=u.pathname.endsWith('/cliente')?[]:[{id:'sintetico',numero_lancamento:'SINTETICO',cliente_nome:'Cliente sintético',observacao:'OBSERVAÇÃO SINTÉTICA PRESERVADA',criado_por:'Administrador sintético',created_at:'2026-12-09T12:00:00Z'}];
        return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({observacoes})});
      }
      return route.continue();
    });
    const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:3227');
    const item=page.getByText('OBSERVAÇÃO SINTÉTICA PRESERVADA',{exact:true});await item.waitFor();await item.hover();
    await page.getByRole('button',{name:'Excluir',exact:true}).click();
    await page.getByRole('dialog',{name:'Excluir observação?'}).getByRole('button',{name:'Excluir',exact:true}).click();
    await page.getByRole('alert').filter({hasText:'Você não tem permissão'}).waitFor();assert.equal(await item.count(),1);
    await page.screenshot({path:`docs/projetos/auditoria-geral-permissoes/capturas/d020-observacoes-${viewport.width}.png`,fullPage:true});
    status=200;await item.hover();await page.getByRole('button',{name:'Excluir',exact:true}).click();
    await page.getByRole('dialog',{name:'Excluir observação?'}).getByRole('button',{name:'Excluir',exact:true}).click();
    await item.waitFor({state:'hidden'});assert.equal(deletes,2);assert.equal(errors.length,0,errors.join('\n'));await context.close();
  }
  console.log(JSON.stringify({component:'ModalObservacoes real',transport:'fixture',desktopMobile:true,failurePreservesItem:true,successRemovesItem:true,consoleErrors:0}));
}finally{await browser.close();await server.close();}
