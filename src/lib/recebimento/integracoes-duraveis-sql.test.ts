import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const runtime=process.env.PRANCHETA_PGLITE_RUNTIME
const migration=readFileSync('supabase/migrations/20261210214022_recebimento_integracoes_duraveis.sql','utf8')
const rec='00000000-0000-4000-8000-000000000001', ator='00000000-0000-4000-8000-000000000002'
type DB={exec:(s:string)=>Promise<unknown>;query:<T=Record<string,unknown>>(s:string,args?:unknown[])=>Promise<{rows:T[]}>;close:()=>Promise<void>}
describe.skipIf(!runtime||!existsSync(runtime))('Outbox PostgreSQL17.5 isolado, Auth e mutator de fechamento são fixtures',()=>{
 let db:DB
 const q=async(s:string,args:unknown[]=[]) => (await db.query(s,args)).rows
 const payloadPadrao={sheets:{valor:1},vps:{valor:2,recebimentoId:rec,finalizadoEm:'2026-12-10T21:00Z'},calendar:{valor:3,recebimentoId:rec}}
 const fechar=async(payload:unknown=payloadPadrao)=>(await q(`select public.finalizar_recebimento_com_integracoes($1,'2026-12-10T21:00Z',1,false,null,null,null,'{}',$2) r`,[rec,payload]))[0].r
 const claim=async(destino='sheets')=>(await q('select public.iniciar_entrega_recebimento($1,$2) r',[rec,destino]))[0].r as Record<string,unknown>
 const estado=async()=>{await db.exec('reset role');return q('select * from recebimento_integracoes_privado.entregas order by ordem')}
 beforeAll(async()=>{
  const {PGlite}=await import(/* @vite-ignore */pathToFileURL(runtime!).href);db=await PGlite.create()
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
  grant usage on schema public,auth to authenticated,service_role,anon;
  create function auth.uid()returns uuid language sql as $$select nullif(current_setting('fixture.actor',true),'')::uuid$$;
  create function public.is_matic_user()returns boolean language sql as $$select coalesce(current_setting('fixture.allowed',true),'1')='1'$$;
  create table public.recebimentos(id uuid primary key,status text not null,data_fim timestamptz);
  alter table public.recebimentos enable row level security;
  grant select,update on public.recebimentos to authenticated;
  create policy allowed on public.recebimentos to authenticated using(public.is_matic_user()) with check(public.is_matic_user());
  create function public.finalizar_recebimento_local_validado(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text,jsonb) returns jsonb language plpgsql security invoker as $$
  begin update public.recebimentos set status='fechado',data_fim=$2 where id=$1 and status='aberto';
  if found then return '{"status":"fechado"}'::jsonb;end if;return '{"status":"ja_fechado"}'::jsonb;end$$;`)
  await db.exec(migration)
 })
 afterAll(async()=>{await db?.close()})
 beforeEach(async()=>{await db.exec(`reset role;truncate recebimento_integracoes_privado.reconciliacoes,recebimento_integracoes_privado.entregas,public.recebimentos;insert into public.recebimentos values('${rec}','aberto',null);set fixture.actor='${ator}';set fixture.allowed='1';set role authenticated;`)})
 it('fechamento e três intenções compartilham a transação e payload',async()=>{
  expect(await fechar()).toEqual({status:'fechado'});const e=await estado();expect(e.map(r=>r.destino)).toEqual(['sheets','vps','calendar']);expect(e.map(r=>r.payload)).toEqual(Object.values(payloadPadrao))
 })
 it('falha do payload reverte fechamento e todas intenções',async()=>{
  await expect(fechar({sheets:{}})).rejects.toMatchObject({code:'22023'});expect(await estado()).toHaveLength(0);expect((await q('select status from public.recebimentos'))[0].status).toBe('aberto')
 })
 it('payload posterior não cria entrega retroativa',async()=>{
  await db.exec(`update public.recebimentos set status='fechado',data_fim=now() where id='${rec}'`)
  await expect(q(`select recebimento_integracoes_privado.preencher_payload($1,$2)`,[rec,payloadPadrao])).rejects.toMatchObject({code:'42501'})
 })
 it('RLS recusada não produz intenção',async()=>{
  await db.exec("set fixture.allowed='0'");expect(await fechar()).toEqual({status:'ja_fechado'});expect(await estado()).toHaveLength(0)
 })
 it.each(['anon','authenticated'])('%s não pode claim/concluir/reconciliar nem ler journal',async role=>{
  await fechar();await db.exec(`set role ${role}`)
  await expect(claim()).rejects.toMatchObject({code:'42501'})
  await expect(q('select * from recebimento_integracoes_privado.entregas')).rejects.toMatchObject({code:'42501'})
  await expect(q(`select public.concluir_entrega_recebimento($1,'sheets',$1,true,'ok')`,[rec])).rejects.toMatchObject({code:'42501'})
  await expect(q(`select public.reconciliar_entrega_recebimento($1,'sheets',$1,true,'ok')`,[rec])).rejects.toMatchObject({code:'42501'})
 })
 it('claim único, ordem preservada e sem replay após resposta perdida',async()=>{
  await fechar();await db.exec('set role service_role');expect(await claim('vps')).toEqual({status:'aguardar_anterior'})
  expect(await claim()).toMatchObject({status:'iniciada'});expect(await claim()).toEqual({status:'processando'});expect(await claim('vps')).toEqual({status:'aguardar_anterior'})
 })
 it('incerto só reabre após evidência de ausência; tentativa anterior não confirma nova entrega',async()=>{
  await fechar();await db.exec('set role service_role');const a=await claim()
  expect((await q(`select public.concluir_entrega_recebimento($1,'sheets',$2,false,'incerto') r`,[rec,a.tentativa]))[0].r).toBe(true)
  expect(await claim()).toEqual({status:'incerto'});expect(await claim('vps')).toMatchObject({status:'iniciada'})
  await expect(q(`select public.reconciliar_entrega_recebimento($1,'sheets',$2,false,'')`,[rec,a.tentativa])).rejects.toMatchObject({code:'22023'})
  expect((await q(`select public.reconciliar_entrega_recebimento($1,'sheets',$2,false,'sandbox:consulta-ausente') r`,[rec,a.tentativa]))[0].r).toBe(true)
  const b=await claim();expect(b.status).toBe('iniciada');expect(b.tentativa).not.toBe(a.tentativa)
  expect((await q(`select public.concluir_entrega_recebimento($1,'sheets',$2,true,'antiga') r`,[rec,a.tentativa]))[0].r).toBe(false)
  await db.exec('reset role');expect(await q('select * from recebimento_integracoes_privado.reconciliacoes')).toHaveLength(1)
 })
 it('reconciliação positiva encerra envio sem reaplicar',async()=>{
  await fechar();await db.exec('set role service_role');const a=await claim()
  expect((await q(`select public.reconciliar_entrega_recebimento($1,'sheets',$2,true,'sandbox:linha-123') r`,[rec,a.tentativa]))[0].r).toBe(true)
  expect(await claim()).toEqual({status:'confirmado'})
 })
 it('replay do fechamento não sobrescreve payload',async()=>{
  await fechar();expect(await fechar({sheets:{valor:99},vps:{},calendar:{}})).toEqual({status:'ja_fechado'});expect((await estado())[0].payload).toEqual({valor:1})
 })
})
