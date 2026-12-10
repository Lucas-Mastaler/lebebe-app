// PageClient/diálogo reais; Auth, manifesto, permissões e HTTP são fixtures.
// Loopback somente: nenhum login, identidade, banco, provedor ou comando real.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { setTimeout as pausa } from 'node:timers/promises'
import { createServer } from 'vite'

const runtime = process.env.LEBEBE_PLAYWRIGHT_RUNTIME
  ?? 'C:/Users/lebeb/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'
const { chromium } = await import(pathToFileURL(runtime).href)
const root = fileURLToPath(new URL('../../', import.meta.url)), origin = 'http://127.0.0.1:3248'
const virtual = {
  'next/navigation': `const params=new URLSearchParams();const router={push:()=>{},replace:()=>{}};export const useRouter=()=>router;export const useSearchParams=()=>params;export const usePathname=()=>'/superadmin';`,
  'next/link': `import React from 'react';export default function Link({href,children,...props}){return React.createElement('a',{...props,href},children)}`,
  '@/lib/hooks/usePermissoes': `import{useEffect,useState}from'react';export function usePermissoes(){const[s,set]=useState(window.fixture.perms);useEffect(()=>{const f=()=>set({...window.fixture.perms});window.addEventListener('fixture-perms',f);return()=>window.removeEventListener('fixture-perms',f)},[]);return s}`,
  '@/lib/supabase/client': `export function createClient(){return{auth:{onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}},from(){throw Error('Fixture proíbe Supabase real')}}}`,
}
const server = await createServer({
  configFile: false, root, cacheDir: 'node_modules/.cache/permissoes-janelas-ui-d026',
  define: { 'process.env': JSON.stringify({ NODE_ENV: 'development' }) }, esbuild: { jsx: 'automatic' },
  optimizeDeps: { entries: [], include: ['react', 'react-dom/client', 'lucide-react', '@radix-ui/react-dialog', '@radix-ui/react-tabs', '@radix-ui/react-select', '@radix-ui/react-slot', 'class-variance-authority', 'clsx', 'radix-ui', 'react-day-picker', 'tailwind-merge'] },
  resolve: { alias: [...Object.keys(virtual).map(find => ({ find, replacement: 'virtual:ampliacoes:' + find })), { find: '@', replacement: root + 'src' }] },
  server: { host: '127.0.0.1', port: 3248, strictPort: true, watch: null },
  plugins: [{ name: 'ampliacoes-fixture',
    resolveId(id) { if (id.startsWith('virtual:ampliacoes:')) return '\0' + id },
    load(id) { if (id.startsWith('\0virtual:ampliacoes:')) return virtual[id.slice('\0virtual:ampliacoes:'.length)] },
    configureServer(s) { s.middlewares.use(async (req, res, next) => {
      if (req.url !== '/') return next()
      const html = `<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/src/app/globals.css"></head><body><div id="root"></div><script type="module">import React from'react';import{createRoot}from'react-dom/client';import PageClient from'/src/app/superadmin/PageClient.tsx';const root=createRoot(document.getElementById('root'));root.render(React.createElement(PageClient,window.fixture.props));</script></body></html>`
      res.setHeader('Content-Type', 'text/html'); res.end(await server.transformIndexHtml('/', html))
    }) },
  }],
})
const id = '00000000-0000-4000-8000-000000000002', autor = '00000000-0000-4000-8000-000000000003', janelaId = '00000000-0000-4000-8000-000000000004'
const perfil = { id: '00000000-0000-4000-8000-000000000010', chave: 'fixture', nome: 'Perfil de homologação', ativo: true }
const usuario = { id, email: 'alvo-horarios@example.invalid', role: 'user', ativo: true, created_at: '2026-12-10T12:00:00Z', perfil, unidades: [] }
const usuarios = [usuario, { ...usuario, id: autor, email: 'autorizador@example.invalid', role: 'superadmin' }]
const janela = () => ({ id: janelaId, diasSemana: [1, 3], horaInicio: '08:30:15', horaFim: '24:00:00', timezone: 'America/Sao_Paulo', ativo: true,
  vigenciaInicio: '2026-12-01', vigenciaFim: '2026-12-31', autorizadorId: autor, autorizadoEm: '2026-12-01T12:00:00Z', revogadoEm: null, contratoTemporalCompleto: true, vigente: true })
