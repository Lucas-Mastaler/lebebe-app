import {existsSync,readFileSync,realpathSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import {syncBuiltinESMExports} from 'node:module';
import {execFileSync} from 'node:child_process';
import nextEnv from '@next/env';
import {DEV_REF,OPERATIONAL_ENV,assertDevUrl,assertDevKey,assertAllowedRequest} from './policy.mjs';
import {A7_COMMIT,A7_TREE,ROLE_STATUS_AUTH_FILE,ROLE_STATUS_AUTH_FLAG,roleStatusAuthModePresent,roleStatusAuthEnvironmentValid} from './role-status-auth-policy.mjs';
import {AMPLIACOES_COMMIT,AMPLIACOES_TREE,AMPLIACOES_FILE,AMPLIACOES_FLAG,ampliacoesModePresent,ampliacoesEnvironmentValid} from './ampliacoes-auth-policy.mjs';
const a7=roleStatusAuthModePresent();
const ampliacoes=ampliacoesModePresent();
const root=a7||ampliacoes?process.cwd():fileURLToPath(new URL('../../',import.meta.url));
if(a7||ampliacoes){
 const git=arg=>execFileSync('git',['rev-parse',arg],{cwd:root,encoding:'utf8',windowsHide:true}).trim();
 if(git('HEAD')!==(ampliacoes?AMPLIACOES_COMMIT:A7_COMMIT)||git('HEAD^{tree}')!==(ampliacoes?AMPLIACOES_TREE:A7_TREE)||execFileSync('git',['status','--porcelain'],{cwd:root,encoding:'utf8',windowsHide:true}).trim())throw Error('DEV: candidato A7 divergente');
}
if(realpathSync(process.cwd()).toLowerCase()!==realpathSync(root).toLowerCase()||readFileSync(path.join(root,'.env.lebebe-dev-worktree'),'utf8').trim()!==DEV_REF)throw Error('DEV: executar na raiz do worktree autorizado');
for(const n of Object.keys(process.env))if(OPERATIONAL_ENV.test(n))delete process.env[n];
if(process.env.NEXT_PUBLIC_SUPABASE_URL)assertDevUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
for(const f of ['.env','.env.local','.env.development','.env.development.local','.env.production','.env.production.local']){
 const p=path.join(root,f);if(!existsSync(p))continue;const text=readFileSync(p,'utf8');
 if(text.includes('phsoawbdvhurroryfnok'))throw Error('DEV: referencia PROD em arquivo de ambiente');
 for(const m of text.matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*)$/gm))if(OPERATIONAL_ENV.test(m[1])&&m[2].trim()&&!/^(['"]?)\1$/.test(m[2].trim()))throw Error('DEV: credencial operacional proibida');
}
nextEnv.loadEnvConfig(root,process.env.NODE_ENV!=='production');
assertDevUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
if(process.env.LEBEBE_OFFLINE_TEST!=='1'){
assertDevKey(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,'anon');
assertDevKey(process.env.SUPABASE_SERVICE_ROLE_KEY,'service_role');
}
if(process.env.LEBEBE_EXPECTED_SUPABASE_REF!==DEV_REF||process.env.LEBEBE_ENV!=='development'||process.env.LEBEBE_EXTERNAL_MODE!=='blocked')throw Error('DEV: politica obrigatoria ausente');
if(a7&&!roleStatusAuthEnvironmentValid())throw Error('DEV: ambiente A7 exclusivo recusado');
if(ampliacoes&&!ampliacoesEnvironmentValid())throw Error('DEV: ambiente Ampliacoes exclusivo recusado');
for(const n of Object.keys(process.env))if(OPERATIONAL_ENV.test(n))delete process.env[n];
if(process.env.LEBEBE_OFFLINE_TEST==='1'){
 process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY='offline-anon-fixture';
 process.env.SUPABASE_SERVICE_ROLE_KEY='offline-service-fixture';
 process.env.TESTAR_DRIVE_XML='0';process.env.DFE_TEST_REDIS='0';
}
for(const n of ['ATENDIMENTO_POSVENDA_AUTO_REPLY_ENABLED','ATENDIMENTO_POSVENDA_CALENDAR_WRITE_ENABLED','ATENDIMENTO_POSVENDA_IA_FALLBACK_ENABLED','DIGISAC_TRIAGEM_LOJA_ATIVA'])process.env[n]='false';
function lerEscopoCon001(){
 if(process.env.NODE_ENV==='development'&&!process.env.VERCEL&&process.env.LEBEBE_CON001_CONCORRENCIA_ESCOPO){
  try{return JSON.parse(readFileSync(process.env.LEBEBE_CON001_CONCORRENCIA_ESCOPO,'utf8'))}catch{throw Error('DEV: escopo CON001 invalido')}
 }
}
function lerEscopoA7(){
 if(!a7)return undefined;
 if(process.env[ROLE_STATUS_AUTH_FLAG]!==ROLE_STATUS_AUTH_FILE)throw Error('DEV: arquivo A7 recusado');
 try{return JSON.parse(readFileSync(path.join(root,ROLE_STATUS_AUTH_FILE),'utf8'))}catch{throw Error('DEV: escopo A7 invalido')}
}
function lerEscopoAmpliacoes(){
 if(!ampliacoes)return undefined;
 if(process.env[AMPLIACOES_FLAG]!==AMPLIACOES_FILE)throw Error('DEV: arquivo Ampliacoes recusado');
 try{return JSON.parse(readFileSync(path.join(root,AMPLIACOES_FILE),'utf8'))}catch{throw Error('DEV: escopo Ampliacoes invalido')}
}
if(a7&&globalThis.__lebebeDevTransportGuard&&globalThis.__lebebeA7GuardModule!==import.meta.url)throw Error('DEV: guard A7 preexistente de outro modulo');
if(ampliacoes&&globalThis.__lebebeDevTransportGuard&&globalThis.__lebebeAmpliacoesGuardModule!==import.meta.url)throw Error('DEV: guard Ampliacoes preexistente de outro modulo');
if(!globalThis.__lebebeDevTransportGuard){
 const originalFetch=globalThis.fetch;
 globalThis.fetch=function(input,init){
  let syntheticScope;
  if(process.env.NODE_ENV==='development'&&!process.env.VERCEL&&process.env.LEBEBE_PERMISSOES_ESCOPO){
   try{syntheticScope=JSON.parse(readFileSync(process.env.LEBEBE_PERMISSOES_ESCOPO,'utf8'))}catch{throw Error('DEV: escopo sintetico invalido')}
  }
  assertAllowedRequest(typeof input==='string'||input instanceof URL?input:input.url,{method:init?.method??input?.method??'GET',headers:init?.headers??input?.headers,body:init?.body,syntheticScope,ampliacoesScope:lerEscopoAmpliacoes(),roleStatusAuthScope:lerEscopoA7(),con001Scope:lerEscopoCon001(),allowFontAssets:process.env.LEBEBE_FONT_ASSETS==='read-only'});
  return originalFetch(input,{...init,redirect:'error'})
 };
 for(const client of [http,https])for(const name of ['request','get']){
  const original=client[name],protocol=client===https?'https:':'http:';
  client[name]=function(input,...args){const address=typeof input==='string'||input instanceof URL?input:(input.protocol||protocol)+'//'+(input.hostname||input.host)+(input.port?':'+input.port:'')+(input.path||'/');const objectOptions=typeof input==='object'&&!(input instanceof URL)?input:{};const requestOptions=typeof args[0]==='object'&&args[0]!==null?args[0]:{};assertAllowedRequest(address,{method:requestOptions.method??objectOptions.method??'GET',headers:requestOptions.headers??objectOptions.headers,ampliacoesScope:lerEscopoAmpliacoes(),roleStatusAuthScope:lerEscopoA7(),con001Scope:lerEscopoCon001(),allowFontAssets:process.env.LEBEBE_FONT_ASSETS==='read-only'});return Reflect.apply(original,this,[input,...args])};
 }
 syncBuiltinESMExports();globalThis.__lebebeDevTransportGuard=true;
 if(a7)globalThis.__lebebeA7GuardModule=import.meta.url;
 if(ampliacoes)globalThis.__lebebeAmpliacoesGuardModule=import.meta.url;
}
