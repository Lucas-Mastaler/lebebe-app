import test from 'node:test';
import assert from 'node:assert/strict';
import {assertAllowedRequest} from './policy.mjs';
import {reserveSyntheticAuthHash,reserveSyntheticAuthSession} from './synthetic-policy.mjs';
import {prepararManifestoAmpliacoes,iniciarCleanupAmpliacoes} from '../permissoes/homologar-ampliacoes-auth.mjs';
import {AMPLIACOES_PROJECT,AMPLIACOES_FLAG,AMPLIACOES_FILE,AMPLIACOES_IP,AMPLIACOES_UA,AMPLIACOES_ORIGIN,
 ampliacoesEnvironmentValid,ampliacoesScopeValid,ampliacoesScopeHash,ampliacoesRequestAllowed,dadosPlanejados,passosAmpliacoes} from './ampliacoes-auth-policy.mjs';
const now=Date.now(),id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const jwt=j=>'eyJ.'+Buffer.from(JSON.stringify(j)).toString('base64url')+'.fixture';
const env=()=>({NODE_ENV:'development',LEBEBE_ENV:'development',LEBEBE_EXTERNAL_MODE:'blocked',LEBEBE_EXPECTED_SUPABASE_REF:AMPLIACOES_PROJECT,
 LEBEBE_PERFIS_EDITOR:'true',LEBEBE_PERMISSOES_ESCOPO:AMPLIACOES_FILE,[AMPLIACOES_FLAG]:AMPLIACOES_FILE,
 NEXT_PUBLIC_SUPABASE_URL:`https://${AMPLIACOES_PROJECT}.supabase.co`,NEXT_PUBLIC_SUPABASE_ANON_KEY:'sb_publishable_fixture',SUPABASE_SERVICE_ROLE_KEY:jwt({ref:AMPLIACOES_PROJECT,role:'service_role'})});
function scope(stage='HTTP_EM_CURSO',step='sa_criar'){
 let n=1;const s=prepararManifestoAmpliacoes(now-1000,()=>id(n++));
 s.preflight={scopeHash:ampliacoesScopeHash(s),checkedAt:now-100,schemaHash:'a'.repeat(32),baselineHash:'b'.repeat(32),otherActiveSuperadmins:1,
  publicCollisions:0,authCollisions:0,auditCollisions:0,profileCollisions:0,windowCollisions:0,linkCollisions:0,reservasCollisions:0};
 s.setupConfirmed=true;s.stage=stage;s.executionStartedAt=now-1;
 if(stage==='HTTP_EM_CURSO'){
  s.actors.forEach(a=>{a.authCreated=true;a.generation='confirmado';});
  s.databaseReference='2026-12-10T12:00:00.000Z';s.plannedData=dadosPlanejados(s.databaseReference);
  s.revisions=Object.fromEntries([0,1,2,3,4].map(i=>['R'+i,String(i).repeat(64)]));
  const plan=passosAmpliacoes(s),index=plan.findIndex(p=>p.step===step);s.pendingHttpStep=step;
  s.httpResults=plan.slice(0,index).map(p=>({step:p.step,status:p.expected,expected:p.expected,accepted:true}));
 }
 return s;
}
const base=path=>new URL(`https://${AMPLIACOES_PROJECT}.supabase.co${path}`);
const service=()=>({apikey:env().SUPABASE_SERVICE_ROLE_KEY,authorization:'Bearer '+env().SUPABASE_SERVICE_ROLE_KEY,'content-type':'application/json','x-client-info':'supabase-js-node/2.93.3'});
const allowed=(s,url,opts,environment=env())=>ampliacoesRequestAllowed(url,{...opts,ampliacoesScope:s},environment,now);
function local(s){const p=passosAmpliacoes(s).find(p=>p.step===s.pendingHttpStep),headers={'user-agent':AMPLIACOES_UA,'x-forwarded-for':AMPLIACOES_IP};
 if(p.actor)headers.cookie='fixture_cookie';if(p.method==='PUT')headers['content-type']='application/json';
 return {url:new URL(`${AMPLIACOES_ORIGIN}/api/superadmin/usuarios/${s.actors[1].operationalId}/ampliacoes-horario`),options:{method:p.method,headers,...(p.method==='PUT'?{body:JSON.stringify(p.body)}:{})}};}
function rpc(s){const p=passosAmpliacoes(s).find(p=>p.step===s.pendingHttpStep);return{method:'POST',headers:service(),body:JSON.stringify({p_ator:s.actors[0].operationalId,p_usuario:s.actors[1].operationalId,p_operacao:p.body.operacao,p_janela:s.windowId,p_dados:p.body.dados,p_revisao_esperada:p.body.revisaoEsperada})};}

