import test from 'node:test';
import assert from 'node:assert/strict';
import { prepararManifesto, diagnosticarAnonimo } from './homologar-role-status-auth.mjs';
import { A7_ORIGIN, A7_IP, A7_UA, A7_PROJECT, ROLE_STATUS_AUTH_FLAG,
  roleStatusScopeHash, roleStatusAuthScopeValid, roleStatusAuthRequestAllowed } from '../dev-safety/role-status-auth-policy.mjs';

// Receipts are synthetic LOCAL fixtures. Production code reads the Root's MCP RO receipt, never makes one.
const env = { NODE_ENV: 'development', LEBEBE_ENV: 'development', LEBEBE_EXTERNAL_MODE: 'blocked',
  LEBEBE_EXPECTED_SUPABASE_REF: A7_PROJECT, NEXT_PUBLIC_SUPABASE_URL: `https://${A7_PROJECT}.supabase.co`,
  [ROLE_STATUS_AUTH_FLAG]: '.env.role-status-auth.json' }; // no Auth keys at all
function preparado() {
  const now = Date.now(); let n = 1;
  const s = prepararManifesto(now - 1000, () => `00000000-0000-4000-8000-${String(n++).padStart(12, '0')}`);
  s.preflight = { scopeHash: roleStatusScopeHash(s), checkedAt: now - 100, schemaHash: 'a'.repeat(32), baselineUsersHash: 'b'.repeat(32),
    otherActiveSuperadmins: 1, moduleId: s.moduleId, publicCollisions: 0, authCollisions: 0, auditCollisions: 0 };
  return s;
}
function ativo() {
  const s = preparado(); s.stage = 'ANON_DIAGNOSTICO';
  s.anonDiagnostic = { startedAt: Date.now(), completed: false, pendingStep: 'anon_role', results: [] };
  return s;
}
function request(s, kind = 'role') {
  return { url: new URL(`${A7_ORIGIN}/api/superadmin/usuarios/${s.actors[2].operationalId}/${kind}`),
    options: { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'user-agent': A7_UA, 'x-forwarded-for': A7_IP },
      body: JSON.stringify(kind === 'role' ? { role: 'superadmin' } : { ativo: false }), roleStatusAuthScope: s } };
}
const allowed = (s, r = request(s), environment = env) => roleStatusAuthRequestAllowed(r.url, r.options, environment);

test('branch sem chaves permite só role e depois status com payloads fixos', () => {
  const s = ativo(); assert.equal(allowed(s), true);
  assert.equal(allowed(s, request(s, 'status')), false);
  s.anonDiagnostic.results.push({ step: 'anon_role', status: 401, expected: 401, accepted: true });
  s.anonDiagnostic.pendingStep = 'anon_status';
  assert.equal(allowed(s, request(s, 'status')), true); assert.equal(allowed(s), false);
  for (const body of ['{"ativo":true}', '{"ativo":false,"extra":true}']) {
    const r = request(s, 'status'); r.options.body = body; assert.equal(allowed(s, r), false);
  }
});

for (const [name, mutate] of [
  ['cookie ausente obrigatório', r => { r.options.headers.cookie = ''; }],
  ['authorization ausente obrigatório', r => { r.options.headers.authorization = 'Bearer fixture'; }],
  ['header extra', r => { r.options.headers.origin = A7_ORIGIN; }],
  ['IP', r => { r.options.headers['x-forwarded-for'] = '192.0.2.1'; }],
  ['UA', r => { r.options.headers['user-agent'] = 'outro'; }],
  ['content-type', r => { r.options.headers['Content-Type'] = 'text/plain'; }],
  ['GET', r => { r.options.method = 'GET'; }],
  ['POST', r => { r.options.method = 'POST'; }],
  ['porta', r => { r.url.port = '3104'; }],
  ['hostname semelhante', r => { r.url.hostname = 'localhost'; }],
  ['https', r => { r.url.protocol = 'https:'; }],
  ['credencial URL', r => { r.url.username = 'fixture'; }],
  ['query', r => { r.url.search = '?x=1'; }],
  ['fragmento', r => { r.url.hash = '#x'; }],
  ['alvo externo', r => { r.url.pathname = r.url.pathname.replace('/usuarios/', '/usuarios/outro/'); }],
  ['payload role user', r => { r.options.body = '{"role":"user"}'; }],
  ['payload extra', r => { r.options.body = '{"role":"superadmin","extra":true}'; }],
  ['payload inválido', r => { r.options.body = 'invalid'; }],
]) test(`recusa antes de transporte: ${name}`, () => {
  const s = ativo(), r = request(s); mutate(r); assert.equal(allowed(s, r), false);
});

for (const path of ['/auth/v1/admin/generate_link', '/auth/v1/verify', '/auth/v1/user', '/auth/v1/logout',
  '/rest/v1/usuarios_permitidos', '/rest/v1/rpc/alterar_role_usuario_legado', '/rest/v1/rpc/alterar_status_usuario_legado']) {
  test(`terminal: bloqueia remoto ${path} sem fallback`, () => {
    const s = ativo(), r = request(s); r.url = new URL(`https://${A7_PROJECT}.supabase.co${path}`);
    r.options.method = path === '/auth/v1/user' || path === '/rest/v1/usuarios_permitidos' ? 'GET' : 'POST';
    assert.equal(allowed(s, r), false);
  });
}

