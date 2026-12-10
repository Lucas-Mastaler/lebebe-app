// PageClient, Provider e controlador reais; Auth/backend inteiramente simulados.
// node scripts/recebimento/validar-continuidade-delta-browser.mjs CHECKOUT [--pt410] [--case=reload]
// Nunca abre Next, Supabase, Auth real, SQL ou provedores. Saída somente ignorada.
// CHECKOUT deve conter o manifesto ignorado .env.consumer-source-hashes.json do freeze.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const owner = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const source = resolve(process.argv[2] ?? owner);
const only = process.argv.find(a => a.startsWith('--case='))?.slice(7);
const pt410 = process.argv.includes('--pt410');
const output = resolve(owner, 'node_modules/.cache/continuidade-delta-browser', pt410 ? 'pt410' : '');
await mkdir(output, { recursive: true });
const requireSource = createRequire(resolve(source, 'package.json'));
const { createServer } = await import(pathToFileURL(requireSource.resolve('vite')).href);
const playwright = process.env.LEBEBE_PLAYWRIGHT_RUNTIME
  ?? 'C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright/index.mjs';
const { chromium } = await import(pathToFileURL(playwright).href);
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const rec = id(1), auth = id(2), session = id(3), item = id(4), volume = id(5), os = id(6);
const key = `lebebe:delta-piloto:v1:${rec}:${auth}:${session}`;
const base = 'http://127.0.0.1:3239';
const manifest = JSON.parse(await readFile(resolve(source, '.env.consumer-source-hashes.json'), 'utf8'));
const hashSources = () => Promise.all(manifest.map(async ({ path }) => ({ path, sha256LF: createHash('sha256').update((await readFile(resolve(source, path), 'utf8')).replaceAll('\r\n', '\n')).digest('hex') })));
const frozen = await hashSources();
assert.deepEqual(frozen.map(x => x.sha256LF), manifest.map(x => x.sha256Lf), 'Fonte divergiu do freeze informado');
const mocks = {
  'next/navigation': `const router={push:()=>{},replace:()=>{}};export const useRouter=()=>router;export const useParams=()=>({id:'${rec}'});`,
  '@/lib/supabase/client': `export const createClient=()=>({auth:{getUser:async()=>({data:{user:{email:'fixture@example.invalid'}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}});`,
  '@/lib/auth/matic-emails': `export const isMaticEmail=()=>true;export const MATIC_ALLOWED_EMAILS=[];`,
};
const server = await createServer({ configFile: false, root: source,
  cacheDir: resolve(output, 'vite'), esbuild: { jsx: 'automatic' },
  optimizeDeps: { entries: [], include: ['react', 'react-dom/client', 'lucide-react', '@radix-ui/react-dialog', '@radix-ui/react-popover', '@radix-ui/react-slot', '@radix-ui/react-tabs', 'class-variance-authority', 'clsx', 'react-day-picker', 'tailwind-merge'] },
  resolve: { alias: { ...Object.fromEntries(Object.keys(mocks).map(k => [k, '\0delta-fixture:' + k])), '@': source + '/src' } },
  server: { host: '127.0.0.1', port: 3239, strictPort: true, watch: null, hmr: false },
  plugins: [{ name: 'delta-fixture', enforce: 'pre',
    resolveId(k) { if (k.startsWith('\0delta-fixture:')) return k; if (k in mocks) return '\0delta-fixture:' + k; },
    load(k) { if (k.startsWith('\0delta-fixture:')) return mocks[k.slice('\0delta-fixture:'.length)]; },
    configureServer(s) { s.middlewares.use(async (req, res, next) => {
      if (req.url?.split('?')[0] !== '/') return next();
      const html = `<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/src/app/globals.css"></head><body><p style="padding:8px">Fixture sintética — sem Auth ou banco real</p><div id="root"></div><script type="module">import React from'react';import{createRoot}from'react-dom/client';import Page from'/src/app/recebimento/[id]/PageClient.tsx';import{ProviderPermissoes}from'/src/lib/auth/permissoes/ProviderPermissoes.tsx';const piloto=new URLSearchParams(location.search).get('piloto')!=='off';createRoot(document.getElementById('root')).render(React.createElement(ProviderPermissoes,{carregar:()=>fetch('/api/me/permissoes').then(r=>r.json())},React.createElement(Page,{sessaoPiloto:piloto?{authUserId:'${auth}',sessionId:'${session}'}:null})));</script></body></html>`;
      res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(await s.transformIndexHtml('/', html));
    }); },
  }],
});

