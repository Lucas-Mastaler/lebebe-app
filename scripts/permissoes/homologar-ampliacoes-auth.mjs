// Preparação offline. Somente Root executa fases reais DEV; nunca replay de resultado incerto.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {guardFiles,confirmarAuthGerado,diagnosticoFalhaControlado} from './homologar-role-status-auth.mjs';
import {AMPLIACOES_FILE,AMPLIACOES_FLAG,AMPLIACOES_PURPOSE,AMPLIACOES_PROJECT,AMPLIACOES_COMMIT,AMPLIACOES_TREE,
 AMPLIACOES_ORIGIN,AMPLIACOES_IP,AMPLIACOES_UA,ampliacoesScopeHash,ampliacoesScopeValid,ampliacoesPreflightValid,dadosPlanejados,passosAmpliacoes} from '../dev-safety/ampliacoes-auth-policy.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const fasesPersistenciaHttp=['http_persist_inicio','http_persist_pending','http_persist_result','http_persist_snapshot','http_persist_final'];
const codigosFilesystem=['EACCES','EPERM','EBUSY','ENOENT','ENOSPC','EEXIST','EXDEV','EMFILE','ENFILE','EINVAL'];
export function diagnosticoAmpliacoes(error,fase){
 const d=diagnosticoFalhaControlado(error,fase);
 if(fasesPersistenciaHttp.includes(fase)){
  d.fase=fase;d.codigo=codigosFilesystem.includes(error?.code)?error.code:'UNKNOWN';return d;
 }
 if(fase==='http_cookie')d.fase=fase;
 const known={
  'DEV: requisicao fora do escopo Ampliacoes Auth HTTP':'AMPLIACOES_GUARD_DENIED',
  'DEV: escopo Ampliacoes invalido':'AMPLIACOES_SCOPE_INVALID',
  'DEV: arquivo Ampliacoes recusado':'AMPLIACOES_SCOPE_FILE_DENIED',
  'sessao_ram_nao_confirmada':'AMPLIACOES_SESSION_RAM_MISSING',
 };
 if(typeof error?.message==='string'&&Object.hasOwn(known,error.message))d.codigo=known[error.message];
 return d;
}
export function persistirEstadoHttpAmpliacoes(s,persistir,fase){
 if(!fasesPersistenciaHttp.includes(fase))throw Error('fase_persistencia_invalida');
 try{persistir(s);}catch(error){s.failureDiagnostic=diagnosticoAmpliacoes(error,fase);throw error;}
}
export function prepararManifestoAmpliacoes(now=Date.now(),uuid=randomUUID){
 return {version:1,purpose:AMPLIACOES_PURPOSE,project:AMPLIACOES_PROJECT,createdAt:now,expires:now+3600000,
  candidateCommit:AMPLIACOES_COMMIT,candidateTree:AMPLIACOES_TREE,profile:uuid(),profileKey:'teste_permissoes_'+uuid().replaceAll('-','_'),windowId:uuid(),
  stage:'PREPARADO',setupConfirmed:false,preflight:null,actors:['sa','alvo'].map(kind=>{const operationalId=uuid();return{kind,operationalId,authId:uuid(),email:`permissoes-${operationalId}@example.invalid`,authCreated:false,authDeleted:false,generation:'reservado'};}),
  httpResults:[],httpOutcome:'nao_executado',databaseReference:null,plannedData:null,revisions:{}};
}
export function iniciarCleanupAmpliacoes(s,now=Date.now()){s.stage='CLEANUP_ONLY';s.cleanupRequestedAt=now;s.cleanupExpiresAt=now+600000;}
export function renderizarSQLAmpliacoes(template,s){
 if((template.match(/__AMPLIACOES_SCOPE_JSON__/g)??[]).length!==1)throw Error('sql_template_invalido');
 return template.replace('__AMPLIACOES_SCOPE_JSON__',JSON.stringify({...s,scopeHash:ampliacoesScopeHash(s)}).replaceAll("'","''"));
}
export function confirmarCandidatoAmpliacoes(candidate){
 const cwd=fs.realpathSync(candidate),git=args=>execFileSync('git',args,{cwd,windowsHide:true,encoding:'utf8'}).trim();
 if(git(['rev-parse','--show-toplevel']).toLowerCase()!==cwd.replaceAll('\\','/').toLowerCase()||git(['rev-parse','HEAD'])!==AMPLIACOES_COMMIT
  ||git(['rev-parse','HEAD^{tree}'])!==AMPLIACOES_TREE||git(['status','--porcelain']))throw Error('candidato_divergente');
 for(const name of ['package.json','package-lock.json']){
  const lf=v=>v.toString('utf8').replaceAll('\r\n','\n');
  const blob=execFileSync('git',['show',`${AMPLIACOES_COMMIT}:${name}`],{cwd,windowsHide:true});
  if(lf(fs.readFileSync(path.join(cwd,name)))!==lf(blob)||lf(fs.readFileSync(path.join(root,name)))!==lf(blob))throw Error('runtime_pacotes_divergente');
 }
 const lock=JSON.parse(fs.readFileSync(path.join(cwd,'package-lock.json'),'utf8'));
 for(const name of ['@supabase/supabase-js','@supabase/ssr','@supabase/auth-js'])for(const location of [cwd,root]){
  if(JSON.parse(fs.readFileSync(path.join(location,'node_modules',name,'package.json'),'utf8')).version!==lock.packages['node_modules/'+name].version)throw Error('sdk_instalado_divergente');
 }
 return cwd;
}
const salvar=(file,s)=>{const temp=file+'.tmp';fs.writeFileSync(temp,JSON.stringify(s,null,2)+'\n');fs.renameSync(temp,file);};
async function carregarGuard(candidate){
 const dir=path.join(candidate,'node_modules/.cache/ampliacoes-auth/scripts/dev-safety');
 for(const name of guardFiles)if(!fs.readFileSync(path.join(dir,name)).equals(fs.readFileSync(path.join(root,'scripts/dev-safety',name))))throw Error('guard_externo_divergente');
 process.chdir(candidate);const url=pathToFileURL(path.join(dir,'register.mjs')).href;
 if(globalThis.__lebebeDevTransportGuard&&globalThis.__lebebeAmpliacoesGuardModule!==url)throw Error('guard_preexistente_outro_modulo');
 await import(url);if(globalThis.__lebebeAmpliacoesGuardModule!==url)throw Error('guard_esm_nao_confirmado');
 return import(pathToFileURL(path.join(dir,'synthetic-policy.mjs')).href);
}
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
function snapshot(body,s){
 const x=body?.snapshot,target=s.actors.find(a=>a.kind==='alvo');
 if(body?.ok!==true||!x||x.usuarioId!==target.operationalId||x.usuarioAtivo!==true||x.perfilAtivo!==true||!sha(x.revisao)
  ||typeof x.referencia!=='string'||!Number.isFinite(Date.parse(x.referencia))||!Array.isArray(x.janelas)
  ||x.janelas.some(j=>j.id!==s.windowId||j.timezone!=='America/Sao_Paulo'||j.contratoTemporalCompleto!==true||j.autorizadorId!==s.actors.find(a=>a.kind==='sa').operationalId))throw Error('snapshot_nao_confirmado');
 return x;
}
function aceitarSnapshot(step,x,s){
 if(step==='sa_ler'){
  if(x.janelas.length!==0)throw Error('snapshot_nao_confirmado');
  s.databaseReference=x.referencia;s.plannedData=dadosPlanejados(x.referencia);s.revisions.R0=x.revisao;return;
 }
 if(x.janelas.length!==1)throw Error('snapshot_nao_confirmado');const j=x.janelas[0];
 const dados=['sa_criar'].includes(step)?s.plannedData.criar:['sa_alterar','sa_reconciliar'].includes(step)?s.plannedData.alterar:s.plannedData.expirar;
 const segundos=h=>h?.length===5?h+':00':h;
 if(JSON.stringify(j.diasSemana)!==JSON.stringify(dados.diasSemana)||segundos(j.horaInicio)!==segundos(dados.horaInicio)
  ||segundos(j.horaFim)!==segundos(dados.horaFim)||j.vigenciaInicio!==dados.vigenciaInicio||j.vigenciaFim!==dados.vigenciaFim)throw Error('dados_nao_confirmados');
 const novo={sa_criar:'R1',sa_alterar:'R2',sa_expirar:'R3',sa_revogar:'R4'}[step];
 if(novo){
  const anterior={R1:'R0',R2:'R1',R3:'R2',R4:'R3'}[novo];if(x.revisao===s.revisions[anterior])throw Error('revisao_nao_mudou');
  s.revisions[novo]=x.revisao;
 }
 if(step==='sa_reconciliar'&&x.revisao!==s.revisions.R2)throw Error('revisao_divergente');
 if(step==='sa_ler_expirada'&&x.revisao!==s.revisions.R3)throw Error('revisao_divergente');
 if(step==='sa_repetir_revogar'&&x.revisao!==s.revisions.R4)throw Error('revisao_divergente');
 if(['sa_revogar','sa_repetir_revogar'].includes(step)){
  if(j.ativo!==false||typeof j.revogadoEm!=='string'||!Number.isFinite(Date.parse(j.revogadoEm))||j.vigente!==false)throw Error('revogacao_nao_confirmada');
 }else if(j.ativo!==true||j.revogadoEm!==null)throw Error('snapshot_nao_confirmado');
 if(['sa_criar','sa_alterar','sa_reconciliar'].includes(step)&&j.vigente!==true)throw Error('vigencia_nao_confirmada');
 if(['sa_expirar','sa_ler_expirada'].includes(step)&&j.vigente!==false)throw Error('expiracao_nao_confirmada');
}
export async function executarPassosAmpliacoes(s,persistir,sessions,request=globalThis.fetch,interrompido=()=>false){
 if(s.stage!=='HTTP_EM_CURSO'||!ampliacoesScopeValid(s)||!s.setupConfirmed||!ampliacoesPreflightValid(s)||s.httpResults.length!==0
  ||!s.actors.every(a=>a.authCreated&&!a.authDeleted&&a.generation==='confirmado')||typeof persistir!=='function')throw Error('estado_http_nao_confirmado');
 for(let index=0;index<14;index++){
  if(interrompido())throw Error('interrompido');
  const p=passosAmpliacoes(s)[index];s.pendingHttpStep=p.step;persistirEstadoHttpAmpliacoes(s,persistir,'http_persist_pending');
  const headers={'user-agent':AMPLIACOES_UA,'x-forwarded-for':AMPLIACOES_IP};
  if(p.actor){const cookie=sessions.get(p.actor);if(typeof cookie!=='string'||!cookie){const error=Error('sessao_ram_nao_confirmada');s.failureDiagnostic=diagnosticoAmpliacoes(error,'http_cookie');throw error;}headers.cookie=cookie;}
  if(p.method==='PUT')headers['Content-Type']='application/json';
  let response,body;
  try{response=await request(`${AMPLIACOES_ORIGIN}/api/superadmin/usuarios/${s.actors.find(a=>a.kind==='alvo').operationalId}/ampliacoes-horario`,{
   method:p.method,headers,...(p.method==='PUT'?{body:JSON.stringify(p.body)}:{}),signal:AbortSignal.timeout(30000)});}
  catch(error){s.failureDiagnostic=diagnosticoAmpliacoes(error,'http_fetch');throw Error('http_transporte_nao_confirmado');}
  try{body=await response.json();}catch(error){s.failureDiagnostic=diagnosticoAmpliacoes(error,'http_json');throw Error('http_json_nao_confirmado');}
  const accepted=response.status===p.expected&&(p.expected===200?body?.ok===true:body?.ok===false)&&(p.expected!==409||body.conflito===true);
  s.httpResults.push({step:p.step,status:response.status,expected:p.expected,accepted});delete s.pendingHttpStep;persistirEstadoHttpAmpliacoes(s,persistir,'http_persist_result');
  if(!accepted)throw Error('http_resultado_divergente');
  if(p.expected===200){aceitarSnapshot(p.step,snapshot(body,s),s);persistirEstadoHttpAmpliacoes(s,persistir,'http_persist_snapshot');}
 }
 s.stage='HTTP_CONFIRMADO';s.httpOutcome='confirmado';persistirEstadoHttpAmpliacoes(s,persistir,'http_persist_final');
}
async function executar(candidate,s,file,cleanupOnly){
 if(process.env[AMPLIACOES_FLAG]!==AMPLIACOES_FILE)throw Error('flag_exclusiva_ausente');
 const reservations=await carregarGuard(candidate);
 const {createClient}=await import('@supabase/supabase-js');const {createServerClient}=await import('@supabase/ssr');
 const safeFetch=(input,init)=>fetch(input,{...init,signal:AbortSignal.timeout(15000)});
 const admin=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:safeFetch}});
 const clients=[],sessions=new Map();let failed=false,interrupted=false,logoutFailures=0,deleteFailures=0,fase='preflight';
 const interrupt=()=>{interrupted=true;};process.on('SIGINT',interrupt);process.on('SIGTERM',interrupt);
 try{
  if(cleanupOnly)return;
  if(s.stage!=='PREPARADO'||Object.hasOwn(s,'executionStartedAt')||!s.setupConfirmed||!ampliacoesPreflightValid(s)||s.actors.some(a=>a.authCreated||a.generation!=='reservado'))throw Error('preflight_ou_estado_nao_confirmado');
  s.executionStartedAt=Date.now();s.stage='AUTH_PENDENTE';salvar(file,s);
  for(const actor of s.actors){
   if(interrupted)throw Error('interrompido');actor.generation='pendente';salvar(file,s);fase='auth_generate';
   let generated;try{generated=await admin.auth.admin.generateLink({type:'magiclink',email:actor.email});}catch{actor.generation='incerto';salvar(file,s);throw Error('auth_geracao_incerta');}
   try{confirmarAuthGerado(s,actor,generated.data);}catch{actor.generation='incerto';salvar(file,s);throw Error('auth_resposta_nao_confirmada');}
   salvar(file,s);if(generated.error||!/^[a-f0-9]{40,64}$/.test(generated.data.properties?.hashed_token??''))throw Error('auth_login_nao_confirmado');
   reservations.reserveSyntheticAuthHash(s,actor.email,generated.data.properties.hashed_token);
   const jar=new Map(),client=createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth:{autoRefreshToken:false},global:{fetch:safeFetch},cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:values=>values.forEach(c=>jar.set(c.name,c.value))}});
   fase='auth_verify';const verified=await client.auth.verifyOtp({type:'email',token_hash:generated.data.properties.hashed_token});
   if(verified.error||verified.data.user?.id!==actor.authId||verified.data.user?.email!==actor.email||!verified.data.session?.access_token)throw Error('auth_sessao_nao_confirmada');
   fase='auth_session';reservations.reserveSyntheticAuthSession(s,actor.email,actor.authId,verified.data.session.access_token);
   clients.push(client);sessions.set(actor.kind,[...jar].map(([k,v])=>`${k}=${v}`).join('; '));
  }
  s.stage='HTTP_EM_CURSO';persistirEstadoHttpAmpliacoes(s,value=>salvar(file,value),'http_persist_inicio');fase='http_result';await executarPassosAmpliacoes(s,value=>salvar(file,value),sessions,globalThis.fetch,()=>interrupted);
 }catch(error){
  failed=true;s.failureCode='ampliacoes_execucao_nao_confirmada';s.failureDiagnostic??=diagnosticoAmpliacoes(error,fase);
  s.stage='RECONCILIAR';s.httpOutcome='reconciliar';salvar(file,s);
 }finally{
  if(s.expires>Date.now())for(const client of clients){try{const r=await client.auth.signOut({scope:'local'});if(r.error){failed=true;logoutFailures++;}}catch{failed=true;logoutFailures++;}}
  iniciarCleanupAmpliacoes(s);salvar(file,s);
  for(const actor of s.actors.filter(a=>a.authCreated&&!a.authDeleted)){
   try{const removed=await admin.auth.admin.deleteUser(actor.authId,false);if(removed.error){failed=true;deleteFailures++;continue;}actor.authDeleted=true;actor.generation='limpo';salvar(file,s);}catch{failed=true;deleteFailures++;}
  }
  const unresolved=s.actors.filter(a=>['pendente','incerto'].includes(a.generation)||(a.authCreated&&!a.authDeleted)).length;
  if(!unresolved)s.stage='AUTH_LIMPO';salvar(file,s);process.off('SIGINT',interrupt);process.off('SIGTERM',interrupt);
  const output={etapa:s.stage,httpEsperado:s.httpResults.length===14&&s.httpResults.every(r=>r.accepted),httpReconciliar:s.httpOutcome==='reconciliar',falha:failed,
   diagnosticoFalha:s.failureDiagnostic??null,authCriados:s.actors.filter(a=>a.authCreated).length,authExcluidos:s.actors.filter(a=>a.authDeleted).length,authReconciliacaoPendente:unresolved,
   logoutFalhas:logoutFailures,authDeleteFalhas:deleteFailures,limpezaPublica:'ROOT_MCP_OBRIGATORIO',rollbackGlobalHTTP:false};
  fs.writeFileSync(path.join(candidate,'.env.ampliacoes-auth-result.json'),JSON.stringify(output,null,2)+'\n');console.log(JSON.stringify(output));
  if(failed||unresolved||interrupted)process.exitCode=1;
 }
}
export async function main(args=process.argv.slice(2)){
 const [phase,candidateArg]=args;
 if(phase==='--help'){console.log('Root somente: --preparar|--render-sql|--confirmar-preflight|--confirmar-setup|--executar|--cleanup-only CHECKOUT. SQLs preparados, nunca executados pelo runner. Refresh dos sete guardFiles em node_modules/.cache/ampliacoes-auth/scripts/dev-safety; preload ESM dessa mesma URL. Sem servidor automático/replay; tokens/cookies apenas RAM.');return;}
 if(!['--preparar','--render-sql','--confirmar-preflight','--confirmar-setup','--executar','--cleanup-only'].includes(phase)||args.length!==2)throw Error('fase_ou_argumentos_invalidos');
 const candidate=confirmarCandidatoAmpliacoes(candidateArg),file=path.join(candidate,AMPLIACOES_FILE);
 if(phase==='--preparar'){if(fs.existsSync(file))throw Error('manifesto_ja_existe_nao_sobrescrever');const s=prepararManifestoAmpliacoes();salvar(file,s);console.log(JSON.stringify({etapa:s.stage,proximo:'ROOT_PREFLIGHT_SQL'}));return;}
 const s=JSON.parse(fs.readFileSync(file,'utf8'));
 if(phase==='--cleanup-only'){iniciarCleanupAmpliacoes(s);if(!ampliacoesScopeValid(s,Date.now(),true))throw Error('escopo_cleanup_invalido');}
 else if(phase==='--render-sql'){const copy=structuredClone(s);iniciarCleanupAmpliacoes(copy);if(!ampliacoesScopeValid(copy,Date.now(),true))throw Error('escopo_cleanup_invalido');}
 else if(!ampliacoesScopeValid(s))throw Error('escopo_invalido_ou_expirado');
 if(phase==='--confirmar-preflight'||phase==='--confirmar-setup'){
  const receipt=JSON.parse(fs.readFileSync(path.join(candidate,phase==='--confirmar-preflight'?'.env.ampliacoes-auth-preflight.json':'.env.ampliacoes-auth-setup.json'),'utf8'));s.preflight=receipt;
  if(!ampliacoesPreflightValid(s)||s.stage!=='PREPARADO'||s.setupConfirmed)throw Error('recibo_invalido');
  if(phase==='--confirmar-setup'){
   if(receipt.publicUsersCreated!==2||receipt.profilesCreated!==1||receipt.linksCreated!==1||receipt.windowsCreated!==0||receipt.authUsers!==0)throw Error('recibo_setup_invalido');s.setupConfirmed=true;
  }
  salvar(file,s);console.log(JSON.stringify({etapa:phase==='--confirmar-setup'?'SETUP_CONFIRMADO':'PREFLIGHT_CONFIRMADO',scopeHash:ampliacoesScopeHash(s)}));return;
 }
 if(phase==='--render-sql'){
  const dir=path.join(candidate,'.env.ampliacoes-auth-sql');fs.mkdirSync(dir,{recursive:true});
  for(const name of ['preflight','setup','verificar','cleanup','verificar-limpeza'])fs.writeFileSync(path.join(dir,name+'.sql'),renderizarSQLAmpliacoes(fs.readFileSync(path.join(root,'scripts/permissoes/sql/ampliacoes-auth-dev',name+'.sql'),'utf8'),s));
  console.log(JSON.stringify({etapa:'SQLS_PREPARADOS_NAO_EXECUTADOS',scopeHash:ampliacoesScopeHash(s)}));return;
 }
 await executar(candidate,s,file,phase==='--cleanup-only');
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)main().catch(()=>{console.error('Ampliações Auth: fase recusada; reconciliar somente escopo próprio sem imprimir credenciais.');process.exitCode=1;});
