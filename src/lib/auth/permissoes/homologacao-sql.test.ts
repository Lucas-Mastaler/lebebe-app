import { beforeAll, afterAll, beforeEach, afterEach, describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
type Banco={exec:(sql:string)=>Promise<unknown>;query:<T=Record<string,unknown>>(sql:string,args?:unknown[])=>Promise<{rows:T[]}>;close:()=>Promise<void>}
const runtime=process.env.PRANCHETA_PGLITE_RUNTIME
const uid='00000000-0000-4000-8000-000000000010', aid='00000000-0000-4000-8000-000000000011', pid='00000000-0000-4000-8000-000000000012', cid='00000000-0000-4000-8000-000000000013'
let db:Banco
const add=`insert into public.app_permissoes_homologacao select '${uid}','${aid}','${pid}',id,'aplicacao',now()+interval '30 minutes' from public.app_modulos where chave='chamados_finalizados';`
describe.skipIf(!runtime||!existsSync(runtime))('F4: isolamento SQL, RLS e modos por alvo sintético',()=>{
  beforeAll(async()=>{
    const {PGlite}=await import(/* @vite-ignore */ pathToFileURL(runtime!).href);db=new PGlite() as Banco
    await db.exec(readFileSync('scripts/permissoes/sql/base-sintetica.sql','utf8'))
    await db.exec(`create schema auth; create table auth.users(id uuid primary key,email varchar); create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$; grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
      create table public.usuarios_info(contact_id text primary key,observacao text);alter table public.usuarios_info enable row level security;create policy leitura on public.usuarios_info for all to authenticated using(true) with check(true);grant select,insert,update,delete on public.usuarios_info to authenticated;
      insert into public.usuarios_info values('teste_permissoes:contato','sintetico'),('outro','preservar');
      insert into public.usuarios_permitidos values('${uid}','permissoes-1234@example.invalid','user',true);
      insert into auth.users values('${aid}','permissoes-1234@example.invalid');
      insert into public.app_perfis_acesso values('${pid}','teste_permissoes_1234',true);
      insert into public.app_usuarios_perfis values('${uid}','${pid}');
      insert into public.app_modulos values('${cid}','chamados_finalizados',true,false,false);
      insert into public.app_permissoes_perfil(perfil_id,modulo_id,permitido) values('${pid}','${cid}',true);`)
    for(const f of ['20261209120740_fundacao_permissoes_funcionais.sql','20261209120741_catalogo_permissoes_funcionais.sql','20261209142619_validar_dependencias_permissoes_funcionais.sql','20261209200320_homologacao_permissoes_lote_inicial.sql','20261209203453_validar_identidade_ativa_homologacao.sql'])await db.exec(readFileSync('supabase/migrations/'+f,'utf8'))
  },30_000)
  afterAll(async()=>{if(db)await db.close()})
  beforeEach(async()=>{await db.exec('begin')});afterEach(async()=>{await db.exec('rollback;reset role')})
  const modo=async()=> (await db.query("select public.consultar_contexto_permissoes($1)->'modulos'->'chamados_finalizados'->>'modo' modo",[uid])).rows[0].modo
  const autenticar=async()=>db.exec(`set role authenticated;set request.jwt.claim.sub='${aid}'`)
  it('modos globais continuam legado e aplicação global continua proibida',async()=>{
    expect(await modo()).toBe('legado');await db.exec(add);expect(await modo()).toBe('aplicacao')
    await expect(db.exec("update public.app_permissoes_migracao set modo='aplicacao'")).rejects.toMatchObject({code:'23514'})
  })
  it.each([
    ["update public.app_perfis_acesso set chave='gestao_real' where chave='teste_permissoes_1234'",add],
    [`update public.usuarios_permitidos set email='real@example.invalid' where id='${uid}';update auth.users set email='real@example.invalid' where id='${aid}'`,add],
    [`update auth.users set email='divergente@example.invalid' where id='${aid}'`,add],
    [`update public.usuarios_permitidos set role='superadmin' where id='${uid}'`,add],
    ['',add.replace("interval '30 minutes'","interval '-1 minute'")],
    ['',add.replace("interval '30 minutes'","interval '2 hours'")],
  ])('rejeita reserva inválida: %s',async(preparar,inserir)=>{
    if(preparar)await db.exec(preparar)
    await expect(db.exec(inserir)).rejects.toMatchObject({code:'42501'})
  })
  it('revalida vínculo/ativo em cada snapshot, sem manter aplicação em perfil trocado',async()=>{
    await db.exec(add);expect(await modo()).toBe('aplicacao')
    await db.exec(`delete from public.app_usuarios_perfis where usuario_id='${uid}'`);expect(await modo()).toBe('legado')
  })
  it('sem grant aplicado nega também leitura SQL direta',async()=>{
    await db.exec(add);await autenticar()
    expect((await db.query('select * from public.usuarios_info')).rows).toEqual([])
  })
  it('allow permite só linhas sintéticas; revogação vale na próxima consulta',async()=>{
    await db.exec(add)
    await db.exec(`insert into public.app_permissoes_funcionais_perfil values('${pid}','chamados_finalizados.visualizar',true)`)
    await autenticar();expect((await db.query('select contact_id from public.usuarios_info')).rows).toEqual([{contact_id:'teste_permissoes:contato'}])
    await db.exec('reset role');await db.exec(`update public.app_permissoes_funcionais_perfil set permitido=false where perfil_id='${pid}'`)
    await autenticar();expect((await db.query('select * from public.usuarios_info')).rows).toEqual([])
  })
  it('override deny prevalece e impede escrita direta',async()=>{
    await db.exec(add);await db.exec(`insert into public.app_permissoes_funcionais_perfil values('${pid}','chamados_finalizados.visualizar',true);insert into public.app_permissoes_funcionais_usuario values('${uid}','chamados_finalizados.visualizar',false)`)
    await autenticar();await expect(db.exec("insert into public.usuarios_info values('teste_permissoes:novo','teste')")).rejects.toMatchObject({code:'42501'})
  })
  it('modo comparação preserva a consulta sintética mesmo com divergência',async()=>{
    await db.exec(add);await db.exec("update public.app_permissoes_homologacao set modo='comparacao'")
    await autenticar();expect((await db.query('select contact_id from public.usuarios_info')).rows).toHaveLength(1)
  })
  it('usuário fora do ensaio conserva policies existentes',async()=>{
    await db.exec("insert into auth.users values('00000000-0000-4000-8000-000000000014','legado@example.invalid');set role authenticated;set request.jwt.claim.sub='00000000-0000-4000-8000-000000000014'")
    expect((await db.query('select contact_id from public.usuarios_info')).rows).toHaveLength(2)
  })
  it('token de identidade Auth excluída não ganha acesso legado',async()=>{
    await db.exec(add);await db.exec(`delete from auth.users where id='${aid}'`)
    await autenticar();expect((await db.query('select contact_id from public.usuarios_info')).rows).toEqual([])
  })
  it('authenticated não configura modo nem chama RPC de serviço',async()=>{
    await autenticar()
    expect((await db.query("select has_table_privilege('authenticated','public.app_permissoes_homologacao','INSERT') permitido")).rows[0].permitido).toBe(false)
    await expect(db.query('select public.consultar_contexto_permissoes($1)',[uid])).rejects.toMatchObject({code:'42501'})
  })
})
