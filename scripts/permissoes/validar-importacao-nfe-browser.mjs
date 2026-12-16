// PageClients reais; Auth/whitelist/permissoes/HTTP sao fixtures locais explicitas.
// Nenhuma API Next, sessao real, banco ou provedor operacional e executado.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'vite';

if (!process.env.LEBEBE_PLAYWRIGHT_RUNTIME) throw Error('Informar runtime Playwright oficial');
if (!globalThis.__lebebeDevTransportGuard || process.env.LEBEBE_OFFLINE_TEST !== '1') {
  throw Error('Executar com preload scripts/dev-safety/register.mjs e LEBEBE_OFFLINE_TEST=1');
}
const { chromium } = await import(pathToFileURL(process.env.LEBEBE_PLAYWRIGHT_RUNTIME).href);
const root = fileURLToPath(new URL('../../', import.meta.url));
const origin = 'http://127.0.0.1:3251';
const paginas = [
  { tipo: 'gmail', caminho: '/gmail', rota: '/pos-venda/importar-nfe', fonte: 'src/app/pos-venda/importar-nfe/PageClient.tsx', api: '/api/nfe/importar', botao: 'Buscar NFs' },
  { tipo: 'appscript', caminho: '/appscript', rota: '/pos-venda/importar-nfe-matic', fonte: 'src/app/pos-venda/importar-nfe-matic/PageClient.tsx', api: '/api/matic/importar-via-appscript', botao: 'Importar NFs' },
];
const hashesFontes = async () => Object.fromEntries(await Promise.all(paginas.map(async p => [p.fonte, createHash('sha256').update(await readFile(root + p.fonte)).digest('hex')])));
const hashesIniciais = await hashesFontes();
const mocks = {
  'next/navigation': `const router={push:path=>{(window.__nfeRedirects??=[]).push(path)},replace:()=>{}};export const useRouter=()=>router;`,
  '@/lib/supabase/client': `export function createClient(){return {auth:{getUser:async()=>({data:{user:new URLSearchParams(location.search).get('cenario')==='auth-negado'?null:{email:'matic-headless@example.invalid'}}})}};}`,
  '@/lib/auth/matic-emails': `// Whitelist fixture; nao importa nem amplia a whitelist operacional.
    export const isMaticEmail=email=>email==='matic-headless@example.invalid'&&new URLSearchParams(location.search).get('cenario')!=='whitelist-negada';export const MATIC_ALLOWED_EMAILS=[];`,
  '@/lib/hooks/usePermissoes': `export function usePermissoes(entrada){
    const esperada=location.pathname==='/gmail'?'/pos-venda/importar-nfe':'/pos-venda/importar-nfe-matic';
    if(entrada?.modulo!=='pos_venda'||entrada?.rota!==esperada)throw Error('Entrada contextual incorreta no cliente NF-e');
    const c=new URLSearchParams(location.search).get('cenario');
    return {loading:c==='loading',error:c==='erro',capacidades:c==='legado'?{}:{'pos_venda.nfe_importar':c!=='negado'}};
  }`,
};
const server = await createServer({
  configFile: false, root, cacheDir: root + 'node_modules/.cache/permissoes-d023-nfe-browser',
  define: { 'process.env': JSON.stringify({ NODE_ENV: 'development' }) },
  esbuild: { jsx: 'automatic' },
  optimizeDeps: { entries: [], include: ['react', 'react-dom/client', 'lucide-react', '@radix-ui/react-dialog', '@radix-ui/react-popover', '@radix-ui/react-slot', '@radix-ui/react-select', '@radix-ui/react-tabs', 'class-variance-authority', 'clsx', 'radix-ui', 'react-day-picker', 'tailwind-merge'] },
  resolve: { alias: [...Object.keys(mocks).map(find => ({ find, replacement: 'virtual:nfe-fixture:' + find })), { find: '@', replacement: root + 'src' }] },
  server: { host: '127.0.0.1', port: 3251, strictPort: true, watch: null },
  plugins: [{
    name: 'nfe-fixture-isolada',
    resolveId(id) { if (id.startsWith('virtual:nfe-fixture:')) return '\0' + id; },
    load(id) { if (id.startsWith('\0virtual:nfe-fixture:')) return mocks[id.slice('\0virtual:nfe-fixture:'.length)]; },
    configureServer(s) { s.middlewares.use(async (req, res, next) => {
      // Proxies de inline-module do Vite precisam seguir ao transformador JS.
      if (!req.headers.accept?.includes('text/html')) return next();
      const pagina = paginas.find(p => p.caminho === req.url?.split('?')[0]);
      if (!pagina) return next();
      const html = `<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/src/app/globals.css"></head><body><div id="root"></div><script type="module">import React from'react';import{createRoot}from'react-dom/client';import Cliente from'/${pagina.fonte}';createRoot(document.getElementById('root')).render(React.createElement(Cliente));</script></body></html>`;
      res.setHeader('Content-Type', 'text/html'); res.end(await s.transformIndexHtml(pagina.caminho, html));
    }); },
  }],
});

