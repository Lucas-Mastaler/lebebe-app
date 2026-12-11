import { beforeAll, afterAll, beforeEach, afterEach, describe, expect, it } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { CATALOGO_PERMISSOES } from '../permissoes-app'
import { proporAlteracao } from './editor-modelo'

type Banco = { exec: (sql:string)=>Promise<unknown>; query:<T=Record<string,unknown>>(sql:string,args?:unknown[])=>Promise<{rows:T[]}>; close:()=>Promise<void> }
const runtime=process.env.PRANCHETA_PGLITE_RUNTIME
const admin='00000000-0000-4000-8000-000000000001', usuario='00000000-0000-4000-8000-000000000002', inativo='00000000-0000-4000-8000-000000000003', perfil='00000000-0000-4000-8000-000000000004'
let db:Banco
const migrations=()=>readdirSync('supabase/migrations').filter(f=>/_(fundacao|catalogo|validar_dependencias)_permissoes_funcionais\.sql$/.test(f)).sort().map(f=>readFileSync('supabase/migrations/'+f,'utf8'))
async function salvar(versao=0,concessoes:Record<string,boolean>={'dashboard.visualizar':true},ator=admin,tipo='perfil',alvo=perfil) {
  return db.query<{versao:number}>('select public.alterar_permissoes_funcionais($1,$2,$3,$4,$5::jsonb) versao',[ator,tipo,alvo,versao,JSON.stringify(concessoes)])
}
async function quantidade(tabela:string){return (await db.query<{n:number}>(`select count(*)::int n from public.${tabela}`)).rows[0].n}

