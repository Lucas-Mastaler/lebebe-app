import {beforeAll,afterAll,beforeEach,afterEach,describe,it,expect,vi} from 'vitest'
import {readFileSync,existsSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {pausarTimerManualmente,retomarTimerManualmente} from './timer-activity'
import {validarPeriodoTrabalhadoEditado} from './pausas-revisao'
const source=readFileSync('supabase/migrations/20261210191534_controles_timer_pausas_recebimento_transacionais.sql','utf8')
const runtime=process.env.PRANCHETA_PGLITE_RUNTIME,id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const now='2026-12-10T18:20:00.123Z',rId=id(1),pId=id(2)
type Row=Record<string,unknown>
type Banco={exec:(s:string)=>Promise<unknown>;query:<T=Row>(s:string,args?:unknown[])=>Promise<{rows:T[]}>;close:()=>Promise<void>}
const dates=new Set(['timer_ultima_acao','ultimaAtividadeAnterior','ultima_atividade_conferencia','inicio_pausa','fim_pausa','periodo_trabalhado_inicio','periodo_trabalhado_fim','updated_at','created_at','ultima_atividade'])
function normalized(v:Row){return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,dates.has(k)&&(typeof x==='string'||x instanceof Date)?new Date(x).toISOString():x]))}
async function legacy(initial:Row,start:boolean,at:string){
 const state={...initial};
 const client={from:()=>{let patch:Row|undefined,selected=false;const chain={select:()=>{if(patch)selected=true;return chain},eq:()=>chain,single:async()=>({data:{...state},error:null}),update:(v:Row)=>{patch=v;return chain},then:(resolve:(v:unknown)=>unknown,reject:(e:unknown)=>unknown)=>{if(patch)Object.assign(state,patch);return Promise.resolve({data:selected?[{id:rId}]:null,error:null}).then(resolve,reject)}};return chain}}
 const result=await(start?retomarTimerManualmente:pausarTimerManualmente)(client as never,rId,new Date(at));return{result,state}
}
describe.skipIf(!runtime||!existsSync(runtime))('B controles manuais PG17.5 isolado, relógio/whitelist fixtures; não prova duas conexões',()=>{
 let db:Banco
 const rows=async<T=Row>(s:string,a:unknown[]=[]) =>(await db.query<T>(s,a)).rows
 const owner=async(s:string)=>{await db.exec('reset role');try{await db.exec(s)}finally{await db.exec('set role authenticated')}}
 const timer=async(start:boolean|null,rec=rId)=>(await rows<{v:Row}>('select public.controlar_timer_recebimento($1,$2) v',[rec,start]))[0].v
 const pausa=async(decisao:string|null='trabalhando',inicio:string|null=null,fim:string|null=null,rec=rId,pause=pId)=>(await rows<{v:Row}>('select public.revisar_pausa_recebimento($1,$2,$3,$4,$5) v',[rec,pause,decisao,inicio,fim]))[0].v
 const snapshot=async()=>{await db.exec('reset role');try{return{parent:await rows('select * from public.recebimentos order by id'),pausas:await rows('select * from public.recebimento_pausas order by id')}}finally{await db.exec('set role authenticated')}}
 async function error(fn:()=>Promise<unknown>,code:string,message?:string){await db.exec('savepoint esperado');try{await expect(fn()).rejects.toMatchObject({code,...(message?{message}:{})})}finally{await db.exec('rollback to esperado;release esperado')}}
 beforeAll(async()=>{
  const {PGlite}=await import(/* @vite-ignore */pathToFileURL(runtime!).href);db=new PGlite() as Banco
  expect((await rows("select current_setting('server_version_num') v"))[0].v).toBe('170005')
  await db.exec(`create role anon;create role authenticated;create role service_role;grant usage on schema public to anon,authenticated,service_role;
   create function public.is_matic_user() returns boolean language sql stable as $$select coalesce(current_setting('fixture.matic',true),'')<>'false'$$;
   create table public.recebimentos(id uuid primary key,status text not null default 'aberto' check(status in('aberto','fechado','cancelado')),timer_segundos_totais integer default 0,timer_ultima_acao timestamptz,timer_rodando boolean default false,ultima_atividade_conferencia timestamptz);
   create table public.recebimento_pausas(id uuid primary key,recebimento_id uuid not null constraint recebimento_pausas_recebimento_id_fkey references public.recebimentos(id),ultima_atividade timestamptz not null,inicio_pausa timestamptz not null,fim_pausa timestamptz not null,duracao_pausa_segundos integer not null check(duracao_pausa_segundos>0),status text not null default 'pendente' check(status in('pendente','revisado')),decisao text check(decisao is null or decisao in('trabalhando','pausado','editado')),periodo_trabalhado_inicio timestamptz,periodo_trabalhado_fim timestamptz,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),check(fim_pausa>inicio_pausa and inicio_pausa>=ultima_atividade),check((status='pendente' and decisao is null)or(status='revisado' and decisao is not null)),constraint recebimento_pausas_editado_periodo_check check(decisao is distinct from 'editado' or(periodo_trabalhado_inicio is not null and periodo_trabalhado_fim is not null and periodo_trabalhado_fim>periodo_trabalhado_inicio and periodo_trabalhado_inicio>=inicio_pausa and periodo_trabalhado_fim<=fim_pausa)),unique(recebimento_id,ultima_atividade));
   alter table public.recebimentos enable row level security;alter table public.recebimento_pausas enable row level security;grant select,update on public.recebimentos,public.recebimento_pausas to authenticated;
   create policy r_select on public.recebimentos for select to authenticated using(public.is_matic_user());create policy r_update on public.recebimentos for update to authenticated using(public.is_matic_user()and coalesce(current_setting('fixture.deny_timer',true),'')<>'true') with check(public.is_matic_user());
   create policy p_select on public.recebimento_pausas for select to authenticated using(public.is_matic_user());create policy p_update on public.recebimento_pausas for update to authenticated using(public.is_matic_user()and coalesce(current_setting('fixture.deny_pause',true),'')<>'true') with check(public.is_matic_user());
   insert into public.recebimentos(id)values('${rId}'),('${id(3)}');insert into public.recebimento_pausas(id,recebimento_id,ultima_atividade,inicio_pausa,fim_pausa,duracao_pausa_segundos)values('${pId}','${rId}','2026-12-10T18:00Z','2026-12-10T18:05Z','2026-12-10T18:20Z',900);`)
  await db.exec(source)
  const attrs=await rows("select proname,prosrc,prosecdef,provolatile,proconfig,pg_get_userbyid(proowner) owner,has_function_privilege('anon',oid,'EXECUTE') anon,has_function_privilege('authenticated',oid,'EXECUTE') auth,has_function_privilege('service_role',oid,'EXECUTE') service from pg_proc where proname in('controlar_timer_recebimento','revisar_pausa_recebimento') order by proname")
  expect(attrs).toHaveLength(2);for(const x of attrs){expect(x).toMatchObject({prosecdef:false,provolatile:'v',owner:'postgres',anon:false,auth:true,service:false});expect(x.proconfig).toEqual(['search_path=""','TimeZone=UTC'])}
  // Smoke do SQL ORIGINAL e clock builtin, sem shadow; todos dados locais.
  await db.exec('begin;set role authenticated');const before=(await rows('select clock_timestamp() t'))[0].t;const original=await timer(true);const after=(await rows('select clock_timestamp() t'))[0].t;expect(Date.parse(original.timer_ultima_acao as string)).toBeGreaterThanOrEqual(before instanceof Date?before.getTime():Date.parse(before as string));expect(Date.parse(original.timer_ultima_acao as string)).toBeLessThanOrEqual(after instanceof Date?after.getTime():Date.parse(after as string));await db.exec('rollback')
  // Determinismo somente no ensaio: trocar EXATAMENTE as duas chamadas de clock.
  // Nenhum GUC/clock alternativo entra na migration versionada de produção.
  expect(source.match(/pg_catalog\.clock_timestamp\(\)/g)).toHaveLength(2)
  await db.exec(`create function public.fixture_now() returns timestamptz language plpgsql volatile as $$begin
    if current_setting('fixture.revoke_timer',true)='true' then perform set_config('fixture.deny_timer','true',true);end if;
    if current_setting('fixture.revoke_pause',true)='true' then perform set_config('fixture.deny_pause','true',true);end if;
    return current_setting('fixture.now')::timestamptz;end$$;`)
  const deterministic=source.slice(source.indexOf('create function public.controlar_timer_recebimento')).replaceAll('create function public.','create or replace function public.').replaceAll('pg_catalog.clock_timestamp()','public.fixture_now()');await db.exec(deterministic)
  const modified=await rows("select proname,prosrc from pg_proc where proname in('controlar_timer_recebimento','revisar_pausa_recebimento') order by proname");for(let i=0;i<attrs.length;i++)expect((modified[i].prosrc as string).replaceAll('public.fixture_now()','pg_catalog.clock_timestamp()')).toBe(attrs[i].prosrc)
 })
 afterAll(async()=>{await db?.close()})
 beforeEach(async()=>{vi.spyOn(console,'log').mockImplementation(()=>{});await db.exec(`begin;select set_config('fixture.now','${now}',true);set role authenticated`)})
 afterEach(async()=>{await db.exec('rollback');vi.restoreAllMocks()})
 const scenarios=[
  ['parado',false,null,null,0],['ativo60s',true,'2026-12-10T18:19:00.000Z','2026-12-10T18:19:00.000Z',10],['limite5min',true,'2026-12-10T18:10:00.123Z','2026-12-10T18:15:00.123Z',10],['antes5min',true,'2026-12-10T18:10:00.123Z','2026-12-10T18:15:00.124Z',10],['apos5min',true,'2026-12-10T18:10:00.123Z','2026-12-10T18:15:00.122Z',10],['semUltimaAtividade',true,'2026-12-10T18:10:00.123Z',null,0],['segmentoAposLimite',true,'2026-12-10T18:19:00.000Z','2026-12-10T18:00:00.000Z',0],['micros',true,'2026-12-10T18:10:00.123999Z','2026-12-10T18:15:00.123999Z',7],['rodandoSemMarca',true,null,null,0],['nullable',null,null,null,null],
 ] as const
 for(const[name,running,mark,activity,total]of scenarios)for(const start of[true,false])it(`diferencial helper REAL ${name}/${start?'retomar':'pausar'}`,async()=>{
  await owner(`update public.recebimentos set timer_rodando=${running===null?'null':running},timer_ultima_acao=${mark?`'${mark}'`:'null'},ultima_atividade_conferencia=${activity?`'${activity}'`:'null'},timer_segundos_totais=${total===null?'null':total} where id='${rId}'`)
  const initial=(await rows('select timer_rodando,timer_ultima_acao,ultima_atividade_conferencia,timer_segundos_totais from public.recebimentos where id=$1',[rId]))[0]
  const reference=await legacy(normalized(initial),start,now),actual=await timer(start);expect(reference.result).not.toBe(null);expect(normalized(actual)).toEqual(normalized({...reference.result}));const state=(await rows('select timer_rodando,timer_ultima_acao,ultima_atividade_conferencia,timer_segundos_totais from public.recebimentos where id=$1',[rId]))[0];expect(normalized(state)).toEqual(normalized(reference.state))
 })
 it('retomar repetido preserva intenção legada de reset sem acumular segmento',async()=>{await timer(true);await owner("select set_config('fixture.now','2026-12-10T18:21:00.123Z',true)");const r=await timer(true);expect(r).toMatchObject({timer_segundos_totais:0,timer_ultima_acao:'2026-12-10T18:21:00.123Z'})})
 it.each(['fechado','cancelado'])('pai%s impede ambos controles ANTESqualquerDML/validaçãoinput',async status=>{await owner(`update public.recebimentos set status='${status}' where id='${rId}'`);const initial=await snapshot();await error(()=>timer(null),'PT400','recebimento_fechado');await error(()=>pausa('invalid'),'PT400','recebimento_fechado');expect(await snapshot()).toEqual(initial)})
 it('pai ausente precede campo/decisão; pausa de outro pai não é editada',async()=>{await error(()=>timer(null,id(99)),'PT404');await error(()=>pausa('invalid',null,null,id(99)),'PT404');await error(()=>pausa('trabalhando',null,null,id(3)),'PT400','pausa_ausente')})
 it('decisão inválida e janela atual da pausa prevalecem semDML',async()=>{const initial=await snapshot();await error(()=>pausa('invalid'),'PT400','decisao_invalida');expect(await snapshot()).toEqual(initial);await owner(`update public.recebimento_pausas set inicio_pausa='2026-12-10T18:10Z' where id='${pId}'`);const changed=await snapshot();await error(()=>pausa('editado','2026-12-10T18:06:00.000Z','2026-12-10T18:12:00.000Z'),'PT400','periodo_fora_janela');expect(await snapshot()).toEqual(changed)})
 it('JS rollover normalizado e nãoISO de origem preservam período válido no SQL',async()=>{await owner(`update public.recebimento_pausas set ultima_atividade='2026-03-02T08:00Z',inicio_pausa='2026-03-02T08:05Z',fim_pausa='2026-03-02T10:00Z' where id='${pId}'`);const ref=validarPeriodoTrabalhadoEditado({inicio_pausa:'2026-03-02T08:05Z',fim_pausa:'2026-03-02T10:00Z'},{inicio:'2026-02-30T09:00:00Z',fim:'March 2, 2026 09:30:00 GMT'});expect(ref.valido).toBe(true);if(ref.valido){const r=await pausa('editado',ref.inicioIso,ref.fimIso);expect(normalized(r)).toMatchObject({periodo_trabalhado_inicio:ref.inicioIso,periodo_trabalhado_fim:ref.fimIso})}})
 it('campo ausente não passa porNOOP falso',async()=>{const initial=await snapshot();await error(()=>timer(null),'PT400','campo_ausente');expect(await snapshot()).toEqual(initial)})
 it.each(['trabalhando','pausado','editado'])('decisão%s aplica a linha atual sem acumular timer',async decisao=>{
  const initial=(await snapshot()).parent;const r=await pausa(decisao,decisao==='editado'?'2026-12-10T18:06:00.000Z':null,decisao==='editado'?'2026-12-10T18:10:00.000Z':null);expect(r).toMatchObject({status:'revisado',decisao});expect((await snapshot()).parent).toEqual(initial);expect(Object.keys(r)).toHaveLength(12)
 })
 it('trocar EDITADO→SIM→NÃO limpa período e não soma nenhuma contribuição incremental',async()=>{await pausa('editado','2026-12-10T18:06:00.000Z','2026-12-10T18:10:00.000Z');const a=await pausa('trabalhando');expect(a.periodo_trabalhado_inicio).toBe(null);expect(a.periodo_trabalhado_fim).toBe(null);const b=await pausa('pausado');expect(b).toMatchObject({decisao:'pausado',periodo_trabalhado_inicio:null,periodo_trabalhado_fim:null})})
 for(const[inicio,fim]of [[null,null],['bad','2026-12-10T18:10:00.000Z'],['2026-12-10T18:06:00.000Z',null],['2026-12-10T18:06:00.000Z','bad'],['2026-12-10T18:10:00.000Z','2026-12-10T18:06:00.000Z'],['2026-12-10T18:00:00.000Z','2026-12-10T18:10:00.000Z'],['2026-12-10T18:05:00.000Z','2026-12-10T18:20:00.000Z']])it(`validação período diferencial ${inicio}/${fim}`,async()=>{
  const reference=validarPeriodoTrabalhadoEditado({inicio_pausa:'2026-12-10T18:05:00.000Z',fim_pausa:'2026-12-10T18:20:00.000Z'},{inicio,fim});if(reference.valido){const r=await pausa('editado',reference.inicioIso,reference.fimIso);expect(normalized(r)).toMatchObject({periodo_trabalhado_inicio:reference.inicioIso,periodo_trabalhado_fim:reference.fimIso})}else{const initial=await snapshot();await error(()=>pausa('editado',inicio,fim),'PT400');expect(await snapshot()).toEqual(initial)}
 })
 it.each(['timer','pause'])('RLS revogada depoislock devolve0row→erro rollback %s',async target=>{const initial=await snapshot();await owner(`select set_config('fixture.revoke_${target}','true',true)`);await error(()=>target==='timer'?timer(true):pausa(),'PT503');expect(await snapshot()).toEqual(initial)})
 it.each(['recebimentos','recebimento_pausas'])('falha trigger %s reverte operação inteira',async table=>{
  await owner(`create function public.failure_fixture()returns trigger language plpgsql as $$begin raise exception 'fixture_fail';end$$;create trigger fail after update on public.${table} for each row execute function public.failure_fixture()`);const initial=await snapshot();await error(()=>table==='recebimentos'?timer(true):pausa(),'P0001');expect(await snapshot()).toEqual(initial)
 })
 it('Matic false nega antes leitura/escrita; ACLanon/service não executam',async()=>{await owner("select set_config('fixture.matic','false',true)");const initial=await snapshot();await error(()=>timer(true),'PT403');await error(()=>pausa(),'PT403');expect(await snapshot()).toEqual(initial);for(const role of['anon','service_role']){await db.exec('reset role;set role '+role);await error(()=>timer(true),'42501');await db.exec('reset role;set role authenticated')}})
 it('ordens serializadas fechar→controle e controle→fechar; não é ensaio de2sessões',async()=>{await timer(true);await pausa('trabalhando');await owner(`update public.recebimentos set status='fechado' where id='${rId}'`);const closed=await snapshot();await error(()=>timer(false),'PT400');await error(()=>pausa('pausado'),'PT400');expect(await snapshot()).toEqual(closed)})
 it('tempoTOTALoverflow falha e não confirma parcial',async()=>{await owner(`update public.recebimentos set timer_rodando=true,timer_segundos_totais=2147483647,timer_ultima_acao='2026-12-10T18:10Z',ultima_atividade_conferencia='2026-12-10T18:15Z'where id='${rId}'`);const initial=await snapshot();await error(()=>timer(false),'22003');expect(await snapshot()).toEqual(initial)})
})

it('rotas/controller e SQL são os únicos pontos alterados; helpers referência seguem canônicos',()=>{
 expect(source).not.toMatch(/create\s+(?:or replace\s+)?function\s+(?:recebimento_continuidade_privado|public\.conferir_delta)/i);expect(source).not.toMatch(/p_agora|p_clock|set_config|fixture\./);expect(source.match(/pg_catalog\.clock_timestamp\(\)/g)).toHaveLength(2)
})