for (const [name, mutate] of [
  ['TTL expirado', s => { s.expires = Date.now() - 1; }],
  ['preflight ausente', s => { s.preflight = null; }],
  ['preflight stale', s => { s.preflight.checkedAt = Date.now() - 300001; }],
  ['preflight futuro', s => { s.preflight.checkedAt = Date.now() + 60000; }],
  ['preflight hash divergente', s => { s.preflight.scopeHash = 'f'.repeat(64); }],
  ['colisão pública', s => { s.preflight.publicCollisions = 1; }],
  ['colisão Auth', s => { s.preflight.authCollisions = 1; }],
  ['colisão auditoria', s => { s.preflight.auditCollisions = 1; }],
  ['setup confirmado', s => { s.setupConfirmed = true; }],
  ['Auth criado', s => { s.actors[0].authCreated = true; s.actors[0].generation = 'confirmado'; }],
  ['Auth excluído', s => { s.actors[0].authCreated = true; s.actors[0].authDeleted = true; s.actors[0].generation = 'limpo'; }],
  ['geração pendente', s => { s.actors[0].generation = 'pendente'; }],
]) test(`runner e guard negam sem I/O: ${name}`, async () => {
  const s = preparado(); mutate(s); let saves = 0, calls = 0;
  await assert.rejects(() => diagnosticarAnonimo(s, () => saves++, async () => calls++), /anon_preflight_ou_estado_nao_confirmado/);
  assert.equal(saves, 0); assert.equal(calls, 0);
  s.stage = 'ANON_DIAGNOSTICO'; s.anonDiagnostic = { startedAt: Date.now(), completed: false, pendingStep: 'anon_role', results: [] };
  assert.equal(allowed(s), false);
});

test('nenhum ambiente PROD/offline/semflag habilita a fase', () => {
  for (const change of [{ NODE_ENV: 'production' }, { VERCEL: '1' }, { LEBEBE_OFFLINE_TEST: '1' }, { [ROLE_STATUS_AUTH_FLAG]: '' }]) {
    assert.equal(allowed(ativo(), undefined, { ...env, ...change }), false);
  }
});

test('fluxo completo só stub: consome antes de pedir, dois401 e não transforma recibo', async () => {
  const s = preparado(), receipt = structuredClone(s.preflight), persisted = [], commands = [];
  const output = await diagnosticarAnonimo(s, state => persisted.push(structuredClone(state)), async (url, options) => {
    assert.equal(persisted.at(-1).stage, 'ANON_DIAGNOSTICO');
    assert.equal(persisted.at(-1).anonDiagnostic.completed, false);
    assert.equal(roleStatusAuthRequestAllowed(new URL(url), { ...options, roleStatusAuthScope: persisted.at(-1) }, env), true);
    assert.equal(new Headers(options.headers).has('cookie'), false); assert.equal(new Headers(options.headers).has('authorization'), false);
    commands.push({ url, options }); return new Response('{"error":"Não autenticado"}', { status: 401 });
  });
  assert.equal(commands.length, 2); assert.equal(output.confirmado, true); assert.equal(output.authCriados, 0);
  assert.deepEqual(s.preflight, receipt); assert.equal(s.setupConfirmed, false);
  assert.equal(s.stage, 'ANON_DIAGNOSTICO'); assert.equal(s.anonDiagnostic.completed, true); assert.equal(s.anonDiagnostic.pendingStep, null);
  assert.equal(allowed(s), false);
  await assert.rejects(() => diagnosticarAnonimo(s, () => {}, async () => { throw Error('replay proibido'); }), /anon_preflight/);
});

test('escopo consumido não vira PREPARADO/Auth/cleanup por mudança de stage', () => {
  const s = ativo();
  for (const stage of ['PREPARADO', 'AUTH_PENDENTE', 'HTTP_EM_CURSO', 'CLEANUP_ONLY']) {
    const reset = { ...s, stage }; assert.equal(roleStatusAuthScopeValid(reset), false);
  }
});

test('timeout após tentativa consome escopo, não repete nem tenta status', async () => {
  const s = preparado(); let requests = 0;
  const output = await diagnosticarAnonimo(s, () => {}, async () => {
    requests++; throw new TypeError('privado', { cause: { code: 'ECONNREFUSED', message: 'privado' } });
  });
  assert.equal(requests, 1); assert.equal(output.confirmado, false);
  assert.deepEqual(output.diagnosticoFalha, { fase: 'http_fetch', nome: 'TypeError', codigo: 'ECONNREFUSED' });
  assert.equal(s.anonDiagnostic.completed, true); assert.equal(allowed(s), false);
  assert.equal(JSON.stringify(output).includes('privado'), false);
});

test('JSON inválido e resposta diferente de401 encerram sem segunda tentativa', async () => {
  for (const response of [new Response('privado', { status: 401 }), new Response('{}', { status: 200 })]) {
    const s = preparado(); let calls = 0;
    const output = await diagnosticarAnonimo(s, () => {}, async () => { calls++; return response; });
    assert.equal(calls, 1); assert.equal(output.confirmado, false); assert.equal(s.anonDiagnostic.completed, true);
    assert.equal(JSON.stringify(output).includes('privado'), false);
  }
});
