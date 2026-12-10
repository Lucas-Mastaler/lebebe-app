import test from 'node:test';
import assert from 'node:assert/strict';
import { diagnosticoFalhaControlado } from './homologar-role-status-auth.mjs';

test('distingue recusa explícita do guard antes do transporte', () => {
  assert.deepEqual(diagnosticoFalhaControlado(new Error('DEV: requisicao fora do escopo A7 Auth HTTP'), 'http_fetch'),
    { fase: 'http_fetch', nome: 'Error', codigo: 'A7_GUARD_DENIED' });
});

test('classifica código conhecido de cause sem expor URL/endereço/stack', () => {
  const error = new TypeError('fetch failed: dado confidencial', { cause: { code: 'ECONNREFUSED', address: 'confidencial', message: 'token confidencial' } });
  assert.deepEqual(diagnosticoFalhaControlado(error, 'http_fetch'), { fase: 'http_fetch', nome: 'TypeError', codigo: 'ECONNREFUSED' });
});

test('distingue JSON de resposta inválido de falha de fetch', () => {
  assert.deepEqual(diagnosticoFalhaControlado(new SyntaxError('conteúdo da resposta confidencial'), 'http_json'),
    { fase: 'http_json', nome: 'SyntaxError', codigo: 'UNKNOWN' });
});

for (const nome of ['TimeoutError', 'AbortError']) test(`classifica ${nome} sem persistir mensagem`, () => {
  assert.deepEqual(diagnosticoFalhaControlado(new DOMException('confidencial', nome), 'http_fetch'),
    { fase: 'http_fetch', nome, codigo: 'UNKNOWN' });
});

test('recusa nomes/códigos/fase arbitrários e não serializa propriedades sensíveis', () => {
  const secret = 'SECRET_FIXTURE_NAO_PERSISTIR';
  const output = diagnosticoFalhaControlado({ name: secret, code: secret, message: secret,
    stack: secret, headers: { cookie: secret }, token: secret, body: secret, cause: { code: secret, message: secret } }, secret);
  assert.deepEqual(output, { fase: 'unknown', nome: 'OtherError', codigo: 'UNKNOWN' });
  assert.equal(JSON.stringify(output).includes(secret), false);
});

test('não aceita prefixo de mensagem guard seguido de dado privado', () => {
  assert.equal(diagnosticoFalhaControlado(new Error('DEV: requisicao fora do escopo A7 Auth HTTP TOKEN'), 'http_fetch').codigo, 'UNKNOWN');
});

test('entrada ausente continua com DTO fechado', () => {
  assert.deepEqual(diagnosticoFalhaControlado(null, null), { fase: 'unknown', nome: 'OtherError', codigo: 'UNKNOWN' });
});

for (const message of ['constructor', 'toString', '__proto__']) test(`não herda propriedades do mapa de códigos: ${message}`, () => {
  assert.deepEqual(diagnosticoFalhaControlado({ message }, 'http_fetch'), { fase: 'http_fetch', nome: 'OtherError', codigo: 'UNKNOWN' });
});