const snapshot = () => ({ usuarioId: id, usuarioAtivo: true, perfilAtivo: true, referencia: '2026-12-10T15:00:00Z', revisao: 'a'.repeat(64), janelas: [janela()] })
const results = [], pageErrors = [], external = []
let browser
async function esperar(f) { for (let i = 0; i < 100; i++) { if (await f()) return; await pausa(50) } throw Error('Condição de fixture não satisfeita') }
async function testar(nome, viewport, body, config = {}) {
  const context = await browser.newContext({ viewport })
  const state = { gets: 0, puts: [], leituras: 0, mode: '', data: snapshot(), ...config }
  const fixture = { perms: { loading: false, error: false, capacidades: {} }, props: { initialTab: 'usuarios', acessoTotal: true, alvosAmpliacoes: [id] }, ...config.fixture }
  await context.addInitScript(f => { window.fixture = f }, fixture)
  const page = await context.newPage()
  page.on('pageerror', error => pageErrors.push({ caso: nome, message: error.message }))
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url())
    if (url.origin !== origin) { external.push({ caso: nome, tipo: 'fora_loopback_bloqueado' }); return route.abort() }
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const json = (v, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(v) })
    if (url.pathname.endsWith('/ampliacoes-horario')) {
      if (request.method() === 'GET') {
        const contador = ++state.gets, data = structuredClone(state.data)
        if (state.mode === 'slowGet' || (state.mode === 'stale' && contador === 1)) await pausa(450)
        if (state.mode === 'get403') return json({ ok: false }, 403)
        if (state.mode === 'get503') return json({ ok: false }, 503)
        if (state.mode === 'malformed') return json({ ok: true, snapshot: {} })
        return json({ ok: true, snapshot: data })
      }
      assert.equal(request.method(), 'PUT'); state.puts.push(request.postDataJSON())
      if (state.mode === 'slowPut') await pausa(350)
      if (state.mode === 'put409') return json({ ok: false, conflito: true }, 409)
      if (state.mode === 'put503') return json({ ok: false }, 503)
      if (state.mode === 'put403') return json({ ok: false }, 403)
      if (state.mode === 'drop') return route.abort('failed')
      if (state.mode === 'putMalformed') return json({ ok: true, snapshot: {} })
      const c = state.puts.at(-1)
      if (c.operacao === 'revogar') state.data.janelas = state.data.janelas.map(j => ({ ...j, ativo: false, vigente: false, revogadoEm: state.data.referencia }))
      else {
        const j = { ...janela(), ...c.dados, id: c.janelaId }
        state.data.janelas = c.operacao === 'criar' ? [...state.data.janelas, j] : state.data.janelas.map(old => old.id === c.janelaId ? j : old)
      }
      state.data.revisao = 'b'.repeat(64)
      if (state.mode === 'lostCommitted') return route.abort('failed')
      return json({ ok: true, snapshot: state.data })
    }
    if (request.method() !== 'GET') throw Error('Fixture proíbe comando de outro domínio')
    state.leituras++
    if (url.pathname === '/api/superadmin/usuarios') return json({ ok: true, usuarios }, state.mode === 'usuarios503' ? 503 : 200)
    if (url.pathname.endsWith('/perfis-disponiveis')) return json({ ok: true, perfis: [perfil] })
    if (url.pathname === '/api/superadmin/unidades') return json({ ok: true, unidades: [] })
    throw Error('Endpoint não previsto na fixture')
  })
  const abrir = async () => {
    await page.getByRole('button', { name: `Horários de ${usuario.email}`, exact: true }).click()
    await page.getByRole('heading', { name: 'Ampliações individuais de horário', exact: true }).waitFor()
    if (!['slowGet', 'get403', 'get503', 'malformed'].includes(state.mode)) await page.getByRole('button', { name: 'Nova ampliação', exact: true }).waitFor()
  }
  const preencher = async () => {
    await page.getByRole('button', { name: 'Nova ampliação', exact: true }).click()
    await page.getByLabel('Data inicial', { exact: false }).fill('10122026')
    await page.getByLabel('Data final', { exact: false }).fill('31122026')
    await page.getByLabel('Hora inicial', { exact: false }).fill('083015')
    await page.getByLabel('Hora final', { exact: false }).fill('2400')
    await page.getByRole('checkbox', { name: 'Quinta', exact: true }).check()
  }
  try {
    await page.goto(origin)
    await page.getByRole('heading', { name: 'Superadmin', exact: true }).waitFor()
    await body({ page, state, abrir, preencher })
    assert.equal(pageErrors.filter(e => e.caso === nome).length, 0, 'Erro JS no componente real')
    results.push({ caso: nome, viewport: viewport.width < 500 ? 'mobile' : 'desktop', aprovado: true, getAmpliacoes: state.gets, putAmpliacoesInterceptados: state.puts.length })
    console.log(JSON.stringify(results.at(-1)))
  } finally { await context.close() }
}

