// PageClient administrativo real; transporte e navegação locais, sem Auth/DB reais.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath, pathToFileURL } from 'node:url';

if (!process.env.LEBEBE_PLAYWRIGHT_RUNTIME) throw Error('Informar runtime Playwright oficial');
const { chromium } = await import(pathToFileURL(process.env.LEBEBE_PLAYWRIGHT_RUNTIME).href);
const root = fileURLToPath(new URL('../../', import.meta.url));
const origin = 'http://127.0.0.1:3237';
const virtual = {
  'next/navigation': `const params=new URLSearchParams();const router={push:()=>{},replace:()=>{}};export const useRouter=()=>router;export const useSearchParams=()=>params;export const usePathname=()=>'/superadmin';`,
  'next/link': `import React from 'react';export default function Link({href,children,...props}){return React.createElement('a',{...props,href},children)}`,
  '@/lib/supabase/client': `export function createClient(){return {auth:{onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}}},from(){throw Error('Fixture proíbe acesso ao Supabase real')}}}`,
};
const server = await createServer({
  configFile: false, root,
  cacheDir: 'node_modules/.cache/permissoes-d022-admin-catalogo',
  define: { 'process.env': JSON.stringify({ NODE_ENV: 'development' }) },
  esbuild: { jsx: 'automatic' },
  optimizeDeps: { entries: [], include: ['react', 'react-dom/client', 'lucide-react', '@radix-ui/react-dialog', '@radix-ui/react-tabs', '@radix-ui/react-select', '@radix-ui/react-slot', 'class-variance-authority', 'clsx', 'radix-ui', 'react-day-picker', 'tailwind-merge'] },
  resolve: { alias: [...Object.keys(virtual).map(find => ({ find, replacement: 'virtual:catalogo:' + find })), { find: '@', replacement: root + 'src' }] },
  server: { host: '127.0.0.1', port: 3237, strictPort: true, watch: null },
  plugins: [{
    name: 'admin-catalogos-fixture',
    resolveId(id) { if (id.startsWith('virtual:catalogo:')) return '\0' + id; },
    load(id) { if (id.startsWith('\0virtual:catalogo:')) return virtual[id.slice('\0virtual:catalogo:'.length)]; },
    configureServer(s) {
      s.middlewares.use(async (req, res, next) => {
        if (req.url !== '/') return next();
        const html = `<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/src/app/globals.css"></head><body><div id="root"></div><script type="module">import React from 'react';import{createRoot}from'react-dom/client';import PageClient from '/src/app/superadmin/PageClient.tsx';import{ProviderPermissoes}from'/src/lib/auth/permissoes/ProviderPermissoes.tsx';import{carregarPermissoesCliente}from'/src/lib/auth/permissoes/carregar-cliente.ts';createRoot(document.getElementById('root')).render(React.createElement(ProviderPermissoes,{carregar:carregarPermissoesCliente},React.createElement(PageClient,{initialTab:'usuarios',acessoTotal:true,editorCapacidadesDev:false})));</script></body></html>`;
        res.setHeader('Content-Type', 'text/html');
        res.end(await server.transformIndexHtml('/', html));
      });
    },
  }],
});

const perfil = suffix => ({ id: 'perfil-' + suffix, chave: 'fixture_' + suffix, nome: 'Perfil ' + suffix, ativo: true });
const unidade = suffix => ({ id: 'unidade-' + suffix, chave: 'fixture_' + suffix, nome: 'Unidade ' + suffix, ativo: true, ordem: 1 });
const usuario = { id: 'usuario-sintetico', email: 'catalogo@example.invalid', role: 'user', ativo: true, created_at: '2026-12-09T12:00:00Z', perfil: perfil('base'), unidades: [unidade('base')] };
function resposta(status, campo, itens = []) { return { status, body: status === 200 ? { ok: true, [campo]: itens } : { ok: false, message: 'Falha sintética ' + status } }; }
function pendente(status, campo, itens = []) {
  let liberar, recebeu, concluida;
  const bloqueio = new Promise(resolve => { liberar = resolve; });
  const recebida = new Promise(resolve => { recebeu = resolve; });
  const finalizada = new Promise(resolve => { concluida = resolve; });
  return { ...resposta(status, campo, itens), bloqueio, liberar, recebeu, recebida, concluida, finalizada };
}

