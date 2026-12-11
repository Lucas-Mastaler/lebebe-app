import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { executarEnsaioLogout, fetchAuthSanitizado, prepararEscopoLogout, reconciliarAuthLogout, validarSnapshotLogout } from './homologar-logout-auth.mjs';

const NOW = 1_800_000_000_000;
const ID = '11111111-1111-4111-8111-111111111111';
const SID = { A: '22222222-2222-4222-8222-222222222222', B: '33333333-3333-4333-8333-333333333333' };
const TAGS = Object.fromEntries(Object.entries(SID).map(([label, value]) => [label, createHash('md5').update(value).digest('hex')]));
const TOKEN = { A: 'fixture-secret-token-A-never-persist', B: 'fixture-secret-token-B-never-persist' };
const HASH = 'fixture-secret-magiclink-never-persist';
const HASH_SCOPE = 'a'.repeat(64);
const creationReceipt = (scope, own, checkedAt) => ({ ...own, checkedAt, email: scope.identity.email,
  baselineHash: scope.preflight.baselineHash, schemaHash: scope.preflight.schemaHash,
  authCollisions: 1, publicCollisions: 0, profileCollisions: 0, grantsCollisions: 0, sessionsCollisions: 0 });
function fixture(options = {}) {
  const scope = prepararEscopoLogout('a'.repeat(40), 'b'.repeat(40), NOW);
  scope.preflight = { scopeHash: HASH_SCOPE, baselineHash: 'c'.repeat(64), schemaHash: 'd'.repeat(64) };
  const calls = [], saved = [], checkpoints = [];
  let createdInRam = false;
  const user = { id: ID, email: scope.identity.email, created_at: new Date(NOW + (options.authClockOffset ?? 0)).toISOString() };
  const policy = {
    logoutAuthScopeValid: () => options.invalidScope !== true,
    logoutAuthPreflightValid: () => options.invalidPreflight !== true,
    logoutAuthScopeHash: () => HASH_SCOPE,
    iniciarExecucaoLogout(s) { assert.equal(s.executionStartedAt, null); s.executionStartedAt = NOW; },
    confirmarIdentidadeLogout(s, u, receipt) {
      assert.equal(u.id, ID);
      if (s.phase === 'LINK_A') {
        assert.ok(receipt); assert.equal(receipt.scopeHash, HASH_SCOPE); assert.equal(receipt.sourceCommit, s.sourceCommit); assert.equal(receipt.sourceTree, s.sourceTree);
        assert.equal(receipt.preflightHash, createHash('sha256').update(JSON.stringify(s.preflight)).digest('hex'));
        assert.equal(receipt.baselineHash, s.preflight.baselineHash); assert.equal(receipt.schemaHash, s.preflight.schemaHash);
        assert.equal(receipt.authId, u.id); assert.equal(receipt.email, u.email); assert.equal(receipt.createdAt, u.created_at);
        assert.ok(receipt.checkedAt >= s.executionStartedAt && receipt.checkedAt <= NOW && receipt.checkedAt > NOW - 300_000);
        assert.equal(receipt.authCollisions, 1); for (const field of ['publicCollisions', 'profileCollisions', 'grantsCollisions', 'sessionsCollisions']) assert.equal(receipt[field], 0);
      }
      s.identity.authId = u.id; s.identity.authCreated = true; createdInRam = true;
    },
    reservarHashLogout(s, label, hash) { assert.equal(hash, HASH); assert.equal(s.phase, `LINK_${label}`); },
    reservarSessaoLogout(s, label, u, token) { assert.equal(u.id, ID); assert.equal(token, TOKEN[label]); assert.equal(s.phase, `VERIFY_${label}`); },
    obterTagsSessoesLogout: () => ({ ...TAGS }),
    iniciarLimpezaLogout(s) { assert.equal(createdInRam, true); s.phase = 'CLEANUP'; }
  };
  const track = (kind, params) => { calls.push({ kind, phase: scope.phase, params }); if (options.throwAt === scope.phase) throw Error('raw-' + TOKEN.A); };
  const admin = { auth: { admin: {
    async generateLink(params) {
      track('link', params);
      return { data: { user: scope.phase === 'LINK_B' && options.wrongSecondUser ? { ...user, id: SID.A } : user, properties: { hashed_token: options.missingHash ? null : HASH } }, error: null };
    },
    async updateUserById(id, params) { track('ban', { id, ...params }); return options.errorAt === scope.phase ? { error: { message: TOKEN.A, status: 503 } } : { error: null }; },
    async deleteUser(id) { track('delete', { id }); return options.deleteError ? { error: { message: TOKEN.A } } : { error: null }; }
  } } };
  const clients = Object.fromEntries(['A', 'B'].map(label => [label, { auth: {
    async verifyOtp(params) { track('verify', params); return { data: { user, session: { access_token: TOKEN[label], refresh_token: 'fixture-refresh-secret' } }, error: null }; },
    async getUser(token) {
      assert.equal(token, TOKEN[label]); track('user', { label });
      if (options.userUnavailable === scope.phase) return { data: { user: null }, error: { status: 503, message: TOKEN.A } };
      return { data: { user }, error: null }; // getUserA pode continuar200 depois de logout.
    },
    async getClaims(token) { assert.equal(token, TOKEN[label]); track('claims', { label }); return { data: { claims: { sub: ID, session_id: options.badClaimsSid ? SID[label === 'A' ? 'B' : 'A'] : SID[label] } }, error: null }; },
    admin: { async signOut(token, mode) { assert.equal(token, TOKEN[label]); track('logout', { label, mode }); return options.errorAt === scope.phase ? { error: { status: 503, message: TOKEN.A } } : { error: null }; } }
  } }]));
  const checkpoint = async (name, own) => {
    checkpoints.push({ name, own });
    if (name === 'creation') {
      assert.equal(scope.identity.authId, null); assert.equal(createdInRam, false);
      assert.equal(calls.some(call => call.kind === 'verify'), false);
      assert.equal(own.createdAt, user.created_at); assert.equal('email' in own, false);
      return options.missingCreationReceipt ? undefined : { ...creationReceipt(scope, own, NOW), ...(options.creationOverride ?? {}) };
    }
    const counts = options.counts?.[name] ?? ({ baseline: { A: 1, B: 1 }, postBan: { A: 1, B: 1 }, postLocal: { A: 0, B: 1 }, postGlobal: { A: 0, B: 0 } })[name];
    return { ...own, checkedAt: NOW, counts, totalOwnSessions: counts.A + counts.B, ...(options.receiptOverride ?? {}), extraIgnored: TOKEN.A };
  };
  const run = () => executarEnsaioLogout({ scope, policy, admin, clients, checkpoint, clock: () => NOW,
    persist: (s, p) => saved.push(JSON.stringify({ scope: s, proof: p })) });
  return { scope, calls, saved, checkpoints, run };
}