try {
  await server.listen(); browser = await chromium.launch({ headless: true, channel: 'chrome' })
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    for (const gate of ['delegado', 'semAlvos', 'loading', 'erroPerms', 'deny', 'usuarios503']) {
      const fixture = { perms: { loading: gate === 'loading', error: gate === 'erroPerms', capacidades: gate === 'deny' ? { 'superadmin_usuarios.visualizar': false } : {} },
        props: { initialTab: 'usuarios', acessoTotal: gate !== 'delegado', alvosAmpliacoes: gate === 'semAlvos' ? [] : [id] } }
      await testar('gate_' + gate, viewport, async ({ page, state }) => {
        if (['delegado', 'semAlvos', 'usuarios503'].includes(gate)) await esperar(() => state.leituras >= 3)
        await pausa(120); assert.equal(await page.getByRole('button', { name: /^Horários de/ }).count(), 0); assert.equal(state.gets, 0); assert.equal(state.puts.length, 0)
      }, { fixture, mode: gate })
    }
    await testar('fechado_lazy_labels_status_servidor', viewport, async ({ page, state, abrir }) => {
      await page.getByRole('button', { name: `Horários de ${usuario.email}`, exact: true }).waitFor(); assert.equal(state.gets, 0)
      await abrir(); assert.equal(state.gets, 1)
      await page.getByText('Vigente na consulta', { exact: true }).waitFor()
      assert.ok((await page.locator('[role=dialog]').innerText()).includes('autorizador@example.invalid'))
      assert.ok(!(await page.locator('[role=dialog]').innerText()).includes(janelaId))
      const bounds = await page.locator('[role=dialog]').boundingBox(); assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= viewport.width + 1)
    })
    for (const mode of ['get403', 'get503', 'malformed']) await testar(mode + '_sem_comando', viewport, async ({ page, state, abrir }) => {
      await abrir(); await page.getByText('Não foi possível confirmar as ampliações.', { exact: false }).waitFor()
      assert.equal(await page.getByRole('button', { name: 'Nova ampliação', exact: true }).count(), 0); assert.equal(state.puts.length, 0)
    }, { mode })
    await testar('loading_snapshot_sem_comando', viewport, async ({ page, state, abrir }) => {
      await abrir(); assert.equal(await page.getByRole('button', { name: 'Nova ampliação', exact: true }).count(), 0); assert.equal(state.puts.length, 0)
      await page.getByRole('button', { name: 'Nova ampliação', exact: true }).waitFor()
    }, { mode: 'slowGet' })
    await testar('criar_24h_segundos_payload_datas', viewport, async ({ page, state, abrir, preencher }) => {
      await abrir(); await preencher(); assert.equal(await page.getByRole('button', { name: 'Abrir calendário', exact: true }).count(), 2)
      await page.screenshot({ path: new URL(`../../.env.janelas-ui-${viewport.width < 500 ? 'mobile' : 'desktop'}.png`, import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'), fullPage: true })
      await page.getByRole('button', { name: 'Salvar ampliação', exact: true }).click(); await page.getByText('Ampliação salva e registrada.', { exact: true }).waitFor()
      assert.equal(state.puts.length, 1); const c = state.puts[0]
      assert.deepEqual(c.dados, { diasSemana: [4], horaInicio: '08:30:15', horaFim: '24:00', vigenciaInicio: '2026-12-10', vigenciaFim: '2026-12-31' })
      assert.equal(c.revisaoEsperada, 'a'.repeat(64)); assert.deepEqual(Object.keys(c).sort(), ['dados', 'janelaId', 'operacao', 'revisaoEsperada']); assert.equal(state.gets, 1)
    })
    await testar('editar_preserva_segundos_24h', viewport, async ({ page, state, abrir }) => {
      await abrir(); await page.getByRole('button', { name: 'Editar ampliação 1', exact: true }).click()
      assert.equal(await page.getByLabel('Hora inicial', { exact: false }).inputValue(), '08:30:15'); assert.equal(await page.getByLabel('Hora final', { exact: false }).inputValue(), '24:00:00')
      await page.getByRole('button', { name: 'Salvar ampliação', exact: true }).click(); await page.getByText('Ampliação salva e registrada.', { exact: true }).waitFor()
      assert.equal(state.puts[0].dados.horaFim, '24:00:00'); assert.equal(state.puts[0].janelaId, janelaId)
    })
    await testar('validacao_progressiva_sem_put', viewport, async ({ page, state, abrir, preencher }) => {
      await abrir(); await preencher(); await page.getByLabel('Data final', { exact: false }).fill('31112026'); await page.getByLabel('Hora final', { exact: false }).fill('0700')
      await page.getByRole('button', { name: 'Salvar ampliação', exact: true }).click(); await page.getByText('Corrija os campos abaixo', { exact: false }).waitFor(); assert.equal(state.puts.length, 0)
      await page.getByLabel('Data final', { exact: false }).fill('01122026'); await page.getByLabel('Hora final', { exact: false }).fill('2400'); await page.getByRole('checkbox', { name: 'Quinta', exact: true }).uncheck()
      await page.getByRole('button', { name: 'Salvar ampliação', exact: true }).click(); assert.equal(state.puts.length, 0)
      await page.getByLabel('Hora final', { exact: false }).fill('240001'); await page.getByRole('button', { name: 'Salvar ampliação', exact: true }).click(); assert.equal(state.puts.length, 0)
    })
    for (const mode of ['put409', 'put503', 'drop', 'lostCommitted', 'putMalformed', 'put403']) await testar(mode + '_draft_reconciliacao', viewport, async ({ page, state, abrir, preencher }) => {
      await abrir(); await preencher(); state.mode = mode
      await page.getByRole('button', { name: 'Salvar ampliação', exact: true }).click()
      await esperar(async () => !(await page.getByRole('button', { name: 'Salvar ampliação', exact: true }).isEnabled()))
      await page.getByText(mode === 'put409' ? 'Os dados mudaram.' : mode === 'put403' ? 'Alteração não aceita.' : 'Resultado não confirmado.', { exact: false }).waitFor()
      assert.equal(await page.getByLabel('Hora final', { exact: false }).inputValue(), '24:00'); assert.equal(state.puts.length, 1); assert.equal(state.gets, 1)
      state.mode = ''; await page.getByRole('button', { name: 'Descartar e reconciliar', exact: true }).click()
      await page.getByRole('button', { name: 'Nova ampliação', exact: true }).waitFor(); assert.equal(state.gets, 2); assert.equal(state.puts.length, 1)
      if (mode === 'lostCommitted') assert.equal(await page.getByRole('region', { name: /^Ampliação \d/ }).count(), 2)
    })
    await testar('duplo_envio_um_comando', viewport, async ({ page, state, abrir, preencher }) => {
      await abrir(); await preencher(); state.mode = 'slowPut'
      await page.getByRole('button', { name: 'Salvar ampliação', exact: true }).evaluate(b => { b.click(); b.click() })
      await esperar(async () => (await page.getByRole('button', { name: 'Salvar ampliação', exact: true }).isDisabled()))
      await pausa(100); assert.equal(await page.getByRole('button', { name: 'Salvar ampliação', exact: true }).isDisabled(), true)
      await page.getByText('Ampliação salva e registrada.', { exact: true }).waitFor(); assert.equal(state.puts.length, 1)
    })
    await testar('revogar_cancelar_confirmar_inativo', viewport, async ({ page, state, abrir }) => {
      await abrir(); assert.equal(await page.getByRole('button', { name: 'Nova ampliação', exact: true }).isEnabled(), false)
      await page.getByRole('button', { name: 'Revogar ampliação 1', exact: true }).click(); await page.getByRole('button', { name: 'Cancelar', exact: true }).click(); assert.equal(state.puts.length, 0)
      await page.getByRole('button', { name: 'Revogar ampliação 1', exact: true }).click(); await page.getByRole('button', { name: 'Revogar', exact: true }).click()
      await page.getByText('Ampliação revogada e registrada.', { exact: true }).waitFor(); assert.equal(state.puts[0].operacao, 'revogar'); assert.equal('dados' in state.puts[0], false)
    }, { data: { ...snapshot(), usuarioAtivo: false, perfilAtivo: false } })
    await testar('dirty_close_navegacao_sem_perda', viewport, async ({ page, state, abrir, preencher }) => {
      await abrir(); await preencher(); await page.getByRole('button', { name: 'Fechar', exact: true }).click()
      assert.equal(await page.getByRole('heading', { name: 'Ampliações individuais de horário', exact: true }).count(), 1)
      assert.equal(await page.evaluate(() => window.dispatchEvent(new CustomEvent('perfis-antes-de-navegar', { cancelable: true }))), false)
      await page.getByRole('button', { name: 'Descartar', exact: true }).click(); await esperar(async () => (await page.locator('[role=dialog]').count()) === 0); assert.equal(state.puts.length, 0)
    })
    await testar('stale_get_fechado_nao_substitui', viewport, async ({ page, state, abrir }) => {
      await page.getByRole('button', { name: `Horários de ${usuario.email}`, exact: true }).click(); await esperar(() => state.gets === 1)
      await page.getByRole('button', { name: 'Fechar', exact: true }).click()
      state.data.janelas = []; await abrir(); await page.getByText('Nenhuma ampliação cadastrada.', { exact: true }).waitFor(); await pausa(500)
      assert.equal(await page.getByRole('button', { name: 'Editar ampliação 1', exact: true }).count(), 0); assert.equal(state.gets, 2)
    }, { mode: 'stale' })
    await testar('permissao_revogada_desmonta_sem_comando', viewport, async ({ page, state, abrir, preencher }) => {
      await abrir(); await preencher(); await page.evaluate(() => { window.fixture.perms = { loading: false, error: true, capacidades: {} }; window.dispatchEvent(new Event('fixture-perms')) })
      await esperar(async () => (await page.locator('[role=dialog]').count()) === 0); assert.equal(state.puts.length, 0)
    })
    for (const status of ['expirada', 'programada', 'legado', 'revogada']) await testar('status_' + status, viewport, async ({ page, state, abrir }) => {
      await abrir(); const label = { expirada: 'Expirada', programada: 'Programada', legado: 'Cadastro legado incompleto', revogada: 'Revogada' }[status]
      await page.getByText(label, { exact: true }).waitFor(); assert.equal(state.puts.length, 0)
    }, { data: { ...snapshot(), janelas: [{ ...janela(), vigente: false,
      ...(status === 'expirada' ? { vigenciaFim: '2026-12-09' } : status === 'programada' ? { vigenciaInicio: '2026-12-11' }
        : status === 'legado' ? { vigenciaInicio: null, vigenciaFim: null, autorizadorId: null, autorizadoEm: null, contratoTemporalCompleto: false }
          : { ativo: false, revogadoEm: '2026-12-10T12:00:00Z' }) }] } })
  }
  assert.equal(external.length, 0); assert.equal(pageErrors.length, 0)
  const proof = { escopo: 'D026 UI preparatória local', cenarios: results.length, resultados: results,
    fixtures: ['Auth/SA e manifesto projetados em props', 'usePermissoes', 'HTTP integralmente interceptado', 'dados/atores sintéticos example.invalid'],
    chamadasReais: { auth: 0, db: 0, provedores: 0, comandos: 0, foraLoopback: external.length }, errosJS: pageErrors.length,
    limites: ['Não valida sessão/SA/manifesto ou RPC reais; esses contratos têm testes separados.', 'Não ativa concessão, consumidor temporal, cron ou middleware.', 'Sem produção/Preview, desempenho real ou mudança de interface operacional.'] }
  await writeFile(new URL('../../.env.janelas-ui-browser.json', import.meta.url), JSON.stringify(proof, null, 2) + '\n')
  console.log(JSON.stringify({ cenarios: results.length, aprovados: results.length, chamadasReais: 0, errosJS: 0 }))
} finally { await browser?.close(); await server.close() }
