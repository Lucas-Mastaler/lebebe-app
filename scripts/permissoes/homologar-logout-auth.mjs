// Ensaio Auth DEV isolado. Não é consumidor de permissões nem teste Matic.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MD5 = /^[0-9a-f]{32}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CREATED_AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;
const CREATION_RECEIPT_KEYS = ['scopeHash', 'sourceCommit', 'sourceTree', 'preflightHash', 'checkedAt', 'authId', 'email', 'createdAt', 'baselineHash', 'schemaHash', 'authCollisions', 'publicCollisions', 'profileCollisions', 'grantsCollisions', 'sessionsCollisions'];
export const LOGOUT_SCOPE_FILE = '.env.logout-auth-escopo.json';
export const LOGOUT_PROOF_FILE = '.env.logout-auth-proof.json';
export const LOGOUT_RECOVERY_PROOF_FILE = '.env.logout-auth-reconciliacao-proof.json';
const PURPOSE = 'd026-logout-auth-duas-sessoes';
const PROJECT = 'lwsahhiivxewvwlctppx';
class EnsaioErro extends Error { constructor(code) { super(code); this.code = code; } }
const fail = code => { throw new EnsaioErro(code); };
const codeOf = error => error instanceof EnsaioErro ? error.code : 'FALHA_NAO_CLASSIFICADA';
const statusOf = error => Number.isInteger(error?.status) && error.status >= 100 && error.status <= 599 ? error.status : null;

// auth-js escreve exceções de fetch no console. Não entregar causa/URL/raw ao SDK.
export async function fetchAuthSanitizado(input, init, transport = globalThis.fetch) {
  try { return await transport(input, init); }
  catch { const error = new Error('TRANSPORTE_AUTH_NAO_CONFIRMADO'); error.stack = undefined; throw error; }
}

export function prepararEscopoLogout(sourceCommit, sourceTree, now = Date.now()) {
  if (!/^[a-f0-9]{40}$/.test(sourceCommit) || !/^[a-f0-9]{40}$/.test(sourceTree)) fail('FONTE_INVALIDA');
  const nonce = randomUUID();
  return { version: 1, purpose: PURPOSE, project: PROJECT, origin: `https://${PROJECT}.supabase.co`, sourceCommit, sourceTree,
    createdAt: now, expires: now + 3_600_000, identity: { nonce, operationalId: randomUUID(), authId: null, email: `permissoes-${nonce}@example.invalid`, authCreated: false, authDeleted: false },
    preflight: null, phase: 'PREPARADO', executionStartedAt: null, rootReceipts: {} };
}

export function validarSnapshotLogout(receipt, scope, scopeHash, tags, now = Date.now()) {
  return receipt !== null && typeof receipt === 'object' && !Array.isArray(receipt)
    && receipt.scopeHash === scopeHash && receipt.authId === scope.identity.authId
    && Number.isSafeInteger(receipt.checkedAt) && receipt.checkedAt <= now && receipt.checkedAt >= now - 300_000
    && now < scope.expires && receipt.sidTags?.A === tags.A && receipt.sidTags?.B === tags.B
    && MD5.test(tags.A) && MD5.test(tags.B) && tags.A !== tags.B
    && [0, 1].includes(receipt.counts?.A) && [0, 1].includes(receipt.counts?.B)
    && Number.isSafeInteger(receipt.totalOwnSessions) && receipt.totalOwnSessions >= 0 && receipt.totalOwnSessions <= 2
    && receipt.totalOwnSessions === receipt.counts.A + receipt.counts.B;
}

