import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertAllowedRequest } from './policy.mjs';
import { reserveSyntheticAuthHash, reserveSyntheticAuthSession } from './synthetic-policy.mjs';
import { A7_COMMIT, A7_TREE, A7_MODULE, A7_ORIGIN, A7_IP, A7_UA, A7_PROJECT, ROLE_STATUS_AUTH_FLAG,
  roleStatusAuthScopeValid, roleStatusScopeHash, roleStatusAuthRequestAllowed, roleStatusPreflightValid } from './role-status-auth-policy.mjs';
import { prepararManifesto, confirmarAuthGerado, iniciarCleanup, renderizarSQL, main } from '../permissoes/homologar-role-status-auth.mjs';
const now = 1796890000000, id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const jwt = value => 'eyJ.' + Buffer.from(JSON.stringify(value)).toString('base64url') + '.fixture';
const env = () => ({ NODE_ENV: 'development', VERCEL: '', VERCEL_ENV: '', LEBEBE_ENV: 'development', LEBEBE_EXTERNAL_MODE: 'blocked',
  LEBEBE_EXPECTED_SUPABASE_REF: A7_PROJECT, NEXT_PUBLIC_SUPABASE_URL: `https://${A7_PROJECT}.supabase.co`,
  [ROLE_STATUS_AUTH_FLAG]: '.env.role-status-auth.json', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_fixture',
  SUPABASE_SERVICE_ROLE_KEY: jwt({ ref: A7_PROJECT, role: 'service_role' }) });
