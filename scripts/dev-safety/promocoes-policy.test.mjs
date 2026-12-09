import test from 'node:test';
import assert from 'node:assert/strict';
import { assertAllowedRequest, DEV_REF } from './policy.mjs';
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const email='permissoes-1234@example.invalid';
const scope=()=>({version:1,project:DEV_REF,expires:Date.now()+600_000,profile:id(9),profileKey:'teste_permissoes_1234',actors:[{operationalId:id(8),authId:id(7),email}],promocoes:{ids:[id(1),id(2)],marcador:'homologacao-d021-'+id(6),email}});
const url=p=>`https://${DEV_REF}.supabase.co${p}`;
const request=(method,body,syntheticScope=scope())=>({method,body:typeof body==='object'?JSON.stringify(body):body,syntheticScope});
test('Promoções exige reserva e limita insert a IDs/criador/marcador exatos',()=>{
 const row={id:id(1),titulo:scope().promocoes.marcador+' teste',inicio:'2026-12-01',fim:'2026-12-31',criado_por:email};
 assertAllowedRequest(url('/rest/v1/promocoes_mes'),request('POST',row));
 for(const change of [{id:id(3)},{criado_por:'operacional@example.invalid'},{titulo:'Promoção real'},{extra:1}])assert.throws(()=>assertAllowedRequest(url('/rest/v1/promocoes_mes'),request('POST',{...row,...change})));
 assert.throws(()=>assertAllowedRequest(url('/rest/v1/promocoes_mes'),request('POST',row,{...scope(),promocoes:undefined})));
});
test('UPDATE/DELETE exigem filtro exato de IDs novos, sem OR nem escrita em massa',()=>{
 const body={titulo:scope().promocoes.marcador+' editado',inicio:'2026-12-01',fim:'2026-12-31'};
 assertAllowedRequest(url('/rest/v1/promocoes_mes?id=eq.'+id(1)),request('PATCH',body));
 assertAllowedRequest(url('/rest/v1/promocoes_mes?id=in.('+id(1)+','+id(2)+')'),request('DELETE'));
 for(const query of ['', '?id=eq.'+id(3),'?id=eq.'+id(1)+'&or=(id.eq.'+id(3)+')','?id=neq.'+id(1)])assert.throws(()=>assertAllowedRequest(url('/rest/v1/promocoes_mes'+query),request('DELETE')));
});
test('Upload privado somente em pasta e arquivo reservados, sem overwrite',()=>{
 const options={method:'POST',syntheticScope:scope(),headers:{'content-type':'application/pdf','x-upsert':'false'},body:new Uint8Array([37,80,68,70])};
 assertAllowedRequest(url(`/storage/v1/object/promocoes-mes/${id(1)}/${id(2)}.pdf`),options);
 for(const path of [`${id(3)}/${id(2)}.pdf`,`${id(1)}/${id(3)}.pdf`,`${id(1)}/../outro.pdf`])assert.throws(()=>assertAllowedRequest(url('/storage/v1/object/promocoes-mes/'+path),options));
 assert.throws(()=>assertAllowedRequest(url(`/storage/v1/object/promocoes-mes/${id(1)}/${id(2)}.pdf`),{...options,headers:{...options.headers,'x-upsert':'true'}}));
});
test('assinar/remover/listar não autoriza bucket ou objeto não reservado',()=>{
 const path=`${id(1)}/${id(2)}.pdf`;
 assertAllowedRequest(url('/storage/v1/object/sign/promocoes-mes'),request('POST',{paths:[path],expiresIn:900}));
 assertAllowedRequest(url('/storage/v1/object/promocoes-mes'),request('DELETE',{prefixes:[path]}));
 assertAllowedRequest(url('/storage/v1/object/list/promocoes-mes'),request('POST',{prefix:id(1),limit:1000,offset:0,sortBy:{column:'name',order:'asc'}}));
 for(const paths of [[path,`${id(3)}/${id(2)}.pdf`],['../real.pdf']])assert.throws(()=>assertAllowedRequest(url('/storage/v1/object/promocoes-mes'),request('DELETE',{prefixes:paths})));
 assert.throws(()=>assertAllowedRequest(url('/storage/v1/object/sign/outro-bucket'),request('POST',{paths:[path],expiresIn:900})));
 assert.throws(()=>assertAllowedRequest(url('/storage/v1/object/sign/promocoes-mes'),request('POST',{paths:[path],expiresIn:901})));
});
test('expiração, PROD e escopo inválido continuam recusados para Storage',()=>{
 const body={prefixes:[`${id(1)}/${id(2)}.pdf`]};
 for(const change of [{expires:0},{project:'phsoawbdvhurroryfnok'},{promocoes:{...scope().promocoes,ids:[id(1),id(1)]}}])assert.throws(()=>assertAllowedRequest(url('/storage/v1/object/promocoes-mes'),request('DELETE',body,{...scope(),...change})));
 assert.throws(()=>assertAllowedRequest('https://phsoawbdvhurroryfnok.supabase.co/storage/v1/object/promocoes-mes',request('DELETE',body)));
});
