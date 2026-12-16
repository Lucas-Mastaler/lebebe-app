// Reproduz a matriz revisada, sem rede, banco ou inferência de concessões.
// Decisões humanas/capturas históricas são a entrada canônica. Atualizar fontes,
// hashes, perfis ou células exige revisão própria; este renderer não os recalcula.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pasta = 'docs/projetos/auditoria-geral-permissoes/';
const estados = ['C', 'B', 'R', 'P'];
const escapar = valor => valor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function gerarMatrizOperacional(matriz, markdown) {
  if (matriz?.somenteRevisao !== true || matriz?.naoAplicarAoBanco !== true
    || !Array.isArray(matriz.perfis) || !matriz.perfis.length || !Array.isArray(matriz.linhas) || !matriz.linhas.length
    || typeof markdown !== 'string') throw Error('matriz_revisada_invalida');
  const perfis = matriz.perfis.map(p => {
    if (!p || typeof p.perfil !== 'string' || !p.perfil || typeof p.ativo !== 'boolean') throw Error('perfil_invalido');
    return p.perfil;
  });
  if (new Set(perfis).size !== perfis.length) throw Error('perfil_duplicado');
  const porChave = new Map();
  for (const linha of matriz.linhas) {
    if (!linha || typeof linha.chave !== 'string' || !linha.chave || porChave.has(linha.chave)
      || !linha.perfis || Object.keys(linha.perfis).length !== perfis.length) throw Error('linha_invalida');
    for (const perfil of perfis) {
      const celula = linha.perfis[perfil];
      if (!celula || !estados.includes(celula.estado) || typeof celula.motivo !== 'string'
        || !Array.isArray(celula.fontes) || !celula.fontes.every(f => typeof f === 'string')
        || !Array.isArray(celula.restricoes) || !celula.restricoes.every(r => typeof r === 'string')) throw Error('celula_invalida');
    }
    porChave.set(linha.chave, linha);
  }
  const resumo = Object.fromEntries(perfis.map(perfil => [perfil, Object.fromEntries(estados.map(estado =>
    [estado, matriz.linhas.filter(l => l.perfis[perfil].estado === estado).length]))]));
  // Somente valores das tabelas são derivados. Preservar títulos, rótulos,
  // decisões, critérios de aceite e limites já revisados no Markdown.
  const eol = markdown.includes('\r\n') ? '\r\n' : '\n';
  const linhas = markdown.replaceAll('\r\n', '\n').split('\n');
  const cabecalhos = linhas.filter(linha => linha.startsWith('| Chave / funcionalidade |'));
  if (cabecalhos.length !== 1 || JSON.stringify(cabecalhos[0].split('|').slice(2, -1).map(p => p.trim())) !== JSON.stringify(perfis)) {
    throw Error('perfis_markdown_incompativeis');
  }
  for (const perfil of matriz.perfis) {
    const re = new RegExp('^\\| ' + escapar(perfil.perfil) + ' \\|');
    const indices = linhas.flatMap((linha, indice) => re.test(linha) ? [indice] : []);
    if (indices.length !== 1) throw Error('resumo_markdown_incompativel');
    linhas[indices[0]] = `| ${perfil.perfil} | ${perfil.ativo ? 'Sim' : 'Não'} | ${estados.map(e => resumo[perfil.perfil][e]).join(' | ')} |`;
  }
  const vistas = new Set();
  for (let i = 0; i < linhas.length; i++) {
    const match = /^\| `([^`]+)`/.exec(linhas[i]);
    if (!match) continue;
    const chave = match[1], linha = porChave.get(chave);
    if (!linha || vistas.has(chave)) throw Error('tabela_markdown_incompativel');
    vistas.add(chave);
    const rotulo = linhas[i].split('|')[1];
    linhas[i] = `|${rotulo}| ${perfis.map(p => linha.perfis[p].estado).join(' | ')} |`;
  }
  if (vistas.size !== porChave.size) throw Error('tabela_markdown_incompleta');
  return { matriz, markdown: linhas.join(eol), resumo };
}

export function executarGeracao({ raiz = process.cwd(), conferir = false } = {}) {
  const arquivoJson = path.resolve(raiz, pasta, 'compatibilidade-operacional-revisada.json');
  const arquivoMd = path.resolve(raiz, pasta, 'MATRIZ-COMPATIBILIDADE.md');
  const jsonAnterior = fs.readFileSync(arquivoJson, 'utf8');
  const mdAnterior = fs.readFileSync(arquivoMd, 'utf8');
  const resultado = gerarMatrizOperacional(JSON.parse(jsonAnterior), mdAnterior);
  const json = JSON.stringify(resultado.matriz, null, 2) + '\n';
  const semDrift = json.replaceAll('\r\n', '\n') === jsonAnterior.replaceAll('\r\n', '\n')
    && resultado.markdown === mdAnterior;
  if (!conferir) {
    fs.writeFileSync(arquivoJson, json);
    fs.writeFileSync(arquivoMd, resultado.markdown);
  }
  return { chaves: resultado.matriz.linhas.length, perfis: resultado.matriz.perfis.length, resumo: resultado.resumo,
    somenteRevisao: true, naoAplicarAoBanco: true, semDrift };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.slice(2).some(arg => arg !== '--check')) throw Error('argumento_invalido');
  const conferir = process.argv.includes('--check');
  const resultado = executarGeracao({ conferir });
  console.log(JSON.stringify(resultado));
  if (conferir && !resultado.semDrift) process.exitCode = 1;
}