describe.skipIf(!runtime||!existsSync(runtime))('5. PostgreSQL isolado: schema, ACL, auditoria e concorrência',()=>{
  beforeAll(async()=>{
    const { PGlite }=await import(/* @vite-ignore */ pathToFileURL(runtime!).href)
    db=new PGlite() as Banco
    await db.exec(readFileSync('scripts/permissoes/sql/base-sintetica.sql','utf8'))
    // Ensaio de recuperação: nenhuma estrutura permanece após rollback.
    await db.exec('begin');for(const sql of migrations())await db.exec(sql);await db.exec('rollback')
    expect((await db.query('select to_regclass(\'public.app_permissoes\') tabela')).rows[0].tabela).toBeNull()
    for(const sql of migrations())await db.exec(sql)
  },30_000)
  afterAll(async()=>{if(db)await db.close()})
  beforeEach(async()=>{await db.exec('begin')})
  afterEach(async()=>{await db.exec('rollback; reset role;')})
  it('cadastro tem 92 capacidades, zero concessões e todos os módulos legados',async()=>{
    expect(await quantidade('app_permissoes')).toBe(92)
    for(const t of ['app_permissoes_funcionais_perfil','app_permissoes_funcionais_usuario','app_permissoes_versoes','app_permissoes_auditoria'])expect(await quantidade(t)).toBe(0)
    expect((await db.query("select count(*)::int n from public.app_permissoes_migracao where modo <> 'legado'")).rows[0].n).toBe(0)
  })
  it('preserva concessões antigas e a identidade SGI por filial',async()=>{
    expect(await quantidade('app_permissoes_perfil')).toBe(1)
    expect((await db.query('select count(*)::int n from sgi_privado.sentinela')).rows[0].n).toBe(2)
  })
  it.each(['anon','authenticated'])('papel %s não lê/grava tabelas nem executa RPCs',async role=>{
    for(const t of ['app_permissoes','app_permissoes_funcionais_perfil','app_permissoes_funcionais_usuario','app_permissoes_versoes','app_permissoes_auditoria','app_permissoes_migracao']){
      expect((await db.query(`select relrowsecurity rls from pg_class where oid='public.${t}'::regclass`)).rows[0].rls).toBe(true)
      for(const privilegio of ['SELECT','INSERT','UPDATE','DELETE'])expect((await db.query('select has_table_privilege($1,$2,$3) permitido',[role,'public.'+t,privilegio])).rows[0].permitido).toBe(false)
    }
    for(const f of ['public.alterar_permissoes_funcionais(uuid,text,uuid,bigint,jsonb)','public.consultar_contexto_permissoes(uuid)','permissoes_privado.alterar_permissoes_funcionais(uuid,text,uuid,bigint,jsonb)'])expect((await db.query('select has_function_privilege($1,$2,\'EXECUTE\') permitido',[role,f])).rows[0].permitido).toBe(false)
  })
  it('service_role não pode contornar auditoria com escrita direta',async()=>{
    for(const t of ['app_permissoes_funcionais_perfil','app_permissoes_funcionais_usuario','app_permissoes_versoes','app_permissoes_auditoria'])expect((await db.query('select has_table_privilege(\'service_role\',$1,\'INSERT\') permitido',['public.'+t])).rows[0].permitido).toBe(false)
    await db.exec('set role service_role')
    expect((await salvar()).rows[0].versao).toBe(1)
  })
  it('escrita e auditoria são atômicas com diferenças e versões calculadas no banco',async()=>{
    expect((await salvar()).rows[0].versao).toBe(1)
    expect((await salvar(1,{'dashboard.visualizar':false})).rows[0].versao).toBe(2)
    const rows=(await db.query('select antes,depois,adicionadas,removidas,versao_anterior,versao_resultante from public.app_permissoes_auditoria order by versao_resultante')).rows
    expect(rows[0]).toMatchObject({antes:{},depois:{'dashboard.visualizar':true},adicionadas:['dashboard.visualizar'],removidas:[]})
    expect(rows[1]).toMatchObject({antes:{'dashboard.visualizar':true},depois:{'dashboard.visualizar':false},adicionadas:[],removidas:['dashboard.visualizar']})
  })
  it('rejeita edição antiga sem sobrescrever o estado novo',async()=>{
    await salvar();await db.exec('savepoint conflito')
    await expect(salvar(0,{})).rejects.toMatchObject({code:'40001'})
    await db.exec('rollback to savepoint conflito')
    expect(await quantidade('app_permissoes_auditoria')).toBe(1)
    expect((await db.query('select permitido from public.app_permissoes_funcionais_perfil')).rows[0].permitido).toBe(true)
  })
  it('duas submissões da mesma versão produzem um vencedor e um conflito',async()=>{
    // Duas operações de serviço sequenciais representam a fila do PostgreSQL após o lock do alvo.
    await salvar(0);await db.exec('savepoint segunda')
    await expect(salvar(0,{})).rejects.toMatchObject({code:'40001'})
    await db.exec('rollback to savepoint segunda');expect(await quantidade('app_permissoes_auditoria')).toBe(1)
  })
  it('falha de auditoria desfaz também concessões e incremento de versão',async()=>{
    await salvar();
    await db.exec("create function permissoes_privado.falhar_fixture() returns trigger language plpgsql as $$begin raise exception 'falha_sintetica_auditoria';end$$; create trigger falha_fixture before insert on public.app_permissoes_auditoria for each row execute function permissoes_privado.falhar_fixture(); savepoint tentativa")
    await expect(salvar(1,{})).rejects.toThrow('falha_sintetica_auditoria')
    await db.exec('rollback to savepoint tentativa')
    expect(await quantidade('app_permissoes_funcionais_perfil')).toBe(1)
    expect((await db.query('select versao from public.app_permissoes_versoes')).rows[0].versao).toBe(1)
    expect(await quantidade('app_permissoes_auditoria')).toBe(1)
  })
  it.each([usuario,inativo])('rejeita ator comum/inativo %s',async ator=>{await expect(salvar(0,{},ator)).rejects.toMatchObject({code:'42501'})})
  it('rejeita capacidade desconhecida e JSON não booleano',async()=>{
    await db.exec('savepoint invalida');await expect(salvar(0,{'nao.existe':true})).rejects.toMatchObject({code:'22023'})
    await db.exec('rollback to savepoint invalida')
    await expect(db.query('select public.alterar_permissoes_funcionais($1,$2,$3,0,$4::jsonb)',[admin,'perfil',perfil,'{"dashboard.visualizar":"true"}'])).rejects.toMatchObject({code:'22023'})
  })
  it('override negativo permanece explícito; ausência não é false persistido',async()=>{
    await salvar(0,{'dashboard.visualizar':false},admin,'usuario',usuario)
    expect((await db.query('select permitido from public.app_permissoes_funcionais_usuario')).rows[0].permitido).toBe(false)
    await salvar(1,{},admin,'usuario',usuario);expect(await quantidade('app_permissoes_funcionais_usuario')).toBe(0)
  })
  it('FKs impedem vínculos inválidos e exclusão de capacidade concedida',async()=>{
    // PG17 usa foreign_key_violation; PG18 distingue restrict_violation.
    const versao=Number((await db.query("select current_setting('server_version_num')::int versao")).rows[0].versao)
    await salvar();await db.exec('savepoint excluir_capacidade')
    await expect(db.exec("delete from public.app_permissoes where chave='dashboard.visualizar'")).rejects.toMatchObject({
      code:versao>=180000?'23001':'23503',constraint:'app_permissoes_funcionais_perfil_permissao_chave_fkey',
    })
    await db.exec('rollback to savepoint excluir_capacidade')
    expect((await db.query("select count(*)::int n from public.app_permissoes where chave='dashboard.visualizar'")).rows[0].n).toBe(1)
    expect(await quantidade('app_permissoes_funcionais_perfil')).toBe(1)
    expect(await quantidade('app_permissoes_auditoria')).toBe(1)
  })
  it('aplicação permanece bloqueada mesmo por edição SQL privilegiada',async()=>{
    await expect(db.exec("update public.app_permissoes_migracao set modo='aplicacao'")).rejects.toMatchObject({code:'23514'})
  })
  it('snapshot usa usuário operacional, contém versão e não devolve email/secrets',async()=>{
    await salvar()
    await db.exec('set role service_role')
    const snap=(await db.query('select public.consultar_contexto_permissoes($1) contexto',[usuario])).rows[0].contexto as Record<string,unknown>
    expect(snap.usuario).toEqual({ativo:true,superadmin:false});expect(snap.perfilConcessoes).toEqual({'dashboard.visualizar':true})
    expect(snap.versao).toMatch(/^[a-f0-9]{32}$/);expect(JSON.stringify(snap)).not.toContain('example.invalid')
  })
  it('snapshot muda de versão após revogação sem novo login',async()=>{
    const ler=async()=>String((await db.query('select public.consultar_contexto_permissoes($1)->>\'versao\' versao',[usuario])).rows[0].versao)
    const antes=await ler();await salvar();const depois=await ler();expect(antes).not.toBe(depois)
    await salvar(1,{});expect(await ler()).not.toBe(depois)
  })
  it('RPC rejeita dependência ausente sem escrita parcial',async()=>{
    await db.exec('savepoint dependencias')
    await expect(salvar(0,{'atendimento_presencial.clientes_criar':true})).rejects.toMatchObject({code:'22023'})
    await db.exec('rollback to savepoint dependencias')
    expect(await quantidade('app_permissoes_auditoria')).toBe(0)
    expect(await quantidade('app_permissoes_versoes')).toBe(0)
  })
  it.each(['atendimento_presencial.clientes_visualizar','atendimento_presencial_ficha.visualizar'])('RPC aceita alternativa Clientes somente por %s',async consulta=>{
    await salvar(0,{'atendimento_presencial.clientes_criar':true,[consulta]:true})
    expect(await quantidade('app_permissoes_funcionais_perfil')).toBe(2)
  })
  it('SQL e modelo do editor concordam para todas as 112 entradas das 92 chaves',async()=>{
    for(const p of CATALOGO_PERMISSOES)for(const entrada of p.entradas){
      const proposta=proporAlteracao({},[{chave:p.chave,entrada}],true)
      const r=await db.query<{ok:boolean}>('select permissoes_privado.dependencias_satisfeitas($1,$2::jsonb,null,null,\'{}\'::text[]) ok',[p.chave,JSON.stringify(proposta.proxima)])
      expect(r.rows[0].ok,entrada.id).toBe(true)
    }
  })
  it('gestão Hub inclui consulta sem linha redundante e audita somente concessões explícitas',async()=>{
    await salvar(0,{'hub_vendas_gestao.fila_operar':true})
    expect(await quantidade('app_permissoes_funcionais_perfil')).toBe(1)
    expect((await db.query('select adicionadas from public.app_permissoes_auditoria')).rows[0].adicionadas).toEqual(['hub_vendas_gestao.fila_operar'])
  })
  it('override parcial considera o perfil, preservando a diferença entre ausência e deny',async()=>{
    await salvar(0,{'atendimento_presencial_ficha.visualizar':true})
    await salvar(0,{'atendimento_presencial.concluir':true},admin,'usuario',usuario)
    expect(await quantidade('app_permissoes_funcionais_usuario')).toBe(1)
  })
})
