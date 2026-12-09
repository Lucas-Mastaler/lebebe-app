import { beforeAll, afterAll, beforeEach, afterEach, describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
type Banco={exec:(sql:string)=>Promise<unknown>;query:<T=Record<string,unknown>>(sql:string,args?:unknown[])=>Promise<{rows:T[]}>;close:()=>Promise<void>}
const runtime=process.env.PRANCHETA_PGLITE_RUNTIME
let db:Banco
const migration=()=>readFileSync('supabase/migrations/20261209201403_preparar_promocoes_permissoes_dev.sql','utf8')
describe.skipIf(!runtime||!existsSync(runtime))('F4B: aditivo DEV de Promoções sem concessão operacional',()=>{
  beforeAll(async()=>{
    const {PGlite}=await import(/* @vite-ignore */ pathToFileURL(runtime!).href);db=new PGlite() as Banco
    await db.exec(readFileSync('scripts/permissoes/sql/base-sintetica.sql','utf8'))
    await db.exec('alter table public.app_modulos alter column id set default gen_random_uuid();alter table public.app_modulos add column nome text,add column descricao text,add column rota_base text,add column categoria text,add column ordem integer;')
    await db.exec("create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create function public.update_updated_at_column() returns trigger language plpgsql as $$begin new.updated_at=now();return new;end$$;")
    for(const f of ['20261209120740_fundacao_permissoes_funcionais.sql','20261209120741_catalogo_permissoes_funcionais.sql'])await db.exec(readFileSync('supabase/migrations/'+f,'utf8'))
    await db.exec('begin');await db.exec(migration());await db.exec('rollback')
    expect((await db.query("select to_regclass('public.promocoes_mes') tabela")).rows[0].tabela).toBeNull()
    await db.exec(migration())
  },30_000)
  afterAll(async()=>{if(db)await db.close()})
  beforeEach(async()=>db.exec('begin'));afterEach(async()=>db.exec('rollback;reset role'))
  it('cria estruturas server-only sem conceder a perfis nem alterar modos globais',async()=>{
    expect((await db.query('select count(*)::int n from app_permissoes_perfil')).rows[0].n).toBe(1)
    expect((await db.query("select count(*)::int n from app_permissoes_migracao where modo <> 'legado'")).rows[0].n).toBe(0)
    for(const t of ['promocoes_mes','promocoes_mes_arquivos','promocoes_mes_storage_pendencias']){
      expect((await db.query(`select relrowsecurity rls from pg_class where oid='public.${t}'::regclass`)).rows[0].rls).toBe(true)
      for(const role of ['anon','authenticated'])for(const action of ['SELECT','INSERT','UPDATE','DELETE'])expect((await db.query('select has_table_privilege($1,$2,$3) permitido',[role,'public.'+t,action])).rows[0].permitido).toBe(false)
    }
  })
  it('bucket privado mantém formatos e limite de 10 MB; catálogo fica vinculado',async()=>{
    expect((await db.query('select public,file_size_limit,allowed_mime_types from storage.buckets')).rows[0]).toMatchObject({public:false,file_size_limit:10485760,allowed_mime_types:['image/jpeg','image/png','image/webp','application/pdf']})
    expect((await db.query("select count(*)::int n from app_permissoes where chave like 'promocoes_mes.%' and modulo_id is not null")).rows[0].n).toBe(5)
  })
  it('contratos de título e período inválidos continuam rejeitados',async()=>{
    await expect(db.exec("insert into promocoes_mes(titulo,inicio,fim) values('','2026-12-01','2026-12-31')")).rejects.toMatchObject({code:'23514'})
  })
  it('assinatura do legado e identidade SGI não são alteradas',async()=>{
    expect((await db.query('select count(*)::int n from sgi_privado.sentinela')).rows[0].n).toBe(2)
    expect((await db.query('select count(*)::int n from app_permissoes_funcionais_perfil')).rows[0].n).toBe(0)
  })
})
