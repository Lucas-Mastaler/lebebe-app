import test from 'node:test';
import assert from 'node:assert/strict';
import {prepararManifestoAmpliacoes,executarPassosAmpliacoes,renderizarSQLAmpliacoes,diagnosticoAmpliacoes,main} from './homologar-ampliacoes-auth.mjs';
import {AMPLIACOES_FILE,AMPLIACOES_FLAG,AMPLIACOES_PROJECT,ampliacoesScopeHash,ampliacoesRequestAllowed,ampliacoesScopeValid,passosAmpliacoes,dadosPlanejados} from '../dev-safety/ampliacoes-auth-policy.mjs';
const env={NODE_ENV:'development',LEBEBE_ENV:'development',LEBEBE_EXTERNAL_MODE:'blocked',LEBEBE_EXPECTED_SUPABASE_REF:AMPLIACOES_PROJECT,LEBEBE_PERFIS_EDITOR:'true',
 [AMPLIACOES_FLAG]:AMPLIACOES_FILE,LEBEBE_PERMISSOES_ESCOPO:AMPLIACOES_FILE,NEXT_PUBLIC_SUPABASE_URL:`https://${AMPLIACOES_PROJECT}.supabase.co`};
const ref='2026-12-10T12:00:00.000Z';
function setup(){let n=1;const now=Date.now(),s=prepararManifestoAmpliacoes(now-1000,()=>`00000000-0000-4000-8000-${String(n++).padStart(12,'0')}`);
 s.preflight={scopeHash:ampliacoesScopeHash(s),checkedAt:now-100,schemaHash:'a'.repeat(32),baselineHash:'b'.repeat(32),otherActiveSuperadmins:1,publicCollisions:0,authCollisions:0,auditCollisions:0,profileCollisions:0,windowCollisions:0,linkCollisions:0,reservasCollisions:0};
 s.setupConfirmed=true;s.executionStartedAt=now-1;s.stage='HTTP_EM_CURSO';s.actors.forEach(a=>{a.authCreated=true;a.generation='confirmado';});return s;}
