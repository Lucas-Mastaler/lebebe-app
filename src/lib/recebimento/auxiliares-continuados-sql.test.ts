import {afterAll,afterEach,beforeAll,beforeEach,describe,expect,it}from'vitest'
import{existsSync}from'node:fs'
import{execFileSync}from'node:child_process'
import{pathToFileURL}from'node:url'
const runtime=process.env.PRANCHETA_PGLITE_RUNTIME
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const rec=id(6),item=id(7),ctx=id(8),cmd=id(9),beforeCut='2026-12-09T20:59:59Z',afterCut='2026-12-09T21:00:00Z'
const jwt=JSON.stringify({role:'authenticated',sub:id(2),session_id:id(3),email:'ator@example.invalid',exp:2208988800})
type Row=Record<string,unknown>
type DB={exec:(s:string)=>Promise<unknown>;query:<T=Row>(s:string,a?:unknown[])=>Promise<{rows:T[]}>;close:()=>Promise<void>}
const fixture=execFileSync(process.execPath,['scripts/permissoes/fixture-auxiliares-continuados.mjs','--emit-fixture'],{encoding:'utf8',maxBuffer:4_000_000})
describe.skipIf(!runtime||!existsSync(runtime))('Auxiliares SAMEJWT+entidade PG17.5: domínio real; Auth/relógio fixtures',()=>{
 let db:DB
 const rows=async(s:string,a:unknown[]=[]) =>(await db.query(s,a)).rows
 const owner=async(s:string)=>{await db.exec('reset role');try{await db.exec(s)}finally{await db.exec('set role authenticated')}}
 const clock=(t=afterCut)=>owner(`select set_config('fixture.agora','${t}',true)`)
 const start=async()=>{
  await rows('select public.conferir_delta_recebimento_com_continuidade($1,$2,$3,$4,1,1)',[ctx,cmd,rec,item])
  await db.exec("set constraints all immediate;set constraints all deferred;select set_config('recebimento_continuidade.comando','',true),set_config('recebimento_continuidade.contexto','',true)")
  await owner(`update public.recebimentos set timer_rodando=true,timer_segundos_totais=120,timer_ultima_acao='2026-12-09T20:40Z',ultima_atividade_conferencia='2026-12-09T20:40Z'where id='${rec}'`)
  await clock()
 }
 const edit=(campos:unknown={corredor_final:'C'})=>rows('select public.editar_recebimento_item_com_continuidade($1,$2,$3)r',[rec,item,campos])
 const os=(campos:unknown={volumes_previstos:3,volumes_recebidos:1,atualizado_em_esperado:null})=>rows("select public.salvar_recebimento_os_com_continuidade($1,'1234',$2)r",[rec,campos])
 const bulk=()=>rows('select public.conferir_todos_recebimento_com_continuidade($1,$2)r',[rec,item])
 const poll=()=>rows('select public.verificar_inatividade_recebimento_com_continuidade($1)r',[rec])
 const recalc=()=>rows('select public.recalcular_recebimento_com_continuidade($1)r',[rec])
 const state=async()=>{await db.exec('reset role');const s:Row={};for(const t of ['public.recebimentos','public.recebimento_itens','public.recebimento_item_volumes','public.recebimento_os','public.recebimento_pausas','recebimento_continuidade_privado.operacoes','recebimento_continuidade_privado.comandos','recebimento_continuidade_privado.auditoria','recebimento_fronteira_privado.auxiliares_tx','recebimento_escritas_privado.resets'])s[t]=await rows(`select to_jsonb(x)r from ${t} x order by to_jsonb(x)::text`);await db.exec('set role authenticated');return s}
 const deny=async(fn:()=>Promise<unknown>,code='PT403')=>{const s=await state();await db.exec('savepoint negativo');try{await expect(fn()).rejects.toMatchObject({code})}finally{await db.exec('rollback to negativo;release negativo')}expect(await state()).toEqual(s)}
 beforeAll(async()=>{
  const{PGlite}=await import(/* @vite-ignore */pathToFileURL(runtime!).href);db=await PGlite.create()
  await db.exec(fixture)
 },30000)
 afterAll(async()=>{await db?.close()})
 beforeEach(async()=>{await db.exec(`begin;select set_config('fixture.agora','${beforeCut}',true);select set_config('laboratorio.matic','true',true);select set_config('request.jwt.claims','${jwt}',true);update recebimento_continuidade_privado.configuracao set habilitado=true;set role authenticated;`)})
 afterEach(async()=>{await db.exec('rollback;reset role')})
 for(const op of[edit,os,bulk,poll,recalc])it(`${op.name} continua apenas entidade iniciada e elimina capacidade no COMMIT`,async()=>{
  await start();await op();await db.exec('set constraints all immediate');const s=await state();expect(s['recebimento_fronteira_privado.auxiliares_tx']).toEqual([]);expect(s['recebimento_escritas_privado.resets']).toEqual([])
  expect((s['recebimento_continuidade_privado.comandos']as Row[]).length).toBe(1)
 })
 it('reset de volumes possui duas provas diferidas e cache real',async()=>{
  await start();expect((await edit({volumes_por_item:2}))[0].r).toMatchObject({volumes_por_item:2,volumes_previstos_total:20,volumes_recebidos_total:0})
  await db.exec('set constraints all immediate');const s=await state();expect((s['public.recebimento_item_volumes']as Row[])).toHaveLength(2)
 })
 for(const op of[edit,os,bulk,poll,recalc])it(`${op.name} não usa página aberta como início`,async()=>{await clock();await deny(op)})
 for(const change of[`delete from auth.sessions`,`update public.usuarios_permitidos set ativo=false`,`update public.app_permissoes_perfil set permitido=false`,`update public.app_janelas_acesso_perfil set ativo=false`,`update recebimento_continuidade_privado.operacoes set revogado_em='${afterCut}'`])it(`revogação barra todos auxiliares: ${change.split(' ').slice(0,3).join(' ')}`,async()=>{
  await start();await owner(change);for(const op of[edit,os,bulk,poll,recalc])await deny(op)
 })
 it('outra sessão legítima não herda contexto',async()=>{await start();await owner(`insert into auth.sessions values('${id(61)}','${id(2)}',null);select set_config('request.jwt.claims','${jwt.replace(id(3),id(61))}',true)`);for(const op of[edit,os,bulk,poll,recalc])await deny(op)})
 it('poll/recálculo não criam nem renovam atividade, pausa ou contexto',async()=>{
  await start();await poll();await db.exec('set constraints all immediate;set constraints all deferred');const a=await state();await recalc();await db.exec('set constraints all immediate');const b=await state()
  for(const t of ['public.recebimentos','public.recebimento_pausas','recebimento_continuidade_privado.operacoes','recebimento_continuidade_privado.comandos','recebimento_continuidade_privado.auditoria'])expect(b[t]).toEqual(a[t])
 })
 it('OS INSERT e UPDATE/CAS reais, sem retry absoluto cego',async()=>{
  await start();const r=(await os())[0].r as Row;await db.exec('set constraints all immediate;set constraints all deferred')
  await deny(()=>os({volumes_previstos:3,volumes_recebidos:2,atualizado_em_esperado:null}),'PT409')
  expect((await os({volumes_previstos:3,volumes_recebidos:2,atualizado_em_esperado:r.updated_at}))[0].r).toMatchObject({volumes_recebidos:2})
  await db.exec('set constraints all immediate')
 })
 it('OS direto fora corte agora exige capacidade específica',async()=>{await start();await deny(()=>rows("select public.salvar_recebimento_os($1,'1234',$2)",[rec,{volumes_previstos:3,volumes_recebidos:1}]))})
 it('coreOFF recusa wrappers novos e conserva domínio canônico antigo',async()=>{await owner('update recebimento_continuidade_privado.configuracao set habilitado=false');for(const op of[edit,os,bulk,poll,recalc])await deny(op,'PT503');await rows('select public.editar_recebimento_item_atomico($1,$2,$3)',[rec,item,{corredor_final:'LEGADO'}])})
 it('cap sem efeitos não pode COMMIT; rollback integral',async()=>{
  await start();await rows("select recebimento_fronteira_privado.preparar_auxiliar($1,'item',$2,null,$3)",[rec,item,{corredor_final:'C'}])
  await expect(db.exec('commit')).rejects.toMatchObject({code:'PT409'});await db.exec('rollback;begin;set role authenticated')
  expect((await state())['recebimento_continuidade_privado.comandos']).toEqual([])
 })
 it('cap de item não permite timer/status/metadados diferentes',async()=>{
  await start();await rows("select recebimento_fronteira_privado.preparar_auxiliar($1,'item',$2,null,$3)",[rec,item,{corredor_final:'C'}])
  await deny(()=>rows("update public.recebimentos set obs='ARBITRARIO'where id=$1",[rec]));await deny(()=>rows("update public.recebimento_itens set corredor_final='OUTRO'where id=$1",[item]))
 })
 it('outra entidade aberta não herda a operação existente',async()=>{
  await start();await owner(`insert into public.recebimentos(id,periodo_inicio,periodo_fim,criado_por,numero_recebimento)values('${id(62)}','2026-12-09','2026-12-09','${id(2)}',2)`)
  await deny(()=>rows('select public.verificar_inatividade_recebimento_com_continuidade($1)',[id(62)]))
 })
 it('AFTER rejeita alteração do efeito por outro BEFORE posterior',async()=>{
  await start();await owner("create function public.alterar_aux()returns trigger language plpgsql as $$begin new.corredor_final:='NAO AUTORIZADO';return new;end$$;create trigger zzz_alterar_aux before update on public.recebimento_itens for each row execute function public.alterar_aux();")
  await deny(edit,'PT409')
 })
 it('poll sem alteração confirmada não cria atividade nem contexto',async()=>{
  await start();await owner(`update public.recebimentos set timer_rodando=false where id='${rec}'`);const a=await state();expect((await poll())[0].r).toBe(false)
  await db.exec('set constraints all immediate');expect(await state()).toEqual(a)
 })
 it('comando dentro da janela mantém legado sem fabricar início por manutenção',async()=>{
  await recalc();await poll();const s=await state();expect(s['recebimento_continuidade_privado.operacoes']).toEqual([]);expect(s['recebimento_continuidade_privado.comandos']).toEqual([])
 })
 it('sessão expirada no deferred reverte efeitos e capacidades',async()=>{await start();await edit();await owner(`update auth.sessions set not_after='${afterCut}'`);await expect(db.exec('set constraints all immediate')).rejects.toMatchObject({code:'PT403'})})
 it('outro contexto elegível da mesma entidade não substitui o contexto da capacidade',async()=>{
  await start();await clock('2026-12-09T20:59:59.500Z')
  await rows('select public.conferir_delta_recebimento_com_continuidade($1,$2,$3,$4,1,1)',[id(75),id(76),rec,item])
  await db.exec("set constraints all immediate;set constraints all deferred;select set_config('recebimento_continuidade.comando','',true),set_config('recebimento_continuidade.contexto','',true)");await clock()
  await edit();await owner(`update recebimento_continuidade_privado.operacoes set revogado_em='${afterCut}'where id='${id(75)}'`)
  expect((await rows('select public.consultar_retomada_recebimento($1)r',[rec]))[0].r).toMatchObject({permitido:true})
  await expect(db.exec('set constraints all immediate')).rejects.toMatchObject({code:'PT403'})
 })
 it('timezone diferente no caller conserva a prova dos efeitos',async()=>{await start();await db.exec("set local timezone='Pacific/Honolulu'");await edit({volumes_por_item:2});await db.exec("set local timezone='Europe/Paris';set constraints all immediate")})
 for(const[tabela,evento]of[['recebimentos','update'],['recebimento_itens','update'],['recebimento_item_volumes','insert'],['recebimento_os','insert'],['recebimento_pausas','insert']]as const)it(`falha/zero-row ${tabela}/${evento} nunca fabrica prova`,async()=>{
  await start();await owner(`create function public.ignorar_aux()returns trigger language plpgsql as $$begin return null;end$$;create trigger zzz_ignorar_aux before ${evento} on public.${tabela} for each row execute function public.ignorar_aux();`)
  await deny(tabela==='recebimento_os'?os:()=>edit({volumes_por_item:2}),'PT503')
 })
 it.each(['anon','service_role'])('%s não chama wrappers nem prepara capacidade',async role=>{
  await db.exec(`set role ${role}`)
  for(const fn of[edit,()=>rows("select recebimento_fronteira_privado.preparar_auxiliar($1,'poll',null,null,null)",[rec])]){
   await db.exec('savepoint acl');await expect(fn()).rejects.toMatchObject({code:'42501'});await db.exec('rollback to acl;release acl')
  }
 })
})
