// Componentes reais; Auth, permissões e APIs substituídos por fixtures locais.
// Não é homologação autenticada nem executa integração externa.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.LEBEBE_PLAYWRIGHT_RUNTIME).href);
const root = fileURLToPath(new URL('../../', import.meta.url));
const origin = 'http://127.0.0.1:3231';
const actor = '00000000-0000-4000-8000-000000000001';
const stamp = '2026-12-09T12:00:00Z';
const viewKeys = ['pedidos_personalizados_gestao.visualizar','pedidos_personalizados_novo.visualizar','atendimento_presencial.clientes_visualizar','atendimento_presencial_fluxo_lojas.visualizar'];
const actionKeys = ['pedidos_personalizados.criar','pedidos_personalizados.cancelar','pedidos_personalizados.administrativo_editar','pedidos_personalizados.comercial_editar','pedidos_personalizados.produtos_editar','pedidos_personalizados.observacoes_criar','pedidos_personalizados.produto_sgi_solicitar','pedidos_personalizados.anexos_visualizar','pedidos_personalizados.anexos_gerenciar','atendimento_presencial.clientes_criar','atendimento_presencial.clientes_editar','atendimento_presencial.historico_visualizar','atendimento_presencial_fluxo_lojas.atualizar'];
const produtoSgi = { status:'PENDENTE',statusRenomeacao:null,operacaoPendente:null,eventos:[],etapa:'PENDENTE',tentativas:0,precoEnviado:100,codigoSgi:null,nomeProduto:null };
const item = { id:actor,createdAt:stamp,updatedAt:stamp,fornecedor:{chave:'lebebe_exclusive',nome:'Le Bébé Exclusive'},unidade:{chave:'bigorrilho',nome:'BIGORRILHO'},consultora:'SINTÉTICA',cliente:'PEDIDO SINTÉTICO',telefone:null,numeroLancamento:null,dataEntrega:null,dataPedidoFornecedor:null,numeroPedidoCompra:null,comprador:null,status:'VENDA FECHADA',version:1,quantidadeTapetes:0,codigosProdutos:[],tiposTapetes:[],quantidadeItens:0,referenciasProdutos:[],quantidadeDecorisiItens:0,referenciasDecorisi:[],valorTotalCentavos:0,situacaoPrazo:null,recebidoEm:null,produtoSgi };
const detalhe = { ...item,tapetes:[],itens:[],decorisiItens:[],cotacaoDecorisi:null,historico:[],observacoes:[],valorTotalCentavos:0 };
const opcoes = {ok:true,fornecedor:{id:actor,chave:'moriah_tapetes',nome:'Moriah'},fornecedores:[{id:actor,chave:'moriah_tapetes',nome:'Moriah'}],unidades:[{chave:'bigorrilho',nome:'BIGORRILHO'}],produtos:['21157','21158','21159'].map((codigo,i)=>({id:String(i),codigo,descricao:'Produto sintético',precoM2Centavos:10000})),cores:Array.from({length:31},(_,i)=>({id:String(i),numero:String(i),codigo:String(i),nome:'Cor sintética'})),formatos:['REDONDO','RETANGULAR','ORGANICO'],limites:{tapetesPorPedido:10,coresPorTapete:6,medidaMinimaCm:10,medidaMaximaCm:1500}};
const cliente = {id:actor,nome:'CLIENTE SINTÉTICA',telefone:null,telefoneFormatado:null,parentesco:'mae',parentescoLabel:'Mãe',parentescoOutro:null,status:'ativo',version:1,origem:{consultoraNome:null,consultoraUsuarioId:null,unidadeId:null,unidadeNome:null,atendimentoId:null},criadoEm:stamp,atualizadoEm:stamp};
const resumo = {chave:'total',label:'Todas',grupos:null,gruposObservados:0,clientes:0,naoClientes:0,total:0,diferenca:null,cobertura:'missing',horasComDado:0,horasEsperadas:1};
const fluxo = {ok:true,filtros:{de:'2026-12-09',ate:'2026-12-09',unidadeId:'',horaDe:0,horaAte:24,tipo:'',situacao:'',consultora:''},unidades:[],consultoras:[],resumo,porFilial:[],porHora:[],externo:{state:'not_configured',fetchedAt:null,warnings:[]},diario:[],avisos:[],pranchetasAtualizadasEm:stamp,tabela:{registros:[],page:1,pageSize:20,total:0,pages:1}};
const server = await createServer({configFile:false,root,define:{'process.env':JSON.stringify({NODE_ENV:'development'})},cacheDir:root+'node_modules/.cache/permissoes-d021-pedidos',esbuild:{jsx:'automatic'},optimizeDeps:{entries:[],include:['react','react-dom/client','lucide-react','@radix-ui/react-checkbox','@radix-ui/react-dialog','@radix-ui/react-popover','@radix-ui/react-slot','@radix-ui/react-tabs','class-variance-authority','clsx','radix-ui','react-day-picker','tailwind-merge']},resolve:{alias:[{find:'@/lib/hooks/usePermissoes',replacement:'virtual:permissoes-fixture'},{find:'next/link',replacement:'virtual:next-link-fixture'},{find:'next/image',replacement:'virtual:next-image-fixture'},{find:'next/navigation',replacement:'virtual:next-navigation-fixture'},{find:'@',replacement:root+'src'}]},server:{host:'127.0.0.1',port:3231,strictPort:true,watch:null},plugins:[{
  name:'pedidos-atendimento-fixture',
  resolveId(id){if(id.startsWith('virtual:'))return '\0'+id;},
  load(id){
    if(id==='\0virtual:permissoes-fixture')return `export function usePermissoes(){const p=new URLSearchParams(location.search),negado=p.has('negado'),capacidades=Object.fromEntries([...${JSON.stringify(viewKeys)}.map(c=>[c,!negado]),...${JSON.stringify(actionKeys)}.map(c=>[c,!negado&&p.has('acoes')])]);return{loading:false,error:false,acessoTotal:false,chavesPermitidas:[],perfilChave:'consultora',capacidades}}`;
    if(id==='\0virtual:next-link-fixture')return `import React from 'react';export default function Link({children,...props}){return React.createElement('a',props,children)}`;
    if(id==='\0virtual:next-image-fixture')return `import React from 'react';export default function Image({src,alt,width,height,className,...props}){return React.createElement('img',{src,alt,width,height,className})}`;
    if(id==='\0virtual:next-navigation-fixture')return `const params=new URLSearchParams(location.search);const router={push:()=>{},replace:()=>{},back:()=>{}};export const useRouter=()=>router;export const useSearchParams=()=>params;export const usePathname=()=>'/pedidos-personalizados';`;
  },
  configureServer(s){s.middlewares.use(async(req,res,next)=>{
    if(new URL(req.url,origin).pathname!=='/')return next();
    const html=`<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/src/app/globals.css"></head><body><div id="root" class="p-4 sm:p-6 max-w-full w-full" style="max-width:1400px;margin:auto"></div><script type="module">import React from 'react';import{createRoot}from'react-dom/client';import{GestaoPedidosPersonalizados}from'/src/components/pedidos-personalizados/GestaoPedidosPersonalizados.tsx';import Novo from'/src/app/pedidos-personalizados/novo/PageClient.tsx';import Clientes from'/src/app/atendimento-presencial/clientes/PageClient.tsx';import Fluxo from'/src/app/atendimento-presencial/fluxo-lojas/PageClient.tsx';const telas={pedidos:GestaoPedidosPersonalizados,novo:Novo,clientes:Clientes,fluxo:Fluxo};createRoot(document.getElementById('root')).render(React.createElement(telas[new URLSearchParams(location.search).get('tela')]));</script></body></html>`;
    res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/',html));
  });},
}]});
await server.listen();
const browser = await chromium.launch({headless:true,channel:'msedge'});
const resultados=[];
try{
  for(const viewport of (process.argv.includes('--polling-versao')?[]:[{width:1365,height:900},{width:390,height:844}])){
    for(const tela of (process.argv.includes('--novo')?['novo']:['pedidos','novo','clientes','fluxo'])){
      const context=await browser.newContext({viewport});let listas=0,detalhes=0,requests=0;const errors=[];
      await context.route('**/*',route=>{
        const u=new URL(route.request().url());if(u.origin!==origin)return route.abort('blockedbyclient');
        if(!u.pathname.startsWith('/api/'))return route.continue();requests++;
        assert.equal(route.request().method(),'GET','fixture não permite mutações');
        let body;
        if(u.pathname==='/api/pedidos-personalizados/opcoes')body=opcoes;
        else if(u.pathname==='/api/pedidos-personalizados/pedidos'){listas++;body={ok:true,itens:[item],pagina:1,totalPaginas:1,totalRegistros:1,limite:20};}
        else if(u.pathname.endsWith('/contagem-status'))body={ok:true,contagens:{'VENDA FECHADA':1}};
        else if(u.pathname===`/api/pedidos-personalizados/pedidos/${actor}`){detalhes++;body={ok:true,pedido:detalhe};}
        else if(u.pathname==='/api/atendimento-presencial/clientes')body={ok:true,clientes:[cliente],consultoras:[],meta:{page:1,pageSize:20,total:1,totalPages:1}};
        else if(u.pathname==='/api/atendimento-presencial/fluxo-lojas')body=fluxo;
        else return route.fulfill({status:500,contentType:'application/json',body:JSON.stringify({ok:false,message:'Fixture não mapeada'})});
        return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
      });
      const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
      if(tela==='pedidos'&&viewport.width===1365)await page.clock.install({time:new Date(stamp)});
      await page.goto(`${origin}/?tela=${tela}`,{waitUntil:'domcontentloaded'});
      if(tela==='pedidos'){
        await page.getByRole('button',{name:'Ver pedido',exact:true}).first().waitFor();
        await page.getByRole('button',{name:'Ver pedido',exact:true}).first().click();
        const dialog=page.getByRole('dialog');await dialog.getByRole('button',{name:'Editar dados administrativos',exact:true}).waitFor();
        assert.equal(await dialog.getByRole('button',{name:'Editar dados administrativos',exact:true}).isDisabled(),true);
        assert.equal(await dialog.getByRole('button',{name:'Editar dados comerciais',exact:true}).isDisabled(),true);
        assert.equal(await dialog.getByRole('button',{name:'Cancelar pedido',exact:true}).isDisabled(),true);
        assert.equal(await dialog.getByRole('button',{name:'Adicionar observação',exact:true}).count(),0);
        if(viewport.width===1365){for(let ciclo=1;ciclo<=12;ciclo++){await page.clock.runFor(5000);await page.waitForTimeout(150);}assert.equal(listas,13);assert.equal(detalhes,1);}
      }else if(tela==='novo'){
        await page.getByRole('heading',{name:'Novo pedido personalizado'}).waitFor();await page.locator('fieldset').waitFor();assert.equal(await page.locator('fieldset').evaluate(el=>el.disabled),true);await page.locator('fieldset button').first().waitFor();assert.equal(await page.locator('fieldset button').first().isDisabled(),true);
      }else if(tela==='clientes'){
        await page.getByText('CLIENTE SINTÉTICA',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Editar cliente',exact:true}).isDisabled(),true);
        await page.locator('#cadastro-nome').fill('CADASTRO SINTÉTICO');assert.equal(await page.locator('form button[type="submit"]').isDisabled(),true);
      }else{
        await page.getByText(/Pranchetas:/).waitFor();await page.getByRole('button',{name:'Atualizar agora',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Atualizar agora',exact:true}).isDisabled(),true);
      }
      const tamanho=await page.evaluate(()=>({viewport:innerWidth,width:document.documentElement.scrollWidth,excesso:[...document.querySelectorAll('*')].filter(el=>el.getBoundingClientRect().right>innerWidth+1).slice(0,8).map(el=>({tag:el.tagName,classes:el.className,largura:el.getBoundingClientRect().width,direita:el.getBoundingClientRect().right}))}));
      await page.screenshot({path:`docs/projetos/auditoria-geral-permissoes/capturas/d021-${tela}-${viewport.width}.png`,fullPage:true});
      assert.equal(tamanho.width<=tamanho.viewport+1,true,`overflow horizontal ${tela}/${viewport.width}: ${JSON.stringify(tamanho)}`);

      assert.equal(errors.length,0,errors.join('\n'));
      resultados.push({tela,width:viewport.width,requests,listas,detalhes,pageErrors:errors.length});
      const antes=requests;await page.goto(`${origin}/?tela=${tela}&negado=1`,{waitUntil:'domcontentloaded'});await page.getByRole('alert').waitFor();await page.waitForTimeout(150);assert.equal(requests,antes,'consulta não deve ocorrer com acesso negado');
      await context.close();
    }
  }
  const versoes=[];
  for(const caso of ['versao-lenta','edicao-preservada','falha-detalhe-recuperavel']){
    const context=await browser.newContext({viewport:{width:1365,height:900}});let listas=0,detalhes=0;const errors=[];
    await context.route('**/*',async route=>{
      const u=new URL(route.request().url());if(u.origin!==origin)return route.abort('blockedbyclient');
      if(!u.pathname.startsWith('/api/'))return route.continue();
      assert.equal(route.request().method(),'GET','regressão de polling não permite mutações');
      let body;
      if(u.pathname==='/api/pedidos-personalizados/opcoes')body=opcoes;
      else if(u.pathname==='/api/pedidos-personalizados/pedidos'){
        listas++;body={ok:true,itens:[{...item,...(listas>1?{version:2,cliente:'SERVIDOR NOVO'}:{})}],pagina:1,totalPaginas:1,totalRegistros:1,limite:20};
      }else if(u.pathname.endsWith('/contagem-status'))body={ok:true,contagens:{'VENDA FECHADA':1}};
      else if(u.pathname===`/api/pedidos-personalizados/pedidos/${actor}`){
        detalhes++;if(detalhes>1)await new Promise(resolve=>setTimeout(resolve,500));
        if(caso==='falha-detalhe-recuperavel'&&detalhes===2)return route.fulfill({status:500,contentType:'application/json',body:JSON.stringify({ok:false,mensagem:'Detalhe temporariamente indisponível'})});
        body={ok:true,pedido:{...detalhe,...(detalhes>1?{version:2,cliente:'SERVIDOR NOVO'}:{})}};
      }else throw Error(`Rota não mapeada na regressão: ${u.pathname}`);
      await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
    });
    const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
    await page.clock.install({time:new Date(stamp)});
    await page.goto(`${origin}/?tela=pedidos&acoes=1`,{waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:'Ver pedido',exact:true}).first().click();
    const dialog=page.getByRole('dialog');await dialog.getByText('PEDIDO SINTÉTICO',{exact:true}).first().waitFor();
    if(caso==='edicao-preservada'){
      await dialog.getByRole('button',{name:'Editar dados comerciais',exact:true}).click();
      await page.locator('#gestao-cliente').fill('EDIÇÃO LOCAL');
    }
    await page.clock.runFor(5000);await page.waitForTimeout(1000);
    assert.equal(listas,2);
    if(caso==='versao-lenta'){
      assert.equal(detalhes,2);assert.ok(await dialog.getByText('SERVIDOR NOVO',{exact:true}).count()>0,'resposta lenta válida deve atualizar o detalhe');
      assert.ok(await dialog.getByText(/versão 2/).count()>0);
    }else if(caso==='edicao-preservada'){
      assert.equal(detalhes,1);assert.equal(await page.locator('#gestao-cliente').inputValue(),'EDIÇÃO LOCAL');
      assert.ok(await dialog.getByText(/versão 1/).count()>0,'edição conserva revisão para conflito explícito');
    }else{
      assert.equal(detalhes,2);
      assert.ok(await page.getByText('SERVIDOR NOVO',{exact:true}).count()>0,'lista válida atualiza apesar da falha de detalhe');
      assert.ok(await dialog.getByText(/versão 1/).count()>0,'detalhe anterior é preservado na falha');
      assert.ok(await page.getByText('Detalhe temporariamente indisponível',{exact:true}).count()>0,'falha do detalhe permanece explícita');
      await page.clock.runFor(5000);await page.waitForTimeout(1000);
      assert.equal(listas,3);assert.equal(detalhes,3);
      assert.ok(await dialog.getByText(/versão 2/).count()>0,'próximo ciclo reconcilia o detalhe recuperado');
      assert.equal(await page.getByText('Detalhe temporariamente indisponível',{exact:true}).count(),0,'sucesso elimina erro transitório do ciclo anterior');
    }
    assert.deepEqual(errors,[]);versoes.push({caso,listas,detalhes,pageErrors:errors.length});await context.close();
  }
  console.log(JSON.stringify({metodo:'componentes reais + fixtures locais, sem Auth real',resultados,versoes,polling60s:process.argv.includes('--polling-versao')?null:{antesDerivadoCodigo:{lista:13,detalhe:13},depoisObservado:{lista:13,detalhe:1}},negadosSemConsultas:process.argv.includes('--polling-versao')?null:true}));
}finally{await browser.close();await server.close();}
