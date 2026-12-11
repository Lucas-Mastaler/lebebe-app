import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEV_REF, assertAllowedRequest } from '../dev-safety/policy.mjs';
import { CON001_FIXTURE } from '../dev-safety/con001-concorrencia-policy.mjs';
import { lerComando, executarWriterB, executarEscopoLocal } from './con001-concorrencia-http.mjs';
const scope = () => ({ version: 1, purpose: 'con001-lock-http-b', project: DEV_REF, ...CON001_FIXTURE,
  module: '00000000-0000-4000-8000-000000000099', revision: 'a'.repeat(64), precheckedAt: Date.now() - 1000, expires: Date.now() + 60_000 });
const env = () => ({ NODE_ENV: 'development', LEBEBE_EXPECTED_SUPABASE_REF: DEV_REF, LEBEBE_ENV: 'development', LEBEBE_EXTERNAL_MODE: 'blocked',
  NEXT_PUBLIC_SUPABASE_URL: `https://${DEV_REF}.supabase.co`, SUPABASE_SERVICE_ROLE_KEY: 'eyJ.' + Buffer.from(JSON.stringify({ ref: DEV_REF, role: 'service_role' })).toString('base64url') + '.fixture' });

test('CLI só aceita writer-b e um basename de escopo ignorado reservado', () => {
  assert.equal(lerComando(['writer-b', '.env.con001-http-ensaio1.json']), '.env.con001-http-ensaio1.json');
  for (const args of [[], ['cleanup', '.env.con001-http-x.json'], ['writer-a', '.env.con001-http-x.json'],
    ['writer-b', '../.env.con001-http-x.json'], ['writer-b', '.env.local'], ['writer-b', '.env.con001-http-x.json', '--retry']]) assert.throws(() => lerComando(args));
});
test('writer faz exatamente um POST validado e só relata HTTP/código CAS/tempos', async () => {
  let calls = 0;
  const s = scope(), e = env();
  const report = await executarWriterB(s, e, async (url, options) => {
    calls++; assertAllowedRequest(url, { ...options, con001Scope: s }); // segunda passagem do interceptador, sem consumo
    assert.equal(options.redirect, 'error'); assert.equal(options.headers.apikey, e.SUPABASE_SERVICE_ROLE_KEY);
    return { status: 409, ok: false, json: async () => ({ code: '40001', message: 'PRIVATE_RESPONSE_FIXTURE', details: 'cookie secret' }) };
  });
  assert.equal(calls, 1);
  assert.deepEqual(Object.keys(report).sort(), ['code', 'durationMs', 'finishedAt', 'httpStatus', 'startedAt']);
  assert.equal(report.httpStatus, 409); assert.equal(report.code, '40001'); assert.ok(report.durationMs >= 0);
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE|secret|cookie|eyJ|p_ator|revision/);
});
test('sucesso, erro privado e falha de transporte não geram retry ou vazamento', async () => {
  for (const mode of ['ok', 'private-error', 'transport']) {
    let calls = 0;
    const report = await executarWriterB(scope(), env(), async () => {
      calls++;
      if (mode === 'transport') throw Error('private-token');
      return { status: mode === 'ok' ? 200 : 500, ok: mode === 'ok', body: { cancel: async () => {} }, json: async () => ({ code: 'PRIVATE', message: 'private-token' }) };
    });
    assert.equal(calls, 1); assert.equal(report.code, null);
    assert.equal(report.httpStatus, mode === 'transport' ? null : mode === 'ok' ? 200 : 500);
    assert.doesNotMatch(JSON.stringify(report), /PRIVATE|private-token/);
  }
});
test('ambiente inválido, PROD, base com query, escopo expirado ou chave errada não chegam ao transporte', async () => {
  let calls = 0; const fetchFn = async () => { calls++; throw Error('não deveria chamar'); };
  for (const change of [{ NODE_ENV: 'production' }, { VERCEL: '1' }, { LEBEBE_OFFLINE_TEST: '1' }, { LEBEBE_ENV: 'production' },
    { NEXT_PUBLIC_SUPABASE_URL: 'https://phsoawbdvhurroryfnok.supabase.co' }, { NEXT_PUBLIC_SUPABASE_URL: `https://${DEV_REF}.supabase.co?extra=1` },
    { SUPABASE_SERVICE_ROLE_KEY: 'not-a-service-key' }]) await assert.rejects(executarWriterB(scope(), { ...env(), ...change }, fetchFn));
  await assert.rejects(executarWriterB({ ...scope(), expires: 0 }, env(), fetchFn)); assert.equal(calls, 0);
});
test('escopo local é consumido uma vez e expirado no finally após transporte, inclusive quando ele falha', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'con001-http-local-'));
  const file = '.env.con001-http-unit.json', absolute = path.join(root, file), s = scope();
  try {
    fs.writeFileSync(absolute, JSON.stringify(s));
    await executarEscopoLocal(file, env(), async () => {
      assert.equal(JSON.parse(fs.readFileSync(absolute)).expires, s.expires);
      throw Error('private');
    }, root);
    assert.equal(JSON.parse(fs.readFileSync(absolute)).expires, 0);
    fs.writeFileSync(absolute, JSON.stringify(scope()));
    await assert.rejects(executarEscopoLocal(file, env(), async () => { throw Error('não deveria chamar'); }, root));
    await assert.rejects(executarEscopoLocal('../outro.json', env(), async () => {}, root));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