// SDK e reservadores injetados: testes nunca importam ambiente, guard ou rede.
export async function executarEnsaioLogout({ scope, policy, admin, clients, persist, checkpoint, sdkVersions = {}, clock = Date.now }) {
  const proof = { version: 1, purpose: PURPOSE, sourceCommit: scope.sourceCommit, sourceTree: scope.sourceTree,
    outcome: 'NAO_EXECUTADO', observations: {}, snapshots: {}, creationResponsePending: null, cleanup: { apiConfirmed: false, independentMcpConfirmed: false },
    publicWritesRequested: 0, profileWritesRequested: 0, grantWritesRequested: 0, emailSendRequested: 0, secretsPersisted: false, sdkVersions,
    limits: ['getUser/getClaims são observações independentes do recibo de sessões', 'Não prova comportamento PROD, SSR, cron, middleware ou Matic', 'DELETE confirmado pela API ainda exige MCP independente; compensação não é rollback global', 'Auth0 instantâneo não conclui limpeza de criação cuja resposta permaneceu incerta'] };
  const tokens = {};
  let identityConfirmedInRam = false;
  const save = async () => persist(scope, proof);
  const phase = async value => { scope.phase = value; await save(); };
  const ok = (response, code) => { if (response?.error || !response) fail(code); };
  const observeLogoutApi = async operation => {
    try { const response = await operation(); return { confirmed: !!response && !response.error, status: statusOf(response?.error) }; }
    catch { return { confirmed: false, status: null }; }
  };
  const snapshot = async name => {
    const tags = policy.obterTagsSessoesLogout(scope);
    const receipt = await checkpoint(name, { scopeHash: policy.logoutAuthScopeHash(scope), authId: scope.identity.authId, sidTags: tags });
    if (!validarSnapshotLogout(receipt, scope, policy.logoutAuthScopeHash(scope), tags, clock())) fail('SNAPSHOT_ROOT_INVALIDO');
    // Somente metadata explícita; nunca copiar um objeto arbitrário do stdin.
    const safe = { scopeHash: receipt.scopeHash, checkedAt: receipt.checkedAt, authId: receipt.authId, sidTags: { A: tags.A, B: tags.B }, counts: { A: receipt.counts.A, B: receipt.counts.B }, totalOwnSessions: receipt.totalOwnSessions };
    scope.rootReceipts[name] = safe; proof.snapshots[name] = safe; await save();
    return safe;
  };
  const observe = async (prefix, label) => {
    const client = clients[label], token = tokens[label];
    await phase(`${prefix}_USER_${label}`);
    let user;
    try {
      const response = await client.auth.getUser(token);
      const status = statusOf(response?.error);
      user = { state: response?.error ? ([400, 401, 403].includes(status) ? 'negado' : 'indisponivel') : response?.data?.user?.id === scope.identity.authId ? 'valido' : 'resposta_invalida', status };
    } catch { user = { state: 'indisponivel', status: null }; }
    await phase(`${prefix}_CLAIMS_${label}`);
    let claims;
    try {
      const response = await client.auth.getClaims(token);
      const verifiedClaims = response?.data?.claims;
      const sid = verifiedClaims?.session_id;
      const sameSession = typeof sid === 'string' && UUID.test(sid) && createHash('md5').update(sid).digest('hex') === policy.obterTagsSessoesLogout(scope)[label];
      claims = { verified: !response?.error && verifiedClaims?.sub === scope.identity.authId && sameSession, status: statusOf(response?.error) };
    } catch { claims = { verified: false, status: null }; }
    const result = { user, claims }; proof.observations[`${prefix}_${label}`] = result; await save(); return result;
  };
  try {
    if (!policy.logoutAuthScopeValid(scope) || !policy.logoutAuthPreflightValid(scope)
      || scope.executionStartedAt !== null || scope.identity.authCreated || scope.identity.authId !== null) fail('ESCOPO_NAO_INICIAVEL');
    policy.iniciarExecucaoLogout(scope, clock()); await save();
    for (const label of ['A', 'B']) {
      await phase(`LINK_${label}`);
      proof.creationResponsePending = label; await save();
      const link = await admin.auth.admin.generateLink({ type: 'magiclink', email: scope.identity.email });
      // O ID só vira autoridade após Root confirmar a transição factual0→1.
      // Timestamp do Auth não é comparado ao relógio local do runner.
      if (label === 'A' && link?.data?.user) {
        const candidate = link.data.user;
        if (typeof candidate.id !== 'string' || !UUID.test(candidate.id) || typeof candidate.created_at !== 'string'
          || !CREATED_AT.test(candidate.created_at) || !Number.isFinite(Date.parse(candidate.created_at))) fail('CRIACAO_CANDIDATO_INVALIDO');
        const receipt = await checkpoint('creation', { scopeHash: policy.logoutAuthScopeHash(scope), sourceCommit: scope.sourceCommit, sourceTree: scope.sourceTree,
          preflightHash: createHash('sha256').update(JSON.stringify(scope.preflight)).digest('hex'), authId: candidate.id, createdAt: candidate.created_at });
        policy.confirmarIdentidadeLogout(scope, candidate, receipt);
        proof.creationReceipt = Object.fromEntries(CREATION_RECEIPT_KEYS.map(key => [key, receipt[key]]));
        identityConfirmedInRam = true; proof.authId = scope.identity.authId; await save();
      }
      ok(link, 'LINK_NAO_CONFIRMADO');
      if (link.data?.user?.id !== scope.identity.authId || !identityConfirmedInRam) fail('LINK_IDENTIDADE_INCOERENTE');
      if (label === 'B') policy.confirmarIdentidadeLogout(scope, link.data.user);
      proof.creationResponsePending = null; await save();
      policy.reservarHashLogout(scope, label, link.data?.properties?.hashed_token);
      await phase(`VERIFY_${label}`);
      const verified = await clients[label].auth.verifyOtp({ type: 'email', token_hash: link.data.properties.hashed_token });
      ok(verified, 'OTP_NAO_CONFIRMADO');
      const token = verified.data?.session?.access_token;
      policy.reservarSessaoLogout(scope, label, verified.data?.user, token);
      tokens[label] = token;
    }
    const baselineAuth = [];
    for (const label of ['A', 'B']) baselineAuth.push(await observe('BASELINE', label));
    proof.sidTags = policy.obterTagsSessoesLogout(scope); await save();
    const baseline = await snapshot('baseline');
    if (baseline.counts.A !== 1 || baseline.counts.B !== 1) { proof.outcome = 'PRECONDICAO_DUAS_SESSOES_NAO_ATENDIDA'; return proof; }
    if (baselineAuth.some(observed => observed.user.state !== 'valido' || !observed.claims.verified)) { proof.outcome = 'BASELINE_AUTH_NAO_CONFIRMADA'; return proof; }
    await phase('BAN');
    const banStart = clock();
    ok(await admin.auth.admin.updateUserById(scope.identity.authId, { ban_duration: '1s' }), 'BAN_NAO_CONFIRMADO');
    await phase('UNBAN');
    ok(await admin.auth.admin.updateUserById(scope.identity.authId, { ban_duration: 'none' }), 'UNBAN_NAO_CONFIRMADO');
    proof.banToUnbanMilliseconds = Math.max(0, clock() - banStart);
    for (const label of ['A', 'B']) await observe('POST_BAN', label);
    const postBan = await snapshot('postBan');
    // Efeito de ban/unban é observado, nunca presumido e nunca reparado com login.
    if (postBan.counts.A !== 1 || postBan.counts.B !== 1) { proof.outcome = 'BAN_OBSERVADO_LOCAL_NAO_TESTAVEL'; return proof; }
    await phase('LOCAL_A');
    proof.logoutLocalApi = await observeLogoutApi(() => clients.A.auth.admin.signOut(tokens.A, 'local'));
    for (const label of ['A', 'B']) await observe('POST_LOCAL', label);
    const postLocal = await snapshot('postLocal');
    if (!proof.logoutLocalApi.confirmed) { proof.outcome = 'LOCAL_INDETERMINADO_SEM_REPETICAO'; return proof; }
    if (postLocal.counts.A !== 0 || postLocal.counts.B !== 1) { proof.outcome = 'LOCAL_OBSERVADO_SELETIVIDADE_NAO_COMPROVADA'; return proof; }
    await phase('GLOBAL_B');
    proof.logoutGlobalApi = await observeLogoutApi(() => clients.B.auth.admin.signOut(tokens.B, 'global'));
    for (const label of ['A', 'B']) await observe('POST_GLOBAL', label);
    const postGlobal = await snapshot('postGlobal');
    if (!proof.logoutGlobalApi.confirmed) { proof.outcome = 'GLOBAL_INDETERMINADO_SEM_REPETICAO'; return proof; }
    proof.outcome = postGlobal.totalOwnSessions === 0 ? 'SELETIVIDADE_CONFIRMADA_POR_RECIBOS_ROOT' : 'GLOBAL_OBSERVADO_LIMPEZA_SESSOES_NAO_COMPROVADA';
    return proof;
  } catch (error) {
    proof.outcome = 'FALHA_REQUER_RECONCILIACAO'; proof.failureCode = codeOf(error); proof.failurePhase = scope.phase; return proof;
  } finally {
    if (identityConfirmedInRam) {
      try {
        policy.iniciarLimpezaLogout(scope, clock()); await save();
        const removed = await admin.auth.admin.deleteUser(scope.identity.authId);
        ok(removed, 'DELETE_AUTH_NAO_CONFIRMADO');
        scope.identity.authDeleted = true; proof.cleanup.apiConfirmed = true;
      } catch (error) { proof.cleanup.failureCode = codeOf(error); }
    } else if (scope.executionStartedAt !== null) {
      // Ausência momentânea no MCP não exclui create remoto ainda em trânsito.
      // Só Root poderá reconciliar inequivocamente o nonce; não criar placeholder.
      scope.phase = 'RECONCILIAR';
      proof.cleanup.failureCode = 'IDENTIDADE_NAO_CONFIRMADA_RECONCILIAR_OWN_EMAIL';
    }
    delete tokens.A; delete tokens.B;
    try { await save(); } catch { proof.persistenceFailure = 'PERSISTENCIA_FINAL_NAO_CONFIRMADA'; }
  }
}

