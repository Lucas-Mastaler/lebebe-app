// Transporte exclusivo de homologação Auth descartável. Não autoriza o app.
import { createHash } from 'node:crypto';
export const LOGOUT_AUTH_FILE='.env.logout-auth-escopo.json';
export const LOGOUT_AUTH_FLAG='LEBEBE_LOGOUT_AUTH_ESCOPO';
export const LOGOUT_AUTH_PURPOSE='d026-logout-auth-duas-sessoes';
export const LOGOUT_AUTH_PROJECT='lwsahhiivxewvwlctppx';
export const LOGOUT_AUTH_ORIGIN=`https://${LOGOUT_AUTH_PROJECT}.supabase.co`;
const registros=new Map(); // IDs/tags/digests somente RAM no mesmo módulo ESM.
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const obj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const keys=(v,esperado)=>obj(v)&&Object.keys(v).sort().join(',')===[...esperado].sort().join(',');
const hash=(v,alg='sha256')=>createHash(alg).update(v).digest('hex');
const digest=v=>typeof v==='string'&&/^(?:[a-f0-9]{32}|[a-f0-9]{64})$/.test(v);
const observacoes=['BASELINE','POST_BAN','POST_LOCAL','POST_GLOBAL'];
const fases=new Set(['PREPARADO','LINK_A','VERIFY_A','LINK_B','VERIFY_B','BAN','UNBAN','LOCAL_A','GLOBAL_B','CLEANUP','AUTH_LIMPO','RECONCILIAR',...observacoes.flatMap(p=>['USER','CLAIMS'].flatMap(k=>['A','B'].map(a=>`${p}_${k}_${a}`)))]);
const ordem=['LINK_A','VERIFY_A','LINK_B','VERIFY_B',...['BASELINE'].flatMap(p=>['A','B'].flatMap(a=>[`${p}_USER_${a}`,`${p}_CLAIMS_${a}`])),'BAN','UNBAN',...['POST_BAN'].flatMap(p=>['A','B'].flatMap(a=>[`${p}_USER_${a}`,`${p}_CLAIMS_${a}`])),'LOCAL_A',...['POST_LOCAL'].flatMap(p=>['A','B'].flatMap(a=>[`${p}_USER_${a}`,`${p}_CLAIMS_${a}`])),'GLOBAL_B',...['POST_GLOBAL'].flatMap(p=>['A','B'].flatMap(a=>[`${p}_USER_${a}`,`${p}_CLAIMS_${a}`]))];
export const logoutAuthModePresent=(env=process.env)=>Object.hasOwn(env,LOGOUT_AUTH_FLAG);
function chaveValida(v,role){
 if(typeof v!=='string'||!v)return false;
 if(role==='anon'&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(v))return true;
 try{const c=JSON.parse(Buffer.from(v.split('.')[1],'base64url').toString());return v.startsWith('eyJ')&&c.ref===LOGOUT_AUTH_PROJECT&&c.role===role;}catch{return false;}
}
export function logoutAuthEnvironmentValid(env=process.env){
 return env[LOGOUT_AUTH_FLAG]===LOGOUT_AUTH_FILE&&env.NODE_ENV==='development'&&!env.VERCEL&&!env.VERCEL_ENV
  &&env.LEBEBE_ENV==='development'&&env.LEBEBE_EXPECTED_SUPABASE_REF===LOGOUT_AUTH_PROJECT&&env.LEBEBE_EXTERNAL_MODE==='blocked'
  &&env.LEBEBE_OFFLINE_TEST!=='1'&&env.NEXT_PUBLIC_SUPABASE_URL===LOGOUT_AUTH_ORIGIN
  &&['LEBEBE_PERMISSOES_ESCOPO','LEBEBE_ROLE_STATUS_AUTH_ESCOPO','LEBEBE_AMPLIACOES_AUTH_ESCOPO','LEBEBE_CON001_CONCORRENCIA_ESCOPO'].every(k=>!Object.hasOwn(env,k))
  &&chaveValida(env.NEXT_PUBLIC_SUPABASE_ANON_KEY,'anon')&&chaveValida(env.SUPABASE_SERVICE_ROLE_KEY,'service_role');
}
export function logoutAuthScopeHash(s){
 return hash(JSON.stringify({version:s.version,purpose:s.purpose,project:s.project,origin:s.origin,sourceCommit:s.sourceCommit,sourceTree:s.sourceTree,
  createdAt:s.createdAt,expires:s.expires,identity:{nonce:s.identity.nonce,operationalId:s.identity.operationalId,email:s.identity.email}}));
}
export function logoutAuthScopeValid(s,now=Date.now(),cleanup=false){
 if(!obj(s)||Object.keys(s).some(k=>!['version','purpose','project','origin','sourceCommit','sourceTree','createdAt','expires','identity','preflight','rootReceipts','phase','executionStartedAt','cleanupStartedAt','cleanupExpiresAt','recoveryReceipt'].includes(k))
  ||s.version!==1||s.purpose!==LOGOUT_AUTH_PURPOSE||s.project!==LOGOUT_AUTH_PROJECT||s.origin!==LOGOUT_AUTH_ORIGIN
  ||![s.sourceCommit,s.sourceTree].every(v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v))
  ||!Number.isSafeInteger(s.createdAt)||s.createdAt>now||!Number.isSafeInteger(s.expires)||s.expires<=s.createdAt||s.expires>s.createdAt+3600000
  ||!fases.has(s.phase)||!keys(s.identity,['nonce','operationalId','authId','email','authCreated','authDeleted'])||!uuid(s.identity.nonce)||!uuid(s.identity.operationalId)
  ||s.identity.nonce===s.identity.operationalId||s.identity.email!==`permissoes-${s.identity.nonce}@example.invalid`
  ||typeof s.identity.authCreated!=='boolean'||typeof s.identity.authDeleted!=='boolean'||(s.identity.authDeleted&&!s.identity.authCreated)
  ||(s.identity.authId!==null&&(!uuid(s.identity.authId)||[s.identity.nonce,s.identity.operationalId].includes(s.identity.authId)))
  ||s.identity.authCreated!==(s.identity.authId!==null)||!obj(s.rootReceipts)||Object.keys(s.rootReceipts).some(k=>!['baseline','postBan','postLocal','postGlobal'].includes(k))
  ||!(s.executionStartedAt===null||(Number.isSafeInteger(s.executionStartedAt)&&s.executionStartedAt>=s.createdAt&&s.executionStartedAt<=now)))return false;
 if(s.phase==='AUTH_LIMPO'&&(!s.identity.authCreated||!s.identity.authDeleted))return false;
 if(cleanup)return (s.phase==='CLEANUP'||s.phase==='RECONCILIAR'&&s.recoveryReceipt!==undefined)&&Number.isSafeInteger(s.cleanupStartedAt)&&s.cleanupStartedAt<=now&&(s.recoveryReceipt!==undefined||s.cleanupStartedAt<=s.expires+600000)
  &&Number.isSafeInteger(s.cleanupExpiresAt)&&s.cleanupExpiresAt>now&&s.cleanupExpiresAt>s.cleanupStartedAt&&s.cleanupExpiresAt<=s.cleanupStartedAt+600000;
 return s.expires>now;
}
export function logoutAuthPreflightValid(s,now=Date.now()){
 const p=s?.preflight;
 return keys(p,['scopeHash','checkedAt','baselineHash','schemaHash','authCollisions','publicCollisions','sessionsCollisions'])
  &&p.scopeHash===logoutAuthScopeHash(s)&&Number.isSafeInteger(p.checkedAt)&&p.checkedAt<=now&&p.checkedAt>now-300000
  &&digest(p.baselineHash)&&digest(p.schemaHash)&&['authCollisions','publicCollisions','sessionsCollisions'].every(k=>p[k]===0);
}
function registro(s){const r=registros.get(logoutAuthScopeHash(s));return r&&r.started===s.executionStartedAt?r:null;}
export function iniciarExecucaoLogout(s,now=Date.now()){
 if(!logoutAuthScopeValid(s,now)||!logoutAuthPreflightValid(s,now)||s.phase!=='PREPARADO'||s.executionStartedAt!==null||s.identity.authCreated||registros.has(logoutAuthScopeHash(s)))throw Error('DEV: execucao logout recusada');
 s.executionStartedAt=now;registros.set(logoutAuthScopeHash(s),{started:now,id:null,used:new Set(),hashes:{},sessions:{},confirmedLinks:new Set(),preflightHash:hash(JSON.stringify(s.preflight)),rank:-1,cleanup:false});
}
function creationReceiptValid(s,p,r,user,now){
 return keys(p,['scopeHash','sourceCommit','sourceTree','preflightHash','checkedAt','authId','email','createdAt','baselineHash','schemaHash','authCollisions','publicCollisions','profileCollisions','grantsCollisions','sessionsCollisions'])
  &&p.scopeHash===logoutAuthScopeHash(s)&&p.sourceCommit===s.sourceCommit&&p.sourceTree===s.sourceTree
  &&p.preflightHash===r.preflightHash&&hash(JSON.stringify(s.preflight))===r.preflightHash
  &&p.baselineHash===s.preflight.baselineHash&&p.schemaHash===s.preflight.schemaHash
  &&Number.isSafeInteger(p.checkedAt)&&p.checkedAt<=now&&p.checkedAt>now-300000&&p.checkedAt>=r.started
  &&p.authId===user.id&&p.email===user.email&&p.createdAt===user.created_at&&p.authCollisions===1
  &&['publicCollisions','profileCollisions','grantsCollisions','sessionsCollisions'].every(k=>p[k]===0);
}
export function confirmarIdentidadeLogout(s,user,creationReceipt){
 const r=registro(s),slot=s.phase==='LINK_A'?'A':s.phase==='LINK_B'?'B':null;
 if(!logoutAuthScopeValid(s)||!r||!slot||!r.used.has('LINK_'+slot)||!obj(user)||!uuid(user.id)||user.email!==s.identity.email
  ||[s.identity.nonce,s.identity.operationalId].includes(user.id)||typeof user.created_at!=='string'||!Number.isFinite(Date.parse(user.created_at))
  ||(slot==='A'&&(r.id!==null||s.identity.authCreated||!creationReceiptValid(s,creationReceipt,r,user,Date.now())))
  ||(slot==='B'&&(r.id!==user.id||r.createdAt!==user.created_at||creationReceipt!==undefined)))throw Error('DEV: identidade logout nao confirmada');
 // A transição própria 0→1 é atestada pelo Root e vinculada ao preflight.
 // created_at do Auth não compartilha comprovadamente o relógio local Node.
 if(slot==='A')r.createdAt=user.created_at;
 r.id=user.id;r.confirmedLinks.add(slot);s.identity.authId=user.id;s.identity.authCreated=true;
}
export function reservarHashLogout(s,slot,value){
 const r=registro(s);
 if(!logoutAuthScopeValid(s)||!r||!r.id||!['A','B'].includes(slot)||s.phase!=='LINK_'+slot||!r.used.has(s.phase)||!r.confirmedLinks.has(slot)||r.hashes[slot]
  ||typeof value!=='string'||!/^[a-f0-9]{40,64}$/.test(value)||Object.values(r.hashes).some(x=>x===hash(value)))throw Error('DEV: hash logout recusado');
 r.hashes[slot]=hash(value);
}
export function reservarSessaoLogout(s,slot,user,accessToken){
 const r=registro(s);let jwt;
 try{jwt=JSON.parse(Buffer.from(accessToken.split('.')[1],'base64url').toString());}catch{throw Error('DEV: sessao logout recusada');}
 // Decode só reduz o transporte reservado. Não substitui validação Auth/JWKS.
 if(!logoutAuthScopeValid(s)||!r||!['A','B'].includes(slot)||s.phase!=='VERIFY_'+slot||!r.used.has(s.phase)||r.sessions[slot]||!obj(user)||user.id!==r.id||user.email!==s.identity.email
  ||typeof accessToken!=='string'||accessToken.length<40||jwt.iss!==LOGOUT_AUTH_ORIGIN+'/auth/v1'||jwt.sub!==r.id||jwt.role!=='authenticated'||!uuid(jwt.session_id)
  ||!Number.isSafeInteger(jwt.exp)||jwt.exp*1000<=Date.now()||Object.values(r.sessions).some(x=>x.tag===hash(jwt.session_id,'md5')))throw Error('DEV: sessao logout recusada');
 r.sessions[slot]={token:hash(accessToken),tag:hash(jwt.session_id,'md5'),exp:jwt.exp};
}
export function obterTagsSessoesLogout(s){
 const r=registro(s);if(!r?.sessions.A||!r.sessions.B)throw Error('DEV: sessoes logout nao confirmadas');
 return Object.freeze({A:r.sessions.A.tag,B:r.sessions.B.tag});
}
function recibo(s,name,counts,now){
 const p=s.rootReceipts[name],r=registro(s);
 return keys(p,['scopeHash','checkedAt','authId','sidTags','counts','totalOwnSessions'])&&p.scopeHash===logoutAuthScopeHash(s)&&p.authId===r?.id
  &&Number.isSafeInteger(p.checkedAt)&&p.checkedAt<=now&&p.checkedAt>now-300000&&keys(p.sidTags,['A','B'])&&p.sidTags.A===r?.sessions.A?.tag&&p.sidTags.B===r?.sessions.B?.tag
  &&keys(p.counts,['A','B'])&&p.counts.A===counts.A&&p.counts.B===counts.B&&p.totalOwnSessions===counts.A+counts.B;
}
export function iniciarLimpezaLogout(s,now=Date.now()){
 const r=registro(s);if(!r?.id||r.cleanup||s.identity.authDeleted||now>s.expires+600000||!logoutAuthScopeValid(s,Math.min(now,s.expires-1)))throw Error('DEV: cleanup logout recusado');
 r.cleanup=true;s.phase='CLEANUP';s.cleanupStartedAt=now;s.cleanupExpiresAt=now+600000;
}
function recoveryReceiptValid(s,p,now){
 return keys(p,['scopeHash','checkedAt','candidateId','email','createdAt','executionStartedAt','authCollisions','publicCollisions','profileCollisions','grantsCollisions'])
  &&p.scopeHash===logoutAuthScopeHash(s)&&Number.isSafeInteger(p.checkedAt)&&p.checkedAt<=now&&p.checkedAt>now-300000
  &&uuid(p.candidateId)&&![s.identity.nonce,s.identity.operationalId].includes(p.candidateId)&&p.email===s.identity.email
  &&Number.isFinite(Date.parse(p.createdAt))&&Date.parse(p.createdAt)>=s.executionStartedAt&&Date.parse(p.createdAt)<=p.checkedAt
  &&p.executionStartedAt===s.executionStartedAt&&p.checkedAt>=s.executionStartedAt&&p.authCollisions===1
  &&['publicCollisions','profileCollisions','grantsCollisions'].every(k=>p[k]===0)
  &&(s.identity.authId===null||s.identity.authId===p.candidateId);
}
// Um recibo Root não promove identidade. Só arma UMA leitura do candidato;
// a resposta própria do provedor será validada antes de qualquer exclusão.
export function prepararLimpezaReconciliadaLogout(s,p,now=Date.now()){
 if(!logoutAuthScopeValid(s,now,true)&&!logoutAuthScopeValid(s,now)&&!logoutAuthScopeValid(s,s.expires-1))throw Error('DEV: reconciliacao logout recusada');
 const prior=registro(s);
 if(!['RECONCILIAR','CLEANUP'].includes(s.phase)||Object.hasOwn(s,'recoveryReceipt')||s.executionStartedAt===null||s.executionStartedAt>s.expires||!logoutAuthPreflightValid(s,s.executionStartedAt)||s.identity.authDeleted
  ||prior?.recovery||prior?.used.has('CLEANUP')||!recoveryReceiptValid(s,p,now))throw Error('DEV: reconciliacao logout recusada');
 s.recoveryReceipt=structuredClone(p);s.phase='RECONCILIAR';s.cleanupStartedAt=now;s.cleanupExpiresAt=now+600000;
 registros.set(logoutAuthScopeHash(s),{started:s.executionStartedAt,id:null,used:new Set(),rank:-1,cleanup:true,
  recovery:{receiptHash:hash(JSON.stringify(s.recoveryReceipt)),candidate:p.candidateId,verified:false,started:now,expires:now+600000}});
}
export function confirmarIdentidadeLimpezaLogout(s,user,now=Date.now()){
 const r=registro(s),p=s.recoveryReceipt;
 if(!logoutAuthScopeValid(s,now,true)||!r?.recovery||r.recovery.verified||!r.used.has('RECOVERY_GET')
  ||hash(JSON.stringify(p))!==r.recovery.receiptHash||!obj(user)||user.id!==p.candidateId||user.email!==s.identity.email
  ||!Number.isFinite(Date.parse(user.created_at))||Date.parse(user.created_at)!==Date.parse(p.createdAt)
  ||Date.parse(user.created_at)<s.executionStartedAt||Date.parse(user.created_at)>now)throw Error('DEV: identidade cleanup nao confirmada');
 r.id=user.id;r.recovery.verified=true;s.identity.authId=user.id;s.identity.authCreated=true;s.phase='CLEANUP';
}
function headersValid(options,env,tipo,token){
 const h=new Headers(options.headers??{}),allowed=['apikey','authorization','content-type','accept','x-client-info','x-supabase-api-version'];
 if([...h.keys()].some(k=>!allowed.includes(k))||h.has('x-supabase-api-version')&&h.get('x-supabase-api-version')!=='2024-01-01'
  ||h.has('content-type')&&!['application/json','application/json;charset=UTF-8'].includes(h.get('content-type')))return false;
 const key=tipo==='service'?env.SUPABASE_SERVICE_ROLE_KEY:env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 return h.get('apikey')===key&&(tipo==='user'?h.get('authorization')==='Bearer '+token:h.get('authorization')==='Bearer '+key);
}
function jsonBody(options){try{return JSON.parse(options.body);}catch{return null;}}
function requestKey(url,options,env,now){
 const s=options?.logoutScope,cleanup=s?.phase==='CLEANUP'||s?.phase==='RECONCILIAR'&&s?.recoveryReceipt!==undefined;
 if(!logoutAuthEnvironmentValid(env)||!logoutAuthScopeValid(s,now,cleanup)||url.origin!==LOGOUT_AUTH_ORIGIN||url.protocol!=='https:'||url.username||url.password||url.hash)return null;
 const r=registro(s);if(!r||s.identity.authDeleted||r.cleanup!==cleanup)return null;
 const method=String(options.method??'GET').toUpperCase(),p=s.phase,path=url.pathname;
 if(r.recovery){
  if(!cleanup||s.cleanupStartedAt!==r.recovery.started||s.cleanupExpiresAt!==r.recovery.expires||hash(JSON.stringify(s.recoveryReceipt))!==r.recovery.receiptHash||url.search||!headersValid(options,env,'service'))return null;
  if(p==='RECONCILIAR'&&!r.recovery.verified)return method==='GET'&&path==='/auth/v1/admin/users/'+r.recovery.candidate&&options.body===undefined?'RECOVERY_GET':null;
  return p==='CLEANUP'&&r.recovery.verified&&r.id===s.identity.authId&&method==='DELETE'&&path==='/auth/v1/admin/users/'+r.id&&keys(jsonBody(options),['should_soft_delete'])&&jsonBody(options).should_soft_delete===false?'CLEANUP':null;
 }
 if(r.id!==s.identity.authId||s.recoveryReceipt!==undefined)return null;
 if(!cleanup&&(ordem.indexOf(p)<0||ordem.indexOf(p)<r.rank))return null;
 if(cleanup)return method==='DELETE'&&path==='/auth/v1/admin/users/'+r.id&&!url.search&&headersValid(options,env,'service')&&keys(jsonBody(options),['should_soft_delete'])&&jsonBody(options).should_soft_delete===false?'CLEANUP':null;
 // Preflight foi fresco no armamento e fica selado em RAM. Pausas MCP usam
 // recibos próprios frescos; não reutilizar o preflight como novo atestado.
 if(hash(JSON.stringify(s.preflight))!==r.preflightHash)return null;
 if(p==='LINK_A'||p==='LINK_B'){
  const slot=p.at(-1),ready=slot==='A'?!r.id:!!r.sessions.A;
  return ready&&method==='POST'&&path==='/auth/v1/admin/generate_link'&&!url.search&&headersValid(options,env,'service')&&keys(jsonBody(options),['type','email'])&&jsonBody(options).type==='magiclink'&&jsonBody(options).email===s.identity.email?p:null;
 }
 if(p==='VERIFY_A'||p==='VERIFY_B'){
  const slot=p.at(-1),b=jsonBody(options),emptyMeta=b?.gotrue_meta_security===undefined||keys(b.gotrue_meta_security,[]);
  return r.id&&method==='POST'&&path==='/auth/v1/verify'&&!url.search&&headersValid(options,env,'anon')&&obj(b)&&['type','token_hash','gotrue_meta_security'].every(k=>Object.keys(b).includes(k)||k==='gotrue_meta_security')&&Object.keys(b).every(k=>['type','token_hash','gotrue_meta_security'].includes(k))&&emptyMeta&&b.type==='email'&&typeof b.token_hash==='string'&&r.hashes[slot]===hash(b.token_hash)?p:null;
 }
 if(p==='BAN'||p==='UNBAN'){
  const b=jsonBody(options),ready=p==='BAN'?r.sessions.A&&r.sessions.B&&r.used.has('BASELINE_USER_A')&&r.used.has('BASELINE_USER_B')&&recibo(s,'baseline',{A:1,B:1},now):r.used.has('BAN');
  return ready&&method==='PUT'&&path==='/auth/v1/admin/users/'+r.id&&!url.search&&headersValid(options,env,'service')&&keys(b,['ban_duration'])&&b.ban_duration===(p==='BAN'?'1s':'none')?p:null;
 }
 if(p==='LOCAL_A'||p==='GLOBAL_B'){
  const slot=p==='LOCAL_A'?'A':'B',session=r.sessions[slot],h=new Headers(options.headers??{}),token=h.get('authorization')?.slice(7);
  const ready=p==='LOCAL_A'?r.used.has('UNBAN')&&recibo(s,'postBan',{A:1,B:1},now):r.used.has('LOCAL_A')&&recibo(s,'postLocal',{A:0,B:1},now);
  return ready&&session&&session.exp*1000>now&&typeof token==='string'&&session.token===hash(token)&&method==='POST'&&path==='/auth/v1/logout'&&url.search===(p==='LOCAL_A'?'?scope=local':'?scope=global')&&headersValid(options,env,'user',token)&&(options.body===undefined||options.body===null||options.body==='')?p:null;
 }
 const match=/^(BASELINE|POST_BAN|POST_LOCAL|POST_GLOBAL)_(USER|CLAIMS)_([AB])$/.exec(p);
 if(!match||method!=='GET'||url.search||options.body!==undefined)return null;
 const [,prefix,kind,slot]=match,session=r.sessions[slot],h=new Headers(options.headers??{}),token=h.get('authorization')?.slice(7);
 if(!r.sessions.A||!r.sessions.B||!session||session.exp*1000<=now||(prefix==='POST_BAN'&&!r.used.has('UNBAN'))||(prefix==='POST_LOCAL'&&!r.used.has('LOCAL_A'))||(prefix==='POST_GLOBAL'&&!r.used.has('GLOBAL_B')))return null;
 if(kind==='CLAIMS'&&path==='/auth/v1/.well-known/jwks.json'&&headersValid(options,env,'anon'))return p+':JWKS';
 return path==='/auth/v1/user'&&typeof token==='string'&&session.token===hash(token)&&headersValid(options,env,'user',token)?p:null;
}
export function logoutAuthRequestAllowed(url,options,env=process.env,now=Date.now()){
 try{const k=requestKey(url,options,env,now);return k!==null&&!registro(options.logoutScope).used.has(k);}catch{return false;}
}
// ÚNICO ponto de consumo, chamado pelo interceptor imediatamente antes do I/O.
export function consumirLogoutAuthRequest(url,options,env=process.env,now=Date.now()){
 if(!logoutAuthRequestAllowed(url,options,env,now))throw Error('DEV: requisicao logout recusada');
 const r=registro(options.logoutScope);r.used.add(requestKey(url,options,env,now));r.rank=Math.max(r.rank,ordem.indexOf(options.logoutScope.phase));
}
