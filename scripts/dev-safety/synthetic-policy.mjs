// Exceção fechada: D-020 Auth/RPC e D-021 recursos sintéticos reservados.
import { promotionRequestAllowed } from './promocoes-policy.mjs';
import { createHash } from 'node:crypto';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const authHashes = new Set();
const sessionHashes = new Map();
const sessionKey = (scope, actor) => JSON.stringify([scope.project, scope.profile, scope.expires, actor.operationalId, actor.authId, actor.email]);
// Somente a sessão recém-confirmada de uma identidade sintética reservada.
// Token e hash não são persistidos; logout global/outras sessões não é permitido.
export function reserveSyntheticAuthSession(scope, email, userId, accessToken) {
  const actor = scope?.actors?.find(a => a.email === email && a.authId === userId);
  if (!syntheticScopeValid(scope) || !actor || typeof accessToken !== 'string' || accessToken.length < 40) throw Error('DEV: sessao sintetica recusada');
  sessionHashes.set(createHash('sha256').update(accessToken).digest('hex'), sessionKey(scope, actor));
}
// Hash de uso único recebido pelo runner do admin.generateLink, somente em RAM.
export function reserveSyntheticAuthHash(scope, email, hash) {
  if (!syntheticScopeValid(scope) || !scope.actors.some(a => a.email === email) || !/^[a-f0-9]{40,64}$/.test(hash)) throw Error('DEV: hash sintetico recusado');
  authHashes.add(hash);
}
export function syntheticScopeValid(scope, now = Date.now()) {
  return scope?.project === 'lwsahhiivxewvwlctppx' && scope.version === 1
    && Number.isSafeInteger(scope.expires) && scope.expires > now && scope.expires <= now + 3_600_000
    && uuid.test(scope.profile) && /^teste_permissoes_[0-9a-f_]+$/.test(scope.profileKey)
    && Array.isArray(scope.actors) && scope.actors.length > 0 && scope.actors.length <= 4
    && scope.actors.every(a => uuid.test(a.operationalId) && uuid.test(a.authId)
      && /^permissoes-[0-9a-f-]+@example\.invalid$/.test(a.email));
}
export function syntheticRequestAllowed(url, options) {
  const scope = options.syntheticScope;
  if (!syntheticScopeValid(scope) || url.protocol !== 'https:' || url.hostname !== scope.project + '.supabase.co'
    || url.username || url.password || url.hash || (url.port && url.port !== '443')) return false;
  if (promotionRequestAllowed(url, options, scope)) return true;
  if (url.pathname === '/auth/v1/logout' && url.search === '?scope=local'
    && String(options.method ?? 'GET').toUpperCase() === 'POST'
    && (options.body === undefined || options.body === null || options.body === '')) {
    const authorization = new Headers(options.headers ?? {}).get('authorization');
    if (!authorization?.startsWith('Bearer ')) return false;
    const reserved = sessionHashes.get(createHash('sha256').update(authorization.slice(7)).digest('hex'));
    return reserved !== undefined && scope.actors.some(actor => sessionKey(scope, actor) === reserved);
  }
  if (url.search) return false;
  const method = String(options.method ?? 'GET').toUpperCase();
  if (method === 'DELETE' && scope.actors.some(a => url.pathname === '/auth/v1/admin/users/' + a.authId)) return true;
  if (method !== 'POST' || typeof options.body !== 'string') return false;
  let body; try { body = JSON.parse(options.body); } catch { return false; }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  if (url.pathname === '/auth/v1/admin/generate_link') {
    return body.type === 'magiclink' && scope.actors.some(a => a.email === body.email)
      && Object.keys(body).every(k => ['type','email'].includes(k));
  }
  if (url.pathname === '/auth/v1/verify') {
    return body.type === 'email' && authHashes.has(body.token_hash)
      && Object.keys(body).every(k => ['type','token_hash','gotrue_meta_security'].includes(k));
  }
  if (url.pathname === '/rest/v1/rpc/consultar_contexto_permissoes') {
    return Object.keys(body).length === 1 && scope.actors.some(a => a.operationalId === body.p_usuario);
  }
  if (url.pathname === '/rest/v1/rpc/alterar_permissoes_funcionais') {
    return Object.keys(body).sort().join(',') === 'p_alvo,p_ator,p_concessoes,p_tipo,p_versao_esperada'
      && body.p_tipo === 'perfil' && body.p_alvo === scope.profile
      && scope.actors.some(a => a.operationalId === body.p_ator)
      && Number.isSafeInteger(body.p_versao_esperada) && body.p_versao_esperada >= 0
      && body.p_concessoes && typeof body.p_concessoes === 'object' && !Array.isArray(body.p_concessoes)
      && Object.values(body.p_concessoes).every(v => typeof v === 'boolean');
  }
  return false;
}