await server.listen();
const browser = await chromium.launch({ headless: true, channel: 'msedge' });
const resultados = [];
try {
  for (const viewport of [{ width: 1365, height: 900 }, { width: 390, height: 844 }]) {
    const filas = { perfis: [], unidades: [] };
    const erros = [], mutacoes = [], inesperadas = [], falhasRotas = [];
    let leiturasPermissoes = 0;
    const bloqueios = [];
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    page.on('pageerror', error => erros.push(error.message));
    const enfileirar = (perfis, unidades) => { filas.perfis.push(perfis); filas.unidades.push(unidades); };
    const falha = () => enfileirar(resposta(403, 'perfis'), resposta(500, 'unidades'));
    const vazio = () => enfileirar(resposta(200, 'perfis'), resposta(200, 'unidades'));
    await context.route('**/*', async route => {
      try {
        const request = route.request(), url = new URL(request.url());
        if (url.origin !== origin) { inesperadas.push(url.origin); return route.abort('blockedbyclient'); }
        if (!url.pathname.startsWith('/api/')) return route.continue();
        if (request.method() !== 'GET') { mutacoes.push({ method: request.method(), path: url.pathname }); return route.abort('blockedbyclient'); }
        if (url.pathname === '/api/me/permissoes') {
          leiturasPermissoes++;
          // Contrato do loader real: projeção vazia conserva as ações legadas.
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, acessoTotal: true, chavesPermitidas: ['superadmin_usuarios'], capacidades: {}, capacidadesPorEntrada: {} }) });
        }
        let plano;
        if (url.pathname === '/api/superadmin/usuarios') plano = resposta(200, 'usuarios', [usuario]);
        else if (url.pathname === '/api/superadmin/perfis') plano = resposta(200, 'perfis'); // PerfilEditor legado da outra tab.
        else {
          const campo = url.pathname === '/api/superadmin/usuarios/perfis-disponiveis' ? 'perfis' : url.pathname === '/api/superadmin/unidades' ? 'unidades' : null;
          assert.ok(campo, 'GET inesperado: ' + url.pathname);
          plano = filas[campo].shift();
          assert.ok(plano, 'Resposta não planejada: ' + url.pathname);
        }
        if (plano.bloqueio) { plano.recebeu(); await plano.bloqueio; }
        await route.fulfill({ status: plano.status, contentType: 'application/json', body: JSON.stringify(plano.body) });
        plano.concluida?.();
      } catch (error) { falhasRotas.push(error.message); await route.abort().catch(() => {}); }
    });
    const alert = page.getByRole('alert').filter({ hasText: 'Não foi possível confirmar' });
    const screenshot = nome => page.screenshot({ path: `docs/projetos/auditoria-geral-permissoes/capturas/d022-admin-catalogo-${viewport.width}-${nome}.png`, fullPage: true });
    async function formulario(bloqueado) {
      await page.getByRole('button', { name: 'Adicionar Usuário', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Adicionar Novo Usuário' });
      await dialog.locator('#novo-email').fill('novo@example.invalid');
      await page.waitForFunction(({ esperado }) => {
        const botao = [...document.querySelectorAll('[role="dialog"] button')].find(el => el.textContent.trim() === 'Adicionar');
        return botao?.disabled === esperado;
      }, { esperado: bloqueado });
      return dialog;
    }
    async function fechar() { await page.keyboard.press('Escape'); await page.getByRole('dialog').waitFor({ state: 'hidden' }); }
    async function novaCarga() {
      await page.getByRole('tab', { name: 'Perfis', exact: true }).click();
      await page.getByRole('tab', { name: 'Usuários', exact: true }).click();
    }
    async function concluirAntigos(planos) {
      planos.forEach(plano => plano.liberar());
      await Promise.all(planos.map(plano => plano.finalizada));
      // Espera o fetch e o commit React, sem depender de uma pausa fixa.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    }
    try {
      falha();
      await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await alert.waitFor();
      await page.waitForFunction(() => document.querySelector('[role="alert"]')?.textContent.includes('perfis, unidades'));
      const dialogErro = await formulario(true);
      assert.equal(await dialogErro.getByRole('button', { name: 'Adicionar', exact: true }).isDisabled(), true);
      await screenshot('403-500');
      await fechar();

      // Vazio é uma resposta confirmada e permite criar usuário sem perfil/unidade.
      vazio();
      await page.getByRole('button', { name: 'Tentar novamente', exact: true }).click();
      await alert.waitFor({ state: 'hidden' });
      const dialogVazio = await formulario(false);
      assert.equal(await dialogVazio.locator('input[type="checkbox"]').count(), 0);
      await dialogVazio.locator('#novo-perfil').click();
      await page.getByRole('option', { name: 'Sem perfil', exact: true }).waitFor();
      assert.equal(await page.getByRole('option').count(), 1);
      await page.keyboard.press('Escape');
      await screenshot('vazio-recuperado');
      await fechar();

      // Uma geração antiga bem-sucedida não pode desfazer a falha mais recente.
      const antigosSucesso = [pendente(200, 'perfis', [perfil('ANTIGO')]), pendente(200, 'unidades', [unidade('ANTIGA')])];
      bloqueios.push(...antigosSucesso); enfileirar(...antigosSucesso);
      await novaCarga(); await Promise.all(antigosSucesso.map(plano => plano.recebida));
      await formulario(true); await fechar();
      falha(); await novaCarga(); await alert.waitFor();
      await page.waitForFunction(() => document.querySelector('[role="alert"]')?.textContent.includes('perfis, unidades'));
      await concluirAntigos(antigosSucesso);
      assert.equal(await alert.count(), 1);
      const dialogTardio = await formulario(true);
      assert.equal(await dialogTardio.getByText('Unidade ANTIGA', { exact: true }).count(), 0);
      await screenshot('sucesso-antigo-descartado'); await fechar();

      // Retry fica indisponível durante a recuperação manual.
      const recuperacao = [pendente(200, 'perfis'), pendente(200, 'unidades')];
      bloqueios.push(...recuperacao); enfileirar(...recuperacao);
      await page.getByRole('button', { name: 'Tentar novamente', exact: true }).click();
      await Promise.all(recuperacao.map(plano => plano.recebida));
      assert.equal(await page.getByRole('button', { name: 'Tentar novamente', exact: true }).isDisabled(), true);
      await concluirAntigos(recuperacao); await alert.waitFor({ state: 'hidden' });
      await formulario(false); await fechar();

      // Erros antigos também não podem invalidar uma geração nova confirmada.
      const antigosErro = [pendente(403, 'perfis'), pendente(500, 'unidades')];
      bloqueios.push(...antigosErro); enfileirar(...antigosErro);
      await novaCarga(); await Promise.all(antigosErro.map(plano => plano.recebida));
      enfileirar(resposta(200, 'perfis', [perfil('ATUAL')]), resposta(200, 'unidades', [unidade('ATUAL')]));
      await novaCarga();
      const atual = await formulario(false);
      await atual.getByText('Unidade ATUAL', { exact: true }).waitFor();
      await concluirAntigos(antigosErro);
      assert.equal(await alert.count(), 0);
      assert.equal(await atual.getByRole('button', { name: 'Adicionar', exact: true }).isDisabled(), false);
      await atual.locator('#novo-perfil').click();
      await page.getByRole('option', { name: 'Perfil ATUAL', exact: true }).waitFor();
      assert.equal(await page.getByRole('option', { name: 'Perfil ANTIGO', exact: true }).count(), 0);
      await page.keyboard.press('Escape');
      await screenshot('erro-antigo-descartado'); await fechar();
      assert.deepEqual(falhasRotas, []);
      assert.deepEqual(inesperadas, []);
      assert.deepEqual(mutacoes, []);
      assert.deepEqual(erros, []);
      assert.ok(leiturasPermissoes > 0, 'Provider e loader reais devem confirmar a projeção por HTTP local');
      assert.equal(filas.perfis.length + filas.unidades.length, 0);
      resultados.push({ width: viewport.width, providerPermissoesReal: true, loaderPermissoesReal: true, permissaoConfirmadaPorHttpLocal: true, erros403e500Explicitos: true, vazioConfirmado: true, recuperacaoManual: true, retryBloqueadoDuranteCarga: true, sucessoAntigoDescartado: true, erroAntigoDescartado: true, mutacoes: 0, pageerrors: 0 });
    } catch (error) {
      console.error(JSON.stringify({ width: viewport.width, erros, falhasRotas, inesperadas, mutacoes, filasPendentes: { perfis: filas.perfis.length, unidades: filas.unidades.length } }));
      await screenshot('falha').catch(() => {});
      throw error;
    } finally {
      bloqueios.forEach(plano => plano.liberar());
      await context.close();
    }
  }
  console.log(JSON.stringify({ componente: 'PageClient administrativo real', transporte: 'fixture HTTP local sem Auth/DB reais', resultados }));
} finally { await browser.close(); await server.close(); }