test('preparo tem1identidade própria e nenhum AuthID/sessão/perfil/grant criado', () => {
  const scope = prepararEscopoLogout('a'.repeat(40), 'b'.repeat(40), NOW);
  assert.equal(scope.identity.authId, null); assert.equal(scope.identity.authCreated, false);
  assert.equal(scope.identity.email, `permissoes-${scope.identity.nonce}@example.invalid`);
  assert.equal(scope.expires - scope.createdAt, 3_600_000);
  assert.deepEqual(scope.rootReceipts, {}); assert.equal(scope.executionStartedAt, null);
});
test('fetch isolado oculta exceção raw antesdoSDK semretry e preserva resposta HTTP', async () => {
  let calls = 0;
  await assert.rejects(() => fetchAuthSanitizado('fixture', {}, async () => { calls++; throw Error(TOKEN.A); }), error => {
    assert.equal(error.message, 'TRANSPORTE_AUTH_NAO_CONFIRMADO'); assert.equal(error.stack, undefined); assert.equal(error.cause, undefined); return true;
  });
  assert.equal(calls, 1);
  const response = new Response('fixture', { status: 503 });
  assert.equal(await fetchAuthSanitizado('fixture', {}, async () => response), response);
});
test('sequência completa observa getUserA200 e comprova seletividade apenas por recibos Root', async () => {
  const f = fixture(), p = await f.run();
  assert.equal(p.outcome, 'SELETIVIDADE_CONFIRMADA_POR_RECIBOS_ROOT');
  assert.equal(p.observations.POST_LOCAL_A.user.state, 'valido');
  assert.equal(p.observations.POST_LOCAL_A.claims.verified, true);
  assert.equal(p.cleanup.apiConfirmed, true); assert.equal(p.cleanup.independentMcpConfirmed, false);
  assert.deepEqual(f.calls.filter(c => c.kind === 'logout').map(c => c.params), [{ label: 'A', mode: 'local' }, { label: 'B', mode: 'global' }]);
  assert.deepEqual(f.calls.filter(c => c.kind === 'ban').map(c => c.params.ban_duration), ['1s', 'none']);
  assert.deepEqual(f.checkpoints.map(c => c.name), ['creation', 'baseline', 'postBan', 'postLocal', 'postGlobal']);
  assert.equal(f.calls.at(-1).kind, 'delete'); assert.equal(f.calls.at(-1).params.id, ID);
});
test('nenhum JWT/tokenhash/refresh/cookie/SIDcru persiste mesmo se stdin contém campos extras', async () => {
  const f = fixture(); await f.run(); const serialized = f.saved.join('\n');
  for (const secret of [...Object.values(TOKEN), HASH, 'fixture-refresh-secret', ...Object.values(SID)]) assert.equal(serialized.includes(secret), false);
  assert.equal(serialized.includes(TAGS.A), true); assert.equal(serialized.includes(ID), true);
});
for (const authClockOffset of [-60_000, 60_000]) test(`created_at factual${authClockOffset}ms não depende do relógio local`, async () => {
  const f = fixture({ authClockOffset }), p = await f.run();
  assert.equal(p.outcome, 'SELETIVIDADE_CONFIRMADA_POR_RECIBOS_ROOT');
  assert.equal(p.creationReceipt.createdAt, new Date(NOW + authClockOffset).toISOString());
  assert.equal(f.checkpoints.filter(c => c.name === 'creation').length, 1);
});
test('sem recibo de criação não promove ID nem verificaOTP/limpa placeholder/reprovisiona', async () => {
  const f = fixture({ missingCreationReceipt: true }), p = await f.run();
  assert.equal(p.outcome, 'FALHA_REQUER_RECONCILIACAO'); assert.equal(f.scope.phase, 'RECONCILIAR');
  assert.equal(f.scope.identity.authId, null); assert.equal(p.cleanup.apiConfirmed, false);
  assert.deepEqual(f.calls.map(call => call.kind), ['link']); assert.equal(p.creationResponsePending, 'A');
});
for (const creationOverride of [{ authCollisions: 0 }, { authId: SID.A }, { sourceTree: 'e'.repeat(40) }, { preflightHash: 'e'.repeat(64) }, { createdAt: new Date(NOW + 1).toISOString() }, { checkedAt: NOW + 1 }, { baselineHash: 'f'.repeat(64) }]) {
  test(`recibo criação rejeitado${Object.keys(creationOverride)[0]} bloqueiaantesVERIFY`, async () => {
    const f = fixture({ creationOverride }), p = await f.run();
    assert.equal(p.outcome, 'FALHA_REQUER_RECONCILIACAO'); assert.equal(f.scope.identity.authId, null);
    assert.deepEqual(f.calls.map(call => call.kind), ['link']); assert.equal(p.cleanup.apiConfirmed, false);
    assert.equal(p.creationReceipt, undefined);
  });
}
for (const counts of [{ A: 0, B: 0 }, { A: 1, B: 0 }, { A: 0, B: 1 }]) {
  test(`ban observado${JSON.stringify(counts)} não provoca relogin/logout/novas sessões`, async () => {
    const f = fixture({ counts: { postBan: counts } }), p = await f.run();
    assert.equal(p.outcome, 'BAN_OBSERVADO_LOCAL_NAO_TESTAVEL');
    assert.equal(f.calls.filter(c => c.kind === 'logout').length, 0);
    assert.equal(f.calls.filter(c => c.kind === 'link').length, 2);
    assert.equal(p.cleanup.apiConfirmed, true);
  });
}
test('se local não provarA0B1 não chama global e não repete local', async () => {
  const f = fixture({ counts: { postLocal: { A: 1, B: 1 } } }), p = await f.run();
  assert.equal(p.outcome, 'LOCAL_OBSERVADO_SELETIVIDADE_NAO_COMPROVADA');
  assert.deepEqual(f.calls.filter(c => c.kind === 'logout').map(c => c.params.mode), ['local']);
});
test('global com sessão residual não declara limpeza de sessões comprovada', async () => {
  const f = fixture({ counts: { postGlobal: { A: 0, B: 1 } } }), p = await f.run();
  assert.equal(p.outcome, 'GLOBAL_OBSERVADO_LIMPEZA_SESSOES_NAO_COMPROVADA');
});
for (const option of ['invalidScope', 'invalidPreflight']) test(`${option} antes1ºefeito`, async () => {
  const f = fixture({ [option]: true }), p = await f.run(); assert.equal(p.failureCode, 'ESCOPO_NAO_INICIAVEL'); assert.equal(f.calls.length, 0);
});
test('reinício com started jamais cria nem DELETEplaceholder', async () => {
  const f = fixture(); f.scope.executionStartedAt = NOW - 1; const p = await f.run();
  assert.equal(p.failureCode, 'ESCOPO_NAO_INICIAVEL'); assert.equal(f.calls.length, 0);
});
test('perda da resposta do1ºgenerateLink exige Rootreconciliar emailOWN; não inventaID', async () => {
  const f = fixture({ throwAt: 'LINK_A' }), p = await f.run();
  assert.equal(p.failureCode, 'FALHA_NAO_CLASSIFICADA');
  assert.equal(p.cleanup.failureCode, 'IDENTIDADE_NAO_CONFIRMADA_RECONCILIAR_OWN_EMAIL');
  assert.equal(f.scope.phase, 'RECONCILIAR'); assert.equal(p.cleanup.apiConfirmed, false);
  assert.equal(p.creationResponsePending, 'A');
  assert.equal(f.calls.filter(c => c.kind === 'delete').length, 0);
  assert.equal(JSON.stringify(p).includes(TOKEN.A), false);
});
test('perda da2ªresposta continua ambígua mesmo apósDELETEdoIDconhecido', async () => {
  const f = fixture({ throwAt: 'LINK_B' }), p = await f.run();
  assert.equal(p.outcome, 'FALHA_REQUER_RECONCILIACAO'); assert.equal(p.creationResponsePending, 'B');
  assert.equal(p.cleanup.apiConfirmed, true); assert.equal(p.cleanup.independentMcpConfirmed, false);
  assert.deepEqual(f.calls.filter(c => c.kind === 'delete').map(c => c.params.id), [ID]);
});
test('ID próprio conhecido com hash ausente é limpo sem verificarOTP', async () => {
  const f = fixture({ missingHash: true }), p = await f.run();
  assert.equal(p.cleanup.apiConfirmed, true); assert.equal(f.calls.filter(c => c.kind === 'verify').length, 0);
});
test('segunda resposta não pode trocar identidade; sóIDjáconfirmado é apagado', async () => {
  const f = fixture({ wrongSecondUser: true }), p = await f.run();
  assert.equal(p.failureCode, 'LINK_IDENTIDADE_INCOERENTE');
  assert.deepEqual(f.calls.filter(c => c.kind === 'delete').map(c => c.params.id), [ID]);
});
test('SID de claims não correlacionado falha antesban', async () => {
  const f = fixture({ badClaimsSid: true }), p = await f.run();
  assert.equal(p.outcome, 'BASELINE_AUTH_NAO_CONFIRMADA'); assert.equal(f.calls.some(c => c.kind === 'ban'), false);
  assert.deepEqual(f.checkpoints.map(c => c.name), ['creation', 'baseline']);
});
test('single-session observado depois2verify não tenta3ªsessão ouban', async () => {
  const f = fixture({ counts: { baseline: { A: 0, B: 1 } }, userUnavailable: 'BASELINE_USER_A' }), p = await f.run();
  assert.equal(p.outcome, 'PRECONDICAO_DUAS_SESSOES_NAO_ATENDIDA');
  assert.equal(f.calls.filter(c => c.kind === 'verify').length, 2); assert.equal(f.calls.some(c => c.kind === 'ban'), false);
  assert.equal(p.observations.BASELINE_A.user.state, 'indisponivel'); assert.equal(p.observations.BASELINE_B.user.state, 'valido');
  assert.equal(p.cleanup.apiConfirmed, true);
});
test('claims válidas e2sessões não substituem getUser fresco inicial', async () => {
  const f = fixture({ userUnavailable: 'BASELINE_USER_A' }), p = await f.run();
  assert.equal(p.outcome, 'BASELINE_AUTH_NAO_CONFIRMADA'); assert.equal(p.observations.BASELINE_A.claims.verified, true);
  assert.equal(f.calls.some(c => c.kind === 'ban'), false); assert.equal(p.cleanup.apiConfirmed, true);
});
for (const option of ['errorAt', 'throwAt']) test(`local indeterminado${option} consultaMCP mas não repete/nãoglobal`, async () => {
  const f = fixture({ [option]: 'LOCAL_A' }), p = await f.run();
  assert.equal(p.outcome, 'LOCAL_INDETERMINADO_SEM_REPETICAO'); assert.equal(p.logoutLocalApi.confirmed, false);
  assert.deepEqual(f.checkpoints.map(c => c.name), ['creation', 'baseline', 'postBan', 'postLocal']);
  assert.equal(f.calls.filter(c => c.kind === 'logout').length, 1); assert.equal(p.cleanup.apiConfirmed, true);
});
test('erro ban sanitizado não dispara unban/retry/global e limpa ownAuth', async () => {
  const f = fixture({ errorAt: 'BAN' }), p = await f.run();
  assert.equal(p.failureCode, 'BAN_NAO_CONFIRMADO'); assert.equal(f.calls.some(c => c.phase === 'UNBAN'), false);
  assert.equal(p.cleanup.apiConfirmed, true); assert.equal(JSON.stringify(p).includes(TOKEN.A), false);
});
test('indisponibilidade observacional apósban não é declarada revogação', async () => {
  const f = fixture({ userUnavailable: 'POST_BAN_USER_A' }), p = await f.run();
  assert.equal(p.observations.POST_BAN_A.user.state, 'indisponivel'); assert.equal(p.observations.POST_BAN_A.user.status, 503);
  assert.equal(p.outcome, 'SELETIVIDADE_CONFIRMADA_POR_RECIBOS_ROOT');
});
test('DELETEerro permanece não confirmado e exige MCP independente', async () => {
  const f = fixture({ deleteError: true }), p = await f.run(); assert.equal(p.cleanup.apiConfirmed, false);
  assert.equal(p.cleanup.failureCode, 'DELETE_AUTH_NAO_CONFIRMADO'); assert.equal(p.cleanup.independentMcpConfirmed, false);
});
for (const override of [{ counts: { A: 2, B: 0 }, totalOwnSessions: 2 }, { checkedAt: NOW - 300_001 }, { checkedAt: NOW + 1 }, { scopeHash: 'wrong' }, { authId: SID.A }, { sidTags: { A: TAGS.B, B: TAGS.A } }, { totalOwnSessions: 0 }]) {
  test(`snapshot inválido${JSON.stringify(override)} bloqueia antesban`, async () => {
    const f = fixture({ receiptOverride: override }), p = await f.run();
    assert.equal(p.failureCode, 'SNAPSHOT_ROOT_INVALIDO'); assert.equal(f.calls.some(c => c.kind === 'ban'), false);
    assert.equal(p.cleanup.apiConfirmed, true);
  });
}
test('snapshot expira com escopo e correlação de sessão não pode ser trocada', () => {
  const f = fixture(); f.scope.identity.authId = ID;
  const receipt = { scopeHash: HASH_SCOPE, checkedAt: NOW, authId: ID, sidTags: TAGS, counts: { A: 1, B: 1 }, totalOwnSessions: 2 };
  assert.equal(validarSnapshotLogout(receipt, f.scope, HASH_SCOPE, TAGS, NOW), true);
  assert.equal(validarSnapshotLogout(receipt, f.scope, HASH_SCOPE, TAGS, f.scope.expires), false);
});

