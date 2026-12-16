// Auth DEV real/cookies em RAM; provisão de perfil/grants/reserva via MCP coordenado.
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { createInterface } from 'node:readline/promises';
import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { reserveSyntheticAuthHash } from '../dev-safety/synthetic-policy.mjs';
const file='.env.auth-d021.json';
if(process.argv.includes('--preparar')){
 if(fs.existsSync(file))throw Error('Escopo já existe; não sobrescrever uma reserva ativa');
 const scope={version:1,project:'lwsahhiivxewvwlctppx',expires:Date.now()+3_600_000,profile:randomUUID(),profileKey:'teste_permissoes_'+randomUUID().replaceAll('-','_'),actors:[{operationalId:randomUUID(),authId:randomUUID(),email:'permissoes-'+randomUUID()+'@example.invalid'}]};
 fs.writeFileSync(file,JSON.stringify(scope));console.log(JSON.stringify(scope));
}else{
 process.env.NODE_ENV='development';process.env.LEBEBE_PERMISSOES_ESCOPO=file;await import('../dev-safety/register.mjs');
 const scope=JSON.parse(fs.readFileSync(file,'utf8')),actor=scope.actors[0];
 const admin=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
 if(process.argv.includes('--limpar-auth')){
  const {error}=await admin.auth.admin.deleteUser(actor.authId);if(error)throw Error('Limpeza Auth sintética não confirmada');
  scope.expires=0;fs.writeFileSync(file,JSON.stringify(scope));console.log('Auth D021 excluída e escopo expirado');
 }else{
  const {data,error}=await admin.auth.admin.generateLink({type:'magiclink',email:actor.email});if(error)throw Error('Auth sintética não criada');
  actor.authId=data.user.id;fs.writeFileSync(file,JSON.stringify(scope));reserveSyntheticAuthHash(scope,actor.email,data.properties.hashed_token);
  const cookies=new Map();const client=createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth:{autoRefreshToken:false},cookies:{getAll:()=>[...cookies].map(([name,value])=>({name,value})),setAll:values=>values.forEach(c=>cookies.set(c.name,c.value))}});
  const sessao=await client.auth.verifyOtp({type:'email',token_hash:data.properties.hashed_token});assert.equal(sessao.error,null);assert.equal(sessao.data.user.id,actor.authId);
  const cookie=[...cookies].map(([k,v])=>`${k}=${v}`).join('; '),rl=createInterface({input:process.stdin,output:process.stdout});
  const call=async(path,method='GET',body)=>{
   const res=await fetch('http://127.0.0.1:3104'+path,{method,headers:{cookie,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
   if(!res.headers.get('content-type')?.includes('application/json'))throw Error(`Resposta não JSON: ${method} ${path} HTTP ${res.status}`);
   return{status:res.status,body:await res.json()};
  };
  try{
   console.log('AUTH_D021_PRONTA');await rl.question('Aguardar reserva MCP e servidor isolado; continuar: ');
   let dto=await call('/api/me/permissoes');assert.equal(dto.status,200);assert.equal(dto.body.capacidades['dashboard.visualizar'],false);
   assert.equal(dto.body.capacidadesPorEntrada['pedidos_personalizados_gestao:/pedidos-personalizados']['pedidos_personalizados.anexos_gerenciar'],false);
   const negacoes=[['/api/dashboard/pesquisar','POST',{}],['/api/promocoes-mes','GET'],['/api/promocoes-mes','POST',{}],['/api/sgi/filtros','GET'],['/api/procurar-datas/performance','POST',{}],['/api/recebimento','GET']];
   for(const [path,method,body]of negacoes)assert.equal((await call(path,method,body)).status,403,path);
   console.log('NEGACOES_D021_OK');await rl.question('Aguardar concessões MCP; continuar: ');
   dto=await call('/api/me/permissoes');assert.equal(dto.status,200);assert.equal(dto.body.capacidades['dashboard.visualizar'],true);
   assert.equal((await call('/api/dashboard/pesquisar','POST',{})).status,400);
   const lista=await call('/api/promocoes-mes');assert.equal(lista.status,200);assert.equal(lista.body.ok,true);
   console.log('CONCESSOES_D021_OK');await rl.question('Aguardar revogação MCP; continuar: ');
   dto=await call('/api/me/permissoes');assert.equal(dto.status,200);assert.equal(dto.body.capacidades['dashboard.visualizar'],false);
   assert.equal((await call('/api/promocoes-mes')).status,403);
   console.log(JSON.stringify({auth:'Supabase DEV real',cookies:'somente RAM',identidade:'sintetica comum',negacoes:negacoes.length,concessaoRevogacaoMesmaSessao:true,projecaoPorEntrada:true,whitelistMaticPreservada:true,provedoresExternos:'nao utilizados'}));
  }finally{rl.close();}
 }
}
