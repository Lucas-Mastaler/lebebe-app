import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maticScopeValid, maticRequestAllowed, reservarOtpMatic, reservarSessaoMatic } from './matic-homologacao-policy.mjs';
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const scope = () => ({version:1,purpose:'d030-matic-dev',project:'lwsahhiivxewvwlctppx',nonce:id(1),
  expires:Date.now()+3600000,email:`matic-homologacao-${id(1)}@example.invalid`,authId:id(2),
  operationalId:id(3),profile:id(4),nfeIds:[id(5)],nfeItemIds:[id(7)],operacoes:[id(6)],recebimentos:[]});
const env = {NODE_ENV:'development',LEBEBE_ENV:'development',LEBEBE_EXTERNAL_MODE:'blocked'};
function run(fn) {
  const old = {...process.env};
  for (const k of ['VERCEL','VERCEL_ENV']) delete process.env[k];
  Object.assign(process.env,env);
  try { fn(); } finally { for(const k of Object.keys(process.env)) if (!(k in old)) delete process.env[k]; Object.assign(process.env,old); }
}
const url = path => new URL(`https://lwsahhiivxewvwlctppx.supabase.co${path}`);
const post = body => ({method:'POST',body:JSON.stringify(body)});
test('reserva expira e não aceita projeto/identidade inválidos',()=>run(()=>{
  const s=scope(); assert.equal(maticScopeValid(s),true);
  for(const patch of [{project:'phsoawbdvhurroryfnok'},{email:'funcionario@example.invalid'},{expires:Date.now()-1},{expires:Date.now()+25*3600000},{authId:'x'}])
    assert.equal(maticScopeValid({...s,...patch}),false);
}));
test('criação/Auth exige email próprio, OTP registrado de uso único e DELETE próprio',()=>run(()=>{
  const s=scope(), hash='a'.repeat(64);
  assert.equal(maticRequestAllowed(url('/auth/v1/admin/generate_link'),post({type:'magiclink',email:s.email}),s),true);
  assert.equal(maticRequestAllowed(url('/auth/v1/admin/generate_link'),post({type:'magiclink',email:'outro@example.invalid'}),s),false);
  assert.equal(maticRequestAllowed(url('/auth/v1/verify'),post({type:'email',token_hash:hash}),s),false);
  reservarOtpMatic(s,hash);
  const other={...s,nonce:id(8),email:`matic-homologacao-${id(8)}@example.invalid`};
  assert.equal(maticRequestAllowed(url('/auth/v1/verify'),post({type:'email',token_hash:hash}),other),false);
  assert.equal(maticRequestAllowed(url('/auth/v1/verify'),post({type:'email',token_hash:hash}),s),true);
  assert.equal(maticRequestAllowed(url('/auth/v1/verify'),post({type:'email',token_hash:hash}),s),false);
  assert.equal(maticRequestAllowed(url(`/auth/v1/admin/users/${s.authId}`),{method:'DELETE'},s),true);
  assert.equal(maticRequestAllowed(url(`/auth/v1/admin/users/${id(9)}`),{method:'DELETE'},s),false);
}));
test('bloqueia PROD, provedor externo, alteração de perfil, corpo/rota não reservados',()=>run(()=>{
  const s=scope();
  for(const target of ['https://phsoawbdvhurroryfnok.supabase.co/rest/v1/recebimentos','https://sheets.googleapis.com/'])
    assert.equal(maticRequestAllowed(new URL(target),{method:'GET'},s),false);
  for(const p of ['/rest/v1/usuarios_permitidos','/rest/v1/rpc/alterar_permissoes_funcionais'])
    assert.equal(maticRequestAllowed(url(p),post({p_usuario:s.operationalId}),s),false);
  process.env.VERCEL_ENV='production';
  assert.equal(maticRequestAllowed(url('/auth/v1/admin/generate_link'),post({type:'magiclink',email:s.email}),s),false);
}));
test('criação recebimento exige operação/notas/marcador sintéticos',()=>run(()=>{
  const s=scope(), b={p_operacao:s.operacoes[0],p_nfe_ids:s.nfeIds,p_itens:[],p_dados:{obs:`homologacao-d030-${s.nonce}`}};
  assert.equal(maticRequestAllowed(url('/rest/v1/rpc/criar_recebimento_atomico'),post(b),s),true);
  for(const patch of [{p_operacao:id(9)},{p_nfe_ids:[id(9)]},{p_itens:[{nfe_item_id:id(9)}]},{p_dados:{obs:'comercial'}},{extra:true}])
    assert.equal(maticRequestAllowed(url('/rest/v1/rpc/criar_recebimento_atomico'),post({...b,...patch}),s),false);
}));
test('refresh e logout local exigem credenciais da sessao propria reservadas so em RAM',()=>run(()=>{
  const s=scope(),token='access-fixture-'.repeat(8),refresh='refresh-fixture-token';
  const logout={method:'POST',headers:{authorization:`Bearer ${token}`}};
  assert.equal(maticRequestAllowed(url('/auth/v1/logout?scope=local'),logout,s),false);
  reservarSessaoMatic(s,token,refresh);
  assert.equal(maticRequestAllowed(url('/auth/v1/logout?scope=local'),logout,s),true);
  assert.equal(maticRequestAllowed(url('/auth/v1/logout?scope=global'),logout,s),false);
  assert.equal(maticRequestAllowed(url('/auth/v1/token?grant_type=refresh_token'),post({refresh_token:refresh}),s),true);
  assert.equal(maticRequestAllowed(url('/auth/v1/token?grant_type=refresh_token'),post({refresh_token:refresh}),s),false);
}));
test('cron DEV só registra auditoria exata da identidade e ensaio reservados',()=>run(()=>{
  const s=scope(), target=url('/rest/v1/auditoria_acessos?select=id');
  const b={acao:'AUTO_LOGOUT_19H_DEV_OBSERVADO',email:s.email,ip:null,user_agent:'D030_CRON_DEV',metadata:{
    projeto:s.project,ensaio:s.nonce,usuario_operacional_id:s.operationalId,auth_user_id:s.authId,perfil_id:s.profile,
    evento:'19h',horario_utc:new Date().toISOString(),revocationConfirmed:false,authMutationAttempted:false,enforcement:'http_entidade_rpc_rls',
  }};
  assert.equal(maticRequestAllowed(target,post(b),s),true);
  for(const patch of [{email:'outro@example.invalid'},{acao:'AUTO_LOGOUT_19H'},{metadata:{...b.metadata,auth_user_id:id(9)}},
    {metadata:{...b.metadata,revocationConfirmed:true}},{metadata:{...b.metadata,horario_utc:'2020-01-01T00:00:00Z'}},
    {metadata:{...b.metadata,extra:'x'}},{extra:'x'}]) assert.equal(maticRequestAllowed(target,post({...b,...patch}),s),false);
}));
test('leitores de contexto e catalogo recebem somente a entidade propria reservada',()=>run(()=>{
  const s=scope();s.recebimentos=[id(8)];
  for(const rpc of ['consultar_contexto_continuidade_recebimento','consultar_catalogo_detalhe_recebimento']){
    const target=url(`/rest/v1/rpc/${rpc}`);
    assert.equal(maticRequestAllowed(target,post({p_recebimento:id(8)}),s),true);
    assert.equal(maticRequestAllowed(target,post({p_recebimento:id(9)}),s),false);
    assert.equal(maticRequestAllowed(target,post({p_recebimento:id(8),extra:'x'}),s),false);
  }
}));
