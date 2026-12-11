import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,writeFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {LOGOUT_AUTH_FILE,LOGOUT_AUTH_FLAG,LOGOUT_AUTH_PURPOSE,LOGOUT_AUTH_PROJECT,LOGOUT_AUTH_ORIGIN,logoutAuthScopeHash,logoutAuthScopeValid,logoutAuthPreflightValid,logoutAuthEnvironmentValid,iniciarExecucaoLogout,confirmarIdentidadeLogout,reservarHashLogout,reservarSessaoLogout,obterTagsSessoesLogout,iniciarLimpezaLogout,logoutAuthRequestAllowed,consumirLogoutAuthRequest} from './logout-auth-policy.mjs';
import {assertAllowedRequest} from './policy.mjs';
import {prepararLimpezaReconciliadaLogout,confirmarIdentidadeLimpezaLogout} from './logout-auth-policy.mjs';
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
const service=[encode({alg:'HS256'}),encode({ref:LOGOUT_AUTH_PROJECT,role:'service_role'}),'fixture-signature'].join('.');
const env={NODE_ENV:'development',LEBEBE_ENV:'development',LEBEBE_EXPECTED_SUPABASE_REF:LOGOUT_AUTH_PROJECT,LEBEBE_EXTERNAL_MODE:'blocked',NEXT_PUBLIC_SUPABASE_URL:LOGOUT_AUTH_ORIGIN,NEXT_PUBLIC_SUPABASE_ANON_KEY:'sb_publishable_fixture',SUPABASE_SERVICE_ROLE_KEY:service,[LOGOUT_AUTH_FLAG]:LOGOUT_AUTH_FILE};
let n=100;
function fixture(armed=true){
 const k=n+=10,now=Date.now(),s={version:1,purpose:LOGOUT_AUTH_PURPOSE,project:LOGOUT_AUTH_PROJECT,origin:LOGOUT_AUTH_ORIGIN,sourceCommit:'3'.repeat(40),sourceTree:'8'.repeat(40),createdAt:now-1000,expires:now-1000+3600000,identity:{nonce:id(k),operationalId:id(k+1),authId:null,email:`permissoes-${id(k)}@example.invalid`,authCreated:false,authDeleted:false},preflight:null,rootReceipts:{},phase:'PREPARADO',executionStartedAt:null};
 s.preflight={scopeHash:logoutAuthScopeHash(s),checkedAt:now,baselineHash:'b'.repeat(64),schemaHash:'c'.repeat(64),authCollisions:0,publicCollisions:0,sessionsCollisions:0};
 const user={id:id(k+2),email:s.identity.email,created_at:new Date(now).toISOString()};
 const token=slot=>[encode({alg:'ES256'}),encode({iss:LOGOUT_AUTH_ORIGIN+'/auth/v1',sub:user.id,role:'authenticated',session_id:id(k+(slot==='A'?3:4)),exp:Math.floor((now+3600000)/1000)}),'fixture-signature'].join('.');
 if(armed)iniciarExecucaoLogout(s);
 return{s,user,tokens:{A:token('A'),B:token('B')},hashes:{A:'a'.repeat(64),B:'d'.repeat(64)},sid:{A:id(k+3),B:id(k+4)}};
}
function headers(tipo='service',token){const key=tipo==='service'?env.SUPABASE_SERVICE_ROLE_KEY:env.NEXT_PUBLIC_SUPABASE_ANON_KEY;return{apikey:key,authorization:'Bearer '+(token??key),'content-type':'application/json;charset=UTF-8','x-supabase-api-version':'2024-01-01'};}
function request(f,phase,path,method='GET',body,options={}){f.s.phase=phase;return{url:new URL(LOGOUT_AUTH_ORIGIN+path),options:{logoutScope:f.s,method,headers:headers(),...(body!==undefined?{body:JSON.stringify(body)}:{}),...options}};}
const allowed=(r,overrideEnv=env,now=Date.now())=>logoutAuthRequestAllowed(r.url,r.options,overrideEnv,now);
const consume=r=>consumirLogoutAuthRequest(r.url,r.options,env);
function creationReceipt(f){
 if(f.s.phase==='LINK_B')return undefined;
 return{scopeHash:logoutAuthScopeHash(f.s),sourceCommit:f.s.sourceCommit,sourceTree:f.s.sourceTree,preflightHash:createHash('sha256').update(JSON.stringify(f.s.preflight)).digest('hex'),checkedAt:Date.now(),authId:f.user.id,email:f.user.email,createdAt:f.user.created_at,baselineHash:f.s.preflight.baselineHash,schemaHash:f.s.preflight.schemaHash,authCollisions:1,publicCollisions:0,profileCollisions:0,grantsCollisions:0,sessionsCollisions:0};
}
function provision(f){for(const slot of ['A','B']){
 const link=request(f,'LINK_'+slot,'/auth/v1/admin/generate_link','POST',{type:'magiclink',email:f.s.identity.email});assert.equal(allowed(link),true);consume(link);confirmarIdentidadeLogout(f.s,f.user,creationReceipt(f));reservarHashLogout(f.s,slot,f.hashes[slot]);
 const verify=request(f,'VERIFY_'+slot,'/auth/v1/verify','POST',{type:'email',token_hash:f.hashes[slot],gotrue_meta_security:{}},{headers:headers('anon')});assert.equal(allowed(verify),true);consume(verify);reservarSessaoLogout(f.s,slot,f.user,f.tokens[slot]);
}return f;}
function rootReceipt(f,name,A=1,B=1){f.s.rootReceipts[name]={scopeHash:logoutAuthScopeHash(f.s),checkedAt:Date.now(),authId:f.user.id,sidTags:obterTagsSessoesLogout(f.s),counts:{A,B},totalOwnSessions:A+B};}
function observe(f,prefix,slot){const r=request(f,`${prefix}_USER_${slot}`,'/auth/v1/user','GET',undefined,{headers:headers('anon',f.tokens[slot])});assert.equal(allowed(r),true);consume(r);}
function ready(){const f=provision(fixture());observe(f,'BASELINE','A');observe(f,'BASELINE','B');rootReceipt(f,'baseline');return f;}
function banUnban(f){for(const phase of ['BAN','UNBAN']){const r=request(f,phase,'/auth/v1/admin/users/'+f.user.id,'PUT',{ban_duration:phase==='BAN'?'1s':'none'});assert.equal(allowed(r),true);consume(r);}return f;}
function local(f){rootReceipt(f,'postBan');const r=request(f,'LOCAL_A','/auth/v1/logout?scope=local','POST',undefined,{headers:headers('anon',f.tokens.A)});assert.equal(allowed(r),true);consume(r);return f;}

