// Preparação local: executar somente após setup/precheck MCP pelo agente principal.
// Uma chamada, sem retry. O escopo só é expirado DEPOIS das duas validações do guard.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { assertAllowedRequest, assertDevUrl, assertDevKey } from '../dev-safety/policy.mjs';
import { con001ScopeValid, con001RequestAllowed } from '../dev-safety/con001-concorrencia-policy.mjs';

function erroSeguro(error) {
  const type = ['AbortError','TimeoutError','TypeError','Error'].includes(error?.name) ? error.name : 'Error';
  const rawCode = error?.cause?.code ?? error?.code;
  const code = typeof rawCode === 'string' && /^[A-Z0-9_]{1,32}$/.test(rawCode) ? rawCode
    : error?.message === 'DEV: requisicao fora do escopo CON001' ? 'GUARD_CON001' : 'NAO_CONFIRMADO';
  return { type, code };
}

export function lerComando(args) {
  if (args.length !== 2 || args[0] !== 'writer-b' || !/^\.env\.con001-http-[a-z0-9-]+\.json$/.test(args[1])) throw Error('CON001: comando recusado');
  return args[1];
}
export async function executarWriterB(scope, env, fetchFn = globalThis.fetch) {
  if (!con001ScopeValid(scope) || env.NODE_ENV !== 'development' || env.VERCEL || env.LEBEBE_OFFLINE_TEST === '1'
    || env.LEBEBE_EXPECTED_SUPABASE_REF !== 'lwsahhiivxewvwlctppx' || env.LEBEBE_ENV !== 'development'
    || env.LEBEBE_EXTERNAL_MODE !== 'blocked') throw Error('CON001: contexto DEV recusado');
  const base = assertDevUrl(env.NEXT_PUBLIC_SUPABASE_URL);
  if (base.pathname !== '/' || base.search || base.hash) throw Error('CON001: base recusada');
  assertDevKey(env.SUPABASE_SERVICE_ROLE_KEY, 'service_role');
  const url = new URL('/rest/v1/rpc/operar_perfil_legado', base);
  const options = {
    method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json',
      apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: 'Bearer ' + env.SUPABASE_SERVICE_ROLE_KEY },
    body: JSON.stringify({ p_ator: scope.actor, p_perfil: scope.profile, p_recurso: 'permissoes',
      p_itens: [{ moduloId: scope.module, permitido: false }], p_revisao_esperada: scope.revision }),
    redirect: 'error', signal: AbortSignal.timeout(15_000),
  };
  // A regra específica também impede que uma permissão geral GET/local seja usada.
  if (!con001RequestAllowed(url, { ...options, con001Scope: scope })) throw Error('CON001: requisicao recusada');
  assertAllowedRequest(url, { ...options, con001Scope: scope });
  const startedAt = new Date().toISOString(), start = performance.now();
  let httpStatus = null, code = null, transportError;
  try {
    const response = await fetchFn(url, options);
    httpStatus = response.status;
    if (!response.ok) {
      // Resposta pode conter detalhes privados: extrair só o código CAS em RAM.
      try { const data = await response.json(); if (data?.code === '40001') code = '40001'; } catch { /* status HTTP continua disponível */ }
    } else await response.body?.cancel();
  } catch (error) { transportError = erroSeguro(error); }
  return { httpStatus, code, startedAt, finishedAt: new Date().toISOString(), durationMs: Math.round((performance.now() - start) * 100) / 100,
    ...(transportError ? { transportError } : {}) };
}
export async function executarEscopoLocal(file, env, fetchFn = globalThis.fetch, root = process.cwd()) {
  if (!/^\.env\.con001-http-[a-z0-9-]+\.json$/.test(file)) throw Error('CON001: arquivo recusado');
  const absolute = path.join(fs.realpathSync(root), file);
  if (fs.realpathSync(absolute) !== absolute || fs.statSync(absolute).size > 4096) throw Error('CON001: arquivo recusado');
  const scope = JSON.parse(fs.readFileSync(absolute, 'utf8'));
  if (!con001ScopeValid(scope)) throw Error('CON001: escopo recusado');
  // Marca local exclusiva impede reexecução acidental inclusive em outro processo.
  const claim = fs.openSync(absolute + '.used', 'wx'); fs.closeSync(claim);
  try { return await executarWriterB(scope, env, fetchFn); }
  finally { fs.writeFileSync(absolute, JSON.stringify({ ...scope, expires: 0 })); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const file = lerComando(process.argv.slice(2));
    if (process.env.NODE_ENV !== 'development' || process.env.VERCEL || process.env.LEBEBE_OFFLINE_TEST === '1') throw Error('CON001: ambiente recusado');
    process.env.LEBEBE_CON001_CONCORRENCIA_ESCOPO = path.resolve(file);
    // Preserva o guard global existente e carrega somente o env DEV do worktree.
    await import('../dev-safety/register.mjs');
    if (!globalThis.__lebebeDevTransportGuard) throw Error('CON001: guard ausente');
    const report = await executarEscopoLocal(file, process.env);
    console.log(JSON.stringify(report));
    if (report.httpStatus !== 200 && report.code !== '40001') process.exitCode = 1;
  } catch (error) {
    console.error(JSON.stringify({erro:'runner_recusado_ou_nao_confirmado',fase:'preparacao',...erroSeguro(error)}));
    process.exitCode = 1;
  }
}
