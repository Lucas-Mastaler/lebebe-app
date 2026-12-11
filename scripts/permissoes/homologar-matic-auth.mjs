// D-030. Identidade exclusiva DEV; OTP e cookies vivem somente neste processo.
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { reservarOtpMatic, reservarSessaoMatic } from '../dev-safety/matic-homologacao-policy.mjs';
const file = '.env.matic-homologacao-d030.json';
if (process.argv.includes('--preparar')) {
  if (fs.existsSync(file)) throw Error('MATIC_RESERVA_EXISTENTE');
  const nonce = randomUUID();
  const s = { version:1,purpose:'d030-matic-dev',project:'lwsahhiivxewvwlctppx',nonce,
    expires:Date.now()+6*3600000,email:`matic-homologacao-${nonce}@example.invalid`,authId:null,
    operationalId:randomUUID(),profile:randomUUID(),nfeIds:[randomUUID(),randomUUID()],
    nfeItemIds:[randomUUID(),randomUUID()],operacoes:[randomUUID(),randomUUID(),randomUUID()],recebimentos:[] };
  fs.writeFileSync(file,JSON.stringify(s,null,2));
  console.log(JSON.stringify(s));
} else {
  process.env.NODE_ENV = 'development';
  process.env.LEBEBE_MATIC_HOMOLOGACAO_ESCOPO = file;
  await import('../dev-safety/register.mjs');
  const s = JSON.parse(fs.readFileSync(file,'utf8'));
  const fetchSafe = async (input, init) => {
    try { return await fetch(input,init); }
    catch { throw new Error('MATIC_TRANSPORTE_NAO_CONFIRMADO'); }
  };
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,
    {auth:{persistSession:false,autoRefreshToken:false},global:{fetch:fetchSafe}});
  if (process.argv.includes('--limpar-auth')) {
    if (!s.authId) throw Error('MATIC_AUTH_AUSENTE');
    const result = await admin.auth.admin.deleteUser(s.authId);
    if (result.error) throw Error('MATIC_CLEANUP_AUTH_NAO_CONFIRMADO');
    console.log('MATIC_AUTH_REMOVIDO');
  } else {
    const rl = createInterface({input:process.stdin,output:process.stdout});
    const cookies = new Map();
    const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      {auth:{autoRefreshToken:false},global:{fetch:fetchSafe},cookies:{
        getAll:()=>[...cookies].map(([name,value])=>({name,value})),
        setAll:values=>values.forEach(c=>cookies.set(c.name,c.value)),
      }});
    const linked = await admin.auth.admin.generateLink({type:'magiclink',email:s.email});
    if (linked.error || !linked.data?.user?.id) throw Error('MATIC_CRIACAO_AUTH_NAO_CONFIRMADA');
    s.authId = linked.data.user.id;
    fs.writeFileSync(file,JSON.stringify(s,null,2));
    console.log(JSON.stringify({checkpoint:'MATIC_AUTH_CRIADO',authId:s.authId}));
    await rl.question('MCP confirmar identidade e cadastro antes de login: ');
    reservarOtpMatic(s,linked.data.properties.hashed_token);
    const verified = await client.auth.verifyOtp({type:'email',token_hash:linked.data.properties.hashed_token});
    if (verified.error || verified.data?.user?.id !== s.authId) throw Error('MATIC_LOGIN_NAO_CONFIRMADO');
    reservarSessaoMatic(s,verified.data.session.access_token,verified.data.session.refresh_token);
    const fresh = await client.auth.getUser();
    if (fresh.error || fresh.data.user?.id !== s.authId) throw Error('MATIC_SESSAO_NAO_CONFIRMADA');
    console.log('MATIC_LOGIN_AUTH_REAL_OK');
    let sessionActive=true;
    const callHttp = async command => {
      if (typeof command.path !== 'string' || !/^\/(api\/recebimento(?:\/|\?|$)|recebimento(?:\/|$)|api\/me\/permissoes$|inicio$|login$|acesso-negado$)/.test(command.path)) throw Error('MATIC_ROTA_RECUSADA');
      const res = await fetchSafe(`http://127.0.0.1:3104${command.path}`,{
        method:command.method ?? 'GET',redirect:'manual',headers:{cookie:[...cookies].map(([k,v])=>`${k}=${v}`).join('; '),'Content-Type':'application/json'},
        ...(command.body ? {body:JSON.stringify(command.body)}:{}),
      });
      for (const value of res.headers.getSetCookie()) {
        const pair=value.split(';',1)[0],equal=pair.indexOf('=');
        if (equal<=0) continue;
        const name=pair.slice(0,equal),content=pair.slice(equal+1);
        if (/;\s*max-age=0(?:;|$)/i.test(value)) cookies.delete(name);else cookies.set(name,content);
      }
      const json=res.headers.get('content-type')?.includes('application/json') ? await res.json() : null;
      // Falha injetada somente APÓS a resposta HTTP real; não é falha nativa de rede.
      return {path:command.path,status:command.discardResponse ? 'RESPOSTA_DESCARTADA_APOS_HTTP_REAL' : res.status,
        location:res.headers.get('location'),json:command.discardResponse ? null : json};
    };
    const commands=rl[Symbol.asyncIterator]();
    try {
      for (;;) {
        console.log('MATIC_COMMAND:');
        const next=await commands.next();
        if (next.done) break;
        const line=next.value;
        if (line === 'sair') break;
        let command;
        try { command = JSON.parse(line); } catch { console.log('MATIC_COMANDO_INVALIDO'); continue; }
        if (command.action === 'refresh') {
          const result=await client.auth.refreshSession();
          if (result.error || result.data.user?.id!==s.authId || !result.data.session) throw Error('MATIC_REFRESH_NAO_CONFIRMADO');
          reservarSessaoMatic(s,result.data.session.access_token,result.data.session.refresh_token);
          sessionActive=true;
          console.log('MATIC_REFRESH_AUTH_REAL_OK');continue;
        }
        if (command.action === 'logout-local') {
          const result=await client.auth.signOut({scope:'local'});
          if (!result.error) sessionActive=false;
          console.log(JSON.stringify({action:'logout-local',confirmed:!result.error}));continue;
        }
        if (command.concurrent) {
          if (!Array.isArray(command.concurrent) || command.concurrent.length<2 || command.concurrent.length>3) throw Error('MATIC_CONCORRENCIA_INVALIDA');
          const results=await Promise.allSettled(command.concurrent.map(callHttp));
          console.log(JSON.stringify({concurrent:results.map(r=>r.status==='fulfilled' ? r.value : {error:'TRANSPORTE_NAO_CONFIRMADO'})}));continue;
        }
        if (command.rpc) {
          const r = await client.rpc(command.rpc,command.args);
          console.log(JSON.stringify({rpc:command.rpc,error:r.error ? {code:r.error.code}:null,data:r.data}));
          continue;
        }
        // Somente dados sintéticos das rotas de homologação, nunca Auth/cookies.
        console.log(JSON.stringify(await callHttp(command)));
      }
    } finally {
      try {
        if (sessionActive) {
          const result=await client.auth.signOut({scope:'local'});
          console.log(JSON.stringify({action:'logout-local-on-exit',confirmed:!result.error}));
          if (result.error) process.exitCode=1;
        }
      } catch {
        console.error('MATIC_LOGOUT_DE_SAIDA_NAO_CONFIRMADO');
        process.exitCode=1;
      } finally { rl.close(); }
    }
  }
}
