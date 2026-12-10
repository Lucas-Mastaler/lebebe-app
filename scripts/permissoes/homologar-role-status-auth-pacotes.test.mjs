import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validarConteudoPacotes } from './homologar-role-status-auth.mjs';
import { A7_COMMIT } from '../dev-safety/role-status-auth-policy.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const blob = name => execFileSync('git', ['show', `${A7_COMMIT}:${name}`], { cwd: root, windowsHide: true });
function arquivos() {
  return {
    pacoteCandidato: blob('package.json'), lockCandidato: blob('package-lock.json'),
    pacoteFonte: fs.readFileSync(new URL('../../package.json', import.meta.url)),
    lockFonte: fs.readFileSync(new URL('../../package-lock.json', import.meta.url)),
    pacoteGit: blob('package.json'), lockGit: blob('package-lock.json'),
  };
}
function alterarFonte(mutacao) {
  const entrada = arquivos(), fonte = JSON.parse(entrada.pacoteFonte);
  mutacao(fonte);
  entrada.pacoteFonte = JSON.stringify(fonte);
  return entrada;
}
const rejeita = entrada => assert.throws(() => validarConteudoPacotes(entrada), /runtime_pacotes_divergente/);

test('aceita blobs A7 reais e somente seis scripts locais conhecidos do Harness', () => {
  const entrada = arquivos();
  const candidato = JSON.parse(entrada.pacoteCandidato), fonte = JSON.parse(entrada.pacoteFonte);
  assert.deepEqual(Object.keys(fonte.scripts).filter(name => !Object.hasOwn(candidato.scripts, name)).sort(),
    ['build:safe', 'dev:perfis:safe', 'dev:safe', 'lint:safe', 'test:safe', 'typecheck:safe']);
  validarConteudoPacotes(entrada);
});

test('aceita LF/CRLF sem remover outras diferenças dos blobs Git', () => {
  const entrada = arquivos();
  for (const name of Object.keys(entrada)) entrada[name] = entrada[name].toString('utf8').replaceAll('\r\n', '\n');
  entrada.pacoteCandidato = entrada.pacoteCandidato.replaceAll('\n', '\r\n');
  entrada.lockCandidato = entrada.lockCandidato.replaceAll('\n', '\r\n');
  validarConteudoPacotes(entrada);
});

test('aceita fonte sem scripts extras e JSON semanticamente igual', () => {
  const entrada = arquivos();
  entrada.pacoteFonte = JSON.stringify(JSON.parse(entrada.pacoteCandidato));
  validarConteudoPacotes(entrada);
});

for (const name of ['dev:perfis:safe', 'dev:safe', 'build:safe', 'test:safe', 'typecheck:safe', 'lint:safe']) {
  test(`rejeita comando diferente no script permitido ${name}`, () => {
    rejeita(alterarFonte(fonte => { fonte.scripts[name] += ' --outro'; }));
  });
}

test('rejeita script extra não declarado', () => {
  rejeita(alterarFonte(fonte => { fonte.scripts['outro:safe'] = 'node scripts/dev-safety/run.mjs test'; }));
});

for (const [name, mutacao] of [
  ['dependencies', fonte => { fonte.dependencies.next = '0.0.0'; }],
  ['devDependencies', fonte => { fonte.devDependencies.typescript = '0.0.0'; }],
  ['overrides', fonte => { fonte.overrides = { next: '0.0.0' }; }],
  ['engines', fonte => { fonte.engines = { node: '999' }; }],
  ['packageManager', fonte => { fonte.packageManager = 'npm@999'; }],
  ['metadata', fonte => { fonte.version = '999.0.0'; }],
  ['script operacional', fonte => { fonte.scripts.build += ' --outro'; }],
]) {
  test(`rejeita diferença real da fonte em ${name}`, () => rejeita(alterarFonte(mutacao)));
}

test('rejeita lock fonte divergente, mesmo se só whitespace além de CRLF', () => {
  const entrada = arquivos(); entrada.lockFonte = entrada.lockFonte.toString('utf8') + ' ';
  rejeita(entrada);
});

test('rejeita pacote candidato alterado mesmo com fonte igualmente alterada', () => {
  const entrada = arquivos(), pacote = JSON.parse(entrada.pacoteCandidato);
  pacote.dependencies.next = '0.0.0';
  entrada.pacoteCandidato = entrada.pacoteFonte = JSON.stringify(pacote);
  rejeita(entrada);
});

test('rejeita lock candidato e fonte alterados contra blob fixado', () => {
  const entrada = arquivos(); entrada.lockCandidato = entrada.lockFonte = entrada.lockCandidato.toString('utf8') + ' ';
  rejeita(entrada);
});

test('rejeita reformatar package candidato: o blob Git é o contrato', () => {
  const entrada = arquivos(); entrada.pacoteCandidato = JSON.stringify(JSON.parse(entrada.pacoteCandidato));
  rejeita(entrada);
});