// Processo de recuperação separado: recibo Root fresco + resposta do provider.
// Não retoma nenhuma etapa Auth; não utiliza tokens/sessões do processo anterior.
export async function reconciliarAuthLogout({ scope, receipt, policy, admin, activate, persist, clock = Date.now }) {
  const proof = { version: 1, purpose: PURPOSE, outcome: 'RECONCILIACAO_PENDENTE', sourceCommit: scope.sourceCommit, sourceTree: scope.sourceTree,
    cleanup: { apiConfirmed: false, independentMcpConfirmed: false }, providerIdentityConfirmed: false };
  const save = async () => persist(scope, proof);
  try {
    policy.prepararLimpezaReconciliadaLogout(scope, receipt, clock()); await save();
    const activeAdmin = activate ? await activate() : admin;
    const provider = await activeAdmin.auth.admin.getUserById(receipt.candidateId);
    if (!provider || provider.error) fail('LEITURA_PROVIDER_NAO_CONFIRMADA');
    policy.confirmarIdentidadeLimpezaLogout(scope, provider.data?.user, clock());
    proof.providerIdentityConfirmed = true; proof.authId = scope.identity.authId; await save();
    const removed = await activeAdmin.auth.admin.deleteUser(scope.identity.authId);
    if (!removed || removed.error) fail('DELETE_AUTH_NAO_CONFIRMADO');
    scope.identity.authDeleted = true; proof.cleanup.apiConfirmed = true;
    proof.outcome = 'AUTH_ID_PROPRIO_REMOVIDO_AGUARDAR_MCP_INDEPENDENTE';
  } catch (error) {
    proof.failureCode = codeOf(error); scope.phase = 'RECONCILIAR';
  } finally {
    try { await save(); } catch { proof.persistenceFailure = 'PERSISTENCIA_FINAL_NAO_CONFIRMADA'; }
  }
  return proof;
}