test('caminho completo é próprio, descartável, semREST/grants e semJWT/SID/hash no scope',()=>{
 const f=banUnban(ready());assert.equal(obterTagsSessoesLogout(f.s).A,createHash('md5').update(f.sid.A).digest('hex'));observe(f,'POST_BAN','A');observe(f,'POST_BAN','B');local(f);observe(f,'POST_LOCAL','A');observe(f,'POST_LOCAL','B');rootReceipt(f,'postLocal',0,1);
 const global=request(f,'GLOBAL_B','/auth/v1/logout?scope=global','POST',undefined,{headers:headers('anon',f.tokens.B)});assert.equal(allowed(global),true);consume(global);observe(f,'POST_GLOBAL','A');observe(f,'POST_GLOBAL','B');
 iniciarLimpezaLogout(f.s);const cleanup=request(f,'CLEANUP','/auth/v1/admin/users/'+f.user.id,'DELETE',{should_soft_delete:false});assert.equal(allowed(cleanup),true);consume(cleanup);assert.equal(allowed(cleanup),false);
 const text=JSON.stringify(f.s);for(const secret of [f.tokens.A,f.tokens.B,f.sid.A,f.sid.B,f.hashes.A,f.hashes.B])assert.equal(text.includes(secret),false);
 assert.equal(f.s.identity.authId,f.user.id);assert.notEqual(f.user.id,f.s.identity.operationalId);
});
test('assert puro não consome; interceptor consome uma vez antes do I/O',()=>{const f=fixture(),r=request(f,'LINK_A','/auth/v1/admin/generate_link','POST',{type:'magiclink',email:f.s.identity.email});assert.equal(allowed(r),true);assert.equal(allowed(r),true);consume(r);assert.equal(allowed(r),false);assert.throws(()=>consume(r),/logout recusada/)});
test('não arma scope repetido ou preexistente; não reserva identidade antes do request',()=>{const f=fixture();assert.throws(()=>iniciarExecucaoLogout(f.s));f.s.phase='LINK_A';assert.throws(()=>confirmarIdentidadeLogout(f.s,f.user,creationReceipt(f)));const s=fixture(false).s;s.identity.authId=id(99);s.identity.authCreated=true;assert.throws(()=>iniciarExecucaoLogout(s))});
test('scope e preflight válidos não permitem I/O sem registro RAM do armamento',()=>{const f=fixture(false),r=request(f,'LINK_A','/auth/v1/admin/generate_link','POST',{type:'magiclink',email:f.s.identity.email});assert.equal(allowed(r),false)});
for(const [name,mutate] of [
 ['PROD',s=>s.project='phsoawbdvhurroryfnok'],['origem',s=>s.origin='https://example.invalid'],['nonce',s=>s.identity.nonce='bad'],['operationalId',s=>s.identity.operationalId='bad'],['email',s=>s.identity.email='real@example.com'],['nonceemail',s=>s.identity.email=`permissoes-${id(99)}@example.invalid`],['JWTextra',s=>s.jwt='SECRET'],['hora futura',s=>s.createdAt=Date.now()+10000],['TTLmaior',s=>s.expires=s.createdAt+3600001],['sourceCommit',s=>s.sourceCommit='bad'],['authDeleted',s=>s.identity.authDeleted=true],['phase',s=>s.phase='ARBITRARY'],
])test(`scope recusado: ${name}`,()=>{const f=fixture(false);mutate(f.s);assert.equal(logoutAuthScopeValid(f.s),false);assert.throws(()=>iniciarExecucaoLogout(f.s))});
for(const [name,mutate] of [['hash',p=>p.scopeHash='0'.repeat(64)],['stale',p=>p.checkedAt=Date.now()-300001],['future',p=>p.checkedAt=Date.now()+10000],['authcollision',p=>p.authCollisions=1],['publiccollision',p=>p.publicCollisions=1],['sessioncollision',p=>p.sessionsCollisions=1],['secret',p=>p.token='SECRET']])test(`preflight inválido ${name} impede armamento`,()=>{const f=fixture(false);mutate(f.s.preflight);assert.equal(logoutAuthPreflightValid(f.s),false);assert.throws(()=>iniciarExecucaoLogout(f.s))});
for(const [k,v] of [['NODE_ENV','production'],['VERCEL','1'],['VERCEL_ENV','preview'],['LEBEBE_OFFLINE_TEST','1'],['LEBEBE_ENV','production'],['LEBEBE_EXPECTED_SUPABASE_REF','foreign'],['LEBEBE_EXTERNAL_MODE','live'],['NEXT_PUBLIC_SUPABASE_URL','https://phsoawbdvhurroryfnok.supabase.co'],[LOGOUT_AUTH_FLAG,'other.json'],['LEBEBE_ROLE_STATUS_AUTH_ESCOPO',''],['LEBEBE_AMPLIACOES_AUTH_ESCOPO',''],['LEBEBE_PERMISSOES_ESCOPO',''],['LEBEBE_CON001_CONCORRENCIA_ESCOPO','']])test(`env fechado ${k}`,()=>{assert.equal(logoutAuthEnvironmentValid({...env,[k]:v}),false)});
for(const path of ['/rest/v1/usuarios_permitidos','/rest/v1/rpc/anything','/storage/v1/object/x','/auth/v1/admin/users','/auth/v1/admin/users/'+id(99),'/auth/v1/token?grant_type=refresh_token','/auth/v1/otp','/auth/v1/signup','/auth/v1/invite'])test(`sem escape GET genérico: ${path}`,()=>{const f=fixture(),r=request(f,'LINK_A',path);assert.equal(allowed(r),false)});
for(const value of ['http://lwsahhiivxewvwlctppx.supabase.co/auth/v1/admin/generate_link','https://phsoawbdvhurroryfnok.supabase.co/auth/v1/admin/generate_link','https://lwsahhiivxewvwlctppx.supabase.co.evil.invalid/auth/v1/admin/generate_link','https://user:pw@lwsahhiivxewvwlctppx.supabase.co/auth/v1/admin/generate_link','https://lwsahhiivxewvwlctppx.supabase.co:444/auth/v1/admin/generate_link','https://lwsahhiivxewvwlctppx.supabase.co/auth/v1/admin/generate_link?redirect_to=x','https://lwsahhiivxewvwlctppx.supabase.co/auth/v1/admin/generate_link#x'])test(`URL recusada ${value.replace(/user:pw@/,'REDACTED@')}`,()=>{const f=fixture(),r=request(f,'LINK_A','/auth/v1/admin/generate_link','POST',{type:'magiclink',email:f.s.identity.email});r.url=new URL(value);assert.equal(allowed(r),false)});
for(const field of ['cookie','origin','content-profile','x-forwarded-for','x-custom-secret'])test(`header extra ${field} nega antes I/O`,()=>{const f=fixture(),r=request(f,'LINK_A','/auth/v1/admin/generate_link','POST',{type:'magiclink',email:f.s.identity.email});r.options.headers[field]='private';assert.equal(allowed(r),false)});
test('apikey/Bearer/papel/token errados não autorizam',()=>{const f=fixture(),r=request(f,'LINK_A','/auth/v1/admin/generate_link','POST',{type:'magiclink',email:f.s.identity.email});r.options.headers.apikey=env.NEXT_PUBLIC_SUPABASE_ANON_KEY;assert.equal(allowed(r),false);r.options.headers=headers();r.options.headers.authorization='Bearer foreign';assert.equal(allowed(r),false)});
for(const extra of [{type:'invite'},{password:'SECRET'},{options:{}},{email:'another@example.invalid'}])test(`generate_link corpo fechado ${Object.keys(extra).join(',')}`,()=>{const f=fixture(),r=request(f,'LINK_A','/auth/v1/admin/generate_link','POST',{type:'magiclink',email:f.s.identity.email,...extra});assert.equal(allowed(r),false)});
test('identidade preexistente/foreign e resposta linkB divergente não são promovidas',()=>{const f=fixture(),r=request(f,'LINK_A','/auth/v1/admin/generate_link','POST',{type:'magiclink',email:f.s.identity.email});consume(r);assert.throws(()=>confirmarIdentidadeLogout(f.s,{...f.user,created_at:new Date(f.s.createdAt-1).toISOString()},creationReceipt(f)));assert.throws(()=>confirmarIdentidadeLogout(f.s,{...f.user,email:'foreign@example.invalid'},creationReceipt(f)));confirmarIdentidadeLogout(f.s,f.user,creationReceipt(f));reservarHashLogout(f.s,'A',f.hashes.A);const v=request(f,'VERIFY_A','/auth/v1/verify','POST',{type:'email',token_hash:f.hashes.A},{headers:headers('anon')});consume(v);reservarSessaoLogout(f.s,'A',f.user,f.tokens.A);consume(request(f,'LINK_B','/auth/v1/admin/generate_link','POST',{type:'magiclink',email:f.s.identity.email}));assert.throws(()=>confirmarIdentidadeLogout(f.s,{...f.user,id:id(99)}));assert.throws(()=>reservarHashLogout(f.s,'B',f.hashes.B))});
test('verify só aceita hash próprio reservado, metaSDK vazia e uma tentativa',()=>{const f=fixture();consume(request(f,'LINK_A','/auth/v1/admin/generate_link','POST',{type:'magiclink',email:f.s.identity.email}));confirmarIdentidadeLogout(f.s,f.user,creationReceipt(f));reservarHashLogout(f.s,'A',f.hashes.A);for(const b of [{type:'email',token_hash:'c'.repeat(64)},{type:'email',token_hash:f.hashes.A,email:f.user.email},{type:'email',token_hash:f.hashes.A,gotrue_meta_security:{captcha_token:'secret'}}])assert.equal(allowed(request(f,'VERIFY_A','/auth/v1/verify','POST',b,{headers:headers('anon')})),false);const r=request(f,'VERIFY_A','/auth/v1/verify','POST',{type:'email',token_hash:f.hashes.A},{headers:headers('anon')});assert.equal(allowed(r),true);consume(r);assert.equal(allowed(r),false)});
test('SID igual/sub foreign/iss foreign/role inválido não reserva sessão B ainda inexistente',()=>{
 const f=fixture();consume(request(f,'LINK_A','/auth/v1/admin/generate_link','POST',{type:'magiclink',email:f.s.identity.email}));confirmarIdentidadeLogout(f.s,f.user,creationReceipt(f));reservarHashLogout(f.s,'A',f.hashes.A);consume(request(f,'VERIFY_A','/auth/v1/verify','POST',{type:'email',token_hash:f.hashes.A},{headers:headers('anon')}));reservarSessaoLogout(f.s,'A',f.user,f.tokens.A);
 consume(request(f,'LINK_B','/auth/v1/admin/generate_link','POST',{type:'magiclink',email:f.s.identity.email}));confirmarIdentidadeLogout(f.s,f.user,creationReceipt(f));reservarHashLogout(f.s,'B',f.hashes.B);consume(request(f,'VERIFY_B','/auth/v1/verify','POST',{type:'email',token_hash:f.hashes.B},{headers:headers('anon')}));
 const payload=JSON.parse(Buffer.from(f.tokens.B.split('.')[1],'base64url').toString());
 for(const patch of [{sub:id(99)},{iss:'https://foreign.supabase.co/auth/v1'},{role:'service_role'},{session_id:f.sid.A},{exp:0}])assert.throws(()=>reservarSessaoLogout(f.s,'B',f.user,[encode({alg:'ES256'}),encode({...payload,...patch}),'fixture-signature'].join('.')));
 assert.throws(()=>reservarSessaoLogout(f.s,'B',{...f.user,id:id(99)},f.tokens.B));reservarSessaoLogout(f.s,'B',f.user,f.tokens.B);assert.equal(typeof obterTagsSessoesLogout(f.s).B,'string');
});
test('ban/unban exatos não podem alterar senha/email/role ou duração arbitrária',()=>{const f=ready();for(const body of [{ban_duration:'2s'},{ban_duration:'1s',email:'foreign@example.invalid'},{ban_duration:'none'},{role:'superadmin'}])assert.equal(allowed(request(f,'BAN','/auth/v1/admin/users/'+f.user.id,'PUT',body)),false);assert.equal(allowed(request(f,'UNBAN','/auth/v1/admin/users/'+f.user.id,'PUT',{ban_duration:'none'})),false);banUnban(f);assert.equal(allowed(request(f,'BAN','/auth/v1/admin/users/'+f.user.id,'PUT',{ban_duration:'1s'})),false)});
test('MCP baseline/posban/poslocal precisam ownSIDtags/fresh/counts exatos',()=>{const f=ready();f.s.rootReceipts.baseline.sidTags={...f.s.rootReceipts.baseline.sidTags,A:'0'.repeat(32)};assert.equal(allowed(request(f,'BAN','/auth/v1/admin/users/'+f.user.id,'PUT',{ban_duration:'1s'})),false);rootReceipt(f,'baseline');banUnban(f);rootReceipt(f,'postBan',0,0);assert.equal(allowed(request(f,'LOCAL_A','/auth/v1/logout?scope=local','POST',undefined,{headers:headers('anon',f.tokens.A)})),false);rootReceipt(f,'postBan');f.s.rootReceipts.postBan.checkedAt=Date.now()-300001;assert.equal(allowed(request(f,'LOCAL_A','/auth/v1/logout?scope=local','POST',undefined,{headers:headers('anon',f.tokens.A)})),false)});
test('local somenteA, global somenteB; query/body/header estranhos recusados',()=>{const f=banUnban(ready());rootReceipt(f,'postBan');assert.equal(allowed(request(f,'LOCAL_A','/auth/v1/logout?scope=global','POST',undefined,{headers:headers('anon',f.tokens.A)})),false);assert.equal(allowed(request(f,'LOCAL_A','/auth/v1/logout?scope=local','POST',undefined,{headers:headers('anon',f.tokens.B)})),false);assert.equal(allowed(request(f,'LOCAL_A','/auth/v1/logout?scope=local','POST',{}, {headers:headers('anon',f.tokens.A)})),false);local(f);rootReceipt(f,'postLocal',1,1);assert.equal(allowed(request(f,'GLOBAL_B','/auth/v1/logout?scope=global','POST',undefined,{headers:headers('anon',f.tokens.B)})),false);rootReceipt(f,'postLocal',0,1);assert.equal(allowed(request(f,'GLOBAL_B','/auth/v1/logout?scope=global&extra=x','POST',undefined,{headers:headers('anon',f.tokens.B)})),false);assert.equal(allowed(request(f,'GLOBAL_B','/auth/v1/logout?scope=global','POST',undefined,{headers:headers('anon',f.tokens.A)})),false)});
test('CLAIMS permite umJWKS mais umfallbackUSER próprio, nenhum retry; fase não retrocede',()=>{const f=provision(fixture());observe(f,'BASELINE','A');const jwks=request(f,'BASELINE_CLAIMS_A','/auth/v1/.well-known/jwks.json','GET',undefined,{headers:headers('anon')});assert.equal(allowed(jwks),true);consume(jwks);assert.equal(allowed(jwks),false);const fallback=request(f,'BASELINE_CLAIMS_A','/auth/v1/user','GET',undefined,{headers:headers('anon',f.tokens.A)});assert.equal(allowed(fallback),true);consume(fallback);assert.equal(allowed(fallback),false);observe(f,'BASELINE','B');assert.equal(allowed(request(f,'BASELINE_CLAIMS_A','/auth/v1/user','GET',undefined,{headers:headers('anon',f.tokens.A)})),false)});
test('preflight selado não aceita fake refresh após criação; faseTTL sempre expira',()=>{const f=ready();f.s.preflight.checkedAt--;assert.equal(allowed(request(f,'BAN','/auth/v1/admin/users/'+f.user.id,'PUT',{ban_duration:'1s'})),false);assert.equal(allowed(request(f,'BASELINE_CLAIMS_B','/auth/v1/user','GET',undefined,{headers:headers('anon',f.tokens.B)}),env,f.s.expires+1),false)});
test('cleanup é terminal, IDRAM novo obrigatório, prazo separado e umDELETE exato',()=>{const f=provision(fixture());iniciarLimpezaLogout(f.s);assert.equal(allowed(request(f,'CLEANUP','/auth/v1/admin/users/'+id(99),'DELETE',{should_soft_delete:false})),false);assert.equal(allowed(request(f,'CLEANUP','/auth/v1/admin/users/'+f.user.id,'DELETE',{should_soft_delete:true})),false);const r=request(f,'CLEANUP','/auth/v1/admin/users/'+f.user.id,'DELETE',{should_soft_delete:false});assert.equal(allowed(r),true);assert.equal(allowed(r,env,f.s.cleanupExpiresAt+1),false);assert.equal(allowed(request(f,'BASELINE_USER_A','/auth/v1/user','GET',undefined,{headers:headers('anon',f.tokens.A)})),false);f.s.phase='CLEANUP';assert.equal(allowed(r),true)});
test('scopedJSON não restaura autoridade RAM em outro scope/code/identity',()=>{const f=provision(fixture());const fake=structuredClone(f.s);fake.sourceCommit='4'.repeat(40);fake.preflight.scopeHash=logoutAuthScopeHash(fake);assert.throws(()=>iniciarLimpezaLogout(fake));const next=fixture(false);next.s.identity={...f.s.identity};assert.throws(()=>iniciarExecucaoLogout(next.s))});
test('modo dedicado inválido nega terminal antes de GETgenericDEV e dos modos antigos',()=>{const saved={};for(const k of Object.keys(env)){saved[k]=process.env[k];process.env[k]=env[k];}try{process.env[LOGOUT_AUTH_FLAG]='invalid';assert.throws(()=>assertAllowedRequest(LOGOUT_AUTH_ORIGIN+'/rest/v1/usuarios_permitidos'),/Logout Auth/);process.env[LOGOUT_AUTH_FLAG]=LOGOUT_AUTH_FILE;const f=fixture(),r=request(f,'LINK_A','/auth/v1/admin/generate_link','POST',{type:'magiclink',email:f.s.identity.email});assert.doesNotThrow(()=>assertAllowedRequest(r.url,r.options));assert.doesNotThrow(()=>assertAllowedRequest(r.url,r.options));consume(r);assert.throws(()=>assertAllowedRequest(r.url,r.options),/Logout Auth/);}finally{for(const[k,v]of Object.entries(saved)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}});

test('register REAL com fetchFAKE: assert explícito+fetch consomem1x e GETREST não vaza',()=>{
 const sandbox=mkdtempSync(path.join(tmpdir(),'lebebe-logout-guard-'));
 const childEnv={...env,PATH:process.env.PATH,Path:process.env.Path,SystemRoot:process.env.SystemRoot,TEMP:process.env.TEMP,TMP:process.env.TMP,USERPROFILE:process.env.USERPROFILE,NODE_OPTIONS:'',NEXT_TELEMETRY_DISABLED:'1'};
 const git=args=>{const r=spawnSync('git',['-c','core.hooksPath='+path.join(sandbox,'no-hooks'),'-c','commit.gpgsign=false',...args],{cwd:sandbox,encoding:'utf8',windowsHide:true,env:childEnv});assert.equal(r.status,0,'fixture git failed');return r.stdout.trim();};
 try{
  writeFileSync(path.join(sandbox,'.gitignore'),'.env*\n');git(['init','-q']);git(['add','.gitignore']);git(['-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','fixture']);
  const f=fixture(false);f.s.sourceCommit=git(['rev-parse','HEAD']);f.s.sourceTree=git(['rev-parse','HEAD^{tree}']);f.s.preflight.scopeHash=logoutAuthScopeHash(f.s);f.s.preflight.checkedAt=Date.now();
  writeFileSync(path.join(sandbox,'.env.lebebe-dev-worktree'),LOGOUT_AUTH_PROJECT);writeFileSync(path.join(sandbox,LOGOUT_AUTH_FILE),JSON.stringify(f.s));
  const registerUrl=new URL('./register.mjs',import.meta.url).href,policyUrl=new URL('./policy.mjs',import.meta.url).href,logoutUrl=new URL('./logout-auth-policy.mjs',import.meta.url).href;
  const code=`import fs from 'node:fs';let calls=0;globalThis.fetch=async()=>{calls++;return new Response('{}',{status:200})};await import(${JSON.stringify(registerUrl)});const p=await import(${JSON.stringify(policyUrl)}),api=await import(${JSON.stringify(logoutUrl)});const s=JSON.parse(fs.readFileSync(${JSON.stringify(LOGOUT_AUTH_FILE)},'utf8'));api.iniciarExecucaoLogout(s);s.phase='LINK_A';fs.writeFileSync(${JSON.stringify(LOGOUT_AUTH_FILE)},JSON.stringify(s));const url=${JSON.stringify(LOGOUT_AUTH_ORIGIN)}+'/auth/v1/admin/generate_link',options={method:'POST',headers:${JSON.stringify(headers())},body:JSON.stringify({type:'magiclink',email:s.identity.email}),logoutScope:s};p.assertAllowedRequest(url,options);p.assertAllowedRequest(url,options);await fetch(url,options);let duplicate=false,generic=false;try{await fetch(url,options)}catch{duplicate=true}try{await fetch(${JSON.stringify(LOGOUT_AUTH_ORIGIN)}+'/rest/v1/usuarios_permitidos')}catch{generic=true}console.log(JSON.stringify({calls,duplicate,generic,marker:globalThis.__lebebeLogoutGuardModule===${JSON.stringify(registerUrl)}}));`;
  const child=spawnSync(process.execPath,['--input-type=module','-e',code],{cwd:sandbox,env:childEnv,encoding:'utf8',windowsHide:true,timeout:15000});
  assert.equal(child.status,0,'register fixture failed (no native credentials or network)');assert.deepEqual(JSON.parse(child.stdout.trim()),{calls:1,duplicate:true,generic:true,marker:true});
 }finally{
  const resolved=realpathSync(sandbox),parent=realpathSync(tmpdir());if(path.dirname(resolved).toLowerCase()!==parent.toLowerCase()||!path.basename(resolved).startsWith('lebebe-logout-guard-'))throw Error('fixture cleanup path refused');
  rmSync(resolved,{recursive:true,force:true});
 }
});

test('LINK perdido sem ID permanece indeterminado: recibo0 não permite AUTH_LIMPO/DELETE',()=>{
 const f=fixture();consume(request(f,'LINK_A','/auth/v1/admin/generate_link','POST',{type:'magiclink',email:f.s.identity.email}));f.s.phase='RECONCILIAR';
 assert.equal(logoutAuthScopeValid(f.s),true);assert.throws(()=>iniciarLimpezaLogout(f.s));assert.equal(f.s.identity.authId,null);assert.equal(f.s.identity.authCreated,false)
 f.s.phase='AUTH_LIMPO';assert.equal(logoutAuthScopeValid(f.s),false);assert.equal(allowed(request(f,'CLEANUP','/auth/v1/admin/users/'+id(999),'DELETE',{should_soft_delete:false})),false)
})

function recoveryFixture(expired=false){
 const f=fixture(false),now=Date.now();
 if(expired){f.s.createdAt=now-7200000;f.s.expires=now-3600000;f.s.preflight.checkedAt=f.s.createdAt+1;f.s.preflight.scopeHash=logoutAuthScopeHash(f.s);}
 f.s.executionStartedAt=expired?f.s.createdAt+2:now;f.s.phase='RECONCILIAR';
 f.user.created_at=new Date(f.s.executionStartedAt).toISOString();
 const receipt={scopeHash:logoutAuthScopeHash(f.s),checkedAt:now,candidateId:f.user.id,email:f.s.identity.email,createdAt:f.user.created_at,executionStartedAt:f.s.executionStartedAt,authCollisions:1,publicCollisions:0,profileCollisions:0,grantsCollisions:0};
 return{...f,receipt,now};
}
function recoveryGet(f){return request(f,'RECONCILIAR','/auth/v1/admin/users/'+f.user.id);}
test('recovery após TTL original: Root arma só GET, provider promove ID RAM e DELETE1',()=>{
 const f=recoveryFixture(true),expires=f.s.expires;prepararLimpezaReconciliadaLogout(f.s,f.receipt);assert.equal(f.s.expires,expires);assert.equal(f.s.identity.authId,null);
 const get=recoveryGet(f);assert.equal(allowed(get),true);assert.equal(allowed(get),true);assert.throws(()=>confirmarIdentidadeLimpezaLogout(f.s,f.user));consume(get);assert.equal(allowed(get),false);
 confirmarIdentidadeLimpezaLogout(f.s,f.user);const del=request(f,'CLEANUP','/auth/v1/admin/users/'+f.user.id,'DELETE',{should_soft_delete:false});assert.equal(allowed(del),true);consume(del);assert.equal(allowed(del),false);assert.throws(()=>prepararLimpezaReconciliadaLogout(f.s,f.receipt));
});
for(const [name,change] of [
 ['count0',r=>r.authCollisions=0],['public',r=>r.publicCollisions=1],['perfil',r=>r.profileCollisions=1],['grant',r=>r.grantsCollisions=1],['stale',r=>r.checkedAt-=300001],['futuro',r=>r.checkedAt+=10000],['nonce',r=>r.email='permissoes-'+id(99)+'@example.invalid'],['id',r=>r.candidateId='bad'],['operational', (r,f)=>r.candidateId=f.s.identity.operationalId],['data',r=>r.createdAt='bad'],['preexec', (r,f)=>r.createdAt=new Date(f.s.executionStartedAt-1).toISOString()],['exec',r=>r.executionStartedAt--],['hash',r=>r.scopeHash='0'.repeat(64)],['extra',r=>r.token='SECRET']
])test('recovery Root receipt recusa '+name,()=>{const f=recoveryFixture();change(f.receipt,f);assert.throws(()=>prepararLimpezaReconciliadaLogout(f.s,f.receipt));assert.equal(allowed(recoveryGet(f)),false);assert.equal(f.s.identity.authId,null)});
for(const [name,change] of [['id',u=>u.id=id(99)],['email',u=>u.email='foreign@example.invalid'],['created_at',u=>u.created_at=new Date(Date.now()+1000).toISOString()],['missing',u=>delete u.created_at]])test('provider mismatch não promove nem apaga: '+name,()=>{
 const f=recoveryFixture();prepararLimpezaReconciliadaLogout(f.s,f.receipt);consume(recoveryGet(f));change(f.user);assert.throws(()=>confirmarIdentidadeLimpezaLogout(f.s,f.user));assert.equal(f.s.identity.authId,null);assert.equal(allowed(request(f,'CLEANUP','/auth/v1/admin/users/'+f.receipt.candidateId,'DELETE',{should_soft_delete:false})),false);
});
test('recovery nega outroID/lista/query/body/header/papel e semRAM',()=>{
 const f=recoveryFixture();prepararLimpezaReconciliadaLogout(f.s,f.receipt);
 for(const p of ['/auth/v1/admin/users','/auth/v1/admin/users/'+id(99),'/auth/v1/admin/users/'+f.user.id+'?page=1','/rest/v1/usuarios_permitidos'])assert.equal(allowed(request(f,'RECONCILIAR',p)),false);
 const r=recoveryGet(f);r.options.headers=headers('anon');assert.equal(allowed(r),false);r.options.headers=headers();r.options.headers.cookie='SECRET';assert.equal(allowed(r),false);delete r.options.headers.cookie;r.options.body='{}';assert.equal(allowed(r),false);
 const clone=structuredClone(f.s);clone.sourceCommit='7'.repeat(40);assert.equal(allowed({...recoveryGet(f),options:{...recoveryGet(f).options,logoutScope:clone}}),false);
});
test('recovery não reabre LINK/verify/ban/session/logout e não aceita arquivo ID',()=>{
 const f=recoveryFixture();prepararLimpezaReconciliadaLogout(f.s,f.receipt);
 for(const [phase,p,method,body] of [['LINK_A','/auth/v1/admin/generate_link','POST',{type:'magiclink',email:f.s.identity.email}],['VERIFY_A','/auth/v1/verify','POST',{type:'email',token_hash:'a'.repeat(64)}],['BAN','/auth/v1/admin/users/'+f.user.id,'PUT',{ban_duration:'1s'}],['BASELINE_USER_A','/auth/v1/user','GET'],['LOCAL_A','/auth/v1/logout?scope=local','POST']])assert.equal(allowed(request(f,phase,p,method,body)),false);
 f.s.phase='RECONCILIAR';assert.throws(()=>iniciarExecucaoLogout(f.s));assert.throws(()=>iniciarLimpezaLogout(f.s));f.s.identity.authId=f.user.id;f.s.identity.authCreated=true;assert.equal(allowed(request(f,'CLEANUP','/auth/v1/admin/users/'+f.user.id,'DELETE',{should_soft_delete:false})),false);
});
test('recovery TTL não renova e receipt selado não pode trocar candidato',()=>{
 const f=recoveryFixture();prepararLimpezaReconciliadaLogout(f.s,f.receipt);const r=recoveryGet(f);assert.equal(allowed(r,env,f.s.cleanupExpiresAt),false);
 f.s.cleanupExpiresAt++;assert.equal(allowed(r),false);f.s.cleanupExpiresAt--;f.s.recoveryReceipt.checkedAt--;assert.equal(allowed(r),false);assert.throws(()=>prepararLimpezaReconciliadaLogout(f.s,f.receipt));
});
test('recovery não aceita scope nunca executado/outra fase/identidade conhecida diferente',()=>{
 for(const mutate of [s=>s.executionStartedAt=null,s=>s.phase='PREPARADO',s=>{s.identity.authId=id(99);s.identity.authCreated=true;}]){const f=recoveryFixture();mutate(f.s);assert.throws(()=>prepararLimpezaReconciliadaLogout(f.s,f.receipt));}
});
test('recovery já persistida não rearma em novo processo nem renova prazo',()=>{
 const f=recoveryFixture();f.s.recoveryReceipt=structuredClone(f.receipt);f.s.cleanupStartedAt=Date.now()-1000;f.s.cleanupExpiresAt=f.s.cleanupStartedAt+600000;
 const prazo=f.s.cleanupExpiresAt;assert.throws(()=>prepararLimpezaReconciliadaLogout(f.s,f.receipt));assert.equal(f.s.cleanupExpiresAt,prazo);assert.equal(allowed(recoveryGet(f)),false);
});

test('register REAL em recovery expirado: armar antesboot permite apenas GET1 e DELETE1 fake',()=>{
 const sandbox=mkdtempSync(path.join(tmpdir(),'lebebe-logout-guard-'));
 const childEnv={...env,PATH:process.env.PATH,Path:process.env.Path,SystemRoot:process.env.SystemRoot,TEMP:process.env.TEMP,TMP:process.env.TMP,USERPROFILE:process.env.USERPROFILE,NODE_OPTIONS:''};
 const git=args=>{const r=spawnSync('git',['-c','core.hooksPath='+path.join(sandbox,'no-hooks'),'-c','commit.gpgsign=false',...args],{cwd:sandbox,encoding:'utf8',windowsHide:true,env:childEnv});assert.equal(r.status,0);return r.stdout.trim();};
 try{
  writeFileSync(path.join(sandbox,'.gitignore'),'.env*\n');git(['init','-q']);git(['add','.gitignore']);git(['-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','fixture']);
  const f=recoveryFixture(true);f.s.sourceCommit=git(['rev-parse','HEAD']);f.s.sourceTree=git(['rev-parse','HEAD^{tree}']);f.s.preflight.scopeHash=logoutAuthScopeHash(f.s);f.receipt.scopeHash=logoutAuthScopeHash(f.s);
  writeFileSync(path.join(sandbox,'.env.lebebe-dev-worktree'),LOGOUT_AUTH_PROJECT);writeFileSync(path.join(sandbox,LOGOUT_AUTH_FILE),JSON.stringify(f.s));
  const registerUrl=new URL('./register.mjs',import.meta.url).href,logoutUrl=new URL('./logout-auth-policy.mjs',import.meta.url).href;
  const code=`import fs from 'node:fs';let calls=0;globalThis.fetch=async()=>{calls++;return new Response('{}',{status:200})};const api=await import(${JSON.stringify(logoutUrl)});const s=JSON.parse(fs.readFileSync(${JSON.stringify(LOGOUT_AUTH_FILE)},'utf8'));api.prepararLimpezaReconciliadaLogout(s,${JSON.stringify(f.receipt)});fs.writeFileSync(${JSON.stringify(LOGOUT_AUTH_FILE)},JSON.stringify(s));await import(${JSON.stringify(registerUrl)});const url=${JSON.stringify(LOGOUT_AUTH_ORIGIN+'/auth/v1/admin/users/'+f.user.id)},options={headers:${JSON.stringify(headers())},logoutScope:s};await fetch(url,options);api.confirmarIdentidadeLimpezaLogout(s,${JSON.stringify(f.user)});fs.writeFileSync(${JSON.stringify(LOGOUT_AUTH_FILE)},JSON.stringify(s));await fetch(url,{...options,method:'DELETE',body:JSON.stringify({should_soft_delete:false})});let duplicate=false;try{await fetch(url,{...options,method:'DELETE',body:JSON.stringify({should_soft_delete:false})})}catch{duplicate=true}console.log(JSON.stringify({calls,duplicate}));`;
  const child=spawnSync(process.execPath,['--input-type=module','-e',code],{cwd:sandbox,env:childEnv,encoding:'utf8',windowsHide:true,timeout:15000});
  assert.equal(child.status,0,'recovery register fixture failed; no native network');assert.deepEqual(JSON.parse(child.stdout.trim()),{calls:2,duplicate:true});
 }finally{
  const resolved=realpathSync(sandbox),parent=realpathSync(tmpdir());if(path.dirname(resolved).toLowerCase()!==parent.toLowerCase()||!path.basename(resolved).startsWith('lebebe-logout-guard-'))throw Error('fixture cleanup path refused');rmSync(resolved,{recursive:true,force:true});
 }
});

test('LINK_A exige Root factual antes de promover ID/hash/VERIFY; relógio provider não é autoridade temporal local',()=>{
 for(const offset of [4642,-5000]){
  const f=fixture();f.user.created_at=new Date(Date.now()+offset).toISOString();consume(request(f,'LINK_A','/auth/v1/admin/generate_link','POST',{type:'magiclink',email:f.s.identity.email}));
  assert.throws(()=>confirmarIdentidadeLogout(f.s,f.user));assert.equal(f.s.identity.authId,null);assert.throws(()=>reservarHashLogout(f.s,'A',f.hashes.A));
  assert.equal(allowed(request(f,'VERIFY_A','/auth/v1/verify','POST',{type:'email',token_hash:f.hashes.A},{headers:headers('anon')})),false);
  f.s.phase='LINK_A';confirmarIdentidadeLogout(f.s,f.user,creationReceipt(f));assert.equal(f.s.identity.authId,f.user.id);assert.equal(f.s.identity.authCreated,true);reservarHashLogout(f.s,'A',f.hashes.A);
 }
});
for(const [name,mutate] of [
 ['scopeHash',r=>r.scopeHash='0'.repeat(64)],['sourceCommit',r=>r.sourceCommit='1'.repeat(40)],['sourceTree',r=>r.sourceTree='1'.repeat(40)],['preflightHash',r=>r.preflightHash='0'.repeat(64)],['baselineHash',r=>r.baselineHash='0'.repeat(64)],['schemaHash',r=>r.schemaHash='0'.repeat(64)],['stale',r=>r.checkedAt-=300001],['future',r=>r.checkedAt+=10000],['beforeExec',(r,f)=>r.checkedAt=f.s.executionStartedAt-1],['id',r=>r.authId=id(99)],['email',r=>r.email='foreign@example.invalid'],['createdAt',r=>r.createdAt='2026-01-01T00:00:00.000Z'],['Auth0',r=>r.authCollisions=0],['Auth2',r=>r.authCollisions=2],['public',r=>r.publicCollisions=1],['profile',r=>r.profileCollisions=1],['grants',r=>r.grantsCollisions=1],['sessions',r=>r.sessionsCollisions=1],['extra',r=>r.access_token='SECRET'],['missing',r=>delete r.schemaHash]
])test('Root criação inválida não promove LINK_A: '+name,()=>{
 const f=fixture();consume(request(f,'LINK_A','/auth/v1/admin/generate_link','POST',{type:'magiclink',email:f.s.identity.email}));const r=creationReceipt(f);mutate(r,f);assert.throws(()=>confirmarIdentidadeLogout(f.s,f.user,r));assert.equal(f.s.identity.authId,null);assert.equal(f.s.identity.authCreated,false);assert.throws(()=>reservarHashLogout(f.s,'A',f.hashes.A));
});
test('Root criação não restaura preflight alterado e não prova resposta provider divergente',()=>{
 const f=fixture();consume(request(f,'LINK_A','/auth/v1/admin/generate_link','POST',{type:'magiclink',email:f.s.identity.email}));const receipt=creationReceipt(f);
 for(const patch of [{id:id(99)},{email:'foreign@example.invalid'},{created_at:'2026-01-01T00:00:00.000Z'},{created_at:'bad'}])assert.throws(()=>confirmarIdentidadeLogout(f.s,{...f.user,...patch},receipt));
 f.s.preflight.checkedAt--;assert.throws(()=>confirmarIdentidadeLogout(f.s,f.user,creationReceipt(f)));assert.equal(f.s.identity.authId,null);
});
test('LINK_B exige mesma data factual completa, sem arredondar microssegundos ou aceitar novo Root',()=>{
 const f=fixture();f.user.created_at='2026-12-10T16:27:07.367981Z';
 consume(request(f,'LINK_A','/auth/v1/admin/generate_link','POST',{type:'magiclink',email:f.s.identity.email}));const receipt=creationReceipt(f);confirmarIdentidadeLogout(f.s,f.user,receipt);reservarHashLogout(f.s,'A',f.hashes.A);
 consume(request(f,'VERIFY_A','/auth/v1/verify','POST',{type:'email',token_hash:f.hashes.A},{headers:headers('anon')}));reservarSessaoLogout(f.s,'A',f.user,f.tokens.A);
 consume(request(f,'LINK_B','/auth/v1/admin/generate_link','POST',{type:'magiclink',email:f.s.identity.email}));
 assert.throws(()=>confirmarIdentidadeLogout(f.s,{...f.user,created_at:'2026-12-10T16:27:07.367982Z'}));assert.throws(()=>confirmarIdentidadeLogout(f.s,f.user,receipt));assert.throws(()=>reservarHashLogout(f.s,'B',f.hashes.B));
 confirmarIdentidadeLogout(f.s,f.user);reservarHashLogout(f.s,'B',f.hashes.B);
});
