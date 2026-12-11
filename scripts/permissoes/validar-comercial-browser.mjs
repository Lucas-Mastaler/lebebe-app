// Modal real com dados/HTTP sintéticos locais: não homologa SGI ou DigiSac externo.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath, pathToFileURL } from 'node:url';
if (!process.env.LEBEBE_PLAYWRIGHT_RUNTIME) throw Error('Informar runtime Playwright oficial');
const { chromium } = await import(pathToFileURL(process.env.LEBEBE_PLAYWRIGHT_RUNTIME).href);
const root = fileURLToPath(new URL('../../', import.meta.url));
const origem = 'http://127.0.0.1:3229';
const server = await createServer({ configFile:false, root, esbuild:{jsx:'automatic'},define:{'process.env': '{}'},
  optimizeDeps:{entries:[],include:['react','react-dom/client','lucide-react','next/link']},
  resolve:{alias:{'@':root+'src'}},server:{host:'127.0.0.1',port:3229,strictPort:true,watch:null},
  plugins:[{name:'comercial-fixture',configureServer(s){s.middlewares.use(async(req,res,next)=>{
    if(!req.url?.startsWith('/?') && req.url!=='/')return next();
    const html=`<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/src/app/globals.css"></head><body><div id="root"></div><script type="module">
      import React,{useState}from'react';import{createRoot}from'react-dom/client';import{ModalDetalheVenda}from'/src/components/inteligencia-comercial/ModalDetalheVenda.tsx';import{TooltipProvider}from'/src/components/ui/tooltip.tsx';
      window.sincronizacoesConcluidas=0;function App(){const[numero,setNumero]=useState('SINTETICO_A');const[aberto,setAberto]=useState(true);window.trocarVenda=setNumero;window.abrirModal=setAberto;const modo=new URLSearchParams(location.search).get('modo');const negado=modo==='negado';
      return React.createElement(ModalDetalheVenda,{open:aberto,onOpenChange:setAberto,onSyncCompleted:()=>{window.sincronizacoesConcluidas++},venda:{id:numero,numero_lancamento:numero,cliente:'Cliente sintético',valor_total:100},podeConversas:!negado&&modo!=='sem-conversas',podeIa:!negado,podeExecutarIa:!negado&&modo!=='ia-leitura',podeSincronizar:!negado,podeCriarObservacao:!negado});}
      createRoot(document.getElementById('root')).render(React.createElement(TooltipProvider,null,React.createElement(App)));</script></body></html>`;
    res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/',html));
  });}}]});
