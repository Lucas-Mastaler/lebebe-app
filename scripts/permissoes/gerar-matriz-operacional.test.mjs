import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { gerarMatrizOperacional, executarGeracao } from './gerar-matriz-operacional.mjs';

function fixture() {
  const celula = estado => ({ estado, motivo: 'Revisado', fontes: ['DECISOES.md#d-026'], restricoes: ['Escopo e validações preservados.'] });
  const matriz = { data: '2026-12-09', somenteRevisao: true, naoAplicarAoBanco: true,
    fontesConferidas: [{ arquivo: 'fonte-historica.ts', sha256: 'captura-preservada' }],
    legenda: { P: 'Texto histórico preservado' }, limites: ['Sem ativação'],
    perfis: [{ perfil: 'perfil_editavel', ativo: true }, { perfil: 'inativo', ativo: false }],
    linhas: [{ chave: 'acao.uma', nome: 'Uma', entradas: [{ id: 'captura' }], perfis: { perfil_editavel: celula('R'), inativo: celula('B') } },
      { chave: 'acao.tecnica', nome: 'Técnica', perfis: { perfil_editavel: celula('P'), inativo: celula('B') } }] };
  const markdown = ['# Matriz revisada D-026', '', 'Página aberta não é início; concessões editáveis, sem ativação.', '',
    '| Perfil | Ativo | C | B | R | P |', '|---|---|---:|---:|---:|---:|',
    '| perfil_editavel | Sim | 0 | 0 | 1 | 1 |', '| inativo | Não | 0 | 2 | 0 | 0 |', '',
    '| Chave / funcionalidade | perfil_editavel | inativo |', '|---|:---:|:---:|',
    '| `acao.uma` — Rótulo humano | R | B |', '| `acao.tecnica` — Homologação técnica | P | B |', '',
    'Whitelist, sigilo e demais restrições preservados.', ''].join('\n');
  return { matriz, markdown };
}

test('renderer não infere direitos nem recalcula metadata/hash/células aprovadas', () => {
  const f = fixture(), antes = structuredClone(f.matriz);
  const r = gerarMatrizOperacional(f.matriz, f.markdown);
  assert.deepEqual(r.matriz, antes);
  assert.deepEqual(f.matriz, antes);
  assert.equal(r.markdown, f.markdown);
  assert.equal(r.resumo.perfil_editavel.P, 1);
  assert.equal(r.resumo.perfil_editavel.R, 1);
});
test('alteração aprovada de célula é respeitada, sem lista fixa de perfis/concessões', () => {
  const f = fixture(); f.matriz.linhas[0].perfis.perfil_editavel.estado = 'B';
  const r = gerarMatrizOperacional(f.matriz, f.markdown);
  assert.equal(r.matriz.linhas[0].perfis.perfil_editavel.estado, 'B');
  assert.ok(r.markdown.includes('| `acao.uma` — Rótulo humano | B | B |'));
  assert.ok(r.markdown.includes('| perfil_editavel | Sim | 0 | 1 | 0 | 1 |'));
  assert.ok(r.markdown.includes('Página aberta não é início'));
  assert.ok(r.markdown.includes('| `acao.tecnica` — Homologação técnica | P | B |'));
});
test('segunda renderização é idempotente inclusive em CRLF', () => {
  const f = fixture(); const primeira = gerarMatrizOperacional(f.matriz, f.markdown.replaceAll('\n', '\r\n'));
  assert.deepEqual(gerarMatrizOperacional(primeira.matriz, primeira.markdown), primeira);
});
for (const [nome, alterar] of [
  ['flags operacionais', f => { f.matriz.naoAplicarAoBanco = false; }],
  ['perfil duplicado', f => { f.matriz.perfis.push(f.matriz.perfis[0]); }],
  ['chave duplicada', f => { f.matriz.linhas.push(f.matriz.linhas[0]); }],
  ['célula ausente', f => { delete f.matriz.linhas[0].perfis.inativo; }],
  ['estado desconhecido', f => { f.matriz.linhas[0].perfis.inativo.estado = '?'; }],
  ['célula sem fontes', f => { delete f.matriz.linhas[0].perfis.inativo.fontes; }],
  ['linha Markdown ausente', f => { f.markdown = f.markdown.replace('| `acao.uma` — Rótulo humano | R | B |\n', ''); }],
  ['linha Markdown duplicada', f => { f.markdown += '| `acao.uma` — Outra | R | B |\n'; }],
  ['resumo incompatível', f => { f.markdown = f.markdown.replace('| inativo | Não | 0 | 2 | 0 | 0 |', ''); }],
  ['ordem de perfis incompatível', f => { f.markdown = f.markdown.replace('| Chave / funcionalidade | perfil_editavel | inativo |', '| Chave / funcionalidade | inativo | perfil_editavel |'); }],
]) test(`entrada inválida falha antes de escrever: ${nome}`, () => {
  const f = fixture(); alterar(f);
  assert.throws(() => gerarMatrizOperacional(f.matriz, f.markdown));
});

test('execução isolada escreve somente JSON/MD e não regrava a prévia histórica; --check é leitura', () => {
  const cache = path.resolve('node_modules/.cache/d026-gerador-tests');
  fs.mkdirSync(cache, { recursive: true });
  const raiz = fs.mkdtempSync(path.join(cache, 'fixture-'));
  try {
    const pasta = path.join(raiz, 'docs/projetos/auditoria-geral-permissoes'); fs.mkdirSync(pasta, { recursive: true });
    const f = fixture(), json = path.join(pasta, 'compatibilidade-operacional-revisada.json'), md = path.join(pasta, 'MATRIZ-COMPATIBILIDADE.md');
    fs.writeFileSync(json, JSON.stringify(f.matriz, null, 2) + '\n'); fs.writeFileSync(md, f.markdown);
    const previa = path.join(pasta, 'compatibilidade-perfis-preliminar.json'); fs.writeFileSync(previa, '{"historico":true}\n');
    assert.equal(executarGeracao({ raiz, conferir: true }).semDrift, true);
    assert.equal(fs.readFileSync(md, 'utf8'), f.markdown);
    executarGeracao({ raiz });
    assert.deepEqual(JSON.parse(fs.readFileSync(json, 'utf8')), f.matriz);
    assert.equal(fs.readFileSync(previa, 'utf8'), '{"historico":true}\n');
    assert.equal(executarGeracao({ raiz, conferir: true }).semDrift, true);
    assert.equal(fs.readdirSync(pasta).length, 3);
  } finally {
    assert.ok(path.resolve(raiz).startsWith(cache + path.sep));
    fs.rmSync(raiz, { recursive: true });
  }
});