const respostaSucesso = tipo => tipo === 'gmail'
  ? { ok: true, query: 'CONSULTA LOCAL SIMULADA', total_mensagens: 2, total_salvas: 0, nfs: [{ message_id: 'envelope-local', numero_nf: 'LOCAL-GMAIL', data_emissao: '2026-12-01', peso_total: '0', volumes_total: '0', itens: [] }], erros: [] }
  : { ok: true, query: 'CONSULTA LOCAL SIMULADA', nfs_total: 2, nfs_importadas: ['LOCAL-NOVA'], nfs_atualizadas: ['LOCAL-ANTIGA'], itens_total: 0, skus_sem_cadastro: [], erros: [] };

async function preencherPeriodo(page, tipo, inicio = '2026-12-01', fim = '2026-12-09') {
  const br = iso => iso.split('-').reverse().join('/');
  if (tipo === 'gmail') {
    await page.getByLabel(/^Data Início/).fill(br(inicio));
    await page.getByLabel(/^Data Fim/).fill(br(fim));
  } else {
    // O cliente legado usa dois inputs date sem id; nao altera-lo neste ensaio.
    await page.locator('input[type=date]').nth(0).fill(inicio);
    await page.locator('input[type=date]').nth(1).fill(fim);
  }
}

await server.listen();
let browser;
const resultados = [];
try {
  browser = await chromium.launch({ headless: true, channel: 'msedge' });
  for (const viewport of [{ width: 1365, height: 900 }, { width: 390, height: 844 }]) {
    for (const pagina of paginas) {
      for (const cenario of ['negado', 'loading', 'erro', 'auth-negado', 'whitelist-negada', 'permitido', 'legado']) {
        const context = await browser.newContext({ viewport, serviceWorkers: 'block', timezoneId: 'America/Sao_Paulo' });
        const posts = [], errors = [], inesperadas = [], consoleErrors = [], assetsComErro = [];
        let page;
        let liberarResposta, modoResposta = 'sucesso';
        try {
          await context.route('**/*', async route => {
            const req = route.request(), url = new URL(req.url());
            if (url.origin !== origin) { inesperadas.push('destino_externo_bloqueado'); return route.abort('blockedbyclient'); }
            if (!url.pathname.startsWith('/api/')) return route.continue();
            if (url.pathname !== pagina.api || req.method() !== 'POST') { inesperadas.push('api_inesperada'); return route.abort('blockedbyclient'); }
            posts.push(req.postDataJSON());
            if (modoResposta === 'sucesso') await new Promise(resolve => { liberarResposta = resolve; });
            const body = modoResposta === 'sucesso' ? respostaSucesso(pagina.tipo)
              : { ok: false, erro: 'FALHA LOCAL CONTROLADA', error: 'FALHA LOCAL CONTROLADA' };
            // Nunca route.continue() nas APIs: nenhum handler ou efeito real.
            return route.fulfill({ status: modoResposta === 'sucesso' ? 200 : 500, contentType: 'application/json', body: JSON.stringify(body) });
          });
          page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
          page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
          page.on('response', response => { const url = new URL(response.url()); if (response.status() >= 400 && !url.pathname.startsWith('/api/')) assetsComErro.push({ caminho: url.pathname, status: response.status() }); });
          await page.goto(origin + pagina.caminho + '?cenario=' + cenario, { waitUntil: 'networkidle' });
          const botao = page.getByRole('button', { name: pagina.botao, exact: true });
          if (['auth-negado', 'whitelist-negada'].includes(cenario)) {
            await page.waitForFunction(() => window.__nfeRedirects?.length > 0);
            assert.deepEqual(await page.evaluate(() => window.__nfeRedirects), ['/dashboard']);
            assert.equal(await botao.count(), 0); assert.equal(posts.length, 0);
          } else {
            await botao.waitFor();
            if (['negado', 'loading', 'erro'].includes(cenario)) {
              await preencherPeriodo(page, pagina.tipo);
              assert.equal(await botao.isDisabled(), true);
              await botao.evaluate(element => element.click());
              assert.equal(posts.length, 0, 'Controle negado/loading/erro enviou POST');
            } else {
              assert.equal(await botao.isEnabled(), true);
              await botao.click(); await page.getByText('Preencha as datas de início e fim.', { exact: true }).waitFor();
              assert.equal(posts.length, 0);
              await preencherPeriodo(page, pagina.tipo, '2026-12-09', '2026-12-01');
              await botao.click();
              await page.getByText(pagina.tipo === 'gmail' ? 'A data final não pode ser anterior à data inicial.' : 'Data início deve ser menor ou igual à data fim.', { exact: true }).waitFor();
              assert.equal(posts.length, 0);
              await preencherPeriodo(page, pagina.tipo, '2026-08-01', '2026-12-09');
              await botao.click(); await page.getByText('Janela máxima de 90 dias.', { exact: true }).waitFor();
              assert.equal(posts.length, 0);
              await preencherPeriodo(page, pagina.tipo);
              const recebeu = page.waitForRequest(req => new URL(req.url()).pathname === pagina.api && req.method() === 'POST');
              await botao.click(); await recebeu;
              const botaoPendente = page.getByRole('button', { name: pagina.tipo === 'gmail' ? 'Buscando NFs...' : 'Importando...', exact: true });
              assert.equal(await botaoPendente.isDisabled(), true);
              assert.deepEqual(posts, [{ inicio: '2026-12-01', fim: '2026-12-09' }]);
              liberarResposta();
              await page.getByText('CONSULTA LOCAL SIMULADA', { exact: true }).waitFor();
              if (pagina.tipo === 'gmail') {
                await page.getByText('NF LOCAL-GMAIL', { exact: true }).waitFor();
                await page.getByText('NFs encontradas: 1', { exact: true }).waitFor();
              } else {
                await page.getByText('Resumo da Importação', { exact: true }).waitFor();
                await page.getByText('LOCAL-NOVA', { exact: true }).waitFor();
                await page.getByText('LOCAL-ANTIGA', { exact: true }).waitFor();
              }
              await botao.waitFor(); assert.equal(await botao.isEnabled(), true);
              modoResposta = 'erro';
              await botao.click(); await page.getByText('FALHA LOCAL CONTROLADA', { exact: true }).waitFor();
              assert.equal(posts.length, 2); assert.deepEqual(posts[1], posts[0]);
            }
          }
          assert.deepEqual(inesperadas, []); assert.deepEqual(errors, []); assert.deepEqual(assetsComErro, []);
          resultados.push({ pagina: pagina.tipo, viewport: viewport.width, cenario, postsInterceptados: posts.length,
            semPostQuandoNegado: !['permitido', 'legado'].includes(cenario) ? posts.length === 0 : null,
            periodoPayloadResultadoPreservados: ['permitido', 'legado'].includes(cenario) ? true : null,
            validacoesPeriodoSemPost: ['permitido', 'legado'].includes(cenario) ? 3 : null,
            loadingBloqueiaEnvioDuplicado: ['permitido', 'legado'].includes(cenario) ? true : null,
            sucessoEErroHttpControlados: ['permitido', 'legado'].includes(cenario) ? true : null,
            pageErrors: errors.length, assetsComErro: assetsComErro.length, transporteInesperado: inesperadas.length });
        } catch (error) {
          console.error(JSON.stringify({ pagina: pagina.tipo, viewport: viewport.width, cenario, errors, consoleErrors, assetsComErro,
            bodyFixture: page ? await page.locator('body').innerText() : '', casosConcluidos: resultados.length }));
          throw error;
        } finally { liberarResposta?.(); await context.close(); }
      }
    }
  }
  assert.deepEqual(await hashesFontes(), hashesIniciais, 'PageClient mudou durante o ensaio; repetir na fonte atual');
  const prova = { coletadoEmUtc: new Date().toISOString(), resultado: 'APROVADO', natureza: 'PageClients reais com Auth/whitelist/permissoes/HTTP fixtures explicitas',
    headless: true, fontesSha256: hashesIniciais, casos: resultados.length, postsReais: 0,
    postsInterceptadosTotal: resultados.reduce((total, c) => total + c.postsInterceptados, 0), resultados,
    limites: ['Nenhum Auth real, CUA, handler Next, DB ou provedor operacional executado.',
      'POST permitido e resposta de erro sao interceptados; nao representam importacao Matic, persistencia ou homologacao operacional.',
      'Identidade example.invalid e whitelist mockada sao exclusivas deste harness; nao alteram whitelist real.',
      'Somente periodos e envelopes sinteticos sem itens/produtos; nenhuma imagem ou snapshot de dados reais.'] };
  await writeFile(root + '.env.pos-venda-nfe-browser.json', JSON.stringify(prova, null, 2) + '\n');
  console.log(JSON.stringify(prova));
} finally { await browser?.close(); await server.close(); }