function recoveryFixture(options = {}) {
  const scope = prepararEscopoLogout('a'.repeat(40), 'b'.repeat(40), NOW);
  scope.executionStartedAt = NOW; scope.phase = 'RECONCILIAR';
  const receipt = { scopeHash: HASH_SCOPE, checkedAt: NOW + 4_000_000, candidateId: ID, email: scope.identity.email, createdAt: new Date(NOW + 1).toISOString(), executionStartedAt: NOW,
    authCollisions: 1, publicCollisions: 0, profileCollisions: 0, grantsCollisions: 0, ...(options.receipt ?? {}) };
  const calls = [], saved = [];
  const user = { id: ID, email: scope.identity.email, created_at: receipt.createdAt, user_metadata: { private: TOKEN.A }, ...(options.user ?? {}) };
  let read = false;
  const policy = {
    prepararLimpezaReconciliadaLogout(s, r, now) {
      assert.equal(r.authCollisions, 1); assert.equal(r.publicCollisions, 0); assert.equal(r.profileCollisions, 0); assert.equal(r.grantsCollisions, 0);
      assert.equal(r.email, s.identity.email); assert.equal(r.executionStartedAt, s.executionStartedAt);
      assert.equal(r.candidateId, ID); assert.ok(r.checkedAt > now - 300_000 && r.checkedAt <= now);
      s.cleanupStartedAt = now; s.cleanupExpiresAt = now + 600_000; s.recoveryReceipt = r;
    },
    confirmarIdentidadeLimpezaLogout(s, u) {
      assert.equal(read, true); assert.equal(u.id, receipt.candidateId); assert.equal(u.email, receipt.email);
      assert.equal(Date.parse(u.created_at), Date.parse(receipt.createdAt)); assert.ok(Date.parse(u.created_at) >= s.executionStartedAt);
      s.identity.authId = u.id; s.identity.authCreated = true; s.phase = 'CLEANUP';
    }
  };
  const admin = { auth: { admin: {
    async getUserById(id) { calls.push(['get', id]); read = true; if (options.getThrow) throw Error(TOKEN.A); return { data: { user }, error: options.getError ? { message: TOKEN.A } : null }; },
    async deleteUser(id) { calls.push(['delete', id]); return { error: options.deleteError ? { message: TOKEN.A } : null }; }
  } } };
  return { scope, receipt, calls, saved, admin, run: activate => reconciliarAuthLogout({ scope, receipt, policy, admin, activate, clock: () => NOW + 4_000_000, persist: (s, p) => saved.push(JSON.stringify({ s, p })) }) };
}
test('recuperação apósexpiração usa1GETprovider/1DELETEown, semmudarTTLoriginal ouprovarMCP', async () => {
  const f = recoveryFixture(), before = f.scope.expires, p = await f.run();
  assert.deepEqual(f.calls, [['get', ID], ['delete', ID]]); assert.equal(f.scope.expires, before);
  assert.equal(p.providerIdentityConfirmed, true); assert.equal(p.cleanup.apiConfirmed, true); assert.equal(p.cleanup.independentMcpConfirmed, false);
  assert.equal(f.saved.join('\n').includes(TOKEN.A), false); assert.equal(f.scope.cleanupExpiresAt - f.scope.cleanupStartedAt, 600_000);
});
test('boot recovery sóapósarmar/persistircap; nenhumaI/Oocorreantesactivate', async () => {
  const f = recoveryFixture();
  const p = await f.run(async () => {
    assert.equal(f.saved.length, 1); assert.deepEqual(f.calls, []);
    assert.equal(f.scope.recoveryReceipt.candidateId, ID); assert.equal(f.scope.cleanupExpiresAt, NOW + 4_600_000);
    return f.admin;
  });
  assert.equal(p.cleanup.apiConfirmed, true);
});
for (const receipt of [{ authCollisions: 0 }, { publicCollisions: 1 }, { profileCollisions: 1 }, { grantsCollisions: 1 }, { candidateId: SID.A }, { checkedAt: NOW }]) {
  test(`recoveryRootinsuficiente${JSON.stringify(receipt)} nãoautorizaGET/DELETE`, async () => {
    const f = recoveryFixture({ receipt }), p = await f.run(); assert.equal(p.outcome, 'RECONCILIACAO_PENDENTE');
    assert.deepEqual(f.calls, []); assert.equal(p.cleanup.apiConfirmed, false); assert.equal(f.scope.phase, 'RECONCILIAR');
  });
}
for (const user of [{ id: SID.A }, { email: 'other@example.invalid' }, { created_at: new Date(NOW - 1).toISOString() }]) {
  test(`providerincoerente${Object.keys(user)[0]} nãoautorizaDELETE`, async () => {
    const f = recoveryFixture({ user }), p = await f.run(); assert.deepEqual(f.calls, [['get', ID]]);
    assert.equal(p.providerIdentityConfirmed, false); assert.equal(p.cleanup.apiConfirmed, false); assert.equal(f.scope.identity.authId, null);
  });
}
for (const option of ['getThrow', 'getError']) test(`recovery${option} perdida/erro permanecependente semretry`, async () => {
  const f = recoveryFixture({ [option]: true }), p = await f.run(); assert.deepEqual(f.calls, [['get', ID]]);
  assert.equal(p.outcome, 'RECONCILIACAO_PENDENTE'); assert.equal(JSON.stringify(p).includes(TOKEN.A), false);
});
test('recoveryDELETEindeterminado não é declarado cleanupnemrepete', async () => {
  const f = recoveryFixture({ deleteError: true }), p = await f.run(); assert.deepEqual(f.calls, [['get', ID], ['delete', ID]]);
  assert.equal(p.providerIdentityConfirmed, true); assert.equal(p.cleanup.apiConfirmed, false); assert.equal(p.outcome, 'RECONCILIACAO_PENDENTE');
});

