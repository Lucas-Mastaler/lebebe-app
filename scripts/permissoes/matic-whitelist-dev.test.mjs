import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
test('whitelist DEV exata: issuer, sessão, cadastro, perfil, módulo, vigência e revogação',async()=>{
  const runtime=process.env.PRANCHETA_PGLITE_RUNTIME;
  assert.ok(runtime,'Runtime PG17.5 explícito obrigatório');
  const {PGlite}=await import(pathToFileURL(runtime).href),db=new PGlite();
  const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
  const email=`matic-homologacao-${id(1)}@example.invalid`;
  const claims={sub:id(2),session_id:id(3),email,role:'authenticated',iss:'https://lwsahhiivxewvwlctppx.supabase.co/auth/v1'};
  try{
    await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema extensions;
    create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims')::jsonb$$;
    create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,banned_until timestamptz);
    create table auth.sessions(id uuid,user_id uuid,not_after timestamptz);
    create table public.usuarios_permitidos(id uuid primary key,email text,ativo boolean,role text);
    create table public.app_perfis_acesso(id uuid primary key,ativo boolean,chave text);
    create table public.app_usuarios_perfis(usuario_id uuid,perfil_id uuid);
    create table public.app_modulos(id uuid primary key,chave text,ativo boolean);
    create table public.app_permissoes_perfil(perfil_id uuid,modulo_id uuid,permitido boolean);
    insert into auth.users values('${id(2)}','${email}',now(),null);
    insert into auth.sessions values('${id(3)}','${id(2)}',null);
    insert into public.usuarios_permitidos values('${id(4)}','${email}',true,'user');
    insert into public.app_perfis_acesso values('${id(5)}',true,'teste_permissoes_fixture');
    insert into public.app_usuarios_perfis values('${id(4)}','${id(5)}');
    insert into public.app_modulos values('${id(6)}','recebimento',true);
    insert into public.app_permissoes_perfil values('${id(5)}','${id(6)}',true);
    `);
    const source=fs.readFileSync('scripts/permissoes/sql/matic-homologacao-dev.sql','utf8');
    await db.exec(source);
    await db.exec(`insert into recebimento_homologacao_dev.identidade values('${id(2)}','${id(4)}','${id(5)}','${id(6)}',now()+interval '1h');`);
    const check=async(c=claims)=>{
      await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify(c)]);
      return (await db.query('select public.is_matic_user() ok')).rows[0].ok;
    };
    assert.equal(await check(),true);
    for(const patch of [{iss:'https://phsoawbdvhurroryfnok.supabase.co/auth/v1'},{sub:id(9)},{session_id:id(9)},{session_id:'invalid'},{role:'anon'},{email:'outro@example.invalid'},{sub:null}])
      assert.equal(await check({...claims,...patch}),false);
    for(const sql of ["update public.usuarios_permitidos set ativo=false","update public.app_perfis_acesso set ativo=false","update public.app_modulos set ativo=false","update public.app_permissoes_perfil set permitido=false","delete from public.app_usuarios_perfis","update recebimento_homologacao_dev.identidade set expira_em=statement_timestamp()","update auth.sessions set not_after=statement_timestamp()","update auth.users set banned_until=now()+interval '1h'","update auth.users set email_confirmed_at=null","delete from auth.sessions"]){
      await db.exec('begin');await db.exec(sql);assert.equal(await check(),false,sql);await db.exec('rollback');
    }
    for(const allowed of ['posvenda@lebebe.com.br','lucas@lebebe.com.br'])
      assert.equal(await check({email:allowed}),true,'legado preservado');
  }finally{await db.close();}
});
