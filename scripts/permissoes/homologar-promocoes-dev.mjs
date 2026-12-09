// Repositório e Storage DEV reais; falhas de transporte explicitamente simuladas.
// Não autentica operador nem equivale ao fluxo HTTP/UI autenticado completo.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { createServer } from 'vite';

const arquivoEscopo='.env.promocoes-d021.json';
const ids=Array.from({length:80},()=>randomUUID());
const email=`permissoes-${randomUUID()}@example.invalid`;
const marcador='homologacao-d021-'+randomUUID();
const scope={version:1,project:'lwsahhiivxewvwlctppx',expires:Date.now()+3_600_000,profile:randomUUID(),profileKey:'teste_permissoes_'+randomUUID().replaceAll('-','_'),actors:[{operationalId:randomUUID(),authId:randomUUID(),email}],promocoes:{ids,marcador,email}};
fs.writeFileSync(arquivoEscopo,JSON.stringify(scope));
process.env.NODE_ENV='development';process.env.LEBEBE_PERMISSOES_ESCOPO=arquivoEscopo;
await import('../dev-safety/register.mjs');
const transporteGuardado=globalThis.fetch;
let falha=null;let falhasInjetadas=0;
const fetchControlado=async(input,init)=>{
 const u=new URL(typeof input==='string'?input:input.url ?? input);
 const method=String(init?.method??'GET').toUpperCase();
 if(falha && u.pathname===falha.path && method===falha.method){falha=null;falhasInjetadas++;return new Response(JSON.stringify({message:'Falha sintética D021'}),{status:500,headers:{'Content-Type':'application/json'}});}
 return transporteGuardado(input,init);
};
const client=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:fetchControlado}});
const server=await createServer({configFile:false,root:fileURLToPath(new URL('../../',import.meta.url)),optimizeDeps:{noDiscovery:true,include:[]},resolve:{alias:{'@':fileURLToPath(new URL('../../src',import.meta.url))}},server:{middlewareMode:true,watch:null,hmr:false}});
const repo=await server.ssrLoadModule('/src/lib/promocoes-mes/repositorio.ts');
const formulario=await server.ssrLoadModule('/src/lib/promocoes-mes/formulario.ts');
const originalRandomUUID=crypto.randomUUID;
let indice=0;
const bytes=Buffer.from('%PDF-1.4\n% Documento sintetico sem dados pessoais\n1 0 obj << /Type /Catalog >> endobj\n%%EOF');
const arquivo=await formulario.lerFormularioPromocao((()=>{const f=new FormData();f.set('titulo',marcador+' inicial');f.set('inicio','2026-12-01');f.set('fim','2026-12-31');f.append('arquivos',new File([bytes],'sintetico.pdf',{type:'application/pdf'}));return new Request('http://localhost/sintetico',{method:'POST',body:f});})());
const assertOk=result=>{assert.equal(result.error,null,result.error?.message);return result.data;};
const listarObjetos=async()=>{const pastas=assertOk(await client.storage.from('promocoes-mes').list('',{limit:1000})).filter(p=>ids.includes(p.name));const caminhos=[];for(const p of pastas){const itens=assertOk(await client.storage.from('promocoes-mes').list(p.name,{limit:1000}));for(const i of itens)caminhos.push(p.name+'/'+i.name);}return caminhos;};
// Reconciliar somente a reserva desta execução, mesmo num DEV compartilhado.
const scopedClient={from(nome){const tabela=client.from(nome);return new Proxy(tabela,{get(target,prop){if(prop==='select')return(...args)=>{const query=target.select(...args);return nome==='promocoes_mes_storage_pendencias'?query.like('caminho_objeto',ids[0]+'/%'):query.in(nome==='promocoes_mes_arquivos'?'promocao_id':'id',ids);};const value=Reflect.get(target,prop);return typeof value==='function'?value.bind(target):value;}});},storage:{from(bucket){const storage=client.storage.from(bucket);return new Proxy(storage,{get(target,prop){if(prop==='list')return async(prefix,...args)=>{const result=await target.list(prefix,...args);return !prefix&&!result.error?{...result,data:result.data.filter(p=>ids.includes(p.name))}:result;};const value=Reflect.get(target,prop);return typeof value==='function'?value.bind(target):value;}});}}};
let criado,editado,limpezaAutorizada=false;
try{
 for(const tabela of ['promocoes_mes','promocoes_mes_arquivos'])assert.equal(assertOk(await client.from(tabela).select('id').in('id',ids)).length,0,'ID reservado já existe');
 assert.equal((await listarObjetos()).length,0,'Pasta reservada já existe');
 limpezaAutorizada=true;
 crypto.randomUUID=()=>{if(indice>=ids.length)throw Error('Reserva esgotada');return ids[indice++];};
 criado=await repo.criarPromocao(client,arquivo,email,'2026-12-09');assert.equal(criado.arquivos.length,1);
 const privada=await transporteGuardado(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/promocoes-mes/${criado.id}/${criado.arquivos[0].id}.pdf`);assert.equal(privada.ok,false);
 const download=await transporteGuardado(criado.arquivos[0].url);assert.equal(download.status,200);assert.deepEqual(Buffer.from(await download.arrayBuffer()),bytes);
 const antigo=(await listarObjetos())[0];
 editado=await repo.atualizarPromocao(client,criado.id,{...arquivo,titulo:marcador+' editado',remover:[criado.arquivos[0].id]},'2026-12-09');assert.equal(editado.arquivos.length,1);assert.notEqual(editado.arquivos[0].id,criado.arquivos[0].id);assert.equal((await listarObjetos()).includes(antigo),false);
 // Falha intermediária realista antes do insert de arquivos: compensação no DEV real.
 falha={path:'/rest/v1/promocoes_mes_arquivos',method:'POST'};
 await assert.rejects(repo.criarPromocao(client,{...arquivo,titulo:marcador+' falha'},email,'2026-12-09'),e=>e.codigo==='GRAVACAO_FALHOU');
 assert.equal(assertOk(await client.from('promocoes_mes').select('id').in('id',ids)).length,1);assert.equal((await listarObjetos()).length,1);
 // Storage indisponível depois da exclusão: pendência durável, seguida de recuperação.
 falha={path:'/storage/v1/object/promocoes-mes',method:'DELETE'};
 assert.equal((await repo.excluirPromocao(client,criado.id)).objetosPendentes,1);
 const pendentes=assertOk(await client.from('promocoes_mes_storage_pendencias').select('caminho_objeto').like('caminho_objeto',ids[0]+'/%'));assert.equal(pendentes.length,1);
 const relatorio=await repo.reconciliarStorage(scopedClient,true,new Date(Date.now()+3_600_000));assert.equal(relatorio.falhas,0);assert.equal(relatorio.removidos,1);
 assert.equal((await listarObjetos()).length,0);
 assert.equal(assertOk(await client.from('promocoes_mes_storage_pendencias').select('caminho_objeto').in('caminho_objeto',pendentes.map(p=>p.caminho_objeto))).length,0);
 console.log(JSON.stringify({integracao:'repositorio e Storage DEV reais',authOperador:'nao utilizado neste ensaio',criarConsultarEditarSubstituirExcluir:true,downloadPrivadoBytesConferidos:true,acessoPublicoNegado:true,falhasInjetadas,compensacaoBancoStorage:true,pendenciaDuravelRecuperada:true,pdfSha256:createHash('sha256').update(bytes).digest('hex')}));
}finally{
 crypto.randomUUID=originalRandomUUID;falha=null;
 if(limpezaAutorizada){
 const objetos=await listarObjetos();if(objetos.length)assertOk(await client.storage.from('promocoes-mes').remove(objetos));
 assertOk(await client.from('promocoes_mes_arquivos').delete().in('id',ids));
 assertOk(await client.from('promocoes_mes').delete().in('id',ids));
 const pendentes=assertOk(await client.from('promocoes_mes_storage_pendencias').select('caminho_objeto')).filter(p=>ids.includes(p.caminho_objeto.split('/')[0]));
 if(pendentes.length)assertOk(await client.from('promocoes_mes_storage_pendencias').delete().in('caminho_objeto',pendentes.map(p=>p.caminho_objeto)));
 }
 scope.expires=0;fs.writeFileSync(arquivoEscopo,JSON.stringify(scope));await server.close();
}