test('SDK instalado + policy real: transporte inteiramente fake e25requests exatos semfallback', async () => {
  const policy = await import('../dev-safety/logout-auth-policy.mjs');
  const { createClient } = await import('@supabase/supabase-js');
  const scope = prepararEscopoLogout('a'.repeat(40), 'b'.repeat(40));
  scope.preflight = { scopeHash: policy.logoutAuthScopeHash(scope), checkedAt: Date.now(), baselineHash: 'c'.repeat(64), schemaHash: 'd'.repeat(64), authCollisions: 0, publicCollisions: 0, sessionsCollisions: 0 };
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const jwt = payload => `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.${Buffer.alloc(32).toString('base64url')}`;
  const anon = jwt({ ref: policy.LOGOUT_AUTH_PROJECT, role: 'anon' });
  const service = jwt({ ref: policy.LOGOUT_AUTH_PROJECT, role: 'service_role' });
  const env = { NODE_ENV: 'development', LEBEBE_ENV: 'development', LEBEBE_EXTERNAL_MODE: 'blocked', LEBEBE_EXPECTED_SUPABASE_REF: policy.LOGOUT_AUTH_PROJECT,
    LEBEBE_LOGOUT_AUTH_ESCOPO: policy.LOGOUT_AUTH_FILE, NEXT_PUBLIC_SUPABASE_URL: policy.LOGOUT_AUTH_ORIGIN,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: service };
  const user = { id: ID, email: scope.identity.email, aud: 'authenticated', created_at: new Date(Date.now() + 60_000).toISOString() };
  const nativeShapeTokens = Object.fromEntries(['A', 'B'].map(label => [label, jwt({ iss: policy.LOGOUT_AUTH_ORIGIN + '/auth/v1', sub: ID, role: 'authenticated', session_id: SID[label], exp: Math.floor(Date.now() / 1000) + 3600 })]));
  const transport = [];
  const fakeFetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    policy.consumirLogoutAuthRequest(url, { method: init.method ?? 'GET', headers: init.headers, body: init.body, logoutScope: scope }, env);
    transport.push({ phase: scope.phase, method: init.method ?? 'GET', path: url.pathname + url.search });
    let body;
    if (url.pathname.endsWith('/generate_link')) body = { ...user, hashed_token: scope.phase === 'LINK_A' ? 'a'.repeat(64) : 'b'.repeat(64), verification_type: 'magiclink' };
    else if (url.pathname.endsWith('/verify')) {
      const label = scope.phase.at(-1);
      body = { user, access_token: nativeShapeTokens[label], refresh_token: 'fixture-refresh-' + label, expires_in: 3600, token_type: 'bearer' };
    } else body = user;
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: fakeFetch } };
  const admin = createClient(scope.origin, service, options);
  const clients = Object.fromEntries(['A', 'B'].map(label => [label, createClient(scope.origin, anon, options)]));
  const saved = [];
  const proof = await executarEnsaioLogout({ scope, policy, admin, clients, persist: (s, p) => saved.push(JSON.stringify({ s, p })),
    checkpoint: async (name, own) => {
      if (name === 'creation') return creationReceipt(scope, own, Date.now());
      const counts = { baseline: { A: 1, B: 1 }, postBan: { A: 1, B: 1 }, postLocal: { A: 0, B: 1 }, postGlobal: { A: 0, B: 0 } }[name];
      return { ...own, checkedAt: Date.now(), counts, totalOwnSessions: counts.A + counts.B };
    } });
  assert.equal(proof.failureCode, undefined, JSON.stringify(proof));
  assert.equal(proof.outcome, 'SELETIVIDADE_CONFIRMADA_POR_RECIBOS_ROOT');
  assert.equal(proof.cleanup.apiConfirmed, true);
  assert.equal(transport.length, 25); //16GET(user+fallbackclaims) +9escritasAuth.
  assert.equal(transport.filter(call => call.path === '/auth/v1/user').length, 16);
  assert.deepEqual(transport.filter(call => call.phase === 'LOCAL_A' || call.phase === 'GLOBAL_B').map(call => call.path), ['/auth/v1/logout?scope=local', '/auth/v1/logout?scope=global']);
  for (const secret of [...Object.values(nativeShapeTokens), 'a'.repeat(64), 'b'.repeat(64), ...Object.values(SID), anon, service]) {
    assert.equal(saved.join('\n').includes(secret), false);
  }
});

