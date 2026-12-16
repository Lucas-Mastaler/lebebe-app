import test from 'node:test';
import assert from 'node:assert/strict';
import { assertAllowedRequest, DEV_REF } from './policy.mjs';
import { CON001_FIXTURE, con001ScopeValid, con001RequestAllowed } from './con001-concorrencia-policy.mjs';
const url = new URL(`https://${DEV_REF}.supabase.co/rest/v1/rpc/operar_perfil_legado`);
const id = '00000000-0000-4000-8000-000000000099';
const key = (ref = DEV_REF, role = 'service_role') => 'eyJ.' + Buffer.from(JSON.stringify({ ref, role })).toString('base64url') + '.fixture';
const scope = () => ({ version: 1, purpose: 'con001-lock-http-b', project: DEV_REF, ...CON001_FIXTURE,
  module: id, revision: 'a'.repeat(64), precheckedAt: Date.now() - 1000, expires: Date.now() + 60_000 });
const body = s => ({ p_ator: s.actor, p_perfil: s.profile, p_recurso: 'permissoes', p_itens: [{ moduloId: s.module, permitido: false }], p_revisao_esperada: s.revision });
const request = (s = scope()) => ({ method: 'POST', con001Scope: s, headers: {
  apikey: key(), authorization: 'Bearer ' + key(), accept: 'application/json', 'content-type': 'application/json',
}, body: JSON.stringify(body(s)) });

test('somente writer B reservado; duas validações não consomem o escopo', () => {
  const r = request();
  assert.equal(con001ScopeValid(r.con001Scope), true);
  for (let i = 0; i < 2; i++) { assert.equal(con001RequestAllowed(url, r), true); assert.doesNotThrow(() => assertAllowedRequest(url, r)); }
  assert.throws(() => assertAllowedRequest(url, { ...r, con001Scope: undefined }));
});
test('escopo fechado: projeto, finalidade, TTL, IDs e revisão precisam coincidir', () => {
  const now = Date.now();
  for (const change of [{ project: 'phsoawbdvhurroryfnok' }, { version: 2 }, { purpose: 'outro' },
    { expires: now - 1 }, { expires: now + 200_000 }, { precheckedAt: now + 1000 }, { precheckedAt: 0 },
    { actor: id }, { profile: id }, { module: 'invalido' }, { module: null }, { revision: 'a'.repeat(63) }, { extra: true }]) {
    const s = { ...scope(), ...change };
    assert.equal(con001ScopeValid(s), false);
    assert.throws(() => assertAllowedRequest(url, request(s)));
  }
});
test('escopo CON001 bloqueia PROD, demais endpoints/RPCs e qualquer comando HTTP diferente', () => {
  for (const value of [`https://phsoawbdvhurroryfnok.supabase.co${url.pathname}`, `http://${DEV_REF}.supabase.co${url.pathname}`,
    `https://${DEV_REF}.supabase.co:444${url.pathname}`, `https://user@${DEV_REF}.supabase.co${url.pathname}`,
    url + '?x=1', url + '#x', `https://${DEV_REF}.supabase.co/rest/v1/rpc/alterar_permissoes_funcionais`,
    `https://${DEV_REF}.supabase.co/rest/v1/usuarios_permitidos`, `https://${DEV_REF}.supabase.co/auth/v1/admin/users`,
    'http://127.0.0.1:3104/', 'https://api.resend.com/']) assert.throws(() => assertAllowedRequest(value, request()));
  for (const method of ['GET', 'HEAD', 'PUT', 'DELETE', 'PATCH', 'post']) assert.throws(() => assertAllowedRequest(url, { ...request(), method }));
});
test('payload RPC não aceita extras, recurso diferente, null, grants extras/true, UUID/revisão alheios', () => {
  const s = scope(), b = body(s);
  for (const change of [{ extra: true }, { p_ator: id }, { p_perfil: id }, { p_recurso: 'janelas' }, { p_itens: null },
    { p_itens: [] }, { p_itens: [{ moduloId: id, permitido: true }] }, { p_itens: [b.p_itens[0], b.p_itens[0]] },
    { p_itens: [{ ...b.p_itens[0], extra: true }] }, { p_itens: [{ moduloId: CON001_FIXTURE.actor, permitido: false }] },
    { p_revisao_esperada: null }, { p_revisao_esperada: 'b'.repeat(64) }, { p_valores: [] }, { p_revisao: s.revision }]) {
    assert.throws(() => assertAllowedRequest(url, { ...request(s), body: JSON.stringify({ ...b, ...change }) }));
  }
  for (const value of ['not-json', 'null', '[]', JSON.stringify(b.p_itens), b, new Uint8Array()]) assert.throws(() => assertAllowedRequest(url, { ...request(s), body: value }));
});
test('headers exatos recusam cookies, preferência, Auth/anon/PROD e divergência de chaves', () => {
  const r = request();
  for (const change of [{ cookie: 'fixture-private' }, { prefer: 'tx=commit' }, { authorization: 'Bearer different' },
    { apikey: key(DEV_REF, 'anon'), authorization: 'Bearer ' + key(DEV_REF, 'anon') },
    { apikey: key('phsoawbdvhurroryfnok'), authorization: 'Bearer ' + key('phsoawbdvhurroryfnok') },
    { apikey: 'sb_secret_fixture', authorization: 'Bearer sb_secret_fixture' }, { accept: '*/*' }, { 'content-type': 'text/plain' }]) {
    assert.throws(() => assertAllowedRequest(url, { ...r, headers: { ...r.headers, ...change } }));
  }
  assert.throws(() => assertAllowedRequest(url, { ...r, headers: undefined }));
});
