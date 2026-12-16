import { logoutAuthModePresent, logoutAuthRequestAllowed } from './logout-auth-policy.mjs';
import { maticRequestAllowed } from './matic-homologacao-policy.mjs';
import { syntheticRequestAllowed } from './synthetic-policy.mjs';
import { con001RequestAllowed } from './con001-concorrencia-policy.mjs';
import { roleStatusAuthModePresent, roleStatusAuthRequestAllowed } from './role-status-auth-policy.mjs';
import { ampliacoesModePresent, ampliacoesRequestAllowed } from './ampliacoes-auth-policy.mjs';
export const DEV_REF='lwsahhiivxewvwlctppx';
export function assertDevUrl(value) {
 let u;try{u=new URL(value)}catch{throw Error('DEV: URL invalida')}
 if(u.protocol!=='https:'||u.hostname!==DEV_REF+'.supabase.co'||u.username||u.password||(u.port&&u.port!=='443'))throw Error('DEV: destino Supabase recusado');
 return u;
}
export function assertDevKey(key,role) {
 if(!key)throw Error('DEV: chave ausente');
 if(key.startsWith('eyJ')){let c;try{c=JSON.parse(Buffer.from(key.split('.')[1],'base64url'))}catch{throw Error('DEV: chave invalida')}
 if(c.ref!==DEV_REF||(role&&c.role!==role))throw Error('DEV: chave de outro projeto ou papel')}
 else if(role==='service_role'||!key.startsWith('sb_publishable_'))throw Error('DEV: formato de chave recusado');
}
export function assertDevDatabaseUrl(value) {
 let u;try{u=new URL(value)}catch{throw Error('DEV: conexao invalida')}
 const direct=u.hostname==='db.'+DEV_REF+'.supabase.co'&&decodeURIComponent(u.username)==='postgres';
 const pooler=/^[a-z0-9.-]+\.pooler\.supabase\.com$/.test(u.hostname)&&decodeURIComponent(u.username)==='postgres.'+DEV_REF;
 if(!['postgres:','postgresql:'].includes(u.protocol)||(!direct&&!pooler)||u.pathname!=='/postgres')throw Error('DEV: conexao PostgreSQL recusada');
 return u;
}
export function assertAllowedRequest(value,options={}) {
 let u;try{u=new URL(value)}catch{throw Error('DEV: requisicao invalida')}
 if(process.env.LEBEBE_MATIC_HOMOLOGACAO_ESCOPO || options.maticScope !== undefined){
  if(maticRequestAllowed(u,options,options.maticScope))return;
  throw Error('DEV: requisicao fora do escopo Matic homologacao');
 }
 if(logoutAuthModePresent()||options.logoutScope!==undefined){
  if(logoutAuthRequestAllowed(u,options))return;
  throw Error('DEV: requisicao fora do escopo Logout Auth');
 }
 if(ampliacoesModePresent()||options.ampliacoesScope!==undefined){
  if(ampliacoesRequestAllowed(u,options))return;
  throw Error('DEV: requisicao fora do escopo Ampliacoes Auth HTTP');
 }
 if(roleStatusAuthModePresent()||options.roleStatusAuthScope!==undefined){
  if(roleStatusAuthRequestAllowed(u,options))return;
  throw Error('DEV: requisicao fora do escopo A7 Auth HTTP');
 }
 if(options.con001Scope!==undefined){
  if(process.env.LEBEBE_OFFLINE_TEST!=='1'&&con001RequestAllowed(u,options))return;
  throw Error('DEV: requisicao fora do escopo CON001');
 }
 if(process.env.LEBEBE_OFFLINE_TEST==='1'){
  if(['http:','https:'].includes(u.protocol)&&['localhost','127.0.0.1','[::1]'].includes(u.hostname)&&!u.username&&!u.password)return;
  throw Error('DEV: integracao externa bloqueada antes do transporte');
 }
 if(u.protocol==='https:'&&u.hostname===DEV_REF+'.supabase.co'&&!u.username&&!u.password&&(!u.port||u.port==='443')){
  if(['GET','HEAD'].includes(String(options.method??'GET').toUpperCase()))return;
  if(syntheticRequestAllowed(u,options))return;
  throw Error('DEV: escrita remota bloqueada nesta etapa de preparacao');
 }
 if(['http:','https:'].includes(u.protocol)&&['localhost','127.0.0.1','[::1]'].includes(u.hostname))return;

 const method=String(options.method??'GET').toUpperCase();
 const fontHeaders=new Set(['user-agent','accept','accept-encoding','accept-language','cache-control']);
 const headersSafe=[...new Headers(options.headers??{}).keys()].every(h=>fontHeaders.has(h));
 const families=u.searchParams.getAll('family');
 const fontCss=u.hostname==='fonts.googleapis.com'&&u.pathname==='/css2'&&families.length>0&&families.every(f=>['Geist','Geist Mono','Caveat'].includes(f.split(':')[0]))&&[...u.searchParams.keys()].every(k=>['family','display'].includes(k));
 const fontBinary=u.hostname==='fonts.gstatic.com'&&/^\/s\/(geist|geistmono|caveat)\/[a-zA-Z0-9/_-]+\.woff2$/.test(u.pathname)&&!u.search;
 if(options.allowFontAssets&&method==='GET'&&headersSafe&&u.protocol==='https:'&&!u.username&&!u.password&&!u.hash&&(!u.port||u.port==='443')&&(fontCss||fontBinary))return;
 throw Error('DEV: integracao externa bloqueada antes do transporte');
}
export const OPERATIONAL_ENV=/^(NFE_DFE_|DIGISAC_|DEEPSEEK_|GOOGLE_|GMAIL_|RESEND_|UPSTASH_|APPSCRIPT_|APPS_SCRIPT_|AUTOMACAO_VPS_|ALTERVISION_|LOCATIONIQ_|SGI_CLASSIFICACAO_|DESLOCAMENTOS_|HUB_VENDAS_ALERTAS_|CRON_SECRET$|AUDITORIA_INTERNAL_SECRET$|SUPABASE_ACCESS_TOKEN$|SUPABASE_DB_PASSWORD$|DATABASE_URL$|POSTGRES_)/;