await server.listen();
const browser = await chromium.launch({headless:true,channel:'msedge'});
try {
  for(const viewport of [{width:1365,height:900},{width:390,height:844}]){
    for(const modo of ['permitido','negado','sem-conversas','ia-leitura']){
      const negado=modo==='negado';
      const chamadas=[];const erros=[];let comandosSinteticosPermitidos=false;let totalComandos=0;
      let liberarStatus;
      const statusRetido=new Promise(resolve=>{liberarStatus=resolve});
      const context=await browser.newContext({viewport});
      await context.route('**/*',async route=>{
        const u=new URL(route.request().url());if(u.origin!==origem)return route.abort('blockedbyclient');
        if(!u.pathname.startsWith('/api/'))return route.continue();
        if(route.request().method()==='POST'){
          assert.equal(comandosSinteticosPermitidos,true,'Comando apenas no cenário de regressão explicitamente sintético');
          assert.ok(['/api/sgi/digisac/sincronizar-venda','/api/sgi/digisac/processar-fila'].includes(u.pathname));
          totalComandos++;
          const payload=u.pathname.endsWith('/sincronizar-venda')?{jobId:'job-sintetico',status:'pendente'}:{status:'concluido',totalCicloVenda:1,totalHistorico:2};
          return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(payload)});
        }
        assert.equal(route.request().method(),'GET');
        chamadas.push(u.pathname+u.search);
        if(u.pathname.endsWith('/sync-status')&&u.searchParams.get('numeroLancamento')==='SINTETICO_ATRASADO')await statusRetido;
        const detalhe=u.pathname.startsWith('/api/sgi/vendas/');
        const payload=detalhe?{id:u.pathname.split('/').at(-1),numero_lancamento:u.pathname.split('/').at(-1),cliente:'Cliente sintético',valor_total:100,contatos_lista:[],produtos:[],pagamentos:[],vendasCliente:[],pedidosPersonalizados:[]}
          :u.pathname.endsWith('/sync-status')?{status:u.searchParams.get('numeroLancamento')==='SINTETICO_SEM_SYNC'?'nao_encontrado':'concluido',resultadoJson:{totalCicloVenda:1,totalHistorico:2}}
          :u.pathname.endsWith('/analise-status')?{job:null,chamados:[],consolidado:null}
          :u.pathname.endsWith('/agendamentos-futuros')?{agendamentos:[]}
          :{observacoes:[]};
        return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(payload)});
      });
      const page=await context.newPage();page.on('pageerror',error=>erros.push(error.message));
      await page.goto(origem+'/?modo='+modo,{waitUntil:'domcontentloaded',timeout:60000});
      await page.getByRole('heading',{name:'Dados da Venda',exact:true}).waitFor();
      await page.waitForFunction(()=>document.body.textContent.includes('Nenhuma observação'));
      const opcionais=()=>chamadas.filter(c=>/sync-status|analise-status|agendamentos-futuros/.test(c));
      assert.equal(opcionais().length,0,'Abrir o resumo não carrega seções opcionais');
      if(negado){
        assert.equal(await page.getByRole('button',{name:'Consultar Digisac — Histórico de Chamados',exact:true}).count(),0);
        assert.equal(await page.getByRole('button',{name:'Consultar Análise IA dos Chamados',exact:true}).count(),0);
        assert.equal(await page.getByPlaceholder('Adicionar observação...').count(),0);
      }else if(modo==='permitido'){
        await Promise.all([page.waitForResponse(r=>r.url().includes('/sync-status')),page.waitForResponse(r=>r.url().includes('/analise-status')),page.getByRole('button',{name:'Consultar Análise IA dos Chamados',exact:true}).click()]);
        assert.equal(opcionais().length,2);
        await page.getByRole('button',{name:'Analisar com IA',exact:true}).waitFor();
        assert.equal(await page.getByRole('button',{name:'Analisar com IA',exact:true}).isEnabled(),true);
        await page.getByRole('button',{name:'Consultar Digisac — Histórico de Chamados',exact:true}).click();
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        assert.equal(chamadas.filter(c=>c.includes('/sync-status')).length,1,'Histórico reutiliza a elegibilidade já consultada por IA');
        await Promise.all([page.waitForResponse(r=>r.url().includes('/agendamentos-futuros')),page.getByRole('button',{name:'Consultar agendamentos futuros',exact:true}).click()]);
        assert.equal(opcionais().length,3);
        await page.evaluate(()=>window.trocarVenda('SINTETICO_B'));
        await page.getByRole('heading',{name:'Dados da Venda',exact:true}).waitFor();
        await page.getByRole('button',{name:'Consultar Digisac — Histórico de Chamados',exact:true}).waitFor();
        assert.equal(opcionais().length,3,'Trocar venda recolhe seções e não as carrega automaticamente');
        await page.evaluate(()=>window.trocarVenda('SINTETICO_ATRASADO'));
        await page.getByRole('button',{name:'Consultar Análise IA dos Chamados',exact:true}).waitFor();
        await Promise.all([page.waitForRequest(r=>r.url().includes('/sync-status')&&r.url().includes('SINTETICO_ATRASADO')),page.getByRole('button',{name:'Consultar Análise IA dos Chamados',exact:true}).click()]);
        const abortada=page.waitForEvent('requestfailed',{predicate:r=>r.url().includes('/sync-status')&&r.url().includes('SINTETICO_ATRASADO')});
        await page.evaluate(()=>window.trocarVenda('SINTETICO_SEM_SYNC'));
        await page.getByRole('button',{name:'Consultar Análise IA dos Chamados',exact:true}).waitFor();
        await Promise.all([page.waitForResponse(r=>r.url().includes('/sync-status')&&r.url().includes('SINTETICO_SEM_SYNC')),page.getByRole('button',{name:'Consultar Análise IA dos Chamados',exact:true}).click()]);
        liberarStatus();await abortada;
        await page.getByText('Sincronize o Digisac primeiro e certifique-se de que há chamados no ciclo da venda.',{exact:true}).waitFor();
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        assert.equal(await page.getByRole('button',{name:'Analisar com IA',exact:true}).count(),0,'Status atrasado da venda anterior não habilita IA na venda sem sync');
        // Componente real; os dois POSTs abaixo são interceptados neste contexto local.
        assert.equal(totalComandos,0,'Abrir/consultar/trocar venda não dispara comando');
        await page.getByRole('button',{name:'Consultar Digisac — Histórico de Chamados',exact:true}).click();
        comandosSinteticosPermitidos=true;
        await Promise.all([page.waitForResponse(r=>r.url().includes('/sincronizar-venda')),page.waitForResponse(r=>r.url().includes('/processar-fila')),page.getByRole('button',{name:'Sincronizar com Digisac',exact:true}).click()]);
        await page.getByRole('button',{name:'Atualizar',exact:true}).waitFor();
        await page.getByRole('button',{name:'Recolher Análise IA dos Chamados',exact:true}).click();
        await page.getByRole('button',{name:'Recolher Digisac — Histórico de Chamados',exact:true}).click();
        await Promise.all([page.waitForResponse(r=>r.url().includes('/sync-status')),page.getByRole('button',{name:'Consultar Digisac — Histórico de Chamados',exact:true}).click()]);
        await page.evaluate(()=>window.abrirModal(false));
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        assert.equal(await page.evaluate(()=>window.sincronizacoesConcluidas),1,'Fechar após sincronizar atualiza a lista mesmo após recolher/reabrir');
        assert.equal(totalComandos,2);
        comandosSinteticosPermitidos=false;
        await page.evaluate(()=>window.abrirModal(true));
        await page.getByRole('button',{name:'Consultar Análise IA dos Chamados',exact:true}).waitFor();
      }else{
        await Promise.all([page.waitForResponse(r=>r.url().includes('/analise-status')),page.getByRole('button',{name:'Consultar Análise IA dos Chamados',exact:true}).click()]);
        assert.equal(opcionais().length,1);
        assert.equal(chamadas.filter(c=>c.includes('/sync-status')).length,0,'IA sem direito a conversas ou apenas leitura não consulta o status Digisac');
        if(modo==='sem-conversas') await page.getByRole('button',{name:'Analisar com IA',exact:true}).waitFor();
        else assert.equal(await page.getByRole('button',{name:'Analisar com IA',exact:true}).count(),0);
      }
      assert.equal(totalComandos,modo==='permitido'?2:0,'Negados, sem conversas e IA somente leitura não disparam comandos');
      assert.equal(erros.length,0,erros.join('\n'));
      await page.screenshot({path:`docs/projetos/auditoria-geral-permissoes/capturas/d022-comercial-${viewport.width}-${modo}.png`,fullPage:true});
      liberarStatus();await context.close();
    }
  }
  console.log(JSON.stringify({componente:'ModalDetalheVenda real',transporte:'fixture HTTP local',desktopMobile:true,opcionaisAntes:3,opcionaisAberturaDepois:0,iaPrimeiroConsultaElegibilidade:2,historicoReutilizaStatus:true,opcionaisSobDemanda:3,negadosSemConsulta:true,semConversasOuSomenteLeituraNaoConsultaStatus:true,trocaVendaRecolhe:true,trocaVendaAbortaStatusAntigo:true,statusAntigoNaoHabilitaIa:true,sinalSincronizacaoPreservadoAposRecolherReabrir:true,comandosSomenteHttpSintetico:true,pageErrors:0}));
}finally{await browser.close();await server.close();}