function source(root) {
  const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true }).trim();
  if (git(['status', '--porcelain'])) fail('CHECKOUT_NAO_CONGELADO');
  return { commit: git(['rev-parse', 'HEAD']), tree: git(['rev-parse', 'HEAD^{tree}']) };
}
function readJson(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { fail('JSON_LOCAL_INVALIDO'); } }
async function main() {
  const root = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
  if (fs.realpathSync(process.cwd()).toLowerCase() !== fs.realpathSync(root).toLowerCase()) fail('RAIZ_INVALIDA');
  const args = process.argv.slice(2);
  if (!['--preparar', '--confirmar-preflight', '--executar', '--reconciliar'].includes(args[0]) || args.length !== (['--confirmar-preflight', '--reconciliar'].includes(args[0]) ? 2 : 1)) fail('COMANDO_INVALIDO');
  const statePath = path.join(root, LOGOUT_SCOPE_FILE), proofPath = path.join(root, LOGOUT_PROOF_FILE);
  const cached = new URL('../../node_modules/.cache/logout-auth/scripts/dev-safety/', import.meta.url);
  const policy = await import(new URL('logout-auth-policy.mjs', cached).href);
  const current = source(root);
  if (args[0] === '--preparar') {
    if (fs.existsSync(statePath)) fail('ESCOPO_EXISTENTE_RECONCILIAR');
    const scope = prepararEscopoLogout(current.commit, current.tree);
    assert.equal(policy.logoutAuthScopeValid(scope), true);
    fs.writeFileSync(statePath, JSON.stringify(scope, null, 2) + '\n', { flag: 'wx' });
    console.log(JSON.stringify({ stage: 'PREPARADO_SEM_REDE', scopeHash: policy.logoutAuthScopeHash(scope), scopeFile: LOGOUT_SCOPE_FILE })); return;
  }
  const scope = readJson(statePath);
  if (scope.sourceCommit !== current.commit || scope.sourceTree !== current.tree) fail('FONTE_DIVERGENTE');
  if (args[0] === '--confirmar-preflight') {
    if (scope.executionStartedAt !== null || scope.phase !== 'PREPARADO') fail('ESCOPO_JA_INICIADO');
    scope.preflight = readJson(path.resolve(args[1]));
    if (!policy.logoutAuthScopeValid(scope) || !policy.logoutAuthPreflightValid(scope)) fail('PREFLIGHT_ROOT_INVALIDO');
    fs.writeFileSync(statePath, JSON.stringify(scope, null, 2) + '\n');
    console.log(JSON.stringify({ stage: 'PREFLIGHT_CONFIRMADO_SEM_REDE' })); return;
  }
  const recovery = args[0] === '--reconciliar';
  if (!policy.logoutAuthEnvironmentValid(process.env) || (!recovery && (!policy.logoutAuthScopeValid(scope) || !policy.logoutAuthPreflightValid(scope)))) fail('AMBIENTE_ESCOPO_OU_PREFLIGHT_INVALIDO');
  const registerUrl = new URL('register.mjs', cached).href;
  const initializeSdk = async () => {
    await import(registerUrl);
    if (globalThis.__lebebeLogoutGuardModule !== registerUrl) fail('GUARD_ESM_DIVERGENTE');
    const { createClient } = await import('@supabase/supabase-js');
    const sdkVersions = Object.fromEntries(['@supabase/supabase-js', '@supabase/auth-js'].map(name => {
      const version = readJson(path.join(root, 'node_modules', name, 'package.json')).version;
      if (typeof version !== 'string' || !/^\d+\.\d+\.\d+(?:[-+][a-zA-Z0-9.-]+)?$/.test(version)) fail('SDK_VERSION_INVALIDA');
      return [name, version];
    }));
    return { createClient, sdkVersions };
  };
  const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: fetchAuthSanitizado } };
  if (recovery) {
    const recoveryProofPath = path.join(root, LOGOUT_RECOVERY_PROOF_FILE);
    let sdkVersions = {};
    const proof = await reconciliarAuthLogout({ scope, receipt: readJson(path.resolve(args[1])), policy,
      activate: async () => { const sdk = await initializeSdk(); sdkVersions = sdk.sdkVersions; return sdk.createClient(scope.origin, process.env.SUPABASE_SERVICE_ROLE_KEY, options); },
      persist: (s, p) => { fs.writeFileSync(statePath, JSON.stringify(s, null, 2) + '\n'); fs.writeFileSync(recoveryProofPath, JSON.stringify({ ...p, sdkVersions }, null, 2) + '\n'); } });
    console.log(JSON.stringify({ stage: 'RECONCILIACAO_FINAL', outcome: proof.outcome, code: proof.failureCode ?? null, authId: proof.authId ?? null, authCleanupApi: proof.cleanup.apiConfirmed, independentMcpStillRequired: true }));
    if (!proof.cleanup.apiConfirmed) process.exitCode = 1;
    return;
  }
  const { createClient, sdkVersions } = await initializeSdk();
  const admin = createClient(scope.origin, process.env.SUPABASE_SERVICE_ROLE_KEY, options);
  const clients = Object.fromEntries(['A', 'B'].map(label => [label, createClient(scope.origin, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, options)]));
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const proof = await executarEnsaioLogout({ scope, policy, admin, clients, sdkVersions,
      persist: (s, p) => { fs.writeFileSync(statePath, JSON.stringify(s, null, 2) + '\n'); fs.writeFileSync(proofPath, JSON.stringify(p, null, 2) + '\n'); },
      checkpoint: async (stage, own) => {
        console.log(JSON.stringify({ stage: 'AGUARDAR_MCP_OWN', checkpoint: stage, ...own }));
        const remaining = scope.expires - Date.now();
        if (remaining <= 0) fail('ESCOPO_EXPIRADO');
        let receiptFile;
        try { receiptFile = await rl.question('Arquivo JSON do recibo MCP próprio, sem credenciais: ', { signal: AbortSignal.timeout(Math.min(300_000, remaining)) }); }
        catch { fail('SNAPSHOT_ROOT_NAO_RECEBIDO_NO_PRAZO'); }
        return readJson(path.resolve(receiptFile));
      } });
    console.log(JSON.stringify({ stage: 'FINAL', outcome: proof.outcome, failureCode: proof.failureCode ?? null, failurePhase: proof.failurePhase ?? null, authId: proof.authId ?? null, authCleanupApi: proof.cleanup.apiConfirmed, independentMcpStillRequired: true }));
    if (proof.outcome !== 'SELETIVIDADE_CONFIRMADA_POR_RECIBOS_ROOT' || !proof.cleanup.apiConfirmed) process.exitCode = 1;
  } finally { rl.close(); }
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => { console.error(JSON.stringify({ stage: 'RECUSADO', code: codeOf(error) })); process.exitCode = 1; });
}
