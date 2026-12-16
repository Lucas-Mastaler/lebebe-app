// Proposed contract only; never imported by production authorization.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const catalog = JSON.parse(readFileSync(new URL('../../docs/projetos/auditoria-geral-permissoes/catalogo-proposto-v2.json', import.meta.url), 'utf8'));
const keys = new Set(catalog.permissions.map(p => p.key));
test('catalog has unique stable identifiers and complete dependency targets', () => {
  assert.equal(keys.size, catalog.permissions.length);
  assert.equal(catalog.keys, keys.size);
  for (const p of catalog.permissions) {
    assert.match(p.key, /^[a-z_]+\.[a-z_]+$/);
    for (const entry of p.entries) {
      assert.ok(entry.sources.length > 0);
      for (const dependency of entry.requires) {
        assert.ok(keys.has(dependency), dependency);
        assert.notEqual(dependency, p.key);
      }
    }
  }
});
test('dependency graph has no cycles and keeps alternatives per entry', () => {
  const visited = new Set(), active = new Set();
  function visit(key) {
    assert.ok(!active.has(key), `cycle at ${key}`);
    if (visited.has(key)) return;
    active.add(key);
    for (const entry of catalog.permissions.find(p => p.key === key).entries) {
      for (const dependency of entry.requires) visit(dependency);
    }
    active.delete(key); visited.add(key);
  }
  for (const key of keys) visit(key);
  assert.equal(catalog.permissions.find(p => p.key === 'atendimento_presencial.clientes_visualizar').entries.find(e => e.id === 'CAP-109').requires.length, 0);
});
test('Clients uses one canonical view permission; sensitive capabilities remain separate', () => {
  assert.equal(catalog.aliases['atendimento_presencial_clientes.visualizar'], 'atendimento_presencial.clientes_visualizar');
  assert.ok(!keys.has('atendimento_presencial_clientes.visualizar'));
  assert.ok(keys.has('financeiro.custos_visualizar'));
  assert.ok(keys.has('inteligencia_comercial.ia_visualizar'));
  assert.ok(keys.has('inteligencia_comercial.ia_executar'));
  assert.ok(keys.has('promocoes_mes.vigentes_visualizar'));
});