function detail() {
  return { id: rec, status: 'aberto', periodo_inicio: '2026-12-01', periodo_fim: '2026-12-10', data_inicio: '2026-12-10T12:00:00Z',
    data_fim: null, timer_segundos_totais: 0, timer_rodando: false, timer_ultima_acao: null, ultima_atividade_conferencia: null,
    nfes: [], pausas: [], total_previsto: 6, total_recebido: 0,
    itens: [{ id: item, recebimento_id: rec, nfe_item_id: id(7), is_os: false, sku_descricao: 'Produto sintético de continuidade',
      volumes_por_item: 1, volumes_previstos_total: 5, volumes_recebidos_total: 0, status_calculado: 'pendente',
      sku_existe: true, sku_corredor_sugerido: 'A', sku_nivel_sugerido: '1', sku_prateleira_sugerida: '1',
      corredor_final: null, nivel_final: null, prateleira_final: null, divergencia_tipo: null, divergencia_obs: null,
      nf_sources: ['0000'], nfe_item: { codigo_produto: 'FIXTURE', descricao: 'Produto sintético', quantidade: 5, volumes_por_item: 1 },
      recebimento_item_volumes: [{ id: volume, volume_numero: 1, qtd_prevista: 5, qtd_recebida: 0 }] },
    { id: os, recebimento_id: rec, is_os: true, os_numero: 'OS-SINTETICA', sku_descricao: 'OS sintética',
      volumes_por_item: 1, volumes_previstos_total: 1, volumes_recebidos_total: 0, status_calculado: 'pendente',
      os_atualizado_em: null, nfe_item: null, recebimento_item_volumes: [], divergencia_tipo: null, divergencia_obs: null }] };
}
const results = [];
let browser;
await server.listen();
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  for (const viewport of [{ width: 1365, height: 900 }, { width: 390, height: 844 }]) {
    const cases = ['mount', 'legado', 'ids', 'double', 'lost-confirmado', 'lost-ausente', 'lost-erro', 'reload', 'bulk-os'];
    if (pt410) cases.push('post410-legitimo', 'post410-recusado', 'post410-marker', 'post410-vazio', 'get410', 'foreign403');
    for (const name of cases.filter(n => !only || n === only)) {
      const context = await browser.newContext({ viewport, isMobile: viewport.width < 500, hasTouch: viewport.width < 500 });
      const state = detail(), requests = [], blocked = [], errors = [], receipts = new Map();
      let mode = 'normal', receiptMode = 'confirmado';
      const resultado = () => ({ volumes: state.itens[0].recebimento_item_volumes.map(v => ({ ...v })), item_total_recebido: state.itens[0].volumes_recebidos_total, item_total_previsto: 5, item_status: state.itens[0].status_calculado, pausa_criada: null });
      const atualizar = delta => { const it = state.itens[0]; it.recebimento_item_volumes[0].qtd_recebida += delta; it.volumes_recebidos_total = it.recebimento_item_volumes[0].qtd_recebida; it.status_calculado = it.volumes_recebidos_total === 5 ? 'concluido' : 'parcial'; state.total_recebido = it.volumes_recebidos_total + state.itens[1].volumes_recebidos_total; };
      await context.addInitScript(() => {
        const real = crypto.randomUUID.bind(crypto);
        Object.defineProperty(crypto, 'randomUUID', { value() { const v = real(); sessionStorage.setItem('__fixture_uuid_calls', String(Number(sessionStorage.getItem('__fixture_uuid_calls') ?? '0') + 1)); return v; } });
      });
      await context.route('**/*', async route => {
        const req = route.request(), u = new URL(req.url());
        if (u.origin !== base) { blocked.push(u.origin); return route.abort('blockedbyclient'); }
        if (!u.pathname.startsWith('/api/')) return route.continue();
        const body = req.postData() ? JSON.parse(req.postData()) : null;
        requests.push({ method: req.method(), path: u.pathname, query: Object.fromEntries(u.searchParams), body });
        const json = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
        if (u.pathname === '/api/me/permissoes') return json({ versao: 'fixture-v1', modulos: { acessoTotal: false, chavesPermitidas: ['recebimento'], perfilChave: 'gestao' }, funcionais: {}, funcionaisPorEntrada: {} });
        if (u.pathname === `/api/recebimento/${rec}` && req.method() === 'GET') return json(state);
        if (u.pathname.endsWith('/check-inactivity')) return json({ auto_paused: false });
        if (u.pathname.endsWith('/volume/1')) {
          if (req.method() === 'GET') {
            if (receiptMode === '410') return json({ status: 'contexto_encerrado', error: 'Resposta sintética contraditória do getter' }, 410);
            if (receiptMode === 'erro') return json({ error: 'Falha sintética' }, 503);
            if (receiptMode === 'ausente') return json({ status: 'nao_confirmado' });
            const saved = receipts.get(u.searchParams.get('commandId'));
            return json(saved ?? { status: 'nao_confirmado' });
          }
          assert.equal(req.method(), 'POST');
          if (mode === 'terminal410') return json({ status: 'contexto_encerrado', error: 'Esta alteração não foi salva. Uma nova tentativa precisa estar dentro do horário permitido.' }, 410);
          if (mode === 'foreign403') return json({ status: 'recusado', error: 'Acesso negado sintético' }, 403);
          atualizar(body.delta);
          if (!body.commandId) return json(resultado());
          const receipt = { status: 'confirmado', efeito_novo: true, contexto_id: body.operationContextId, comando_id: body.commandId,
            recebimento_id: rec, item_id: item, volume_numero: 1, delta: body.delta, fingerprint: 'a'.repeat(32), resultado: resultado(), pausa_criada: null };
          receipts.set(body.commandId, { ...receipt, efeito_novo: false });
          // Pareamentos inválidos não comprovam rollback: simular efeito antes
          // da resposta contraditória e exigir recibo factual para reconciliar.
          if (mode === 'mismatch-recusado') return json({ status: 'recusado' }, 410);
          if (mode === 'mismatch-marker') return json({ status: 'contexto_encerrado_extra', error: { interno: 'objeto sintético' } }, 410);
          if (mode === 'mismatch-vazio') return route.fulfill({ status: 410, contentType: 'application/json', body: '' });
          if (mode === 'lost') return route.abort('failed');
          if (mode === 'delay') await new Promise(r => setTimeout(r, 250));
          return json(receipt);
        }
        if (u.pathname.endsWith('/conferir-todos')) { atualizar(5 - state.itens[0].volumes_recebidos_total); return json(resultado()); }
        if (u.pathname.endsWith('/os/OS-SINTETICA')) { state.itens[1].volumes_recebidos_total = body.volumes_recebidos; state.total_recebido = state.itens[0].volumes_recebidos_total + body.volumes_recebidos; return json({ volumes_recebidos: body.volumes_recebidos, updated_at: '2026-12-10T12:01:00Z', pausa_criada: null }); }
        return json({});
      });
      const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
      const plus = () => page.locator('button:has(svg.lucide-plus)').first();
      const physicalClick = locator => viewport.width < 500 ? locator.tap() : locator.click();
      const deltaPosts = () => requests.filter(r => r.method === 'POST' && r.path.endsWith('/volume/1'));
      const receiptGets = () => requests.filter(r => r.method === 'GET' && r.path.endsWith('/volume/1'));
      const ids = () => page.evaluate(() => Number(sessionStorage.getItem('__fixture_uuid_calls') ?? '0'));
      const storage = () => page.evaluate(k => { const v = sessionStorage.getItem(k); return v ? JSON.parse(v) : null; }, key);
      const confirmed = () => page.waitForFunction(k => {
        const raw = sessionStorage.getItem(k);
        const button = [...document.querySelectorAll('button')].find(b => b.querySelector('svg.lucide-plus'));
        return raw && JSON.parse(raw).pendente === null && button && !button.disabled;
      }, key);
      const ready = async () => { await page.getByText('Produto sintético de continuidade', { exact: true }).waitFor({ timeout: 15000 }); await plus().waitFor(); };
      const settled = async () => { await page.getByText('Salvando conferência…', { exact: true }).waitFor({ state: 'hidden', timeout: 10000 }); };
      let failure;
      try {
        await page.goto(base + (name === 'legado' ? '?piloto=off' : ''), { waitUntil: 'domcontentloaded' });
        await ready();
        assert.equal(await ids(), 0); assert.equal(deltaPosts().length, 0);
        assert.equal(await storage(), null);
        if (name === 'legado') {
          await physicalClick(plus()); await settled(); assert.deepEqual(deltaPosts().map(r => r.body), [{ delta: 1 }]); assert.equal(await ids(), 0);
        } else if (name === 'ids') {
          await physicalClick(plus()); await settled(); assert.equal(await ids(), 2);
          await physicalClick(plus()); await settled(); assert.equal(await ids(), 3);
          assert.equal(deltaPosts().length, 2); const [a, b] = deltaPosts().map(r => r.body);
          assert.notEqual(a.commandId, b.commandId); assert.equal(a.operationContextId, b.operationContextId);
          assert.deepEqual(Object.keys(a).sort(), ['commandId', 'delta', 'operationContextId']); assert.equal((await storage()).pendente, null);
        } else if (name === 'double') {
          mode = 'delay';
          if (viewport.width < 500) {
            const box = await plus().boundingBox(); assert.ok(box);
            await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
            await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
          } else await plus().dblclick();
          await settled(); assert.equal(deltaPosts().length, 1); assert.equal(await ids(), 2);
        } else if (name.startsWith('post410-') || name === 'get410' || name === 'foreign403') {
          await physicalClick(plus()); await confirmed();
          const first = deltaPosts()[0].body, contexto = (await storage()).contexto;
          assert.equal(contexto, first.operationContextId); assert.equal(await ids(), 2);
          if (name === 'post410-legitimo') mode = 'terminal410';
          else if (name === 'foreign403') mode = 'foreign403';
          else if (name === 'get410') { mode = 'lost'; receiptMode = '410'; }
          else { mode = 'mismatch-' + name.slice('post410-'.length); receiptMode = 'ausente'; }
          await physicalClick(plus());
          if (name === 'post410-legitimo' || name === 'foreign403') {
            await confirmed();
            assert.equal(deltaPosts().length, 2); assert.equal(await ids(), 3); assert.equal(receiptGets().length, 0);
            assert.equal(state.total_recebido, 1, 'Recusa definitiva não cria efeito');
            assert.equal((await storage()).contexto, name === 'post410-legitimo' ? null : contexto);
            if (name === 'post410-legitimo') {
              await page.getByText('Esta alteração não foi salva. Uma nova tentativa precisa estar dentro do horário permitido.', { exact: true }).waitFor();
              await page.screenshot({ path: resolve(output, `post410-legitimo-erro-${viewport.width}.png`), fullPage: true });
            }
            // Só este outro evento deliberado pode iniciar nova tentativa.
            mode = 'normal'; await physicalClick(plus()); await confirmed();
            const next = deltaPosts()[2].body;
            assert.equal(deltaPosts().length, 3); assert.notEqual(next.commandId, deltaPosts()[1].body.commandId);
            assert.equal(await ids(), name === 'post410-legitimo' ? 5 : 4);
            if (name === 'post410-legitimo') assert.notEqual(next.operationContextId, contexto);
            else assert.equal(next.operationContextId, contexto);
          } else {
            await page.getByRole('button', { name: 'Consultar novamente', exact: true }).waitFor();
            await settled();
            assert.equal(deltaPosts().length, 2); assert.equal(receiptGets().length, 1); assert.equal(await ids(), 3);
            const pending = (await storage()).pendente;
            assert.equal(pending.commandId, deltaPosts()[1].body.commandId);
            assert.equal((await storage()).contexto, contexto); assert.equal(await plus().isDisabled(), true);
            assert.equal(state.total_recebido, 2, 'Aggregate pode ter mudado antes da resposta incerta');
            if (name === 'get410') {
              await page.reload({ waitUntil: 'domcontentloaded' }); await ready();
              assert.equal(await ids(), 3); assert.equal(deltaPosts().length, 2); assert.deepEqual((await storage()).pendente, pending);
              assert.equal((await storage()).contexto, contexto); assert.equal(await plus().isDisabled(), true);
            }
            receiptMode = 'confirmado';
            await physicalClick(page.getByRole('button', { name: 'Consultar novamente', exact: true })); await confirmed();
            assert.equal(deltaPosts().length, 2); assert.equal(receiptGets().length, 2); assert.equal(await ids(), 3);
            assert.equal((await storage()).contexto, contexto);
          }
        } else if (name.startsWith('lost-') || name === 'reload') {
          mode = 'lost'; receiptMode = name === 'lost-confirmado' ? 'confirmado' : name === 'lost-erro' ? 'erro' : 'ausente';
          await physicalClick(plus());
          await page.waitForFunction(() => document.body.textContent.includes('Consultar novamente') || document.body.textContent.includes('1/5'));
          await settled();
          assert.equal(deltaPosts().length, 1); assert.equal(await ids(), 2); assert.equal(receiptGets().length, 1);
          const command = deltaPosts()[0].body;
          assert.deepEqual(receiptGets()[0].query, { commandId: command.commandId, operationContextId: command.operationContextId, delta: '1' });
          if (name === 'lost-confirmado') {
            await confirmed();
            assert.equal(await plus().isEnabled(), true); assert.equal((await storage()).pendente, null);
          } else {
            assert.equal(await plus().isDisabled(), true); const pending = (await storage()).pendente;
            assert.equal(pending.commandId, command.commandId);
            if (name === 'reload') {
              const before = receiptGets().length;
              await page.reload({ waitUntil: 'domcontentloaded' }); await ready();
              assert.equal(await ids(), 2); assert.equal(deltaPosts().length, 1); assert.deepEqual((await storage()).pendente, pending);
              assert.equal(await plus().isDisabled(), true, 'Aggregate atualizado no reload não confirma recibo');
              assert.ok(await page.getByText('1/5', { exact: true }).count());
              await page.screenshot({ path: resolve(output, `reload-pendente-${viewport.width}.png`), fullPage: true });
              receiptMode = 'confirmado'; await physicalClick(page.getByRole('button', { name: 'Consultar novamente', exact: true })); await settled();
              await confirmed();
              assert.equal(receiptGets().length, before + 1); assert.equal(await plus().isEnabled(), true); assert.equal(deltaPosts().length, 1);
            } else {
              // Aggregate already changed, but no confirmed own receipt: still blocked.
              assert.equal(state.total_recebido, 1); await plus().evaluate(el => el.click());
              assert.equal(deltaPosts().length, 1);
            }
          }
        } else if (name === 'bulk-os') {
          await physicalClick(page.getByRole('button', { name: /Conferir todos os volumes/ })); await settled();
          await physicalClick(page.getByRole('button', { name: 'OS (1)', exact: true })); await page.getByText('OS sintética', { exact: true }).waitFor();
          await physicalClick(plus()); await settled();
          const bulk = requests.find(r => r.path.endsWith('/conferir-todos')), osRequest = requests.find(r => r.path.endsWith('/os/OS-SINTETICA'));
          assert.equal(bulk.body, null); assert.equal(deltaPosts().length, 0); assert.equal(receiptGets().length, 0); assert.equal(await ids(), 0);
          assert.equal('commandId' in osRequest.body, false); assert.equal('operationContextId' in osRequest.body, false);
        }
        assert.deepEqual(errors, []); assert.deepEqual(blocked, []);
      } catch (e) { failure = e.message; }
      const capture = resolve(output, `${name}-${viewport.width}.png`); await page.screenshot({ path: capture, fullPage: true });
      results.push({ case: name, viewport: viewport.width, passed: !failure, ...(failure ? { failure } : {}), uuidCalls: await ids(), deltaPosts: deltaPosts().length,
        receiptGets: receiptGets().length, initialAutomaticInactivityPosts: requests.filter(r => r.path.endsWith('/check-inactivity')).length, pageErrors: errors, blockedOrigins: blocked, requests, screenshot: capture });
      console.log(JSON.stringify({ case: name, viewport: viewport.width, passed: !failure, ...(failure ? { failure } : {}) }));
      await context.close();
    }
  }
} finally { if (browser) await browser.close(); await server.close(); }
const hashes = await hashSources();
assert.deepEqual(hashes, frozen, 'Fonte mudou durante execução; resultados não representam um freeze');
const proof = { suite: pt410 ? 'pt410-30' : 'baseline-18', source, sourceCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: source, encoding: 'utf8', windowsHide: true }).trim(), hashes,
  harnessSha256: createHash('sha256').update(await readFile(fileURLToPath(import.meta.url))).digest('hex'), sourceHashesUnchanged: true,
  real: ['PageClient React', 'ProviderPermissoes', 'usePermissoes', 'controlador delta', 'DOM/eventos browser/sessionStorage'], simulated: ['Auth/whitelist/transporte/backend/recibos'],
  limits: ['Sem Next SSR/Page server/API handlers/SQL/Auth reais', 'Props piloto são fixture; flagoff cobre propsnull, não homologação env servidor', 'Mount dispara check-inactivity legado; 0POST refere-se a comandos delta, discriminados', 'UUID wrapper só observa crypto.randomUUID real na fixture'], results };
await writeFile(resolve(output, `proof${only ? '-' + only : ''}.json`), JSON.stringify(proof, null, 2));
if (results.some(r => !r.passed)) process.exitCode = 1;
