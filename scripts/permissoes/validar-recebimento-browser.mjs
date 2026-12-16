// Páginas reais com Auth e HTTP simulados locais. Não é homologação Matic real.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath, pathToFileURL } from 'node:url';

if (!process.env.LEBEBE_PLAYWRIGHT_RUNTIME) throw Error('Informar runtime Playwright oficial disponível');
const { chromium } = await import(pathToFileURL(process.env.LEBEBE_PLAYWRIGHT_RUNTIME).href);
const root = fileURLToPath(new URL('../../',import.meta.url));
const base = 'http://127.0.0.1:3231';
const mocks = {
  'next/navigation':`const router={push:()=>{},replace:()=>{}};export const useRouter=()=>router;export const useParams=()=>({id:'rec-sintetico'});export const usePathname=()=>location.pathname;export const useSearchParams=()=>new URLSearchParams(location.search);`,
  '@/lib/supabase/client':`const db={auth:{getUser:async()=>({data:{user:{email:'matic@example.invalid'}}})}};export const createClient=()=>db;`,
  '@/lib/auth/matic-emails':`export const isMaticEmail=()=>true;export const MATIC_ALLOWED_EMAILS=[];`,
  '@/lib/hooks/usePermissoes':`export function usePermissoes(){const negar=new URLSearchParams(location.search).get('negar');return {loading:false,error:false,acessoTotal:false,chavesPermitidas:['recebimento'],capacidades:negar?{[negar]:false}:{}};}`,
};
const server=await createServer({
  configFile:false,root,cacheDir:root+'node_modules/.cache/permissoes-d021-recebimento',esbuild:{jsx:'automatic'},
  optimizeDeps:{entries:[],include:['react','react-dom/client','lucide-react','@radix-ui/react-dialog','@radix-ui/react-popover','@radix-ui/react-slot','@radix-ui/react-tabs','class-variance-authority','clsx','react-day-picker','tailwind-merge']},
  resolve:{alias:{...Object.fromEntries(Object.keys(mocks).map(id=>[id,'\0recebimento:'+id])),'@':root+'src'}},
  server:{host:'127.0.0.1',port:3231,strictPort:true,watch:null},
  plugins:[{name:'recebimento-fixture',enforce:'pre',resolveId(id){if(id.startsWith('\0recebimento:'))return id;if(id in mocks)return '\0recebimento:'+id;},load(id){if(id.startsWith('\0recebimento:'))return mocks[id.slice('\0recebimento:'.length)];},configureServer(s){s.middlewares.use(async(req,res,next)=>{
    if(!['/','/detalhe'].includes(req.url?.split('?')[0]))return next();
    const html=`<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/src/app/globals.css"></head><body><div id="root"></div><script type="module">import React from'react';import{createRoot}from'react-dom/client';import Lista from'/src/app/recebimento/PageClient.tsx';import Detalhe from'/src/app/recebimento/[id]/PageClient.tsx';createRoot(document.getElementById('root')).render(React.createElement(location.pathname==='/detalhe'?Detalhe:Lista));</script></body></html>`;
    res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/',html));
  });}}],
});
await server.listen();
const browser=await chromium.launch({headless:true,channel:'msedge'});
const resultados=[];
try {
  for(const viewport of [{width:1365,height:900},{width:390,height:844}]) {
    const context=await browser.newContext({viewport});
    let detalhes=0,patches=0,recebidos=0,versao=null,modo='adiado',resolverPatch;
    const errors=[],corpos=[];
    const registroOS=()=>({id:'os-sintetico',recebimento_id:'rec-sintetico',nfe_item_id:null,is_os:true,os_numero:'OS-SINTETICA',os_atualizado_em:versao,
      numero_nf:'0000',sku_descricao:'OS SINTÉTICA',volumes_por_item:1,volumes_previstos_total:1,volumes_recebidos_total:recebidos,
      corredor_final:null,nivel_final:null,prateleira_final:null,divergencia_tipo:null,divergencia_obs:null,nfe_item:null,recebimento_item_volumes:[],status_calculado:recebidos?'concluido':'pendente'});
    const detalhe=()=>({id:'rec-sintetico',status:'aberto',periodo_inicio:'2026-12-01',periodo_fim:'2026-12-09',data_inicio:'2026-12-09T12:00:00Z',
      data_fim:null,timer_segundos_totais:0,timer_rodando:false,timer_ultima_acao:null,ultima_atividade_conferencia:null,total_previsto:1,total_recebido:recebidos,nfes:[],pausas:[],itens:[registroOS()]});
    const lista=Array.from({length:20},(_,i)=>({id:'fechado-'+i,status:'fechado',numero_recebimento:i+1,tem_divergencias:true,
      periodo_inicio:'2026-12-01',periodo_fim:'2026-12-09',data_inicio:'2026-12-09T12:00:00Z',data_fim:'2026-12-09T13:00:00Z',timer_segundos_totais:3600,
      total_previsto:1,total_recebido:1,total_itens:1,peso_total:0,qtd_os:0,numeros_os:[],recebimento_nfes:[{nfe_id:'nf-sintetica',nfe:{numero_nf:'0000',data_emissao:'2026-12-01',peso_total:0,volumes_total:1,is_os:false}}]}));
    await context.route('**/*',async route=>{
      const u=new URL(route.request().url());if(u.origin!==base)return route.abort('blockedbyclient');
      if(!u.pathname.startsWith('/api/'))return route.continue();
      const json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
      if(u.pathname==='/api/recebimento')return json({data:lista,pagination:{page:1,total:20,totalPages:1}});
      if(u.pathname.startsWith('/api/recebimento/fechado-')){
        detalhes++;return json({itens:[{numero_nf:'0000',nfe_item:{codigo_produto:'SINTETICO',descricao:'Produto sintético'},sku_descricao:'Produto sintético',divergencia_tipo:'faltou',divergencia_obs:'Divergência sintética'}]});
      }
      if(u.pathname==='/api/recebimento/rec-sintetico')return json(detalhe());
      if(u.pathname.endsWith('/os/OS-SINTETICA')){
        patches++;corpos.push(route.request().postDataJSON());
        if(modo==='adiado')await new Promise(resolve=>{resolverPatch=resolve;});
        if(modo==='conflito'){recebidos=1;versao='2026-12-09T12:02:00Z';return json({error:'OS alterada. Consulte o estado salvo.'},409);}
        recebidos=1;versao='2026-12-09T12:01:00Z';return json({volumes_recebidos:recebidos,updated_at:versao,pausa_criada:null});
      }
      return json({auto_paused:false});
    });
    const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base,{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Ver detalhes das NFs'}).first().waitFor();
    assert.equal(await page.getByRole('button',{name:'Ver detalhes das NFs'}).count(),20);
    assert.equal(detalhes,0,'Cartões fechados consultaram detalhe no mount');
    await page.getByRole('button',{name:'Ver detalhes das NFs'}).first().click();
    await page.getByText('Divergência sintética',{exact:true}).waitFor();assert.equal(detalhes,1);
    await page.screenshot({path:`docs/projetos/auditoria-geral-permissoes/capturas/d021-recebimento-lista-${viewport.width}.png`,fullPage:true});
    await page.goto(base+'/detalhe',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'OS (1)',exact:true}).click();
    await page.getByText('OS SINTÉTICA',{exact:true}).waitFor();
    await page.locator('button:has(svg.lucide-plus)').click();
    await page.waitForFunction(()=>document.body.textContent.includes('Salvando conferência'));
    assert.equal(patches,1);assert.equal(await page.getByRole('button',{name:'Finalizar',exact:true}).isDisabled(),true);
    await page.getByRole('button',{name:'Itens (0)',exact:true}).click();
    assert.equal(await page.getByText('OS SINTÉTICA',{exact:true}).count(),0);
    assert.equal(patches,1);resolverPatch();
    await page.getByRole('button',{name:'OS (1)',exact:true}).click();
    await page.getByText('Salvando conferência…',{exact:true}).waitFor({state:'hidden'});
    assert.equal(await page.getByRole('button',{name:'Finalizar',exact:true}).isEnabled(),true);
    assert.equal(patches,1);assert.equal(corpos[0].volumes_recebidos_esperado,0);assert.equal(corpos[0].atualizado_em_esperado,null);
    await page.screenshot({path:`docs/projetos/auditoria-geral-permissoes/capturas/d021-recebimento-os-${viewport.width}.png`,fullPage:true});
    recebidos=0;versao=null;modo='conflito';
    await page.goto(base+'/detalhe',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'OS (1)',exact:true}).click();await page.locator('button:has(svg.lucide-plus)').click();
    await page.getByRole('alert').filter({hasText:'OS alterada'}).waitFor();
    await page.getByText('Salvando conferência…',{exact:true}).waitFor({state:'hidden'});
    assert.equal(patches,2,'Conflito não pode causar replay automático');
    assert.equal(await page.getByRole('button',{name:'Finalizar',exact:true}).isEnabled(),true);
    await page.goto(base+'/detalhe?negar=recebimento.conferir',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'OS (1)',exact:true}).click();
    assert.equal(await page.locator('button:has(svg.lucide-plus)').isDisabled(),true);
    assert.equal(errors.length,0,errors.join('\n'));
    resultados.push({viewport:viewport.width,cartoesFechados:20,detalhesAoMontar:0,detalhesAoAbrir:1,salvamentoSobreviveTrocaAba:true,finalizacaoAguardaSalvar:true,conflitoReconciliaSemReplay:true,acaoNegadaDesabilitada:true,pageErrors:0});
    await context.close();
  }
  console.log(JSON.stringify({auth:'simulado',http:'fixture local',paginas:'componentes reais',resultados}));
} finally {await browser.close();await server.close();}
