// Exceção fechada D-026: somente homologação própria DEV. Não concede direitos no app.
import {createHash} from 'node:crypto';
import {syntheticRequestAllowed,syntheticScopeValid} from './synthetic-policy.mjs';
export const AMPLIACOES_FILE='.env.permissoes-escopo.json';
export const AMPLIACOES_FLAG='LEBEBE_AMPLIACOES_AUTH_ESCOPO';
export const AMPLIACOES_PURPOSE='d026-ampliacoes-horario-auth-http';
export const AMPLIACOES_PROJECT='lwsahhiivxewvwlctppx';
export const AMPLIACOES_COMMIT='87f53b9e20bfe5b69875fe962d11306b58c44238';
export const AMPLIACOES_TREE='af8e20bd845429e65d4246c9efab4da243a0acbc';
export const AMPLIACOES_ORIGIN='http://127.0.0.1:3251';
export const AMPLIACOES_IP='192.0.2.98',AMPLIACOES_UA='LeBebe-D026-Ampliacoes-Auth-HTTP';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const keys=(v,k)=>object(v)&&Object.keys(v).sort().join(',')===k;
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export const ampliacoesModePresent=(env=process.env)=>Object.hasOwn(env,AMPLIACOES_FLAG);
export function ampliacoesEnvironmentValid(env=process.env){
 return env[AMPLIACOES_FLAG]===AMPLIACOES_FILE&&env.LEBEBE_PERMISSOES_ESCOPO===AMPLIACOES_FILE
  &&env.NODE_ENV==='development'&&!env.VERCEL&&!env.VERCEL_ENV&&env.LEBEBE_ENV==='development'
  &&env.LEBEBE_EXPECTED_SUPABASE_REF===AMPLIACOES_PROJECT&&env.LEBEBE_EXTERNAL_MODE==='blocked'
  &&env.LEBEBE_PERFIS_EDITOR==='true'&&env.LEBEBE_OFFLINE_TEST!=='1'
  &&!Object.hasOwn(env,'LEBEBE_ROLE_STATUS_AUTH_ESCOPO')&&!Object.hasOwn(env,'LEBEBE_CON001_CONCORRENCIA_ESCOPO')
  &&env.NEXT_PUBLIC_SUPABASE_URL===`https://${AMPLIACOES_PROJECT}.supabase.co`;
}
export function ampliacoesScopeHash(s){
 return createHash('sha256').update(JSON.stringify({version:s.version,purpose:s.purpose,project:s.project,createdAt:s.createdAt,expires:s.expires,
  candidateCommit:s.candidateCommit,candidateTree:s.candidateTree,profile:s.profile,profileKey:s.profileKey,windowId:s.windowId,
  actors:s.actors.map(a=>({kind:a.kind,operationalId:a.operationalId,email:a.email}))})).digest('hex');
}
export function ampliacoesPreflightValid(s,now=Date.now()){
 const p=s?.preflight;
 return object(p)&&p.scopeHash===ampliacoesScopeHash(s)&&Number.isSafeInteger(p.checkedAt)&&p.checkedAt<=now&&p.checkedAt>now-300000
  &&typeof p.schemaHash==='string'&&/^[a-f0-9]{32}$/.test(p.schemaHash)&&typeof p.baselineHash==='string'&&/^[a-f0-9]{32}$/.test(p.baselineHash)
  &&Number.isSafeInteger(p.otherActiveSuperadmins)&&p.otherActiveSuperadmins>0
  &&['publicCollisions','authCollisions','auditCollisions','profileCollisions','windowCollisions','linkCollisions','reservasCollisions'].every(k=>p[k]===0);
}
export function ampliacoesScopeValid(s,now=Date.now(),cleanup=false){
 if(!object(s)||s.version!==1||s.purpose!==AMPLIACOES_PURPOSE||s.project!==AMPLIACOES_PROJECT
  ||s.candidateCommit!==AMPLIACOES_COMMIT||s.candidateTree!==AMPLIACOES_TREE||!uuid(s.profile)||!uuid(s.windowId)||s.windowId===s.profile
  ||typeof s.profileKey!=='string'||!/^teste_permissoes_[a-f0-9_]+$/.test(s.profileKey)||!Number.isSafeInteger(s.createdAt)||s.createdAt>now
  ||!Number.isSafeInteger(s.expires)||s.expires<=s.createdAt||s.expires>s.createdAt+3600000
  ||!['PREPARADO','AUTH_PENDENTE','HTTP_EM_CURSO','HTTP_CONFIRMADO','RECONCILIAR','CLEANUP_ONLY','AUTH_LIMPO'].includes(s.stage)
  ||typeof s.setupConfirmed!=='boolean'||!['nao_executado','confirmado','reconciliar'].includes(s.httpOutcome)
  ||!Array.isArray(s.actors)||s.actors.length!==2) return false;
 if(cleanup){if(s.stage!=='CLEANUP_ONLY'||!Number.isSafeInteger(s.cleanupRequestedAt)||s.cleanupRequestedAt>now
  ||!Number.isSafeInteger(s.cleanupExpiresAt)||s.cleanupExpiresAt<=now||s.cleanupExpiresAt>s.cleanupRequestedAt+600000)return false;}
 else if(!syntheticScopeValid(s,now))return false;
 if(Object.hasOwn(s,'executionStartedAt')&&(s.stage==='PREPARADO'||!Number.isSafeInteger(s.executionStartedAt)||s.executionStartedAt<s.createdAt||s.executionStartedAt>now))return false;
 if(['AUTH_PENDENTE','HTTP_EM_CURSO','HTTP_CONFIRMADO','RECONCILIAR'].includes(s.stage)&&!Number.isSafeInteger(s.executionStartedAt))return false;
 if(!Array.isArray(s.httpResults)||s.httpResults.length>14||!object(s.revisions)||Object.entries(s.revisions).some(([k,v])=>!['R0','R1','R2','R3','R4'].includes(k)||!sha(v)))return false;
 if(!s.httpResults.every((r,i)=>keys(r,'accepted,expected,status,step')&&r.step===passosAmpliacoes(s)[i].step&&r.expected===passosAmpliacoes(s)[i].expected
  &&Number.isInteger(r.status)&&r.status>=100&&r.status<=599&&typeof r.accepted==='boolean'))return false;
 if(s.plannedData!==null){try{if(!bodyEqual(s.plannedData,dadosPlanejados(s.databaseReference)))return false;}catch{return false;}}
 if(!s.actors.every(a=>keys(a,'authCreated,authDeleted,authId,email,generation,kind,operationalId')&&['sa','alvo'].includes(a.kind)
  &&uuid(a.operationalId)&&uuid(a.authId)&&a.email===`permissoes-${a.operationalId}@example.invalid`
  &&typeof a.authCreated==='boolean'&&typeof a.authDeleted==='boolean'&&(!a.authDeleted||a.authCreated)
  &&['reservado','pendente','confirmado','incerto','limpo'].includes(a.generation)
  &&(!a.authCreated||['confirmado','limpo'].includes(a.generation))))return false;
 if(s.stage==='HTTP_EM_CURSO'&&!s.actors.every(a=>a.authCreated&&!a.authDeleted&&a.generation==='confirmado'))return false;
 return ['kind','operationalId','authId','email'].every(k=>new Set(s.actors.map(a=>a[k])).size===2)
  &&new Set([s.profile,s.windowId,...s.actors.flatMap(a=>[a.operationalId,a.authId])]).size===6;
}
export function dadosPlanejados(reference){
 const date=new Date(reference);if(!Number.isFinite(date.getTime()))throw Error('referencia_db_invalida');
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).map(p=>[p.type,p.value]));
 const day=`${parts.year}-${parts.month}-${parts.day}`;
 const offset=n=>{const d=new Date(day+'T12:00:00.000Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
 const base={diasSemana:[0,1,2,3,4,5,6],horaInicio:'00:00',horaFim:'24:00'};
 return {criar:{...base,vigenciaInicio:day,vigenciaFim:day},alterar:{...base,vigenciaInicio:day,vigenciaFim:offset(1)},expirar:{...base,vigenciaInicio:offset(-2),vigenciaFim:offset(-1)}};
}
const bodyEqual=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function passoAtual(s){const p=passosAmpliacoes(s)[s.httpResults.length];return p?.step===s.pendingHttpStep?p:null;}
export function passosAmpliacoes(s){
 const r=s.revisions??{},d=s.plannedData;
 const put=(operacao,revisaoEsperada,dados)=>({operacao,janelaId:s.windowId,revisaoEsperada,...(operacao==='revogar'?{dados:null}:{dados})});
 return [
  {step:'anon_get',actor:null,method:'GET',expected:401}, {step:'anon_put',actor:null,method:'PUT',body:{},expected:401},
  {step:'alvo_get',actor:'alvo',method:'GET',expected:403},{step:'alvo_put',actor:'alvo',method:'PUT',body:{},expected:403},
  {step:'sa_ler',actor:'sa',method:'GET',expected:200},
  {step:'sa_criar',actor:'sa',method:'PUT',body:put('criar',r.R0,d?.criar),expected:200},
  {step:'sa_alterar',actor:'sa',method:'PUT',body:put('alterar',r.R1,d?.alterar),expected:200},
  {step:'sa_stale',actor:'sa',method:'PUT',body:put('alterar',r.R1,d?.alterar),expected:409},
  {step:'sa_reconciliar',actor:'sa',method:'GET',expected:200},
  {step:'sa_expirar',actor:'sa',method:'PUT',body:put('alterar',r.R2,d?.expirar),expected:200},
  {step:'sa_ler_expirada',actor:'sa',method:'GET',expected:200},
  {step:'sa_revogar',actor:'sa',method:'PUT',body:put('revogar',r.R3,null),expected:200},
  {step:'sa_repetir_revogar',actor:'sa',method:'PUT',body:put('revogar',r.R4,null),expected:200},
  {step:'sa_ressuscitar',actor:'sa',method:'PUT',body:put('alterar',r.R4,d?.alterar),expected:422},
 ];
}
function serviceHeaders(options,env,user=false,anon=false){
 const h=new Headers(options.headers??{}),allowed=['apikey','authorization','content-type','accept','x-client-info','content-profile','accept-profile','x-supabase-api-version'];
 if([...h.keys()].some(k=>!allowed.includes(k))||['content-profile','accept-profile'].some(k=>h.has(k)&&h.get(k)!=='public'))return false;
 const key=anon?env.NEXT_PUBLIC_SUPABASE_ANON_KEY:env.SUPABASE_SERVICE_ROLE_KEY;
 return typeof key==='string'&&key.length>0&&h.get('apikey')===key&&h.get('authorization')?.startsWith('Bearer ')
  &&(user||h.get('authorization')==='Bearer '+key);
}
function ownToken(options,s,now){try{const token=new Headers(options.headers).get('authorization')?.slice(7),j=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString());
 return j.iss===`https://${AMPLIACOES_PROJECT}.supabase.co/auth/v1`&&j.role==='authenticated'&&Number.isSafeInteger(j.exp)&&j.exp*1000>now
  &&s.actors.some(a=>a.authCreated&&!a.authDeleted&&a.authId===j.sub);}catch{return false;}}
