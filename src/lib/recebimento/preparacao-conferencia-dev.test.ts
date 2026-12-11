import { beforeAll, afterAll, beforeEach, afterEach, describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const runtime=process.env.PRANCHETA_PGLITE_RUNTIME
type Banco={exec:(sql:string)=>Promise<unknown>;query:(sql:string,args?:unknown[])=>Promise<{rows:Record<string,unknown>[]} >;close:()=>Promise<void>}
let db:Banco
const canonico=readFileSync('supabase/migrations/20261103125021_recebimento_conferir_todos.sql','utf8').replace(/\r\n/g,'\n')
const pacote=readFileSync('environments/supabase-dev/supabase/migrations/20261209212342_dev_preparar_conferencia_recebimento.sql','utf8').replace(/\r\n/g,'\n')

describe.skipIf(!runtime||!existsSync(runtime))('Preparação DEV aditiva de conferência canônica',()=>{
  beforeAll(async()=>{
    const {PGlite}=await import(/* @vite-ignore */ pathToFileURL(runtime!).href);db=new PGlite() as Banco
    // Reutiliza a fixture SQL isolada já existente do próprio contrato.
    const script=readFileSync('scripts/recebimento/validar-conferir-todos.mjs','utf8')
    const inicio=script.indexOf('await db.exec(`')+'await db.exec(`'.length
    const fim=script.indexOf('`)',inicio)
    await db.exec(script.slice(inicio,fim))
    await db.exec("create schema sgi_privado;create table sgi_privado.sentinela(filial text,numero text,primary key(filial,numero));insert into sgi_privado.sentinela values('a','1'),('b','1');")
    await db.exec(pacote)
  },30_000)
  afterAll(async()=>{if(db)await db.close()})
  beforeEach(async()=>{await db.exec('begin')})
  afterEach(async()=>{await db.exec('rollback;reset role')})
  it('pacote contém a definição canônica inteira e só adiciona preflight de ausência',()=>{
    expect(pacote.endsWith(canonico)).toBe(true)
  })
  it('preflight impede sobrepor função existente sem comparar definição',async()=>{
    await expect(db.exec(pacote)).rejects.toThrow('Conferência já preparada')
  })
  it('não abre anon, preserva INVOKER e permite authenticated',async()=>{
    const r=await db.query("select p.prosecdef,has_function_privilege('anon',p.oid,'EXECUTE') anon,has_function_privilege('authenticated',p.oid,'EXECUTE') authenticated from pg_proc p where p.oid='public.conferir_recebimento_item(uuid,uuid,integer,integer)'::regprocedure")
    expect(r.rows).toEqual([{prosecdef:false,anon:false,authenticated:true}])
  })
  it('não altera identidade composta sentinela SGI',async()=>{
    expect((await db.query('select * from sgi_privado.sentinela order by filial')).rows).toEqual([{filial:'a',numero:'1'},{filial:'b',numero:'1'}])
  })
})