test('manifesto próprio tem dois atores reservados sem tokens/credenciais',()=>{let n=1;const s=prepararManifestoAmpliacoes(now,()=>id(n++));assert.equal(ampliacoesScopeValid(s,now),true);assert.deepEqual(s.actors.map(a=>a.kind),['sa','alvo']);assert.equal(/access_token|refresh_token|cookie|password/.test(JSON.stringify(s)),false);});
for(const patch of [{NODE_ENV:'production'},{VERCEL:'1',VERCEL_ENV:'preview'},{LEBEBE_PERFIS_EDITOR:'false'},{LEBEBE_OFFLINE_TEST:'1'},
 {[AMPLIACOES_FLAG]:''},{LEBEBE_PERMISSOES_ESCOPO:'outro'},{LEBEBE_ROLE_STATUS_AUTH_ESCOPO:''},{LEBEBE_CON001_CONCORRENCIA_ESCOPO:''},
 {LEBEBE_EXPECTED_SUPABASE_REF:'prod'},{NEXT_PUBLIC_SUPABASE_URL:'https://phsoawbdvhurroryfnok.supabase.co'}])test('ambiente nega '+JSON.stringify(patch),()=>{assert.equal(ampliacoesEnvironmentValid({...env(),...patch}),false);});
for(const [name,mutate] of [
 ['expired',s=>s.expires=now],['future',s=>s.createdAt=now+1],['TTL',s=>s.expires=s.createdAt+3600001],['purpose',s=>s.purpose='a7-role-status-auth-http'],
 ['candidate',s=>s.candidateCommit='a'.repeat(40)],['profile',s=>s.profile='invalido'],['extraActor',s=>s.actors.push({...s.actors[0]})],
 ['crossedIDs',s=>s.actors[0].authId=s.actors[1].operationalId],['duplicateEmail',s=>s.actors[0].email=s.actors[1].email],
 ['partialAuth',s=>{s.actors[0].authCreated=false;s.actors[0].generation='reservado';}],['tamperedDates',s=>s.plannedData.criar.vigenciaFim='2099-01-01'],
 ['badRevision',s=>s.revisions.R0='x'],['stageReset',s=>s.stage='PREPARADO'],
])test('escopo nega '+name,()=>{const s=scope();mutate(s);assert.equal(ampliacoesScopeValid(s,now),false);});
test('14 passos exatos de loopback passam e nenhum outro caminho é aceito',()=>{for(const p of passosAmpliacoes(scope())){const s=scope('HTTP_EM_CURSO',p.step),r=local(s);assert.equal(allowed(s,r.url,r.options),true,p.step);const bad=new URL(AMPLIACOES_ORIGIN+'/api/superadmin/usuarios');assert.equal(allowed(s,bad,r.options),false);}});
for(const [name,change] of [
 ['headerExtra',r=>r.options.headers.origin=AMPLIACOES_ORIGIN],['port',r=>r.url.port='3104'],['target',r=>r.url.pathname=r.url.pathname.replace('/usuarios/','/usuarios/outro/')],
 ['query',r=>r.url.search='?x=1'],['method',r=>r.options.method='PATCH'],['actorBody',r=>{const b=JSON.parse(r.options.body);b.ator=id(99);r.options.body=JSON.stringify(b);}],
 ['authorization',r=>r.options.headers.authorization='Bearer fixture'],['bodyExtra',r=>r.options.body='{}'],
])test('loopback recusa '+name,()=>{const s=scope(),r=local(s);change(r);assert.equal(allowed(s,r.url,r.options),false);});
test('anon não pode transportar cookie nem body disfarçado em GET',()=>{const s=scope('HTTP_EM_CURSO','anon_get'),r=local(s);r.options.headers.cookie='';assert.equal(allowed(s,r.url,r.options),false);delete r.options.headers.cookie;r.options.body='{}';assert.equal(allowed(s,r.url,r.options),false);});
test('GETs remotos permitem só duas projeções e IDs/emails próprios',()=>{const s=scope(),opts={method:'GET',headers:service()};
 for(const a of s.actors)assert.equal(allowed(s,base('/rest/v1/usuarios_permitidos?select=id,email,role,ativo&email=eq.'+a.email),opts),true);
 assert.equal(allowed(s,base('/rest/v1/usuarios_permitidos?select=id,email&id=eq.'+s.actors[1].operationalId),opts),true);
 for(const p of ['/rest/v1/usuarios_permitidos?select=*','/rest/v1/app_permissoes_usuario?select=*','/rest/v1/usuarios_permitidos?select=id,email&id=eq.'+id(99)])assert.equal(allowed(s,base(p),opts),false);
});
test('duas RPCs só ator SA/alvo/J1/revisão e dados planejados',()=>{const s=scope();assert.equal(allowed(s,base('/rest/v1/rpc/operar_ampliacao_horario_usuario'),rpc(s)),true);
 const read=scope('HTTP_EM_CURSO','sa_ler');assert.equal(allowed(read,base('/rest/v1/rpc/consultar_ampliacoes_horario_usuario'),{method:'POST',headers:service(),body:JSON.stringify({p_ator:read.actors[0].operationalId,p_usuario:read.actors[1].operationalId})}),true);
});
for(const [name,change] of Object.entries({ator:b=>b.p_ator=id(99),alvo:b=>b.p_usuario=id(99),janela:b=>b.p_janela=id(99),revisao:b=>b.p_revisao_esperada='f'.repeat(64),extra:b=>b.extra=1,dados:b=>b.p_dados.extra=true}))test('RPC recusa '+name,()=>{const s=scope(),r=rpc(s),b=JSON.parse(r.body);change(b);r.body=JSON.stringify(b);assert.equal(allowed(s,base('/rest/v1/rpc/operar_ampliacao_horario_usuario'),r),false);});
test('negativas HTTP não habilitam RPC nem outro método remoto',()=>{const s=scope('HTTP_EM_CURSO','alvo_put');assert.equal(allowed(s,base('/rest/v1/rpc/operar_ampliacao_horario_usuario'),rpc(scope())),false);assert.equal(allowed(s,base('/rest/v1/rpc/alterar_permissoes_funcionais'),rpc(scope())),false);});
test('preflight expirado e setup falso fecham transporte',()=>{for(const mutate of [s=>s.preflight.checkedAt=now-300000,s=>s.preflight.publicCollisions=1,s=>s.setupConfirmed=false]){const s=scope();mutate(s);const r=local(s);assert.equal(allowed(s,r.url,r.options),false);}});
for(const patch of [{schemaHash:['a'.repeat(32)]},{baselineHash:['b'.repeat(32)]},{checkedAt:now+1},{checkedAt:now-.5},{otherActiveSuperadmins:1.5}])test('recibo malformado nega '+JSON.stringify(patch),()=>{
 const s=scope();Object.assign(s.preflight,patch);const r=local(s);assert.equal(allowed(s,r.url,r.options),false);
});
test('Auth só generate own pendente; verify hash reservado; getUser token próprio',()=>{
 const s=scope('AUTH_PENDENTE');s.actors[0].generation='pendente';const a=s.actors[0];
 assert.equal(allowed(s,base('/auth/v1/admin/generate_link'),{method:'POST',headers:service(),body:JSON.stringify({type:'magiclink',email:a.email})}),true);
 assert.equal(allowed(s,base('/auth/v1/admin/generate_link'),{method:'POST',headers:service(),body:JSON.stringify({type:'magiclink',email:'outro@example.invalid'})}),false);
 const hash='a'.repeat(40);reserveSyntheticAuthHash(s,a.email,hash);const ah={apikey:env().NEXT_PUBLIC_SUPABASE_ANON_KEY,authorization:'Bearer '+env().NEXT_PUBLIC_SUPABASE_ANON_KEY,'content-type':'application/json'};
 assert.equal(allowed(s,base('/auth/v1/verify'),{method:'POST',headers:ah,body:JSON.stringify({type:'email',token_hash:hash})}),true);
 a.authCreated=true;a.generation='confirmado';const token=jwt({iss:`https://${AMPLIACOES_PROJECT}.supabase.co/auth/v1`,role:'authenticated',sub:a.authId,exp:Math.floor(now/1000)+120});
 reserveSyntheticAuthSession(s,a.email,a.authId,token);ah.authorization='Bearer '+token;
 assert.equal(allowed(s,base('/auth/v1/user'),{method:'GET',headers:ah}),true);
 assert.equal(allowed(s,base('/auth/v1/logout?scope=local'),{method:'POST',headers:ah}),true);
});
test('cleanup expirado somente hard delete Auth confirmado, não placeholder/RPC',()=>{const s=scope();s.expires=now-1;iniciarCleanupAmpliacoes(s,now);const r={method:'DELETE',headers:service(),body:'{"should_soft_delete":false}'};
 assert.equal(allowed(s,base('/auth/v1/admin/users/'+s.actors[0].authId),r),true);r.body='{"should_soft_delete":true}';assert.equal(allowed(s,base('/auth/v1/admin/users/'+s.actors[0].authId),r),false);
 assert.equal(allowed(s,base('/rest/v1/usuarios_permitidos'),{method:'GET',headers:service()}),false);
});
test('modo presente inválido é terminal antes do fallback genérico, com zero I/O',()=>{const before=process.env[AMPLIACOES_FLAG];let io=0;try{process.env[AMPLIACOES_FLAG]='';
 for(const u of [AMPLIACOES_ORIGIN,`https://${AMPLIACOES_PROJECT}.supabase.co/rest/v1/usuarios_permitidos`])assert.throws(()=>{assertAllowedRequest(u,{method:'GET'});io++;});assert.equal(io,0);
 }finally{if(before===undefined)delete process.env[AMPLIACOES_FLAG];else process.env[AMPLIACOES_FLAG]=before;}});
