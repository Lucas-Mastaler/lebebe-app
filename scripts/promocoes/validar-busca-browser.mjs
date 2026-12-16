// Componentes reais com anexos sintéticos, sem autenticação ou acesso ao banco.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { chromium } from 'file:///C:/Users/lebeb/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'

const repo = fileURLToPath(new URL('../../', import.meta.url))
const output = `${repo}output/promocoes-busca`
await mkdir(output, { recursive: true })
let pdfEscaneado

function montarPdf(objetos) {
  let doc = Buffer.from('%PDF-1.4\n')
  const offsets = [0]
  objetos.forEach((o, i) => { offsets.push(doc.length); doc = Buffer.concat([doc, Buffer.from(`${i + 1} 0 obj\n`), Buffer.from(o), Buffer.from('\nendobj\n')]) })
  const xref = doc.length
  return Buffer.concat([doc, Buffer.from(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`)])
}

function pdfTextual() {
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 5 0 R >> >> /Contents 7 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ...['BT /F1 28 Tf 50 700 Td (BERCO DE MADEIRA) Tj 0 -60 Td (POLTRONA) Tj ET', 'BT /F1 28 Tf 50 700 Td (BERCO BRANCO) Tj ET'].map((s) => `<< /Length ${s.length} >>\nstream\n${s}\nendstream`),
  ]
  return montarPdf(objetos)
}

const server = await createServer({
  configFile: false, root: repo, esbuild: { jsx: 'automatic' },
  resolve: { alias: { '@': `${repo}src` } },
  optimizeDeps: { entries: [], include: ['react', 'react-dom/client', 'lucide-react', 'tesseract.js'], exclude: ['next/navigation', 'next/image'] },
  server: { host: '127.0.0.1', port: 3247, strictPort: true, watch: null },
  plugins: [{ name: 'promocoes-sinteticas', enforce: 'pre',
    resolveId(id) { if (['next/navigation', 'next/image'].includes(id)) return '\0' + id },
    load(id) {
      if (id === '\0next/navigation') return 'export function usePathname(){return location.pathname};export function useRouter(){return {push:()=>{},replace:()=>{}}}'
      if (id === '\0next/image') return 'export default function Image(){return null}'
    },
    configureServer(s) { s.middlewares.use(async (req, res, next) => {
      if (req.url?.startsWith('/promo.pdf')) { res.setHeader('Content-Type', 'application/pdf'); res.end(pdfTextual()); return }
      if (req.url === '/expirado.pdf') { res.statusCode = 403; res.end('URL sintética expirada'); return }
      if (req.url === '/escaneado.pdf') { res.setHeader('Content-Type', 'application/pdf'); res.end(pdfEscaneado); return }
      if (req.url !== '/') return next()
      res.setHeader('Content-Type', 'text/html')
      res.end(await server.transformIndexHtml('/', `<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,"><link rel="stylesheet" href="/src/app/globals.css"></head><body><div id="root"></div><script type="module">
        import React from 'react';import {createRoot} from 'react-dom/client';import {VisualizadorArquivo} from '/src/components/promocoes-mes/VisualizadorArquivo.tsx';
        import View from '/src/app/promocoes-do-mes/view/PageClient.tsx';import {PromocoesMesDialog} from '/src/components/atendimento-presencial/PromocoesMesDialog.tsx';
        const canvas=document.createElement('canvas');canvas.width=1400;canvas.height=800;const c=canvas.getContext('2d');c.fillStyle='white';c.fillRect(0,0,1400,800);c.fillStyle='black';c.font='bold 70px Arial';c.fillText('POLTRONA AMAMENTACAO',70,180);c.fillText('BERCO DE MADEIRA',70,320);c.fillText('POLTRONA CONFORTO',70,460);
        window.jpeg=()=>canvas.toDataURL('image/jpeg');
        const root=createRoot(document.getElementById('root'));window.mostrar=(tipo)=>root.render(tipo==='view'?React.createElement(View):tipo==='prancheta'?React.createElement(PromocoesMesDialog):React.createElement('div',{style:{height:'90dvh'}},React.createElement(VisualizadorArquivo,{url:tipo==='pdf'?'/promo.pdf':tipo==='scan'?'/escaneado.pdf':canvas.toDataURL(),nome:'Anexo sintetico',mimeType:tipo==='imagem'?'image/png':'application/pdf',aoTentarNovamente:()=>{}})));window.mostrar('pdf');
        </script></body></html>`))
    }) },
  }],
})
await server.listen()
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const erros = []
try {
  for (const largura of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width: largura, height: 960 } })
    await page.clock.install()
    page.on('pageerror', (e) => erros.push(e.message))
    page.on('console', (m) => { if (m.type() === 'error') console.error('browser:', m.text().slice(0, 250)) })
    await page.goto('http://127.0.0.1:3247')
    await page.getByRole('img', { name: 'Anexo sintetico, página 2 de 2' }).waitFor()
    await page.locator('[data-pdf-detalhe="1"]').waitFor()
    if (largura === 1440) {
      for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Aumentar zoom' }).click()
      await page.waitForFunction(() => {
        const detalhe = document.querySelector('[data-pdf-detalhe="1"]')
        const scroller = document.querySelector('[data-zoom-scroller]')
        return detalhe && scroller && detalhe.width >= scroller.clientWidth && document.querySelector('[aria-label="Zoom 100%"]')?.textContent === '400%'
      })
      assert.ok(await page.evaluate(() => {
        const canvas = document.querySelector('[data-pdf-detalhe="1"]')
        return canvas.width * canvas.height <= 8_010_000 && canvas.width / parseFloat(canvas.style.width) >= 1
      }), 'Detalhe nítido e memória limitada em 400%')
      await page.evaluate(() => {
        const scroller = document.querySelector('[data-zoom-scroller]')
        scroller.scrollTop = 600
        scroller.scrollLeft = 0
      })
      await page.waitForFunction(() => {
        const canvas = document.querySelector('[data-pdf-detalhe="1"]')
        return canvas && canvas.style.visibility !== 'hidden' && parseFloat(canvas.style.top) <= 600
      })
      await page.screenshot({ path: `${output}/pdf-desktop-400.png` })
      await page.getByRole('button', { name: 'Zoom 100%' }).click()
    }
    await page.getByRole('button', { name: 'Pesquisar no arquivo' }).click()
    const campo = page.getByLabel('Pesquisar texto no arquivo', { exact: true })
    await campo.fill('berço')
    await page.getByRole('status').filter({ hasText: '1 de 2' }).waitFor()
    assert.equal(await page.locator('svg rect').count(), 2)
    await page.getByRole('button', { name: 'Próximo resultado' }).click()
    await page.getByRole('status').filter({ hasText: '2 de 2' }).waitFor()
    await page.getByRole('button', { name: 'Aumentar zoom' }).click()
    await page.screenshot({ path: `${output}/pdf-${largura}.png` })
    await campo.fill('berco de madeira')
    await page.getByRole('status').filter({ hasText: '1 de 1' }).waitFor()
    await campo.fill('inexistente')
    await page.getByText('Nenhum resultado', { exact: true }).waitFor()
    let bloquearModelo = true
    let consultasModelo = 0
    await page.route('**/por.traineddata.gz', (route) => {
      consultasModelo++
      return bloquearModelo ? route.fulfill({ status: 503, body: 'Falha sintética' }) : route.continue()
    })
    await page.evaluate(() => window.mostrar('imagem'))
    assert.equal(consultasModelo, 0, 'OCR só deve começar quando solicitado')
    await page.getByRole('button', { name: 'Pesquisar no arquivo' }).click()
    await campo.fill('poltrona')
    await page.getByText('Não foi possível reconhecer todo o texto.', { exact: false }).waitFor()
    assert.equal(await page.getByRole('img', { name: 'Anexo sintetico', exact: true }).count(), 1, 'Falha da busca preserva a visualização')
    bloquearModelo = false
    await page.getByRole('button', { name: 'Tentar busca novamente' }).click()
    await page.getByRole('status').filter({ hasText: '1 de 2' }).waitFor({ timeout: 120000 })
    assert.equal(await page.locator('svg rect').count(), 2)
    await page.screenshot({ path: `${output}/imagem-${largura}.png` })
    await page.getByRole('button', { name: 'Próximo resultado' }).click()
    await page.getByRole('status').filter({ hasText: '2 de 2' }).waitFor()
    await page.getByRole('button', { name: 'Fechar busca' }).click()
    assert.equal(await page.locator('svg rect').count(), 0)
    const antes = consultasModelo
    await page.getByRole('button', { name: 'Pesquisar no arquivo' }).click()
    await campo.fill('poltrona')
    await page.getByRole('status').filter({ hasText: '1 de 2' }).waitFor()
    assert.equal(consultasModelo, antes, 'Reabrir busca reutiliza o reconhecimento do arquivo')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Sem overflow na página')
    const jpeg = Buffer.from((await page.evaluate(() => window.jpeg())).split(',')[1], 'base64')
    const conteudo = 'q 700 0 0 400 0 0 cm /I1 Do Q'
    pdfEscaneado = montarPdf([
      '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 700 400] /Resources << /XObject << /I1 4 0 R >> >> /Contents 5 0 R >>',
      Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width 1400 /Height 800 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`), jpeg, Buffer.from('\nendstream')]),
      `<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`,
    ])
    await page.evaluate(() => window.mostrar('scan'))
    await page.getByRole('button', { name: 'Pesquisar no arquivo' }).click()
    await campo.fill('poltrona')
    await page.getByRole('status').filter({ hasText: '1 de 2' }).waitFor({ timeout: 120000 })
    await page.screenshot({ path: `${output}/escaneado-${largura}.png` })
    let consultaVigentes = 0
    let urlExpirada = false
    let downloadsPdf = 0
    page.on('request', (req) => { if (new URL(req.url()).pathname === '/promo.pdf') downloadsPdf++ })
    await page.route('**/api/promocoes-mes/vigentes', (route) => route.fulfill({ json: { ok: true, hoje: '2026-12-16', promocoes: [{ id: 'sintetica', titulo: 'Promoção sintética', inicio: '2026-12-01', fim: '2026-12-31', arquivos: [{ id: 'pdf', nome: 'Teste.pdf', mimeType: 'application/pdf', url: urlExpirada ? '/expirado.pdf' : `/promo.pdf?assinatura=${++consultaVigentes}` }] }] } }))
    for (const tela of ['view', 'prancheta']) {
      await page.evaluate((tela) => window.mostrar(tela), tela)
      await page.getByRole('button', { name: tela === 'view' ? 'Ver promoção Promoção sintética' : 'Promoções do Mês', exact: true }).click()
      await page.getByRole('button', { name: 'Pesquisar no arquivo' }).click()
      await campo.fill('berco')
      await page.getByRole('status').filter({ hasText: '1 de 2' }).waitFor()
      await page.getByRole('button', { name: 'Aumentar zoom' }).click()
      await page.evaluate(() => {
        window.canvasAntes = document.querySelector('canvas[role="img"]')
        document.querySelector('[data-zoom-scroller]').scrollTop = 120
      })
      const downloadsAntes = downloadsPdf
      await Promise.all([
        page.waitForResponse('**/api/promocoes-mes/vigentes'),
        page.evaluate(() => window.dispatchEvent(new Event('focus'))),
      ])
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      assert.ok(await page.evaluate(() => window.canvasAntes === document.querySelector('canvas[role="img"]')), 'Consulta em background preserva o canvas')
      assert.equal(downloadsPdf, downloadsAntes, 'Renovar a URL não baixa o PDF aberto novamente')
      assert.equal(await campo.inputValue(), 'berco')
      assert.equal(await page.getByRole('button', { name: 'Zoom 100%' }).textContent(), '150%')
      assert.equal(await page.locator('[data-zoom-scroller]').evaluate((el) => el.scrollTop), 120)
      if (tela === 'view' && largura === 1440) {
        const respostaTimer = page.waitForResponse('**/api/promocoes-mes/vigentes')
        await page.clock.fastForward(61_000)
        await respostaTimer
        assert.equal(downloadsPdf, downloadsAntes, 'Consulta periódica mantém o PDF aberto')
        assert.ok(await page.evaluate(() => window.canvasAntes === document.querySelector('canvas[role="img"]')))
      }
      await page.screenshot({ path: `${output}/${tela}-${largura}.png` })
    }
    await page.evaluate(() => window.mostrar('imagem'))
    urlExpirada = true
    await page.evaluate(() => window.mostrar('view'))
    await page.getByRole('button', { name: 'Ver promoção Promoção sintética', exact: true }).click()
    await page.getByText('Não foi possível carregar este arquivo.', { exact: true }).waitFor()
    urlExpirada = false
    await page.getByRole('button', { name: 'Tentar novamente', exact: true }).click()
    await page.getByRole('img', { name: 'Promoção sintética — Teste.pdf, página 1 de 2' }).waitFor()
    await page.close()
    console.log(`PDF, imagem, PDF escaneado, view e Prancheta aprovados em ${largura}px`)
  }
  assert.deepEqual(erros, [])
} catch (erro) {
  console.error(erro)
  process.exitCode = 1
} finally { await browser.close(); await server.close() }