function exactQuery(url,expected){return [...url.searchParams].length===Object.keys(expected).length&&Object.entries(expected).every(([k,v])=>url.searchParams.getAll(k).length===1&&url.searchParams.get(k)===v);}
export function ampliacoesRequestAllowed(url,options,env=process.env,now=Date.now()){
 const s=options.ampliacoesScope,cleanup=s?.stage==='CLEANUP_ONLY';
 if(!ampliacoesEnvironmentValid(env)||!ampliacoesScopeValid(s,now,cleanup)||url.username||url.password||url.hash)return false;
 const method=String(options.method??'GET').toUpperCase(),target=s.actors.find(a=>a.kind==='alvo'),sa=s.actors.find(a=>a.kind==='sa');
 if(url.origin===AMPLIACOES_ORIGIN){
  if(cleanup||s.stage!=='HTTP_EM_CURSO'||!s.setupConfirmed||!ampliacoesPreflightValid(s,now)||url.search
   ||url.pathname!==`/api/superadmin/usuarios/${target.operationalId}/ampliacoes-horario`)return false;
  const p=passoAtual(s);if(!p||p.method!==method||(p.actor==='sa'&&method==='PUT'&&!sha(p.body.revisaoEsperada)))return false;
  const h=new Headers(options.headers??{});
  if([...h.keys()].some(k=>!['content-type','cookie','user-agent','x-forwarded-for'].includes(k))||h.get('user-agent')!==AMPLIACOES_UA||h.get('x-forwarded-for')!==AMPLIACOES_IP
   ||(p.actor?!h.get('cookie'):h.has('cookie'))||h.has('authorization'))return false;
  if(method==='GET')return options.body===undefined&&!h.has('content-type');
  try{return h.get('content-type')==='application/json'&&bodyEqual(JSON.parse(options.body),p.body);}catch{return false;}
 }
 if(url.protocol!=='https:'||url.hostname!==`${AMPLIACOES_PROJECT}.supabase.co`||(url.port&&url.port!=='443'))return false;
 if(cleanup){
  let hard=options.body===undefined;try{if(typeof options.body==='string'){const b=JSON.parse(options.body);hard=keys(b,'should_soft_delete')&&b.should_soft_delete===false;}}catch{return false;}
  return method==='DELETE'&&!url.search&&hard&&serviceHeaders(options,env)&&s.actors.some(a=>a.authCreated&&!a.authDeleted&&url.pathname==='/auth/v1/admin/users/'+a.authId);
 }
 if(!s.setupConfirmed||!ampliacoesPreflightValid(s,now))return false;
 if(url.pathname==='/auth/v1/user')return method==='GET'&&!url.search&&serviceHeaders(options,env,true,true)&&ownToken(options,s,now);
 if(url.pathname==='/auth/v1/logout')return serviceHeaders(options,env,true,true)&&syntheticRequestAllowed(url,{...options,syntheticScope:s});
 if(url.pathname==='/auth/v1/admin/generate_link'){
  if(s.stage!=='AUTH_PENDENTE'||!serviceHeaders(options,env))return false;
  try{const b=JSON.parse(options.body);return keys(b,'email,type')&&b.type==='magiclink'&&s.actors.some(a=>!a.authCreated&&a.generation==='pendente'&&a.email===b.email)&&syntheticRequestAllowed(url,{...options,syntheticScope:s});}catch{return false;}
 }
 if(url.pathname==='/auth/v1/verify')return s.stage==='AUTH_PENDENTE'&&serviceHeaders(options,env,false,true)&&syntheticRequestAllowed(url,{...options,syntheticScope:s});
 if(s.stage!=='HTTP_EM_CURSO'||!serviceHeaders(options,env)||!passoAtual(s))return false;
 if(method==='GET'&&url.pathname==='/rest/v1/usuarios_permitidos')return s.actors.some(a=>exactQuery(url,{select:'id,email,role,ativo',email:'eq.'+a.email}))||exactQuery(url,{select:'id,email',id:'eq.'+target.operationalId});
 if(method!=='POST'||url.search||new Headers(options.headers).get('content-type')!=='application/json')return false;
 const p=passoAtual(s);if(!p||p.actor!=='sa')return false;
 try{
  const b=JSON.parse(options.body);
  if(url.pathname==='/rest/v1/rpc/consultar_ampliacoes_horario_usuario')return p.method==='GET'&&keys(b,'p_ator,p_usuario')&&b.p_ator===sa.operationalId&&b.p_usuario===target.operationalId;
  if(url.pathname!=='/rest/v1/rpc/operar_ampliacao_horario_usuario'||p.method!=='PUT'||!sha(p.body.revisaoEsperada))return false;
  return keys(b,'p_ator,p_dados,p_janela,p_operacao,p_revisao_esperada,p_usuario')&&b.p_ator===sa.operationalId&&b.p_usuario===target.operationalId
   &&b.p_janela===s.windowId&&b.p_operacao===p.body.operacao&&b.p_revisao_esperada===p.body.revisaoEsperada&&bodyEqual(b.p_dados,p.body.dados);
 }catch{return false;}
}