test('SDK+policy reais recovery expired: somenteGETcandidate+DELETE apósreply, backendfake', async () => {
  const policy = await import('../dev-safety/logout-auth-policy.mjs');
  const { createClient } = await import('@supabase/supabase-js');
  const scope = prepararEscopoLogout('c'.repeat(40), 'd'.repeat(40), Date.now() - 3_700_000);
  scope.executionStartedAt = scope.createdAt + 1000; scope.phase = 'RECONCILIAR';
  scope.preflight = { scopeHash: policy.logoutAuthScopeHash(scope), checkedAt: scope.executionStartedAt - 1, baselineHash: 'c'.repeat(64), schemaHash: 'd'.repeat(64), authCollisions: 0, publicCollisions: 0, sessionsCollisions: 0 };
  const receipt = { scopeHash: policy.logoutAuthScopeHash(scope), checkedAt: Date.now(), candidateId: ID, email: scope.identity.email,
    createdAt: new Date(scope.executionStartedAt + 1).toISOString(), executionStartedAt: scope.executionStartedAt, authCollisions: 1, publicCollisions: 0, profileCollisions: 0, grantsCollisions: 0 };
  const user = { id: ID, email: scope.identity.email, created_at: receipt.createdAt };
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const key = role => `${encode({ alg: 'HS256' })}.${encode({ ref: policy.LOGOUT_AUTH_PROJECT, role })}.fixture`;
  const env = { NODE_ENV: 'development', LEBEBE_ENV: 'development', LEBEBE_EXTERNAL_MODE: 'blocked', LEBEBE_EXPECTED_SUPABASE_REF: policy.LOGOUT_AUTH_PROJECT,
    LEBEBE_LOGOUT_AUTH_ESCOPO: policy.LOGOUT_AUTH_FILE, NEXT_PUBLIC_SUPABASE_URL: policy.LOGOUT_AUTH_ORIGIN,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: key('anon'), SUPABASE_SERVICE_ROLE_KEY: key('service_role') };
  const calls = [];
  const admin = createClient(scope.origin, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: {
    fetch: async (input, init = {}) => {
      const url = new URL(typeof input === 'string' ? input : input.url);
      policy.consumirLogoutAuthRequest(url, { method: init.method ?? 'GET', headers: init.headers, body: init.body, logoutScope: scope }, env);
      calls.push({ method: init.method ?? 'GET', path: url.pathname });
      return new Response(JSON.stringify(user), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
  } });
  const immutableExpires = scope.expires;
  const proof = await reconciliarAuthLogout({ scope, receipt, policy, admin, persist: () => {} });
  assert.equal(proof.failureCode, undefined, JSON.stringify(proof));
  assert.equal(proof.providerIdentityConfirmed, true); assert.equal(proof.cleanup.apiConfirmed, true);
  assert.deepEqual(calls, [{ method: 'GET', path: '/auth/v1/admin/users/' + ID }, { method: 'DELETE', path: '/auth/v1/admin/users/' + ID }]);
  assert.equal(scope.expires, immutableExpires); assert.equal(proof.cleanup.independentMcpConfirmed, false);
});
