// Exceção única de transporte para o writer B da fixture CON-001 já reservada.
// Validar não consome o escopo: assert explícito e interceptador usam a mesma regra.
const project = 'lwsahhiivxewvwlctppx';
export const CON001_FIXTURE = Object.freeze({
  actor: 'b2f0ec01-0219-475d-9978-1c0c5fa2c5c9',
  profile: '79b05c36-4e7f-4739-839e-474f29e6cc5b',
});
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const keysAre = (value, keys) => value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).sort().join(',') === keys;
export function con001ScopeValid(scope, now = Date.now()) {
  return !!(keysAre(scope, 'actor,expires,module,precheckedAt,profile,project,purpose,revision,version')
    && scope.project === project && scope.version === 1 && scope.purpose === 'con001-lock-http-b'
    && scope.actor === CON001_FIXTURE.actor && scope.profile === CON001_FIXTURE.profile
    && typeof scope.module === 'string' && uuid.test(scope.module)
    && typeof scope.revision === 'string' && /^[a-f0-9]{64}$/.test(scope.revision)
    && Number.isSafeInteger(scope.precheckedAt) && scope.precheckedAt > 0 && scope.precheckedAt <= now
    && Number.isSafeInteger(scope.expires) && scope.expires > now && scope.expires <= scope.precheckedAt + 120_000);
}
export function con001RequestAllowed(url, options, now = Date.now()) {
  const scope = options.con001Scope;
  if (!con001ScopeValid(scope, now) || url.protocol !== 'https:' || url.hostname !== project + '.supabase.co'
    || url.username || url.password || url.search || url.hash || (url.port && url.port !== '443')
    || url.pathname !== '/rest/v1/rpc/operar_perfil_legado' || options.method !== 'POST'
    || typeof options.body !== 'string') return false;
  try {
    const headers = new Headers(options.headers);
    if ([...headers.keys()].sort().join(',') !== 'accept,apikey,authorization,content-type'
      || headers.get('content-type') !== 'application/json' || headers.get('accept') !== 'application/json'
      || headers.get('authorization') !== 'Bearer ' + headers.get('apikey')) return false;
    const key = headers.get('apikey');
    if (!key?.startsWith('eyJ')) return false;
    const claims = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString());
    if (claims.ref !== project || claims.role !== 'service_role') return false;
    const body = JSON.parse(options.body);
    return !!(keysAre(body, 'p_ator,p_itens,p_perfil,p_recurso,p_revisao_esperada')
      && body.p_ator === scope.actor && body.p_perfil === scope.profile && body.p_recurso === 'permissoes'
      && body.p_revisao_esperada === scope.revision && Array.isArray(body.p_itens) && body.p_itens.length === 1
      && keysAre(body.p_itens[0], 'moduloId,permitido')
      && body.p_itens[0].moduloId === scope.module && body.p_itens[0].permitido === false);
  } catch { return false; }
}