function resposta(s,p){
 if(p.expected!==200)return{ok:false,...(p.expected===409?{conflito:true}:{})};
 const rev={sa_ler:0,sa_criar:1,sa_alterar:2,sa_reconciliar:2,sa_expirar:3,sa_ler_expirada:3,sa_revogar:4,sa_repetir_revogar:4}[p.step];
 const data=dadosPlanejados(ref),jdata=rev===1?data.criar:rev===2?data.alterar:data.expirar;
 const row={...jdata,id:s.windowId,horaInicio:jdata.horaInicio+':00',horaFim:jdata.horaFim+':00',timezone:'America/Sao_Paulo',ativo:rev<4,contratoTemporalCompleto:true,
  autorizadorId:s.actors[0].operationalId,autorizadoEm:ref,revogadoEm:rev===4?ref:null,vigente:rev<3};
 return{ok:true,snapshot:{usuarioId:s.actors[1].operationalId,usuarioAtivo:true,perfilAtivo:true,referencia:ref,revisao:String(rev).repeat(64),janelas:rev===0?[]:[row]}};
}
const sessions=new Map([['sa','fixture-sa'],['alvo','fixture-alvo']]);
test('14HTTP inteiros em RAM: cada request passa guard, snapshots/revisões/dados próprios conferidos',async()=>{
 const s=setup(),before=structuredClone(s.actors),receipt=structuredClone(s.preflight),writes=[];let calls=0;
 await executarPassosAmpliacoes(s,value=>writes.push(structuredClone(value)),sessions,async(url,options)=>{
  const p=passosAmpliacoes(s)[calls++];assert.equal(writes.at(-1).pendingHttpStep,p.step);
  assert.equal(ampliacoesRequestAllowed(new URL(url),{...options,ampliacoesScope:writes.at(-1)},env),true,p.step);
  return new Response(JSON.stringify(resposta(s,p)),{status:p.expected});
 });
 assert.equal(calls,14);assert.equal(s.stage,'HTTP_CONFIRMADO');assert.equal(s.httpOutcome,'confirmado');assert.equal(s.httpResults.every(r=>r.accepted),true);
 assert.deepEqual(s.actors,before);assert.deepEqual(s.preflight,receipt);assert.equal(s.revisions.R4,'4'.repeat(64));
 assert.equal(/access_token|refresh_token|fixture-sa|fixture-alvo/.test(JSON.stringify(writes)),false);
 await assert.rejects(()=>executarPassosAmpliacoes(s,()=>{},sessions,async()=>{throw Error('replay');}),/estado_http_nao_confirmado/);
});
test('falha antes/resposta perdida não repete request e conserva passo pendente para Root',async()=>{
 const s=setup();let calls=0;
 await assert.rejects(()=>executarPassosAmpliacoes(s,()=>{},sessions,async()=>{calls++;throw new TypeError('TOKEN_PRIVADO',{cause:{code:'ECONNREFUSED'}});}),/http_transporte/);
 assert.equal(calls,1);assert.equal(s.pendingHttpStep,'anon_get');assert.equal(s.httpResults.length,0);
 assert.deepEqual(s.failureDiagnostic,{fase:'http_fetch',nome:'TypeError',codigo:'ECONNREFUSED'});assert.equal(JSON.stringify(s).includes('TOKEN_PRIVADO'),false);
});
test('JSON não confirmado não guarda resposta bruta nem tenta segundo request',async()=>{
 const s=setup();let calls=0;await assert.rejects(()=>executarPassosAmpliacoes(s,()=>{},sessions,async()=>{calls++;return new Response('TOKEN_PRIVADO',{status:401});}),/http_json/);
 assert.equal(calls,1);assert.equal(s.failureDiagnostic.fase,'http_json');assert.equal(JSON.stringify(s).includes('TOKEN_PRIVADO'),false);
});
test('DTO sintaticamente ok com janela errada não autoriza próximo comando',async()=>{
 const s=setup();let calls=0;await assert.rejects(()=>executarPassosAmpliacoes(s,()=>{},sessions,async()=>{
  const p=passosAmpliacoes(s)[calls++],body=resposta(s,p);if(p.step==='sa_criar')body.snapshot.janelas[0].id='00000000-0000-4000-8000-000000000099';
  return new Response(JSON.stringify(body),{status:p.expected});
 }),/snapshot_nao_confirmado/);assert.equal(calls,6);
});
test('expirada precisa vir vigente=false e data realmente salva, sem fabricar relógio',async()=>{
 for(const mutate of [j=>j.vigente=true,j=>j.vigenciaFim='2099-12-31']){
  const s=setup();let calls=0;await assert.rejects(()=>executarPassosAmpliacoes(s,()=>{},sessions,async()=>{
   const p=passosAmpliacoes(s)[calls++],body=resposta(s,p);if(p.step==='sa_expirar')mutate(body.snapshot.janelas[0]);
   return new Response(JSON.stringify(body),{status:p.expected});
  }),/nao_confirmad/);assert.equal(calls,10);
 }
});
for(const step of ['sa_criar','sa_alterar','sa_reconciliar'])test(`fase vigente ${step} não aceita vigente=false (inclusive virada BRT)`,async()=>{
 const s=setup();let calls=0;await assert.rejects(()=>executarPassosAmpliacoes(s,()=>{},sessions,async()=>{
  const p=passosAmpliacoes(s)[calls++],body=resposta(s,p);if(p.step===step)body.snapshot.janelas[0].vigente=false;
  return new Response(JSON.stringify(body),{status:p.expected});
 }),/vigencia_nao_confirmada/);assert.equal(s.httpResults.at(-1).step,step);
});
test('stale409 só aceita conflito verdadeiro e não ressubmete comando',async()=>{
 const s=setup();let calls=0;await assert.rejects(()=>executarPassosAmpliacoes(s,()=>{},sessions,async()=>{
  const p=passosAmpliacoes(s)[calls++],body=resposta(s,p);if(p.step==='sa_stale')delete body.conflito;
  return new Response(JSON.stringify(body),{status:p.expected});
 }),/http_resultado_divergente/);assert.equal(calls,8);
});
test('interrupção antes do transporte impede qualquer request',async()=>{let calls=0;await assert.rejects(()=>executarPassosAmpliacoes(setup(),()=>{},sessions,async()=>calls++,()=>true),/interrompido/);assert.equal(calls,0);});
test('escopo expirado/setup ausente/sem Auth completos rejeita antes do I/O',async()=>{
 for(const mutate of [s=>s.expires=Date.now()-1,s=>s.setupConfirmed=false,s=>{s.actors[0].authCreated=false;s.actors[0].generation='reservado';}]){
  const s=setup();mutate(s);let calls=0;await assert.rejects(()=>executarPassosAmpliacoes(s,()=>{},sessions,async()=>calls++),/estado_http_nao_confirmado/);assert.equal(calls,0);
 }
});
test('renderer só prepara marcador único e escapa aspas',()=>{const s=setup();s.note="fixture'";assert.equal(renderizarSQLAmpliacoes("select '__AMPLIACOES_SCOPE_JSON__'",s).includes("fixture''"),true);assert.throws(()=>renderizarSQLAmpliacoes('select1',s));});
test('CLI incompleta recusa antes de ler env/chaves/candidato',async()=>{await assert.rejects(()=>main([]),/fase_ou_argumentos_invalidos/);});
test('diagnóstico da policy nova usa namespace fixo e não persiste mensagens arbitrárias',()=>{
 assert.deepEqual(diagnosticoAmpliacoes(new Error('DEV: requisicao fora do escopo Ampliacoes Auth HTTP'),'http_fetch'),{fase:'http_fetch',nome:'Error',codigo:'AMPLIACOES_GUARD_DENIED'});
 for(const message of ['constructor','TOKEN_PRIVADO','DEV: requisicao fora do escopo Ampliacoes Auth HTTP TOKEN_PRIVADO']){
  const d=diagnosticoAmpliacoes(new Error(message),'http_fetch');assert.equal(d.codigo,'UNKNOWN');assert.equal(JSON.stringify(d).includes('TOKEN_PRIVADO'),false);
 }
});
test('início/fim BRT derivam só referência DB, não relógio local',()=>{
 const d=dadosPlanejados('2026-12-10T01:00:00.000Z');assert.equal(d.criar.vigenciaInicio,'2026-12-09');assert.equal(d.alterar.vigenciaFim,'2026-12-10');assert.equal(d.expirar.vigenciaFim,'2026-12-08');
});
test('binding do recibo permite ID Auth confirmado e fixa perfil/janela/atores públicos',()=>{
 const s=setup(),before=ampliacoesScopeHash(s);
 s.actors[0].authId='00000000-0000-4000-8000-000000000099';assert.equal(ampliacoesScopeHash(s),before);
 assert.equal(ampliacoesScopeValid(s),true);
 s.windowId='00000000-0000-4000-8000-000000000098';assert.notEqual(ampliacoesScopeHash(s),before);
});
