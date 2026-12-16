import{afterAll,afterEach,beforeAll,beforeEach,describe,expect,it}from'vitest'
import{execFileSync}from'node:child_process';import{existsSync}from'node:fs';import{pathToFileURL}from'node:url'
const runtime=process.env.PRANCHETA_PGLITE_RUNTIME
type Row=Record<string,unknown>
type DB={exec:(s:string)=>Promise<unknown>;query:<T=Row>(s:string,a?:unknown[])=>Promise<{rows:T[]}>;close:()=>Promise<void>}
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const rec=id(6),item=id(7),ctx=id(8),cmd=id(9),beforeCut='2026-12-09T20:59:59Z',afterCut='2026-12-09T21:00:00Z'
const jwt=JSON.stringify({role:'authenticated',sub:id(2),session_id:id(3),email:'ator@example.invalid',exp:2208988800})
const fixture=execFileSync(process.execPath,['scripts/permissoes/fixture-cancelamento-continuado.mjs','--emit-fixture'],{encoding:'utf8',maxBuffer:4_000_000})
describe.skipIf(!runtime||!existsSync(runtime))('Cancelamento SAMEJWT/recibo PG17.5: domínio real, Auth/clock fixtures',()=>{
 let db:DB
 const rows=async(s:string,a:unknown[]=[]) =>(await db.query(s,a)).rows
 const owner=async(s:string)=>{await db.exec('reset role');try{await db.exec(s)}finally{await db.exec('set role authenticated')}}
 const clock=(t=afterCut)=>owner(`select set_config('fixture.agora','${t}',true)`)
 const start=async()=>{await rows('select public.conferir_delta_recebimento_com_continuidade($1,$2,$3,$4,1,1)',[ctx,cmd,rec,item]);await db.exec("set constraints all immediate;set constraints all deferred;select set_config('recebimento_continuidade.comando','',true),set_config('recebimento_continuidade.contexto','',true)");await clock()}
 const cancel=async()=>(await rows('select public.cancelar_recebimento_com_continuidade($1)r',[rec]))[0].r
 const get=async()=>(await rows('select public.consultar_cancelamento_recebimento($1)r',[rec]))[0].r
 const state=async()=>{await db.exec('reset role');const s:Row={};for(const t of['public.recebimentos','public.recebimento_itens','public.recebimento_item_volumes','public.recebimento_pausas','public.recebimento_os','public.matic_sku','public.recebimento_problemas_pendentes','recebimento_continuidade_privado.operacoes','recebimento_continuidade_privado.comandos','recebimento_continuidade_privado.auditoria','recebimento_integracoes_privado.entregas','recebimento_fronteira_privado.finalizacoes','recebimento_fronteira_privado.cancelamentos','recebimento_fronteira_privado.cancelamentos_tx'])s[t]=await rows(`select to_jsonb(x)r from ${t} x order by to_jsonb(x)::text`);await db.exec('set role authenticated');return s}
 const deny=async(fn:()=>Promise<unknown>,code='PT403')=>{const s=await state();await db.exec('savepoint negativo');try{await expect(fn()).rejects.toMatchObject({code})}finally{await db.exec('rollback to negativo;release negativo')}expect(await state()).toEqual(s)}
 beforeAll(async()=>{const{PGlite}=await import(/* @vite-ignore */pathToFileURL(runtime!).href);db=await PGlite.create();await db.exec(fixture)},30000)
 afterAll(async()=>{await db?.close()})
 beforeEach(async()=>db.exec(`begin;select set_config('fixture.agora','${beforeCut}',true);select set_config('laboratorio.matic','true',true);select set_config('request.jwt.claims','${jwt}',true);update recebimento_continuidade_privado.configuracao set habilitado=true;set role authenticated;`))
 afterEach(async()=>db.exec('rollback;reset role'))
 it('cancela após corte, encerra contexto com auditoria e não chama integrações',async()=>{
  await start();const a=await state();expect(await cancel()).toEqual({status:'cancelado',efeito_novo:true});await db.exec('set constraints all immediate');const s=await state()
  expect(s['recebimento_fronteira_privado.cancelamentos_tx']).toEqual([]);expect(s['recebimento_fronteira_privado.cancelamentos']).toHaveLength(1)
  expect((s['public.recebimentos']as Array<{r:Row}>)[0].r).toMatchObject({status:'cancelado',data_fim:afterCut.replace('Z','+00:00')})
  expect((s['recebimento_continuidade_privado.operacoes']as Array<{r:Row}>)[0].r.encerrado_em).not.toBeNull()
  for(const t of['public.recebimento_itens','public.recebimento_item_volumes','public.recebimento_pausas','public.recebimento_os','public.matic_sku','public.recebimento_problemas_pendentes','recebimento_integracoes_privado.entregas'])expect(s[t]).toEqual(a[t])
 })
 it('resposta perdida: getter factual e POST replay sem novo efeito',async()=>{
  await start();await cancel();await db.exec('set constraints all immediate;set constraints all deferred');const a=await state()
  expect(await get()).toEqual({recebimento_id:rec,confirmado:true});expect((await rows('select public.consultar_retomada_recebimento($1)r',[rec]))[0].r).toMatchObject({permitido:false})
  expect(await cancel()).toEqual({status:'cancelado',efeito_novo:false});expect(await state()).toEqual(a)
 })
 it('GET/página sem efeito não autoriza cancelar depois do horário',async()=>{expect(await get()).toEqual({recebimento_id:rec,confirmado:false});await clock();await deny(cancel)})
 it('cancelamento ordinário dentro janela não fabrica início de operação',async()=>{expect(await cancel()).toEqual({status:'cancelado',efeito_novo:true});await db.exec('set constraints all immediate');const s=await state();expect(s['recebimento_continuidade_privado.operacoes']).toEqual([]);expect(s['recebimento_continuidade_privado.comandos']).toEqual([])})
 it('SA legítimo sem perfil mantém bypass original, sem criar contexto',async()=>{await owner("update public.usuarios_permitidos set role='superadmin';delete from public.app_usuarios_perfis");await clock();expect(await cancel()).toEqual({status:'cancelado',efeito_novo:true});await db.exec('set constraints all immediate');expect(await get()).toMatchObject({confirmado:true})})
 for(const change of[`delete from auth.sessions`,`update public.usuarios_permitidos set ativo=false`,`update public.app_permissoes_perfil set permitido=false`,`update public.app_janelas_acesso_perfil set ativo=false`,`update recebimento_continuidade_privado.operacoes set revogado_em='${afterCut}'`])it(`revogação impede cancelamento: ${change.split(' ').slice(0,3).join(' ')}`,async()=>{await start();await owner(change);await deny(cancel)})
 it('outra sessão não herda cancelamento nem recibo',async()=>{await start();await cancel();await db.exec('set constraints all immediate;set constraints all deferred');await owner(`insert into auth.sessions values('${id(61)}','${id(2)}',null);select set_config('request.jwt.claims','${jwt.replace(id(3),id(61))}',true)`);expect(await get()).toMatchObject({confirmado:false});await deny(cancel,'PT409')})
 it('outro ator autorizado não herda recibo factual',async()=>{
  await start();await cancel();await db.exec('set constraints all immediate;set constraints all deferred')
  const outro=JSON.stringify({role:'authenticated',sub:id(71),session_id:id(72),email:'outro@example.invalid',exp:2208988800})
  await owner(`insert into auth.users values('${id(71)}','outro@example.invalid');insert into auth.sessions values('${id(72)}','${id(71)}',null);insert into public.usuarios_permitidos values('${id(70)}','outro@example.invalid','user',true);insert into public.app_usuarios_perfis values('${id(70)}','${id(4)}');select set_config('request.jwt.claims','${outro}',true)`)
  expect(await get()).toMatchObject({confirmado:false});await deny(cancel,'PT409')
 })
 it('revogação de origem após cancelamento retira getter factual',async()=>{await start();await cancel();await db.exec('set constraints all immediate;set constraints all deferred');await owner('update public.app_janelas_acesso_perfil set ativo=false');expect(await get()).toMatchObject({confirmado:false});await deny(cancel,'PT409')})
 it('manutenção fresca de metadata não fabrica novo cancelamento',async()=>{await start();await cancel();await db.exec('set constraints all immediate;set constraints all deferred');await owner("update public.recebimentos set obs='MANUTENCAO'");const a=await state();expect(await get()).toMatchObject({confirmado:true});expect(await cancel()).toMatchObject({efeito_novo:false});expect(await state()).toEqual(a)})
 it('mudança posterior de data/status não reutiliza recibo',async()=>{await start();await cancel();await db.exec('set constraints all immediate;set constraints all deferred');await owner("update public.recebimentos set data_fim=data_fim+interval'1 second'");expect(await get()).toMatchObject({confirmado:false});await deny(cancel,'PT409')})
 it('finalizador vencedor impede cancelamento sem sobrescrever estado',async()=>{await start();await owner(`update public.recebimentos set status='fechado',data_fim='${afterCut}'`);await deny(cancel,'PT409');expect(await get()).toMatchObject({confirmado:false})})
 it('cancelamento vencedor impede Snapshot/finalizador posterior antes de efeitos',async()=>{await start();await cancel();await db.exec('set constraints all immediate;set constraints all deferred');await deny(()=>rows('select public.finalizar_recebimento_com_continuidade($1,$2,120,false,null,null,null,$3,null)',[rec,afterCut,{}]),'PT409')})
 for(const nullRow of[false,true])it(`falha/zero-row na escrita status não fabrica recibo (${nullRow})`,async()=>{
  await start();await owner(`create function public.cancel_fail()returns trigger language plpgsql as $$begin ${nullRow?'return null;':"raise exception using errcode='23514',message='fixture';"}end$$;create trigger zzz_cancel_fail before update on public.recebimentos for each row execute function public.cancel_fail();`)
  await deny(cancel,nullRow?'PT409':'23514')
 })
 it('RETURN NULL no recibo não confirma cancelamento no deferred',async()=>{
  await start();await owner("create function public.cancel_receipt_null()returns trigger language plpgsql as $$begin return null;end$$;create trigger zzz_cancel_receipt_null before insert on recebimento_fronteira_privado.cancelamentos for each row execute function public.cancel_receipt_null();")
  await cancel();await expect(db.exec('set constraints all immediate')).rejects.toMatchObject({code:'PT409'})
 })
 it('falha da auditoria de encerramento reverte status e journal',async()=>{
  await start();await owner("create function public.cancel_audit_fail()returns trigger language plpgsql as $$begin if new.acao='contexto_encerrado'then raise exception using errcode='23514',message='fixture';end if;return new;end$$;create trigger zzz_cancel_audit_fail before insert on recebimento_continuidade_privado.auditoria for each row execute function public.cancel_audit_fail();")
  await deny(cancel,'23514')
 })
 it('sessão expirada antes COMMIT reverte status/recibo/encerramento',async()=>{await start();await cancel();await owner(`update auth.sessions set not_after='${afterCut}'`);await expect(db.exec('set constraints all immediate')).rejects.toMatchObject({code:'PT403'})})
 it('cap sem DML não pode COMMIT',async()=>{await start();await rows('select recebimento_fronteira_privado.preparar_cancelamento($1)',[rec]);await expect(db.exec('commit')).rejects.toMatchObject({code:'PT409'});await db.exec('rollback;begin;set role authenticated');expect((await state())['recebimento_fronteira_privado.cancelamentos']).toEqual([])})
 it('cap de cancelamento não permite fechamento ou metadata arbitrária',async()=>{await start();await rows('select recebimento_fronteira_privado.preparar_cancelamento($1)',[rec]);await deny(()=>rows("update public.recebimentos set status='fechado'where id=$1",[rec]));await deny(()=>rows("update public.recebimentos set obs='ARBITRARIO'where id=$1",[rec]))})
 it('preparação ordinária não sobrevive à passagem do cutoff sem contexto',async()=>{await rows('select recebimento_fronteira_privado.preparar_cancelamento($1)',[rec]);await clock();await deny(()=>rows("update public.recebimentos set status='cancelado',data_fim=$2 where id=$1",[rec,beforeCut]))})
 it('timezone do caller não altera efeito ou replay',async()=>{await start();await db.exec("set local timezone='Pacific/Honolulu'");await cancel();await db.exec("set constraints all immediate;set constraints all deferred;set local timezone='Europe/Paris'");expect(await get()).toMatchObject({confirmado:true});expect(await cancel()).toMatchObject({efeito_novo:false})})
 it('coreOFF recusa novos wrappers e conserva caminho legado',async()=>{await owner('update recebimento_continuidade_privado.configuracao set habilitado=false');await deny(cancel,'PT503');await deny(get,'PT503');await rows("update public.recebimentos set status='cancelado',data_fim=$2 where id=$1 and status='aberto'",[rec,afterCut])})
 it('RLS UPDATE negado reverte capacidade sem alterar domínio',async()=>{await start();await owner('create policy negar_cancel on public.recebimentos as restrictive for update to authenticated using(false)');await deny(cancel,'PT409')})
 it.each(['anon','service_role'])('%s não executa wrappers/checkers',async role=>{await db.exec(`set role ${role}`);for(const f of[cancel,get,()=>rows('select recebimento_fronteira_privado.validar_cancelamento()')]){await db.exec('savepoint acl');await expect(f()).rejects.toMatchObject({code:'42501'});await db.exec('rollback to acl;release acl')}})
})
