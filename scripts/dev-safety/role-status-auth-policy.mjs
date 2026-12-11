// Exceção A7 exclusiva: não é autorização do aplicativo nem transporte genérico.
import { createHash } from 'node:crypto';
import { syntheticRequestAllowed, syntheticScopeValid } from './synthetic-policy.mjs';
export const ROLE_STATUS_AUTH_FILE = '.env.role-status-auth.json';
export const ROLE_STATUS_AUTH_FLAG = 'LEBEBE_ROLE_STATUS_AUTH_ESCOPO';
export const A7_COMMIT = '6c03686e7b8ff858fd560bd87573d8608519e37d';
export const A7_TREE = '4445f418d4be6e5837430e26c7826e15e2f5ecb8';
export const A7_MODULE = 'ae8697dc-3732-41ac-8c52-88236078de1a';
export const A7_ORIGIN = 'http://127.0.0.1:3197';
export const A7_IP = '192.0.2.97';
export const A7_UA = 'LeBebe-A7-Auth-HTTP-D026';
export const A7_PROJECT = 'lwsahhiivxewvwlctppx';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const object = v => v && typeof v === 'object' && !Array.isArray(v);
const keys = (v, expected) => object(v) && Object.keys(v).sort().join(',') === expected;
const stages = ['PREPARADO', 'AUTH_PENDENTE', 'AUTH_PRONTO', 'HTTP_EM_CURSO', 'RECONCILIAR', 'HTTP_CONFIRMADO', 'CLEANUP_ONLY', 'AUTH_LIMPO', 'ANON_DIAGNOSTICO'];
export const roleStatusAuthModePresent = (env = process.env) => Object.hasOwn(env, ROLE_STATUS_AUTH_FLAG);
export function roleStatusAuthEnvironmentValid(env = process.env) {
  return env[ROLE_STATUS_AUTH_FLAG] === ROLE_STATUS_AUTH_FILE && env.NODE_ENV === 'development'
    && !env.VERCEL && !env.VERCEL_ENV && env.LEBEBE_ENV === 'development'
    && env.LEBEBE_EXPECTED_SUPABASE_REF === A7_PROJECT && env.LEBEBE_EXTERNAL_MODE === 'blocked'
    && env.LEBEBE_OFFLINE_TEST !== '1' && !env.LEBEBE_PERMISSOES_ESCOPO && !env.LEBEBE_CON001_CONCORRENCIA_ESCOPO
    && env.NEXT_PUBLIC_SUPABASE_URL === `https://${A7_PROJECT}.supabase.co`;
}
export function roleStatusScopeHash(scope) {
  return createHash('sha256').update(JSON.stringify({ version: scope.version, purpose: scope.purpose,
    project: scope.project, createdAt: scope.createdAt, expires: scope.expires, profile: scope.profile,
    profileKey: scope.profileKey, moduleId: scope.moduleId, candidateCommit: scope.candidateCommit,
    candidateTree: scope.candidateTree, actors: scope.actors.map(a => ({ kind: a.kind, operationalId: a.operationalId, email: a.email })) })).digest('hex');
}
export function roleStatusAuthScopeValid(scope, now = Date.now(), cleanup = false) {
  if (!object(scope) || scope.purpose !== 'a7-role-status-auth-http' || scope.project !== A7_PROJECT || scope.version !== 1
    || !Number.isSafeInteger(scope.createdAt) || scope.createdAt > now || !Number.isSafeInteger(scope.expires)
    || scope.expires <= scope.createdAt || scope.expires > scope.createdAt + 3_600_000
    || (!cleanup && !syntheticScopeValid(scope, now)) || !uuid.test(scope.profile)
    || !/^teste_permissoes_[0-9a-f_]+$/.test(scope.profileKey) || scope.moduleId !== A7_MODULE
    || scope.candidateCommit !== A7_COMMIT || scope.candidateTree !== A7_TREE || !stages.includes(scope.stage)
    || !Array.isArray(scope.actors) || scope.actors.length !== 3) return false;
  if (cleanup && (scope.stage !== 'CLEANUP_ONLY' || !Number.isSafeInteger(scope.cleanupRequestedAt)
    || scope.cleanupRequestedAt > now || !Number.isSafeInteger(scope.cleanupExpiresAt)
    || scope.cleanupExpiresAt <= now || scope.cleanupExpiresAt > scope.cleanupRequestedAt + 600_000)) return false;
  if (!scope.actors.every(a => keys(a, 'authCreated,authDeleted,authId,email,generation,kind,operationalId')
    && ['sa', 'comum', 'alvo'].includes(a.kind) && uuid.test(a.operationalId) && uuid.test(a.authId)
    && a.email === `permissoes-${a.operationalId}@example.invalid` && typeof a.authCreated === 'boolean'
    && typeof a.authDeleted === 'boolean' && ['reservado', 'pendente', 'confirmado', 'incerto', 'limpo'].includes(a.generation)
    && (!a.authDeleted || a.authCreated) && (!a.authCreated || ['confirmado', 'limpo'].includes(a.generation))
    && (a.kind !== 'alvo' || (!a.authCreated && !a.authDeleted && a.generation === 'reservado')))) return false;
  // Escopo consumido pelo diagnóstico nunca volta a autorizar Auth, RPC ou cleanup.
  if (Object.hasOwn(scope, 'anonDiagnostic') && scope.stage !== 'ANON_DIAGNOSTICO') return false;
  if (scope.stage === 'ANON_DIAGNOSTICO') {
    const d = scope.anonDiagnostic;
    if (!roleStatusAnonPrerequisitesValid(scope, now) || !keys(d, 'completed,pendingStep,results,startedAt')
      || !Number.isSafeInteger(d.startedAt) || d.startedAt < scope.createdAt || d.startedAt > now
      || typeof d.completed !== 'boolean' || ![null, 'anon_role', 'anon_status'].includes(d.pendingStep)
      || !Array.isArray(d.results) || d.results.length > 2
      || !d.results.every(r => keys(r, 'accepted,expected,status,step') && ['anon_role', 'anon_status'].includes(r.step)
        && Number.isInteger(r.status) && r.status >= 100 && r.status <= 599 && r.expected === 401 && r.accepted === (r.status === 401))) return false;
  }
  return ['kind', 'operationalId', 'authId', 'email'].every(k => new Set(scope.actors.map(a => a[k])).size === 3)
    && !scope.actors.some(a => scope.actors.some(b => a.operationalId === b.authId));
}
export function roleStatusPreflightValid(scope, now = Date.now()) {
  const p = scope.preflight;
  return object(p) && p.scopeHash === roleStatusScopeHash(scope) && typeof p.schemaHash === 'string' && /^[a-f0-9]{32}$/.test(p.schemaHash)
    && typeof p.baselineUsersHash === 'string' && /^[a-f0-9]{32}$/.test(p.baselineUsersHash)
    && Number.isSafeInteger(p.otherActiveSuperadmins) && p.otherActiveSuperadmins > 0 && p.moduleId === A7_MODULE
    && Number.isSafeInteger(p.checkedAt) && p.checkedAt <= now && p.checkedAt > now - 300_000;
}
export function roleStatusAnonPrerequisitesValid(scope, now = Date.now()) {
  return scope?.setupConfirmed === false && roleStatusPreflightValid(scope, now)
    && scope.preflight.publicCollisions === 0 && scope.preflight.authCollisions === 0 && scope.preflight.auditCollisions === 0
    && Array.isArray(scope.httpResults) && scope.httpResults.length === 0 && scope.httpOutcome === 'nao_executado'
    && Array.isArray(scope.actors) && scope.actors.every(a => a.authCreated === false && a.authDeleted === false && a.generation === 'reservado');
}
function headersFor(url, options, env, user = false) {
  const h = new Headers(options.headers ?? {}), allowed = ['apikey', 'authorization', 'content-type', 'accept', 'x-client-info', 'content-profile', 'accept-profile', 'x-supabase-api-version'];
  if ([...h.keys()].some(k => !allowed.includes(k)) || !h.get('apikey') || !h.get('authorization')?.startsWith('Bearer ')
    || ['content-profile', 'accept-profile'].some(k => h.has(k) && h.get(k) !== 'public')) return false;
  const key = url.pathname.startsWith('/auth/v1/') && !url.pathname.startsWith('/auth/v1/admin/') ? env.NEXT_PUBLIC_SUPABASE_ANON_KEY : env.SUPABASE_SERVICE_ROLE_KEY;
  return typeof key === 'string' && key.length > 0 && h.get('apikey') === key && (user || h.get('authorization') === 'Bearer ' + key);
}
function ownUserToken(options, scope, now) {
  try {
    const token = new Headers(options.headers).get('authorization')?.slice(7), c = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    return c.iss === `https://${A7_PROJECT}.supabase.co/auth/v1` && c.role === 'authenticated'
      && Number.isSafeInteger(c.exp) && c.exp * 1000 > now
      && scope.actors.some(a => a.kind !== 'alvo' && a.authCreated && !a.authDeleted && a.authId === c.sub);
  } catch { return false; }
}
function exactQuery(url, expected) {
  return [...url.searchParams].length === Object.keys(expected).length
    && Object.entries(expected).every(([k, v]) => url.searchParams.getAll(k).length === 1 && url.searchParams.get(k) === v);
}
export function roleStatusAuthRequestAllowed(url, options, env = process.env, now = Date.now()) {
  const s = options.roleStatusAuthScope, cleanup = s?.stage === 'CLEANUP_ONLY';
  if (!roleStatusAuthEnvironmentValid(env) || !roleStatusAuthScopeValid(s, now, cleanup)
    || url.username || url.password || url.hash) return false;
  const method = String(options.method ?? 'GET').toUpperCase();
  const sa = s.actors.find(a => a.kind === 'sa'), common = s.actors.find(a => a.kind === 'comum'), target = s.actors.find(a => a.kind === 'alvo');
  // Branch terminal: jamais chega às permissões remotas/SDK do ensaio autenticado.
  if (s.stage === 'ANON_DIAGNOSTICO') {
    const d = s.anonDiagnostic;
    if (d.completed || url.origin !== A7_ORIGIN || method !== 'PATCH' || url.search) return false;
    const h = new Headers(options.headers ?? {});
    if ([...h.keys()].sort().join(',') !== 'content-type,user-agent,x-forwarded-for'
      || h.get('content-type') !== 'application/json' || h.get('user-agent') !== A7_UA || h.get('x-forwarded-for') !== A7_IP) return false;
    try {
      const b = JSON.parse(options.body);
      if (d.pendingStep === 'anon_role' && d.results.length === 0) return url.pathname === `/api/superadmin/usuarios/${target.operationalId}/role` && keys(b, 'role') && b.role === 'superadmin';
      return d.pendingStep === 'anon_status' && d.results.length === 1 && d.results[0].step === 'anon_role' && d.results[0].accepted
        && url.pathname === `/api/superadmin/usuarios/${target.operationalId}/status` && keys(b, 'ativo') && b.ativo === false;
    } catch { return false; }
  }
  if (!cleanup && (!roleStatusPreflightValid(s, now) || !s.setupConfirmed)) return false;
  if (url.origin === A7_ORIGIN && !cleanup) {
    if (s.stage !== 'HTTP_EM_CURSO' || method !== 'PATCH' || url.search
      || !['role', 'status'].some(kind => url.pathname === `/api/superadmin/usuarios/${target.operationalId}/${kind}`)) return false;
    const h = new Headers(options.headers ?? {});
    if ([...h.keys()].some(k => !['content-type', 'cookie', 'x-forwarded-for', 'user-agent'].includes(k))
      || h.get('content-type') !== 'application/json' || h.get('user-agent') !== A7_UA || h.get('x-forwarded-for') !== A7_IP) return false;
    try { const b = JSON.parse(options.body); return url.pathname.endsWith('/role') ? keys(b, 'role') && ['user', 'superadmin'].includes(b.role) : keys(b, 'ativo') && typeof b.ativo === 'boolean'; } catch { return false; }
  }
  if (url.protocol !== 'https:' || url.hostname !== `${A7_PROJECT}.supabase.co` || (url.port && url.port !== '443')) return false;
  if (cleanup) {
    let hardDelete = options.body === undefined;
    try { if (typeof options.body === 'string') { const b = JSON.parse(options.body); hardDelete = keys(b, 'should_soft_delete') && b.should_soft_delete === false; } } catch { return false; }
    return hardDelete && method === 'DELETE' && !url.search && headersFor(url, options, env)
      && s.actors.some(a => a.kind !== 'alvo' && a.authCreated && !a.authDeleted && url.pathname === '/auth/v1/admin/users/' + a.authId);
  }
  if (url.pathname === '/auth/v1/user') return method === 'GET' && !url.search && headersFor(url, options, env, true) && ownUserToken(options, s, now);
  if (url.pathname === '/auth/v1/admin/generate_link') {
    if (s.stage !== 'AUTH_PENDENTE' || !headersFor(url, options, env)) return false;
    try { const b = JSON.parse(options.body); return keys(b, 'email,type') && b.type === 'magiclink'
      && s.actors.some(a => a.kind !== 'alvo' && !a.authCreated && a.generation === 'pendente' && a.email === b.email)
      && syntheticRequestAllowed(url, { ...options, syntheticScope: s }); } catch { return false; }
  }
  if (url.pathname === '/auth/v1/verify') return s.stage === 'AUTH_PENDENTE' && headersFor(url, options, env)
    && syntheticRequestAllowed(url, { ...options, syntheticScope: s });
  if (url.pathname === '/auth/v1/logout') return headersFor(url, options, env, true)
    && syntheticRequestAllowed(url, { ...options, syntheticScope: s });
  if (method === 'GET' && headersFor(url, options, env)) {
    if (url.pathname === '/rest/v1/usuarios_permitidos') {
      if (exactQuery(url, { select: 'id', role: 'eq.superadmin', ativo: 'eq.true' })) return true;
      return s.actors.some(a => exactQuery(url, { select: 'id,email,role,ativo', email: 'eq.' + a.email }))
        || exactQuery(url, { select: 'id,email,role,ativo', id: 'eq.' + target.operationalId });
    }
    if (url.pathname === '/rest/v1/app_modulos') return exactQuery(url, { select: 'id,chave,ativo,publico,somente_superadmin', chave: 'eq.superadmin_usuarios' });
    if (url.pathname === '/rest/v1/app_permissoes_usuario') return exactQuery(url, { select: 'permitido', usuario_id: 'eq.' + common.operationalId, modulo_id: 'eq.' + A7_MODULE });
    if (url.pathname === '/rest/v1/app_usuarios_perfis') return exactQuery(url, { select: 'perfil_id,app_perfis_acesso!inner(id,chave,nome,ativo)', usuario_id: 'eq.' + common.operationalId });
    return false;
  }
  if (method !== 'POST' || url.search || s.stage !== 'HTTP_EM_CURSO' || !headersFor(url, options, env)
    || new Headers(options.headers).get('content-type') !== 'application/json'
    || !s.actors.filter(a => a.kind !== 'alvo').every(a => a.authCreated && !a.authDeleted)) return false;
  try {
    const b = JSON.parse(options.body), base = b.p_ator === sa.operationalId && b.p_email_ator === sa.email
      && b.p_usuario === target.operationalId && b.p_ip === A7_IP && b.p_user_agent === A7_UA;
    if (!base) return false;
    if (url.pathname === '/rest/v1/rpc/alterar_role_usuario_legado') return keys(b, 'p_ator,p_email_ator,p_ip,p_role,p_user_agent,p_usuario') && ['user', 'superadmin'].includes(b.p_role);
    if (url.pathname === '/rest/v1/rpc/alterar_status_usuario_legado') return keys(b, 'p_ativo,p_ator,p_email_ator,p_ip,p_user_agent,p_usuario') && typeof b.p_ativo === 'boolean';
    return false;
  } catch { return false; }
}
