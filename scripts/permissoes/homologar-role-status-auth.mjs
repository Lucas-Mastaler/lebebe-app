// A7 DEV: preparar apenas. Execução real/provisão/limpeza pública pertencem ao Root.
// Não usar a conta técnica, não iniciar Next, não persistir credenciais ou repetir comandos.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import {
  A7_COMMIT, A7_TREE, A7_MODULE, A7_ORIGIN, A7_PROJECT, A7_IP, A7_UA,
  ROLE_STATUS_AUTH_FILE, ROLE_STATUS_AUTH_FLAG, roleStatusAuthScopeValid, roleStatusPreflightValid, roleStatusScopeHash, roleStatusAnonPrerequisitesValid,
} from '../dev-safety/role-status-auth-policy.mjs';

const sourceRoot = fileURLToPath(new URL('../../', import.meta.url));
export const guardFiles = ['register.mjs', 'policy.mjs', 'synthetic-policy.mjs', 'promocoes-policy.mjs', 'con001-concorrencia-policy.mjs', 'role-status-auth-policy.mjs', 'ampliacoes-auth-policy.mjs', 'logout-auth-policy.mjs'];
export function prepararManifesto(now = Date.now(), uuid = randomUUID) {
  return { version: 1, purpose: 'a7-role-status-auth-http', project: A7_PROJECT, createdAt: now, expires: now + 3_600_000,
    candidateCommit: A7_COMMIT, candidateTree: A7_TREE, profile: uuid(), profileKey: 'teste_permissoes_' + uuid().replaceAll('-', '_'), moduleId: A7_MODULE,
    stage: 'PREPARADO', setupConfirmed: false, preflight: null,
    actors: ['sa', 'comum', 'alvo'].map(kind => {
      const operationalId = uuid();
      return { kind, operationalId, authId: uuid(), email: `permissoes-${operationalId}@example.invalid`, authCreated: false, authDeleted: false, generation: 'reservado' };
    }), httpResults: [], httpOutcome: 'nao_executado' };
}
export function confirmarAuthGerado(scope, actor, data) {
  if (!data?.user || data.user.email !== actor.email || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(data.user.id)
    || scope.actors.some(a => a.operationalId === data.user.id || (a !== actor && a.authId === data.user.id))
    || (actor.authCreated && actor.authId !== data.user.id)) throw Error('auth_resposta_nao_confirmada');
  actor.authId = data.user.id; actor.authCreated = true; actor.generation = 'confirmado';
  // Chamador deve persistir estes campos ANTES de verifyOtp ou do próximo ator.
}
export function iniciarCleanup(scope, now = Date.now()) {
  scope.stage = 'CLEANUP_ONLY'; scope.cleanupRequestedAt = now; scope.cleanupExpiresAt = now + 600_000;
}
export function renderizarSQL(template, scope) {
  if ((template.match(/__A7_SCOPE_JSON__/g) ?? []).length !== 1) throw Error('sql_template_invalido');
  return template.replace('__A7_SCOPE_JSON__', JSON.stringify(scope).replaceAll("'", "''"));
}
export function validarConteudoPacotes({ pacoteCandidato, lockCandidato, pacoteFonte, lockFonte, pacoteGit, lockGit }) {
  const lf = value => value.toString('utf8').replaceAll('\r\n', '\n');
  if (lf(pacoteCandidato) !== lf(pacoteGit) || lf(lockCandidato) !== lf(lockGit)
    || lf(lockFonte) !== lf(lockCandidato)) throw Error('runtime_pacotes_divergente');
  const candidato = JSON.parse(lf(pacoteCandidato)), fonte = JSON.parse(lf(pacoteFonte));
  // O Harness tem estes seis comandos locais adicionais; nenhum outro conteúdo pode divergir.
  const scriptsLocais = {
    'dev:perfis:safe': 'node scripts/dev-safety/run.mjs dev-perfis',
    'dev:safe': 'node scripts/dev-safety/run.mjs dev',
    'build:safe': 'node scripts/dev-safety/run.mjs build',
    'test:safe': 'node scripts/dev-safety/run.mjs test',
    'typecheck:safe': 'node scripts/dev-safety/run.mjs typecheck',
    'lint:safe': 'node scripts/dev-safety/run.mjs lint',
  };
  for (const [name, value] of Object.entries(scriptsLocais)) {
    if (!Object.hasOwn(fonte.scripts ?? {}, name)) continue;
    if (fonte.scripts[name] !== value) throw Error('runtime_pacotes_divergente');
    delete fonte.scripts[name];
  }
  if (!isDeepStrictEqual(candidato, fonte)) throw Error('runtime_pacotes_divergente');
}
export function diagnosticoFalhaControlado(error, fase) {
  const fases = ['preflight', 'auth_generate', 'auth_verify', 'auth_session', 'http_fetch', 'http_json', 'http_result'];
  const nomes = ['Error', 'TypeError', 'SyntaxError', 'AbortError', 'TimeoutError'];
  const codigos = ['ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'ETIMEDOUT', 'EHOSTUNREACH',
    'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'UND_ERR_SOCKET', 'UND_ERR_INVALID_ARG'];
  // Mensagens nunca são persistidas: somente sentinelas exatas conhecidas viram códigos fixos.
  const guard = {
    'DEV: requisicao fora do escopo A7 Auth HTTP': 'A7_GUARD_DENIED',
    'DEV: escopo A7 invalido': 'A7_SCOPE_INVALID',
    'DEV: arquivo A7 recusado': 'A7_SCOPE_FILE_DENIED',
  };
  const mensagemGuard = typeof error?.message === 'string' && Object.hasOwn(guard, error.message) ? guard[error.message] : undefined;
  const codigo = mensagemGuard ?? [error?.code, error?.cause?.code].find(code => codigos.includes(code)) ?? 'UNKNOWN';
  return { fase: fases.includes(fase) ? fase : 'unknown', nome: nomes.includes(error?.name) ? error.name : 'OtherError', codigo };
}
export function confirmarCandidato(candidate) {
  const cwd = fs.realpathSync(candidate), git = args => execFileSync('git', args, { cwd, encoding: 'utf8', windowsHide: true }).trim();
  if (git(['rev-parse', '--show-toplevel']).toLowerCase() !== cwd.replaceAll('\\', '/').toLowerCase()
    || git(['rev-parse', 'HEAD']) !== A7_COMMIT || git(['rev-parse', 'HEAD^{tree}']) !== A7_TREE || git(['status', '--porcelain'])) throw Error('candidato_divergente');
  const gitBlob = name => execFileSync('git', ['show', `${A7_COMMIT}:${name}`], { cwd, windowsHide: true });
  validarConteudoPacotes({
    pacoteCandidato: fs.readFileSync(path.join(cwd, 'package.json')), lockCandidato: fs.readFileSync(path.join(cwd, 'package-lock.json')),
    pacoteFonte: fs.readFileSync(path.join(sourceRoot, 'package.json')), lockFonte: fs.readFileSync(path.join(sourceRoot, 'package-lock.json')),
    pacoteGit: gitBlob('package.json'), lockGit: gitBlob('package-lock.json'),
  });
  const lock = JSON.parse(fs.readFileSync(path.join(cwd, 'package-lock.json'), 'utf8'));
  for (const name of ['@supabase/supabase-js', '@supabase/ssr', '@supabase/auth-js']) {
    for (const location of [cwd, sourceRoot]) if (JSON.parse(fs.readFileSync(path.join(location, 'node_modules', name, 'package.json'), 'utf8')).version !== lock.packages['node_modules/' + name].version) throw Error('sdk_instalado_divergente');
  }
  return cwd;
}
function salvar(file, scope) {
  const temp = file + '.tmp'; fs.writeFileSync(temp, JSON.stringify(scope, null, 2) + '\n'); fs.renameSync(temp, file);
}
function carregar(file, cleanup = false, renderOnly = false) {
  const s = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (cleanup || renderOnly) { const checked = renderOnly ? structuredClone(s) : s; iniciarCleanup(checked); if (!roleStatusAuthScopeValid(checked, Date.now(), true)) throw Error('escopo_cleanup_invalido'); }
  else if (!roleStatusAuthScopeValid(s)) throw Error('escopo_invalido_ou_expirado');
  return s;
}
async function carregarGuard(candidate) {
  const dir = path.join(candidate, 'node_modules/.cache/a7-role-status-auth/scripts/dev-safety');
  for (const file of guardFiles) if (!fs.readFileSync(path.join(dir, file)).equals(fs.readFileSync(path.join(sourceRoot, 'scripts/dev-safety', file)))) throw Error('guard_externo_divergente');
  process.chdir(candidate);
  const registerUrl = pathToFileURL(path.join(dir, 'register.mjs')).href;
  if (globalThis.__lebebeDevTransportGuard && globalThis.__lebebeA7GuardModule !== registerUrl) throw Error('guard_preexistente_outro_modulo');
  // Mesmas URLs ESM do preload: nenhum Set/Map paralelo de tokens/hashes.
  await import(registerUrl);
  if (globalThis.__lebebeA7GuardModule !== registerUrl) throw Error('guard_esm_nao_confirmado');
  return import(pathToFileURL(path.join(dir, 'synthetic-policy.mjs')).href);
}
export async function diagnosticarAnonimo(scope, persistir, request = globalThis.fetch) {
  if (typeof persistir !== 'function' || scope.stage !== 'PREPARADO' || Object.hasOwn(scope, 'anonDiagnostic')
    || !roleStatusAuthScopeValid(scope) || !roleStatusAnonPrerequisitesValid(scope)) throw Error('anon_preflight_ou_estado_nao_confirmado');
  scope.stage = 'ANON_DIAGNOSTICO';
  scope.anonDiagnostic = { startedAt: Date.now(), completed: false, pendingStep: 'anon_role', results: [] };
  // Consumir ANTES do transporte; interrupção/timeout não permite invocar a fase novamente.
  persistir(scope);
  const target = scope.actors.find(a => a.kind === 'alvo');
  let fase = 'http_fetch', falha = null;
  try {
    for (const [step, kind, body] of [['anon_role', 'role', { role: 'superadmin' }], ['anon_status', 'status', { ativo: false }]]) {
      scope.anonDiagnostic.pendingStep = step; persistir(scope);
      fase = 'http_fetch';
      const response = await request(`${A7_ORIGIN}/api/superadmin/usuarios/${target.operationalId}/${kind}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json', 'user-agent': A7_UA, 'x-forwarded-for': A7_IP },
        body: JSON.stringify(body), signal: AbortSignal.timeout(30_000),
      });
      fase = 'http_json'; await response.json();
      scope.anonDiagnostic.results.push({ step, status: response.status, expected: 401, accepted: response.status === 401 });
      persistir(scope);
      fase = 'http_result';
      if (response.status !== 401) throw Error('http_resultado_divergente');
    }
  } catch (error) { falha = diagnosticoFalhaControlado(error, fase); }
  finally {
    scope.anonDiagnostic.pendingStep = null; scope.anonDiagnostic.completed = true; persistir(scope);
  }
  return { etapa: scope.stage, resultados: scope.anonDiagnostic.results, diagnosticoFalha: falha,
    confirmado: !falha && scope.anonDiagnostic.results.length === 2, authCriados: 0, setupExecutado: false, escopoConsumido: true };
}
async function executar(candidate, scope, file, cleanupOnly) {
  if (process.env[ROLE_STATUS_AUTH_FLAG] !== ROLE_STATUS_AUTH_FILE) throw Error('flag_exclusiva_ausente');
  const reservations = await carregarGuard(candidate);
  const { createClient } = await import('@supabase/supabase-js');
  const { createServerClient } = await import('@supabase/ssr');
  // Somente esta fase real, invocada pelo Root, acessa as envs do runtime DEV.
  const safeFetch = (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(15_000) });
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: safeFetch } });
  const sessions = new Map(), clients = [], results = scope.httpResults;
  let failed = false, interrupted = false, logoutFailures = 0, deleteFailures = 0;
  let fase = 'preflight';
  const interrupt = () => { interrupted = true; };
  process.on('SIGINT', interrupt); process.on('SIGTERM', interrupt);
  const checkInterrupt = () => { if (interrupted) throw Error('interrompido'); };
  try {
    if (cleanupOnly) return;
    if (scope.stage !== 'PREPARADO' || !scope.setupConfirmed || !roleStatusPreflightValid(scope)
      || scope.actors.some(a => a.authCreated || a.generation !== 'reservado')) throw Error('preflight_ou_estado_nao_confirmado');
    scope.stage = 'AUTH_PENDENTE'; salvar(file, scope);
    for (const actor of scope.actors.filter(a => a.kind !== 'alvo')) {
      checkInterrupt(); actor.generation = 'pendente'; salvar(file, scope);
      // Timeout/resposta perdida fica incerto. Nunca chamar generateLink de novo.
      let generated;
      fase = 'auth_generate';
      try { generated = await admin.auth.admin.generateLink({ type: 'magiclink', email: actor.email }); }
      catch { actor.generation = 'incerto'; salvar(file, scope); throw Error('auth_geracao_incerta'); }
      try { confirmarAuthGerado(scope, actor, generated.data); }
      catch { actor.generation = 'incerto'; salvar(file, scope); throw Error('auth_resposta_nao_confirmada'); }
      salvar(file, scope);
      // Mesmo sem hash/mesmo com erro, ID+email próprios já conhecidos ficam
      // registrados para finally. Jamais perder esse recibo por falha de login.
      if (generated.error || !/^[a-f0-9]{40,64}$/.test(generated.data.properties?.hashed_token ?? '')) throw Error('auth_login_nao_confirmado');
      reservations.reserveSyntheticAuthHash(scope, actor.email, generated.data.properties.hashed_token);
      const jar = new Map();
      const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
        { auth: { autoRefreshToken: false }, global: { fetch: safeFetch }, cookies: {
          getAll: () => [...jar].map(([name, value]) => ({ name, value })),
          setAll: values => values.forEach(c => jar.set(c.name, c.value)),
        } });
      fase = 'auth_verify';
      const verified = await client.auth.verifyOtp({ type: 'email', token_hash: generated.data.properties.hashed_token });
      if (verified.error || verified.data.user?.id !== actor.authId || verified.data.user?.email !== actor.email || !verified.data.session?.access_token) throw Error('auth_sessao_nao_confirmada');
      fase = 'auth_session';
      reservations.reserveSyntheticAuthSession(scope, actor.email, actor.authId, verified.data.session.access_token);
      clients.push(client); sessions.set(actor.kind, [...jar].map(([k, v]) => `${k}=${v}`).join('; '));
    }
    scope.stage = 'HTTP_EM_CURSO'; salvar(file, scope);
    const target = scope.actors.find(a => a.kind === 'alvo');
    const steps = [
      ['anon_role', null, 'role', { role: 'superadmin' }, 401], ['anon_status', null, 'status', { ativo: false }, 401],
      ['comum_role', 'comum', 'role', { role: 'superadmin' }, 403], ['comum_status', 'comum', 'status', { ativo: false }, 403],
      ['sa_role', 'sa', 'role', { role: 'superadmin' }, 200], ['restaurar_role', 'sa', 'role', { role: 'user' }, 200],
      ['sa_status', 'sa', 'status', { ativo: false }, 200], ['restaurar_status', 'sa', 'status', { ativo: true }, 200],
    ];
    for (const [step, actorKind, kind, body, expected] of steps) {
      checkInterrupt(); scope.pendingHttpStep = step; salvar(file, scope);
      fase = 'http_fetch';
      const response = await fetch(`${A7_ORIGIN}/api/superadmin/usuarios/${target.operationalId}/${kind}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json', 'user-agent': A7_UA, 'x-forwarded-for': A7_IP,
          ...(actorKind ? { cookie: sessions.get(actorKind) } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(30_000),
      });
      fase = 'http_json';
      const content = await response.json();
      results.push({ step, status: response.status, expected, accepted: response.status === expected && (expected !== 200 || content.ok === true) });
      delete scope.pendingHttpStep; salvar(file, scope);
      fase = 'http_result';
      if (!results.at(-1).accepted) throw Error('http_resultado_divergente');
    }
    scope.stage = 'HTTP_CONFIRMADO'; scope.httpOutcome = 'confirmado'; salvar(file, scope);
  } catch (error) {
    const known = ['interrompido', 'preflight_ou_estado_nao_confirmado', 'auth_geracao_incerta', 'auth_resposta_nao_confirmada', 'auth_login_nao_confirmado', 'auth_sessao_nao_confirmada', 'http_resultado_divergente'];
    scope.failureCode = known.includes(error?.message) ? error.message : 'transporte_nao_confirmado';
    scope.failureDiagnostic = diagnosticoFalhaControlado(error, fase);
    failed = true; scope.stage = 'RECONCILIAR'; scope.httpOutcome = 'reconciliar'; salvar(file, scope);
  } finally {
    // Não restaurar/repetir HTTP automaticamente em falha: Root reconcilia por MCP.
    // Logout somente da sessão recém-reservada em RAM. Sem token, cleanup-only não inventa sessão.
    if (scope.expires > Date.now()) for (const client of clients) {
      try { const r = await client.auth.signOut({ scope: 'local' }); if (r.error) { failed = true; logoutFailures++; } } catch { failed = true; logoutFailures++; }
    }
    iniciarCleanup(scope); salvar(file, scope);
    for (const actor of scope.actors.filter(a => a.kind !== 'alvo' && a.authCreated && !a.authDeleted)) {
      try {
        const removed = await admin.auth.admin.deleteUser(actor.authId, false);
        if (removed.error) { failed = true; deleteFailures++; continue; }
        actor.authDeleted = true; actor.generation = 'limpo'; salvar(file, scope);
      } catch { failed = true; deleteFailures++; }
    }
    const unresolved = scope.actors.filter(a => a.kind !== 'alvo' && (['pendente', 'incerto'].includes(a.generation) || (a.authCreated && !a.authDeleted))).length;
    if (!unresolved) scope.stage = 'AUTH_LIMPO';
    salvar(file, scope); process.off('SIGINT', interrupt); process.off('SIGTERM', interrupt);
    const output = { etapa: scope.stage, httpEsperado: results.length === 8 && results.every(r => r.accepted),
      httpReconciliar: scope.httpOutcome === 'reconciliar', codigoFalha: scope.failureCode ?? null,
      diagnosticoFalha: scope.failureDiagnostic ?? null,
      falha: failed, interrompido: interrupted, logoutFalhas: logoutFailures, authDeleteFalhas: deleteFailures,
      authCriados: scope.actors.filter(a => a.authCreated).length, authExcluidos: scope.actors.filter(a => a.authDeleted).length,
      authReconciliacaoPendente: unresolved, limpezaPublica: 'ROOT_MCP_OBRIGATORIO', rollbackGlobalHTTP: false,
      auditorias: 'Root deve conferir quatro eventos positivos e zero efeitos das negacoes pelo SQL separado.' };
    fs.writeFileSync(path.join(candidate, '.env.role-status-auth-result.json'), JSON.stringify(output, null, 2) + '\n');
    console.log(JSON.stringify(output));
    if (failed || unresolved || interrupted) process.exitCode = 1;
  }
}

export async function main(args = process.argv.slice(2)) {
  const [phase, candidateArg] = args;
  if (phase === '--help') {
    console.log('Root: --preparar|--confirmar-preflight|--diagnosticar-anonimo|--confirmar-setup|--render-sql|--executar|--cleanup-only CHECKOUT_A7. Diagnostico anonimo exige preflight RO, sem setup/Auth, e consome o escopo. Sem servidor automatico. Copiar guardFiles para node_modules/.cache/a7-role-status-auth/scripts/dev-safety; mesmo modulo ESM runner/preload. Preflight/setup/cleanup SQL exclusivos DEV via Root. Resposta perdida: reconciliar, nunca replay.');
    return;
  }
  if (!['--preparar', '--confirmar-preflight', '--diagnosticar-anonimo', '--confirmar-setup', '--render-sql', '--executar', '--cleanup-only'].includes(phase) || args.length !== 2) throw Error('fase_ou_argumentos_invalidos');
  const candidate = confirmarCandidato(candidateArg), file = path.join(candidate, ROLE_STATUS_AUTH_FILE);
  if (phase === '--preparar') {
    if (fs.existsSync(file)) throw Error('manifesto_ja_existe_nao_sobrescrever');
    const scope = prepararManifesto(); salvar(file, scope);
    console.log(JSON.stringify({ etapa: scope.stage, proximo: 'ROOT_PREFLIGHT_SETUP_SQL', candidato: A7_COMMIT })); return;
  }
  const scope = carregar(file, phase === '--cleanup-only', phase === '--render-sql');
  if (phase === '--confirmar-preflight') {
    const receipt = JSON.parse(fs.readFileSync(path.join(candidate, '.env.role-status-auth-preflight.json'), 'utf8'));
    scope.preflight = receipt;
    if (!roleStatusPreflightValid(scope) || receipt.publicCollisions !== 0 || receipt.authCollisions !== 0 || receipt.auditCollisions !== 0
      || scope.stage !== 'PREPARADO' || scope.setupConfirmed) throw Error('recibo_preflight_invalido');
    salvar(file, scope); console.log(JSON.stringify({ etapa: 'PREFLIGHT_CONFIRMADO', scopeHash: roleStatusScopeHash(scope) })); return;
  }
  if (phase === '--confirmar-setup') {
    const receipt = JSON.parse(fs.readFileSync(path.join(candidate, '.env.role-status-auth-setup.json'), 'utf8'));
    scope.preflight = receipt;
    if (!roleStatusPreflightValid(scope) || receipt.publicUsersCreated !== 3 || receipt.authUsers !== 0 || scope.stage !== 'PREPARADO') throw Error('recibo_setup_invalido');
    scope.setupConfirmed = true; salvar(file, scope); console.log(JSON.stringify({ etapa: 'SETUP_CONFIRMADO', scopeHash: roleStatusScopeHash(scope) })); return;
  }
  if (phase === '--diagnosticar-anonimo') {
    const receipt = JSON.parse(fs.readFileSync(path.join(candidate, '.env.role-status-auth-preflight.json'), 'utf8'));
    if (!isDeepStrictEqual(scope.preflight, receipt) || scope.stage !== 'PREPARADO'
      || !roleStatusAnonPrerequisitesValid(scope)) throw Error('anon_preflight_ou_estado_nao_confirmado');
    await carregarGuard(candidate);
    const output = await diagnosticarAnonimo(scope, value => salvar(file, value));
    fs.writeFileSync(path.join(candidate, '.env.role-status-auth-anon-result.json'), JSON.stringify(output, null, 2) + '\n');
    console.log(JSON.stringify(output)); if (!output.confirmado) process.exitCode = 1;
    return;
  }
  if (phase === '--render-sql') {
    const dir = path.join(candidate, '.env.role-status-auth-sql'); fs.mkdirSync(dir, { recursive: true });
    for (const name of ['preflight', 'setup', 'verificar', 'cleanup', 'verificar-limpeza']) {
      const sql = fs.readFileSync(path.join(sourceRoot, 'scripts/permissoes/sql/role-status-auth-dev', name + '.sql'), 'utf8');
      fs.writeFileSync(path.join(dir, name + '.sql'), renderizarSQL(sql, { ...scope, scopeHash: roleStatusScopeHash(scope) }));
    }
    console.log(JSON.stringify({ etapa: 'SQLS_PREPARADOS_NAO_EXECUTADOS', scopeHash: roleStatusScopeHash(scope) })); return;
  }
  await executar(candidate, scope, file, phase === '--cleanup-only');
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(() => { console.error('A7: fase recusada ou nao confirmada; reconciliar manifesto/recibos sem imprimir credenciais.'); process.exitCode = 1; });
}