function scope() {
  let i = 1; const s = prepararManifesto(now - 1000, () => id(i++));
  s.actors.filter(a => a.kind !== 'alvo').forEach(a => { a.authCreated = true; a.generation = 'confirmado'; });
  s.stage = 'HTTP_EM_CURSO'; s.setupConfirmed = true;
  s.preflight = { scopeHash: roleStatusScopeHash(s), checkedAt: now - 100, schemaHash: 'a'.repeat(32), baselineUsersHash: 'b'.repeat(32), otherActiveSuperadmins: 1, moduleId: A7_MODULE };
  return s;
}
const serviceHeaders = () => ({ apikey: env().SUPABASE_SERVICE_ROLE_KEY, authorization: 'Bearer ' + env().SUPABASE_SERVICE_ROLE_KEY, 'content-type': 'application/json', 'x-client-info': 'supabase-js-node/2.93.3', 'content-profile': 'public' });
function rpc(s = scope(), kind = 'role') {
  const sa = s.actors[0], target = s.actors[2];
  return { method: 'POST', headers: serviceHeaders(), roleStatusAuthScope: s, body: JSON.stringify({
    p_ator: sa.operationalId, p_email_ator: sa.email, p_usuario: target.operationalId, p_ip: A7_IP, p_user_agent: A7_UA,
    ...(kind === 'role' ? { p_role: 'superadmin' } : { p_ativo: false }),
  }) };
}
const url = path => new URL(`https://${A7_PROJECT}.supabase.co` + path);
const allow = (address, opts, environment = env(), time = now) => roleStatusAuthRequestAllowed(address, opts, environment, time);
test('manifesto: três papéis próprios, nenhum Auth efetivamente criado nem credencial', () => {
  let i = 1; const s = prepararManifesto(now, () => id(i++));
  assert.equal(roleStatusAuthScopeValid(s, now), true); assert.deepEqual(s.actors.map(a => a.kind), ['sa', 'comum', 'alvo']);
  assert.equal(s.actors.filter(a => a.authCreated).length, 0); assert.equal(s.expires - now, 3_600_000);
  assert.equal(/access_token|refresh_token|hashed_token|cookie|password/.test(JSON.stringify(s)), false);
  assert.equal(s.candidateCommit, A7_COMMIT); assert.equal(s.candidateTree, A7_TREE);
});
for (const [name, patch] of Object.entries({ expired: { expires: now }, future: { createdAt: now + 1 }, fraction: { expires: now + .5 }, ttl: { expires: now + 3_700_000 }, wrongProject: { project: 'prod' }, wrongCandidate: { candidateCommit: 'a'.repeat(40) }, wrongModule: { moduleId: id(99) }, wrongVersion: { version: 2 } })) {
  test('manifesto recusa ' + name, () => { const s = { ...scope(), ...patch }; assert.equal(roleStatusAuthScopeValid(s, now), false); assert.equal(allow(url('/rest/v1/rpc/alterar_role_usuario_legado'), rpc(s)), false); });
}
for (const defect of ['vazio', 'quatro', 'duplicado', 'authDuplicado', 'emailReal', 'placeholderAlvoCriado', 'authExtra', 'papelTroca']) test('atores fechados: ' + defect, () => {
  const s = scope();
  if (defect === 'vazio') s.actors = [];
  if (defect === 'quatro') s.actors.push({ ...s.actors[0], operationalId: id(50), authId: id(51), email: `permissoes-${id(50)}@example.invalid` });
  if (defect === 'duplicado') s.actors[1].operationalId = s.actors[0].operationalId;
  if (defect === 'authDuplicado') s.actors[1].authId = s.actors[0].authId;
  if (defect === 'emailReal') s.actors[0].email = 'pessoa@empresa.invalid';
  if (defect === 'placeholderAlvoCriado') s.actors[2].authCreated = true;
  if (defect === 'authExtra') s.actors[0].token = 'proibido';
  if (defect === 'papelTroca') s.actors[1].kind = 'sa';
  assert.equal(roleStatusAuthScopeValid(s, now), false);
});
for (const patch of [{ NODE_ENV: 'production' }, { NODE_ENV: 'test' }, { VERCEL: '1' }, { VERCEL_ENV: 'preview' }, { VERCEL_ENV: 'production' }, { LEBEBE_ENV: 'production' }, { LEBEBE_EXTERNAL_MODE: 'live' }, { LEBEBE_OFFLINE_TEST: '1' }, { LEBEBE_PERMISSOES_ESCOPO: '.env.outro' }, { LEBEBE_CON001_CONCORRENCIA_ESCOPO: 'outro' }, { [ROLE_STATUS_AUTH_FLAG]: '' }, { [ROLE_STATUS_AUTH_FLAG]: '../outro' }, { NEXT_PUBLIC_SUPABASE_URL: 'https://phsoawbdvhurroryfnok.supabase.co' }, { NEXT_PUBLIC_SUPABASE_URL: `https://${A7_PROJECT}.supabase.co/` }, { LEBEBE_EXPECTED_SUPABASE_REF: 'outro' }]) {
  test('ambiente exclusivo recusa ' + JSON.stringify(patch), () => assert.equal(allow(url('/rest/v1/rpc/alterar_role_usuario_legado'), rpc(), { ...env(), ...patch }), false));
}
test('sem flag não concede sequer com manifesto válido', () => { const e = env(); delete e[ROLE_STATUS_AUTH_FLAG]; assert.equal(allow(url('/rest/v1/rpc/alterar_role_usuario_legado'), rpc(), e), false); });
for (const kind of ['role', 'status']) test('somente RPC ' + kind + ' com seis campos e contexto exato', () => assert.equal(allow(url(`/rest/v1/rpc/alterar_${kind}_usuario_legado`), rpc(scope(), kind)), true));
for (const defect of ['atorComum', 'alvoExterno', 'alvoAtor', 'emailOutro', 'ip', 'ua', 'campoExtra', 'tipo', 'metodo', 'chave', 'bearer', 'headerExtra', 'semSetup', 'reciboStale', 'reciboOutro', 'authAusente', 'estagio']) test('RPC nega desvio antes de I/O: ' + defect, () => {
  const s = scope(), o = rpc(s), b = JSON.parse(o.body);
  if (defect === 'atorComum') b.p_ator = s.actors[1].operationalId;
  if (defect === 'alvoExterno') b.p_usuario = id(99);
  if (defect === 'alvoAtor') b.p_usuario = s.actors[0].operationalId;
  if (defect === 'emailOutro') b.p_email_ator = s.actors[1].email;
  if (defect === 'ip') b.p_ip = '127.0.0.1';
  if (defect === 'ua') b.p_user_agent = 'outro';
  if (defect === 'campoExtra') b.permitido = true;
  if (defect === 'tipo') b.p_role = true;
  if (defect === 'metodo') o.method = 'PATCH';
  if (defect === 'chave') o.headers.apikey = 'outra';
  if (defect === 'bearer') o.headers.authorization = 'Bearer outra';
  if (defect === 'headerExtra') o.headers['x-qualquer'] = 'outro';
  if (defect === 'semSetup') s.setupConfirmed = false;
  if (defect === 'reciboStale') s.preflight.checkedAt = now - 300_000;
  if (defect === 'reciboOutro') s.preflight.scopeHash = 'f'.repeat(64);
  if (defect === 'authAusente') { s.actors[0].authCreated = false; s.actors[0].generation = 'reservado'; }
  if (defect === 'estagio') s.stage = 'RECONCILIAR';
  o.body = JSON.stringify(b); assert.equal(allow(url('/rest/v1/rpc/alterar_role_usuario_legado'), o), false);
});
for (const bad of ['https://phsoawbdvhurroryfnok.supabase.co/rest/v1/rpc/alterar_role_usuario_legado', `http://${A7_PROJECT}.supabase.co/rest/v1/rpc/alterar_role_usuario_legado`, `https://u@${A7_PROJECT}.supabase.co/rest/v1/rpc/alterar_role_usuario_legado`, `https://${A7_PROJECT}.supabase.co:444/rest/v1/rpc/alterar_role_usuario_legado`, `https://${A7_PROJECT}.supabase.co/rest/v1/rpc/alterar_role_usuario_legado?x=1`, `https://${A7_PROJECT}.supabase.co/rest/v1/rpc/alterar_permissoes_funcionais`, `https://${A7_PROJECT}.supabase.co/rest/v1/usuarios_permitidos`]) test('destino recusado ' + bad, () => assert.equal(allow(new URL(bad), rpc()), false));
test('GETs são as projeções/filtros canônicos mínimos; não seguem fallback GET genérico', () => {
  const s = scope(), o = { method: 'GET', roleStatusAuthScope: s, headers: serviceHeaders() }, own = s.actors[0], common = s.actors[1];
  const queries = [['usuarios_permitidos', { select: 'id,email,role,ativo', email: 'eq.' + own.email }], ['usuarios_permitidos', { select: 'id,email,role,ativo', id: 'eq.' + s.actors[2].operationalId }], ['usuarios_permitidos', { select: 'id', role: 'eq.superadmin', ativo: 'eq.true' }], ['app_modulos', { select: 'id,chave,ativo,publico,somente_superadmin', chave: 'eq.superadmin_usuarios' }], ['app_permissoes_usuario', { select: 'permitido', usuario_id: 'eq.' + common.operationalId, modulo_id: 'eq.' + A7_MODULE }], ['app_usuarios_perfis', { select: 'perfil_id,app_perfis_acesso!inner(id,chave,nome,ativo)', usuario_id: 'eq.' + common.operationalId }]];
  for (const [table, q] of queries) {
    const u = url('/rest/v1/' + table); u.search = new URLSearchParams(q).toString(); assert.equal(allow(u, o), true);
    u.searchParams.set('limit', '100'); assert.equal(allow(u, o), false);
  }
  for (const query of [{ select: '*' }, { select: 'id,email,role,ativo', email: 'eq.real@example.invalid' }, { select: 'id,email', id: 'eq.' + own.operationalId }]) {
    const u = url('/rest/v1/usuarios_permitidos'); u.search = new URLSearchParams(query).toString(); assert.equal(allow(u, o), false);
  }
});
test('Auth confirma hash/sessão no MESMO módulo e recusa destinatário fora da reserva', () => {
  const s = scope(), a = s.actors[0], actual = Date.now(); s.createdAt = actual - 1000; s.expires = actual + 60_000;
  s.preflight.checkedAt = actual; s.preflight.scopeHash = roleStatusScopeHash(s); s.stage = 'AUTH_PENDENTE'; a.authCreated = false; a.generation = 'pendente';
  const headers = { apikey: env().NEXT_PUBLIC_SUPABASE_ANON_KEY, authorization: 'Bearer ' + env().NEXT_PUBLIC_SUPABASE_ANON_KEY, 'content-type': 'application/json' };
  const create = { ...rpc(s), body: JSON.stringify({ type: 'magiclink', email: a.email }) };
  assert.equal(allow(url('/auth/v1/admin/generate_link'), create, env(), actual), true);
  create.body = JSON.stringify({ type: 'magiclink', email: s.actors[2].email }); assert.equal(allow(url('/auth/v1/admin/generate_link'), create, env(), actual), false);
  const verify = { method: 'POST', headers, roleStatusAuthScope: s, body: JSON.stringify({ type: 'email', token_hash: 'f'.repeat(64) }) };
  assert.equal(allow(url('/auth/v1/verify'), verify), false); reserveSyntheticAuthHash({ ...s, expires: Date.now() + 60_000 }, a.email, 'f'.repeat(64));
  // Registrar contra o mesmo snapshot de tempo real exigido pelo reservador existente.
  const live = { ...s, createdAt: Date.now() - 1000, expires: Date.now() + 60_000 }; live.preflight = { ...s.preflight, checkedAt: Date.now(), scopeHash: roleStatusScopeHash(live) };
  verify.roleStatusAuthScope = live; assert.equal(allow(url('/auth/v1/verify'), verify, env(), Date.now()), true);
  const token = jwt({ iss: `https://${A7_PROJECT}.supabase.co/auth/v1`, role: 'authenticated', sub: a.authId, exp: Math.floor(Date.now() / 1000) + 60 });
  live.actors[0].authCreated = true; live.actors[0].generation = 'confirmado';
  reserveSyntheticAuthSession(live, a.email, a.authId, token);
  const logout = { method: 'POST', headers: { ...headers, authorization: 'Bearer ' + token }, roleStatusAuthScope: live };
  assert.equal(allow(url('/auth/v1/logout?scope=local'), logout, env(), Date.now()), true);
  assert.equal(allow(url('/auth/v1/logout?scope=global'), logout, env(), Date.now()), false);
});
test('cleanup expirado é fase nova só DELETE de Auth efetivamente criado; não placeholder/alvo/RPC', () => {
  const s = scope(); s.expires = now - 1; s.createdAt = now - 60_000; iniciarCleanup(s, now);
  assert.equal(roleStatusAuthScopeValid(s, now, true), true);
  const o = { method: 'DELETE', headers: serviceHeaders(), roleStatusAuthScope: s };
  assert.equal(allow(url('/auth/v1/admin/users/' + s.actors[0].authId), o), true);
  assert.equal(allow(url('/auth/v1/admin/users/' + s.actors[2].authId), o), false);
  assert.equal(allow(url('/auth/v1/admin/users/' + id(99)), o), false);
  assert.equal(allow(url('/rest/v1/rpc/alterar_role_usuario_legado'), rpc(s)), false);
  assert.equal(allow(url('/auth/v1/admin/users/' + s.actors[0].authId), o, env(), now + 600_000), false);
});
test('HTTP loopback requer alvo, método, payload e IP/UA exatos', () => {
  const s = scope(), u = new URL(`${A7_ORIGIN}/api/superadmin/usuarios/${s.actors[2].operationalId}/role`);
  const o = { method: 'PATCH', headers: { 'content-type': 'application/json', 'x-forwarded-for': A7_IP, 'user-agent': A7_UA }, body: '{"role":"superadmin"}', roleStatusAuthScope: s };
  assert.equal(allow(u, o), true);
  for (const bad of [new URL(u.href.replace('3197', '3104')), new URL(u.href.replace(s.actors[2].operationalId, id(99))), new URL(A7_ORIGIN + '/api/me/permissoes')]) assert.equal(allow(bad, o), false);
  assert.equal(allow(u, { ...o, headers: { ...o.headers, 'user-agent': 'outro' } }), false);
  assert.equal(allow(u, { ...o, body: '{"role":"superadmin","extra":true}' }), false);
});
test('modo presente é exclusivo até com flag inválida, offline ou falta de manifesto: zero I/O', () => {
  const names = [ROLE_STATUS_AUTH_FLAG, 'LEBEBE_OFFLINE_TEST'];
  const saved = new Map(names.map(k => [k, process.env[k]])); let io = 0;
  try {
    process.env[ROLE_STATUS_AUTH_FLAG] = '';
    for (const path of [A7_ORIGIN, `https://${A7_PROJECT}.supabase.co/rest/v1/usuarios_permitidos`]) assert.throws(() => { assertAllowedRequest(path, { method: 'GET' }); io++; });
    process.env.LEBEBE_OFFLINE_TEST = '1'; assert.throws(() => { assertAllowedRequest(A7_ORIGIN); io++; }); assert.equal(io, 0);
  } finally { for (const [k, v] of saved) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
});
test('resposta Auth confirmada guarda só ID/estado, não credenciais; email/ID divergentes negam', () => {
  const s = scope(), a = s.actors[0]; a.authCreated = false; a.generation = 'pendente';
  confirmarAuthGerado(s, a, { user: { id: id(90), email: a.email }, properties: { hashed_token: 'a'.repeat(64) }, session: { access_token: 'nao_persistir' } });
  assert.equal(a.authCreated, true); assert.equal(a.authId, id(90)); assert.equal(JSON.stringify(s).includes('nao_persistir'), false);
  assert.throws(() => confirmarAuthGerado(s, a, { user: { id: id(91), email: s.actors[1].email }, properties: { hashed_token: 'a'.repeat(64) } }));
  assert.throws(() => confirmarAuthGerado(s, a, { user: { id: s.actors[2].authId, email: a.email }, properties: { hashed_token: 'a'.repeat(64) } }));
});
test('renderer só usa marcador único e escapa SQL; não executa nem adiciona segredo', () => {
  const s = scope(); s.note = "fixture'"; assert.equal(renderizarSQL("select '__A7_SCOPE_JSON__'::jsonb", s).includes("fixture''"), true);
  assert.throws(() => renderizarSQL('select1', s)); assert.throws(() => renderizarSQL('__A7_SCOPE_JSON____A7_SCOPE_JSON__', s));
});
test('CLI sem fase explícita recusa antes de ler candidate/keys/rede', async () => { await assert.rejects(main([]), /fase_ou_argumentos/); await assert.rejects(main(['--default', 'ignorado']), /fase_ou_argumentos/); });
test('preflight obriga outro SA ativo e vínculo ao manifesto fresco', () => { const s = scope(); assert.equal(roleStatusPreflightValid(s, now), true); s.preflight.otherActiveSuperadmins = 0; assert.equal(roleStatusPreflightValid(s, now), false); });
for (const patch of [{ otherActiveSuperadmins: 1.5 }, { otherActiveSuperadmins: Number.MAX_SAFE_INTEGER + 1 }, { schemaHash: ['a'.repeat(32)] }, { baselineUsersHash: null }, { checkedAt: now + 1 }]) test('recibo malformado fecha: ' + JSON.stringify(patch), () => {
  const s = scope(); Object.assign(s.preflight, patch); assert.equal(roleStatusPreflightValid(s, now), false);
});
test('Auth ID próprio fica registrado mesmo se hash de login não vier, permitindo cleanup conhecido', () => {
  const s = scope(), a = s.actors[0]; a.authCreated = false; a.generation = 'pendente';
  confirmarAuthGerado(s, a, { user: { id: id(90), email: a.email } });
  assert.equal(a.authCreated, true); assert.equal(a.authId, id(90));
  assert.throws(() => confirmarAuthGerado(s, a, { user: { id: id(91), email: a.email } }));
  assert.throws(() => confirmarAuthGerado(s, { ...a, authCreated: false }, { user: { id: '-'.repeat(36), email: a.email } }));
});
test('loopback também recusa setup/recibo ausente; não antecipa I/O local', () => {
  const s = scope(); s.setupConfirmed = false;
  const u = new URL(`${A7_ORIGIN}/api/superadmin/usuarios/${s.actors[2].operationalId}/role`);
  assert.equal(allow(u, { method: 'PATCH', headers: { 'content-type': 'application/json', 'x-forwarded-for': A7_IP, 'user-agent': A7_UA }, body: '{"role":"user"}', roleStatusAuthScope: s }), false);
});
test('soft delete e corpo extra são recusados na recuperação de Auth próprio', () => {
  const s = scope(); iniciarCleanup(s, now);
  const u = url('/auth/v1/admin/users/' + s.actors[0].authId), o = { method: 'DELETE', headers: serviceHeaders(), roleStatusAuthScope: s };
  assert.equal(allow(u, { ...o, body: '{"should_soft_delete":false}' }), true);
  assert.equal(allow(u, { ...o, body: '{"should_soft_delete":true}' }), false);
  assert.equal(allow(u, { ...o, body: '{"should_soft_delete":false,"extra":true}' }), false);
});
test('cinco templates renderizam só metadata pública e mantêm fronteira Root, sem execução', () => {
  const s = scope();
  for (const name of ['preflight', 'setup', 'verificar', 'cleanup', 'verificar-limpeza']) {
    const source = readFileSync(new URL(`../permissoes/sql/role-status-auth-dev/${name}.sql`, import.meta.url), 'utf8');
    const result = renderizarSQL(source, { ...s, scopeHash: roleStatusScopeHash(s) });
    assert.equal(result.includes('__A7_SCOPE_JSON__'), false);
    assert.equal(result.includes('EXCLUSIVAMENTE DEV lwsahhiivxewvwlctppx'), true);
    assert.equal(result.includes("set local TimeZone='UTC';"), true, 'Digest de timestamptz deve usar o mesmo timezone entre conexões');
    assert.equal(/create\s+(table|function|role)|alter\s+(table|function|role)|disable\s+trigger/i.test(result), false);
  }
});
test('SQLs pertencem somente ao pacote DEV e são preparados, nunca chamados pelo runner', () => {
  const runner = readFileSync(new URL('../permissoes/homologar-role-status-auth.mjs', import.meta.url), 'utf8');
  assert.equal(runner.includes('rollbackGlobalHTTP: false'), true);
  assert.equal(runner.includes(".from('usuarios_permitidos')"), false);
});
