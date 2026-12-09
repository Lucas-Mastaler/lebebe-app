import test from 'node:test';
import assert from 'node:assert/strict';
import { DEV_REF, assertDevUrl, assertDevKey, assertDevDatabaseUrl, assertAllowedRequest } from './policy.mjs';

test('only the exact DEV endpoint is accepted', () => {
  assertDevUrl(`https://${DEV_REF}.supabase.co`);
  for (const url of ['https://phsoawbdvhurroryfnok.supabase.co', `http://${DEV_REF}.supabase.co`, `https://${DEV_REF}.supabase.co.attacker.invalid`, `https://user@${DEV_REF}.supabase.co`, `https://${DEV_REF}.supabase.co:444`]) {
    assert.throws(() => assertDevUrl(url));
  }
});
test('database URLs must identify DEV, including pooler username', () => {
  assertDevDatabaseUrl(`postgresql://postgres:fixture@db.${DEV_REF}.supabase.co/postgres`);
  assertDevDatabaseUrl(`postgresql://postgres.${DEV_REF}:fixture@aws-0-us-east-1.pooler.supabase.com/postgres`);
  for (const url of ['postgresql://postgres:fixture@db.phsoawbdvhurroryfnok.supabase.co/postgres', 'postgresql://postgres.phsoawbdvhurroryfnok:fixture@aws-0-us-east-1.pooler.supabase.com/postgres']) {
    assert.throws(() => assertDevDatabaseUrl(url));
  }
});
test('local runtime cannot mutate even DEV or invoke an RPC by POST', () => {
  assertAllowedRequest(`https://${DEV_REF}.supabase.co/rest/v1/fixture`, { method: 'GET' });
  for (const method of ['POST', 'PATCH', 'DELETE', 'PUT']) {
    assert.throws(() => assertAllowedRequest(`https://${DEV_REF}.supabase.co/rest/v1/fixture`, { method }));
  }
});
test('JWT project and key role must match', () => {
  const jwt = (ref, role) => 'eyJ.' + Buffer.from(JSON.stringify({ ref, role })).toString('base64url') + '.fixture';
  assertDevKey(jwt(DEV_REF, 'service_role'), 'service_role');
  assert.throws(() => assertDevKey(jwt('phsoawbdvhurroryfnok', 'service_role'), 'service_role'));
  assert.throws(() => assertDevKey(jwt(DEV_REF, 'service_role'), 'anon'));
  assert.throws(() => assertDevKey('sb_secret_fixture', 'anon'));
});
test('external effects are rejected before making any request', () => {
  for (const host of ['phsoawbdvhurroryfnok.supabase.co', 'www.googleapis.com', 'sheets.googleapis.com', 'script.google.com', 'api.resend.com', 'api.openai.com', 'api.deepseek.com', 'lebebe.digisac.me', 'example.upstash.io', 'sgi.invalid', 'vps.invalid']) {
    assert.throws(() => assertAllowedRequest(`https://${host}/`, { method: 'POST' }));
  }
  assertAllowedRequest('http://127.0.0.1:3104/');
});
test('font exception accepts only approved read-only assets and no credentials', () => {
  const url = 'https://fonts.googleapis.com/css2?family=Geist:wght@100..900&display=swap';
  assertAllowedRequest(url, { allowFontAssets: true });
  assert.throws(() => assertAllowedRequest(url, { allowFontAssets: true, method: 'POST' }));
  assert.throws(() => assertAllowedRequest(url, { allowFontAssets: true, headers: { Authorization: 'fixture' } }));
});
