// 1. Execução local de helpers puros com o TypeScript já instalado no projeto.
// Escopo fechado: sem servidor, Auth, env ou import arbitrário da entrada.
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
export function carregarModuloPuro(arquivo) {
  const cache = new Map();
  const raiz = path.resolve('src/lib/auth');
  function carregar(origem) {
    const alvo = path.resolve(origem);
    if (!alvo.startsWith(raiz + path.sep) || alvo.endsWith('servidor.ts')) throw Error('Módulo fora do escopo puro');
    if (cache.has(alvo)) return cache.get(alvo).exports;
    const modulo = { exports: {} }; cache.set(alvo, modulo);
    const codigo = ts.transpileModule(fs.readFileSync(alvo,'utf8'), { compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022} }).outputText;
    function importar(nome) {
      if (!nome.startsWith('.')) throw Error('Import externo fora do escopo');
      return carregar(path.resolve(path.dirname(alvo),nome+'.ts'));
    }
    new Function('require','module','exports',codigo)(importar,modulo,modulo.exports);
    return modulo.exports;
  }
  return carregar(arquivo);
}
