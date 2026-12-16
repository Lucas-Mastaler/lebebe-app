import test from 'node:test';
import assert from 'node:assert/strict';
import { assertAllowedRequest, DEV_REF } from './policy.mjs';
import { syntheticScopeValid, reserveSyntheticAuthHash, reserveSyntheticAuthSession } from './synthetic-policy.mjs';
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const scope = () => ({version:1,project:DEV_REF,expires:Date.now()+600_000,profile:id(1),profileKey:'teste_permissoes_1234',actors:[{operationalId:id(2),authId:id(3),email:'permissoes-1234@example.invalid'}]});
const url = path => `https://${DEV_REF}.supabase.co${path}`;
const rpc = data => ({method:'POST',syntheticScope:scope(),body:JSON.stringify(data)});
test('homologação é fechada por padrão e limitada ao alvo/ator exatos',()=>{
 const body={p_ator:id(2),p_tipo:'perfil',p_alvo:id(1),p_versao_esperada:0,p_concessoes:{'dashboard.visualizar':true}};
 assertAllowedRequest(url('/rest/v1/rpc/alterar_permissoes_funcionais'),rpc(body));
 for(const change of [{p_ator:id(9)},{p_alvo:id(9)},{p_tipo:'usuario'},{p_versao_esperada:-1},{extra:true}])assert.throws(()=>assertAllowedRequest(url('/rest/v1/rpc/alterar_permissoes_funcionais'),rpc({...body,...change})));
 assert.throws(()=>assertAllowedRequest(url('/rest/v1/rpc/alterar_permissoes_funcionais'),{method:'POST',body:JSON.stringify(body)}));
});
test('escopo expirado, produção, identidade real e DML continuam bloqueados',()=>{
 for(const change of [{expires:0},{project:'phsoawbdvhurroryfnok'},{profileKey:'gestao'},{actors:[{...scope().actors[0],email:'agente.teste@lebebe.cloud'}]}])assert.equal(syntheticScopeValid({...scope(),...change}),false);
 for(const path of ['/rest/v1/usuarios_permitidos','/rest/v1/app_permissoes_migracao','/auth/v1/admin/users'])assert.throws(()=>assertAllowedRequest(url(path),rpc({})));
 assert.throws(()=>assertAllowedRequest('https://phsoawbdvhurroryfnok.supabase.co/rest/v1/rpc/consultar_contexto_permissoes',rpc({p_usuario:id(2)})));
});
test('Auth somente gera link sintético sem envio e verifica hash reservado em memória',()=>{
 assertAllowedRequest(url('/auth/v1/admin/generate_link'),rpc({type:'magiclink',email:scope().actors[0].email}));
 assert.throws(()=>assertAllowedRequest(url('/auth/v1/admin/generate_link'),rpc({type:'invite',email:scope().actors[0].email})));
 assert.throws(()=>assertAllowedRequest(url('/auth/v1/verify'),rpc({type:'email',token_hash:'a'.repeat(64)})));
 reserveSyntheticAuthHash(scope(),scope().actors[0].email,'a'.repeat(64));
 assertAllowedRequest(url('/auth/v1/verify'),rpc({type:'email',token_hash:'a'.repeat(64)}));
});

test('logout local exige token da mesma identidade e escopo reservados em RAM',()=>{
 const s=scope(), actor=s.actors[0], token='synthetic-session-token-'.repeat(3);
 const options={method:'POST',syntheticScope:s,headers:{authorization:'Bearer '+token}};
 assert.throws(()=>assertAllowedRequest(url('/auth/v1/logout?scope=local'),options));
 assert.throws(()=>reserveSyntheticAuthSession(s,actor.email,id(99),token));
 reserveSyntheticAuthSession(s,actor.email,actor.authId,token);
 assertAllowedRequest(url('/auth/v1/logout?scope=local'),options);
 for(const path of ['/auth/v1/logout','/auth/v1/logout?scope=global','/auth/v1/logout?scope=others','/auth/v1/logout?scope=local&extra=1','/auth/v1/admin/users'])assert.throws(()=>assertAllowedRequest(url(path),options));
 for(const change of [{headers:{}},{headers:{authorization:'Bearer '+token+'other'}},{body:'{}'},{method:'DELETE'},{syntheticScope:{...s,profile:id(9)}},{syntheticScope:{...s,expires:0}},{syntheticScope:{...s,actors:[{...actor,authId:id(9)}]}}])assert.throws(()=>assertAllowedRequest(url('/auth/v1/logout?scope=local'),{...options,...change}));
 assert.throws(()=>assertAllowedRequest('https://phsoawbdvhurroryfnok.supabase.co/auth/v1/logout?scope=local',options));
});
