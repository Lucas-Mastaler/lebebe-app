import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { calcularEncerramentoPorInatividade } from './timer-activity'
import { avaliarPausaRevisavel } from './pausas-revisao'

const novaMigration = readFileSync('supabase/migrations/20261210184430_recebimento_timer_pausa_delta_atomicos.sql','utf8')
const runtime = process.env.PRANCHETA_PGLITE_RUNTIME
type Banco = { exec: (sql: string) => Promise<unknown>; query: <T = Record<string, unknown>>(sql: string, args?: unknown[]) => Promise<{ rows: T[] }>; close: () => Promise<void> }
const migration = readFileSync('supabase/migrations/20261210132852_continuidade_delta_normal_recebimento.sql', 'utf8')
const migrationRetomada = readFileSync('supabase/migrations/20261210150938_leitura_factual_retomada_recebimento.sql', 'utf8')
const migrationLocks = readFileSync('supabase/migrations/20261210170641_continuidade_locks_compartilhados_contexto.sql', 'utf8')
const canonical = readFileSync('supabase/migrations/20261103125021_recebimento_conferir_todos.sql', 'utf8')
const fixture = readFileSync('scripts/permissoes/sql/continuidade-recebimento-dev/base-sintetica.sql', 'utf8')
const fonteSnapshot = readFileSync('supabase/migrations/20261209200320_homologacao_permissoes_lote_inicial.sql', 'utf8')
const snapshot = fonteSnapshot.slice(fonteSnapshot.indexOf('create or replace function public.consultar_contexto_permissoes'), fonteSnapshot.indexOf('$funcao$;', fonteSnapshot.indexOf('create or replace function public.consultar_contexto_permissoes')) + '$funcao$;'.length)
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const ids = { ator: uuid(1), auth: uuid(2), sessao: uuid(3), perfil: uuid(4), janela: uuid(5), rec: uuid(6), item: uuid(7), contexto: uuid(8), comando: uuid(9), modulo: uuid(10), ampliacao: uuid(11), nfe: uuid(12), ni: uuid(13) }
const antesCorte = '2026-12-09T20:59:59Z' // quarta,17:59:59BRT; janela até18h
const claims = (session = ids.sessao) => JSON.stringify({ role: 'authenticated', sub: ids.auth, session_id: session, email: 'ator@example.invalid', exp: 2208988800 })
type Envelope = { recibo: { efeito_novo: boolean; resultado: Record<string, unknown>; [key:string]: unknown }; pausa_criada: Record<string, unknown> | null }

describe.skipIf(!runtime || !existsSync(runtime))('Lote A delta/timer/pausa PG17.5 isolado; Auth/Matic/clock simulados', () => {
  let db: Banco
  let configInicial: unknown
  const rows = async <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows
  const owner = async (sql: string) => { await db.exec('reset role'); await db.exec(sql); await db.exec('set role authenticated') }
  const agora = (time: string) => owner(`select set_config('fixture.agora','${time}',true)`)
  const params = (cmd = ids.comando, ctx = ids.contexto, delta = 1, rec = ids.rec, item = ids.item) => [ctx, cmd, rec, item, 1, delta]
  const rpc = async (args = params(), getter = false) => (await rows<{ resultado: Envelope }>(`select public.${getter ? 'consultar_comando_delta_recebimento' : 'conferir_delta_recebimento_com_continuidade'}($1,$2,$3,$4,$5,$6) resultado`, args))[0].resultado
  async function erro(fn: () => Promise<unknown>, code: string) {
    await db.exec('savepoint esperado')
    try { await expect(fn()).rejects.toMatchObject({ code }) }
    finally { await db.exec('rollback to esperado;release esperado') }
  }
  async function estado() {
    await db.exec('reset role')
    const value = {
      parent: await rows('select * from public.recebimentos order by id'),
      pausas: await rows('select * from public.recebimento_pausas order by id'),
      volumes: await rows('select * from public.recebimento_item_volumes order by id'),
      itens: await rows('select * from public.recebimento_itens order by id'),
      operacoes: await rows('select * from recebimento_continuidade_privado.operacoes order by id'),
      comandos: await rows('select * from recebimento_continuidade_privado.comandos order by id'),
      auditoria: await rows('select * from recebimento_continuidade_privado.auditoria order by id'),
    }
    await db.exec('set role authenticated')
    return value
  }
  beforeAll(async () => {
    const { PGlite } = await import(/* @vite-ignore */ pathToFileURL(runtime!).href)
    db = new PGlite() as Banco
    expect((await rows("select current_setting('server_version_num') numero"))[0].numero).toBe('170005')
    // Reuso da fixture53 já versionada. Extensões abaixo modelam somente
    // metadata/DTO usados aqui; nenhum Auth/whitelist ou relógio reais.
    await db.exec(fixture)
    await db.exec(`
      create table public.app_modulos(id uuid primary key,chave text unique,ativo boolean,publico boolean,somente_superadmin boolean);
      create table public.app_permissoes_usuario(id uuid primary key default gen_random_uuid(),usuario_id uuid references public.usuarios_permitidos(id),modulo_id uuid references public.app_modulos(id),permitido boolean);
      create table public.app_permissoes_perfil(id uuid primary key default gen_random_uuid(),perfil_id uuid references public.app_perfis_acesso(id),modulo_id uuid references public.app_modulos(id),permitido boolean);
      create table public.app_permissoes(chave text primary key,ativo boolean);
      create table public.app_permissoes_funcionais_perfil(perfil_id uuid,permissao_chave text,permitido boolean);
      create table public.app_permissoes_funcionais_usuario(usuario_id uuid,permissao_chave text,permitido boolean);
      create table public.app_permissoes_versoes(perfil_id uuid,usuario_id uuid,versao bigint);
      create table public.app_permissoes_migracao(modulo_id uuid references public.app_modulos(id),modo text,versao bigint);
      create schema permissoes_privado;
      -- Só a origem do override é fixture: o corpo do snapshot consumido é real.
      create function permissoes_privado.modos_homologacao(uuid) returns table(modulo_id uuid,modo text) language sql stable as $$select id,current_setting('fixture.modo',true) from public.app_modulos where nullif(current_setting('fixture.modo',true),'') is not null$$;
      create table public.app_janelas_acesso_usuario(id uuid primary key,usuario_id uuid references public.usuarios_permitidos(id),dias_semana smallint[],hora_inicio time,hora_fim time,timezone text,ativo boolean,
        vigencia_inicio date,vigencia_fim date,autorizado_por uuid references public.usuarios_permitidos(id),autorizado_em timestamptz,revogado_em timestamptz);
      create table public.nfe(id uuid primary key,is_os boolean);
      create table public.nfe_itens(id uuid primary key,nfe_id uuid references public.nfe(id),codigo_produto text,descricao text);
      create table public.recebimento_nfes(recebimento_id uuid references public.recebimentos(id),nfe_id uuid references public.nfe(id));
      create table public.matic_sku(codigo_produto text primary key,ref_meia text,ref_inteira text);
      alter table public.recebimento_itens add column nfe_item_id uuid references public.nfe_itens(id);
      insert into auth.users values('${ids.auth}','ator@example.invalid');
      insert into auth.sessions values('${ids.sessao}','${ids.auth}',null);
      insert into public.usuarios_permitidos(id,email) values('${ids.ator}','ator@example.invalid');
      insert into public.app_perfis_acesso values('${ids.perfil}','perfil_fixture',true);
      insert into public.app_usuarios_perfis values('${ids.ator}','${ids.perfil}');
      insert into public.app_janelas_acesso_perfil values('${ids.janela}','${ids.perfil}','seg_sex',true,'08:00','18:00','America/Sao_Paulo');
      insert into public.app_modulos values('${ids.modulo}','recebimento',true,false,false);
      insert into public.app_permissoes_perfil(perfil_id,modulo_id,permitido) values('${ids.perfil}','${ids.modulo}',true);
      insert into public.recebimentos values('${ids.rec}','aberto');
      insert into public.nfe values('${ids.nfe}',false);
      insert into public.nfe_itens values('${ids.ni}','${ids.nfe}','00042','PRODUTO');
      insert into public.recebimento_nfes values('${ids.rec}','${ids.nfe}');
      insert into public.recebimento_itens values('${ids.item}','${ids.rec}',1,10,0,'${ids.ni}');
      insert into public.recebimento_item_volumes(recebimento_item_id,volume_numero,qtd_prevista,qtd_recebida) values('${ids.item}',1,10,0);
      create schema sgi_privado;create table sgi_privado.sentinela(filial text,numero text,primary key(filial,numero));insert into sgi_privado.sentinela values('a','1'),('b','1');`)
    await db.exec(snapshot)
    await db.exec(canonical)
    const canonAntes = await rows("select prosrc,proacl::text,proconfig,prosecdef from pg_proc where oid='public.conferir_recebimento_item(uuid,uuid,integer,integer)'::regprocedure")
    const authAntes = await rows("select has_table_privilege(r,t,'SELECT') sel,has_table_privilege(r,t,'UPDATE') upd from unnest(array['anon','authenticated','service_role']) r cross join unnest(array['auth.users','auth.sessions'])t")
    await db.exec(migration)
    expect(await rows("select prosrc,proacl::text,proconfig,prosecdef from pg_proc where oid='public.conferir_recebimento_item(uuid,uuid,integer,integer)'::regprocedure")).toEqual(canonAntes)
    expect(await rows("select has_table_privilege(r,t,'SELECT') sel,has_table_privilege(r,t,'UPDATE') upd from unnest(array['anon','authenticated','service_role']) r cross join unnest(array['auth.users','auth.sessions'])t")).toEqual(authAntes)
    const coreMetadata = "select p.oid,p.prosrc,p.proacl::text,p.proconfig,p.prosecdef,p.proowner from pg_proc p join pg_namespace n on n.oid=p.pronamespace where(n.nspname='recebimento_continuidade_privado' and p.proname<>'ler_retomada_recebimento') or(n.nspname='public' and p.proname in('conferir_recebimento_item','conferir_delta_recebimento_com_continuidade','consultar_comando_delta_recebimento')) order by p.oid"
    const coreAntes = await rows(coreMetadata)
    await db.exec(migrationRetomada)
    expect(await rows(coreMetadata)).toEqual(coreAntes)
    expect(await rows("select has_table_privilege(r,t,'SELECT') sel,has_table_privilege(r,t,'UPDATE') upd from unnest(array['anon','authenticated','service_role']) r cross join unnest(array['auth.users','auth.sessions'])t")).toEqual(authAntes)
    // Mesmos cenarios de autorizacao/recuperacao com os locks compartilhados.
    await db.exec(migrationLocks)
    expect(await rows("select has_table_privilege(r,t,'SELECT') sel,has_table_privilege(r,t,'UPDATE') upd from unnest(array['anon','authenticated','service_role']) r cross join unnest(array['auth.users','auth.sessions'])t")).toEqual(authAntes)
    await db.exec(`alter table public.recebimentos add column timer_segundos_totais integer default 0,add column timer_ultima_acao timestamptz,add column timer_rodando boolean default false,add column ultima_atividade_conferencia timestamptz;
      create table public.recebimento_pausas(id uuid primary key default gen_random_uuid(),recebimento_id uuid not null references public.recebimentos(id),ultima_atividade timestamptz not null,inicio_pausa timestamptz not null,fim_pausa timestamptz not null,duracao_pausa_segundos integer not null,status text not null default 'pendente',decisao text,periodo_trabalhado_inicio timestamptz,periodo_trabalhado_fim timestamptz,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
      constraint recebimento_pausas_gap_unico unique(recebimento_id,ultima_atividade),constraint recebimento_pausas_duracao_positiva check(duracao_pausa_segundos>0),constraint recebimento_pausas_janela_valida check(fim_pausa>inicio_pausa and inicio_pausa>=ultima_atividade),constraint recebimento_pausas_status_check check(status in('pendente','revisado')),constraint recebimento_pausas_decisao_check check(decisao is null or decisao in('trabalhando','pausado','editado')),constraint recebimento_pausas_status_decisao_coerente check((status='pendente' and decisao is null)or(status='revisado' and decisao is not null)),constraint recebimento_pausas_editado_periodo_check check(decisao is distinct from 'editado' or(periodo_trabalhado_inicio is not null and periodo_trabalhado_fim is not null and periodo_trabalhado_fim>periodo_trabalhado_inicio and periodo_trabalhado_inicio>=inicio_pausa and periodo_trabalhado_fim<=fim_pausa)));
      alter table public.recebimento_pausas enable row level security;grant select,insert,update,delete on public.recebimento_pausas to authenticated;
      create policy pausa_select on public.recebimento_pausas for select to public using(public.is_matic_user());create policy pausa_insert on public.recebimento_pausas for insert to public with check(public.is_matic_user());create policy pausa_update on public.recebimento_pausas for update to public using(public.is_matic_user()) with check(public.is_matic_user());`)
    const preservar="select oid,prosrc,proacl::text,proconfig,proowner,prosecdef from pg_proc where oid in('public.conferir_recebimento_item(uuid,uuid,integer,integer)'::regprocedure,'public.consultar_comando_delta_recebimento(uuid,uuid,uuid,uuid,integer,integer)'::regprocedure,'recebimento_continuidade_privado.agora()'::regprocedure) order by oid"
    const antes=await rows(preservar);await db.exec(novaMigration);expect(await rows(preservar)).toEqual(antes)
    expect(novaMigration.match(/pg_catalog\.clock_timestamp\(\)/g)).toHaveLength(1)
    // Somente a cópia deste banco descartável troca o relógio builtin por fixture.
    const body=(await rows<{prosrc:string}>("select prosrc from pg_proc where oid='public.conferir_delta_recebimento_com_continuidade(uuid,uuid,uuid,uuid,integer,integer)'::regprocedure"))[0].prosrc
    await db.exec("create or replace function public.conferir_delta_recebimento_com_continuidade(p_contexto uuid,p_comando uuid,p_recebimento uuid,p_item uuid,p_volume integer,p_delta integer) returns jsonb language plpgsql security invoker set search_path='' as $test$"+body.replace('pg_catalog.clock_timestamp()',"current_setting('fixture.agora')::timestamptz")+'$test$')
    configInicial = await rows('select * from recebimento_continuidade_privado.configuracao')
    // Relógio controlado APENAS no banco descartável; não existe GUC fixture
    // ou clock fornecido pelo cliente na migration publicável.
    await db.exec("create or replace function recebimento_continuidade_privado.agora() returns timestamptz language sql volatile set search_path='' as $$select current_setting('fixture.agora')::timestamptz$$")
  }, 30_000)
  afterAll(async () => { if (db) await db.close() })
  beforeEach(async () => {
    await db.exec(`begin;select set_config('fixture.agora','${antesCorte}',true);select set_config('laboratorio.matic','true',true);
      select set_config('request.jwt.claims','${claims()}',true);select set_config('request.jwt.claim','',true);select set_config('request.jwt.claim.sub','',true);
      update recebimento_continuidade_privado.configuracao set habilitado=true;set role authenticated;`)
  })
  afterEach(async () => { await db.exec('rollback;reset role') })


  const instante='2026-12-09T20:59:59.789Z'
  const back=(ms:number)=>new Date(Date.parse(instante)-ms).toISOString()
  type Timer={timer_rodando:boolean|null;timer_segundos_totais:number|null;timer_ultima_acao:string|null;ultima_atividade_conferencia:string|null}
  const timerAtual=async()=>{const r=(await rows<Timer>('select timer_rodando,timer_segundos_totais,timer_ultima_acao,ultima_atividade_conferencia from public.recebimentos where id=$1',[ids.rec]))[0];return {...r,timer_ultima_acao:r.timer_ultima_acao?new Date(r.timer_ultima_acao).toISOString():null,ultima_atividade_conferencia:r.ultima_atividade_conferencia?new Date(r.ultima_atividade_conferencia).toISOString():null}}
  const prepararTimer=async(e:Timer)=>{await db.exec('reset role');await rows('update public.recebimentos set timer_rodando=$1,timer_segundos_totais=$2,timer_ultima_acao=$3,ultima_atividade_conferencia=$4 where id=$5',[e.timer_rodando,e.timer_segundos_totais,e.timer_ultima_acao,e.ultima_atividade_conferencia,ids.rec]);await db.exec('set role authenticated')}
  const diferencial=[
    ...[0,299999,300000,300001,899999,900000,900001,3600000].map(gap=>({nome:`ativo gap${gap}`,timer_rodando:true,timer_segundos_totais:17,timer_ultima_acao:back(gap+13123),ultima_atividade_conferencia:back(gap)})),
    {nome:'pausado gap longo',timer_rodando:false,timer_segundos_totais:17,timer_ultima_acao:back(3600000),ultima_atividade_conferencia:back(3600000)},
    {nome:'sem marcas',timer_rodando:false,timer_segundos_totais:null,timer_ultima_acao:null,ultima_atividade_conferencia:null},
    {nome:'rodando sem início',timer_rodando:true,timer_segundos_totais:null,timer_ultima_acao:null,ultima_atividade_conferencia:back(3600000)},
    {nome:'atividade nula',timer_rodando:true,timer_segundos_totais:0,timer_ultima_acao:back(3600000),ultima_atividade_conferencia:null},
    {nome:'segmento posterior ao limite',timer_rodando:true,timer_segundos_totais:7,timer_ultima_acao:back(0),ultima_atividade_conferencia:back(3600000)},
    {nome:'marca futura',timer_rodando:true,timer_segundos_totais:7,timer_ultima_acao:back(-2000),ultima_atividade_conferencia:back(-1000)},
    {nome:'total nulo expira',timer_rodando:true,timer_segundos_totais:null,timer_ultima_acao:back(3600000),ultima_atividade_conferencia:back(3600000)},
    {nome:'boolean nulo',timer_rodando:null,timer_segundos_totais:null,timer_ultima_acao:back(3600000),ultima_atividade_conferencia:back(3600000)},
    ...['790999','789999','788999'].map(micro=>({nome:`micros5 ${micro}`,timer_rodando:true,timer_segundos_totais:9,timer_ultima_acao:`2026-12-09T20:54:59.${micro}Z`,ultima_atividade_conferencia:`2026-12-09T20:54:59.${micro}Z`})),
    ...['790999','789999','788999'].map(micro=>({nome:`micros15 ${micro}`,timer_rodando:true,timer_segundos_totais:9,timer_ultima_acao:`2026-12-09T20:44:59.${micro}Z`,ultima_atividade_conferencia:`2026-12-09T20:44:59.${micro}Z`})),
  ]
  it.each(diferencial)('diferencial contra fórmulas TS reais: $nome',async e=>{
    await agora(instante);await prepararTimer(e)
    const c=calcularEncerramentoPorInatividade({...e,timer_rodando:!!e.timer_rodando},new Date(instante)),rodando=c.expirou?false:!!e.timer_rodando
    const pausa=e.ultima_atividade_conferencia?avaliarPausaRevisavel(new Date(e.ultima_atividade_conferencia),new Date(instante),300000):null
    const r=await rpc();expect(Object.keys(r).sort()).toEqual(['pausa_criada','recibo']);expect(Object.keys(r.recibo)).toHaveLength(10);expect(Object.keys(r.recibo.resultado)).toHaveLength(4)
    expect(await timerAtual()).toEqual({timer_rodando:true,timer_segundos_totais:c.expirou?c.timer_segundos_totais:e.timer_segundos_totais,timer_ultima_acao:rodando?(e.timer_ultima_acao?new Date(e.timer_ultima_acao).toISOString():null):instante,ultima_atividade_conferencia:instante})
    if(pausa){expect(Object.keys(r.pausa_criada!)).toHaveLength(12);expect(r.pausa_criada).toMatchObject({recebimento_id:ids.rec,status:'pendente',duracao_pausa_segundos:pausa.duracaoPausaSegundos});for(const[k,v]of Object.entries({ultima_atividade:pausa.ultimaAtividade,inicio_pausa:pausa.inicioPausa,fim_pausa:pausa.fimPausa}))expect(new Date(r.pausa_criada![k] as string).toISOString()).toBe(v)}else expect(r.pausa_criada).toBeNull()
  })
  it('OFF/config/ACL e canônica/getter/agora preservados',async()=>{
    expect(configInicial).toEqual([{id:true,habilitado:false,epoch:1}]);expect((await rows("select prosecdef,proconfig,has_function_privilege('anon',oid,'EXECUTE') anon,has_function_privilege('service_role',oid,'EXECUTE') service,has_function_privilege('authenticated',oid,'EXECUTE') cliente from pg_proc where oid='public.conferir_delta_recebimento_com_continuidade(uuid,uuid,uuid,uuid,integer,integer)'::regprocedure"))[0]).toEqual({prosecdef:false,proconfig:['search_path=""'],anon:false,service:false,cliente:true})
  })
  it('replay/getter preservam recibo e estado, sem nova pausa/atividade',async()=>{
    await prepararTimer({timer_rodando:true,timer_segundos_totais:1,timer_ultima_acao:back(3600000),ultima_atividade_conferencia:back(3600000)});await agora(instante);const r=await rpc(),antes=await estado();await agora('2026-12-09T23:59:59Z');expect(await rpc()).toEqual({recibo:{...r.recibo,efeito_novo:false},pausa_criada:null});expect(await rpc(params(),true)).toEqual({...r.recibo,efeito_novo:false});expect(await estado()).toEqual(antes)
  })
  it('resposta perdida reconcilia só recibo, sem reaplicar atividade',async()=>{await rpc();const antes=await estado();await agora('2026-12-09T23:59:59Z');expect(await rpc(params(),true)).toMatchObject({status:'confirmado',efeito_novo:false});expect(await estado()).toEqual(antes)})
  it('getter ausente não inicia atividade/operação',async()=>{const antes=await estado();expect(await rpc(params(),true)).toEqual({status:'nao_confirmado'});expect(await estado()).toEqual(antes)})
  it('novo comando após corte mantém contexto e atividade atômica',async()=>{await rpc();await agora('2026-12-09T23:00:00Z');const r=await rpc(params(uuid(31)));expect(r.recibo.efeito_novo).toBe(true);expect(r.pausa_criada).not.toBeNull();expect((await timerAtual()).ultima_atividade_conferencia).toBe('2026-12-09T23:00:00.000Z')})
  it('gap existente revisado é relido sem reabrir decisão',async()=>{await agora(instante);await prepararTimer({timer_rodando:false,timer_segundos_totais:0,timer_ultima_acao:back(3600000),ultima_atividade_conferencia:back(3600000)});await owner(`insert into public.recebimento_pausas(recebimento_id,ultima_atividade,inicio_pausa,fim_pausa,duracao_pausa_segundos,status,decisao) values('${ids.rec}','${back(3600000)}','${back(3300000)}','${back(3000000)}',300,'revisado','trabalhando')`);expect((await rpc()).pausa_criada).toMatchObject({status:'revisado',decisao:'trabalhando',duracao_pausa_segundos:300});expect((await estado()).pausas).toHaveLength(1)})
  it.each(['pausa_raise','pausa_null','timer_raise','timer_null','timer_rls','pausa_rls'])('falha %s desfaz TODOS os efeitos',async falha=>{
    await agora(instante);await prepararTimer({timer_rodando:true,timer_segundos_totais:17,timer_ultima_acao:back(3600000),ultima_atividade_conferencia:back(3600000)})
    if(falha==='timer_rls')await owner(`create function public.permitir_timer() returns boolean language sql security definer set search_path='' as $$select not exists(select 1 from recebimento_continuidade_privado.comandos)$$;create policy negar_atividade on public.recebimentos as restrictive for update to authenticated using(public.permitir_timer())`)
    else if(falha==='pausa_rls')await owner('create policy negar_pausa on public.recebimento_pausas as restrictive for insert to authenticated with check(false)')
    else{const table=falha.startsWith('timer')?'recebimentos':'recebimento_pausas';await owner(`create function public.fault() returns trigger language plpgsql as $$begin ${falha.endsWith('null')?'return null;':"raise exception 'fault_sem_payload';"}end$$;create trigger fault before ${table==='recebimentos'?'update':'insert'} on public.${table} for each row execute function public.fault()`)}
    const antes=await estado();await erro(()=>rpc(),falha==='pausa_rls'?'42501':'P0001');expect(await estado()).toEqual(antes)
  })
  it.each(['anon','service_role'])('ACL %s nega sem efeito',async role=>{const antes=await estado();await db.exec(`reset role;set role ${role}`);await erro(()=>rpc(),'42501');await db.exec('reset role;set role authenticated');expect(await estado()).toEqual(antes)})
  it('DB OFF recusa sem atividade; legado4 permanece igual',async()=>{await owner('update recebimento_continuidade_privado.configuracao set habilitado=false');const antes=await estado();await erro(()=>rpc(),'PT503');expect(await estado()).toEqual(antes);await rows('select public.conferir_recebimento_item($1,$2,1,1)',[ids.rec,ids.item]);expect(await timerAtual()).toMatchObject({timer_rodando:false,ultima_atividade_conferencia:null})})
  it('delta negativo também confirma atividade na mesma TX',async()=>{await rpc();await agora('2026-12-09T23:00:00Z');const r=await rpc(params(uuid(41),ids.contexto,-1));expect(r.recibo.efeito_novo).toBe(true);expect(r.recibo.resultado.item_total_recebido).toBe(0);expect(r.pausa_criada).not.toBeNull();expect((await timerAtual()).ultima_atividade_conferencia).toBe('2026-12-09T23:00:00.000Z')})
  it('corpo de produção usa relógio real único para atividade/pausa, sem GUC cliente',async()=>{
    const fn=novaMigration.slice(novaMigration.indexOf('create or replace function'),novaMigration.indexOf('-- CREATE OR REPLACE conserva'))
    await owner(fn)
    await prepararTimer({timer_rodando:false,timer_segundos_totais:3,timer_ultima_acao:back(3600000),ultima_atividade_conferencia:back(3600000)})
    const inicio=Date.now(),r=await rpc(),fim=Date.now(),timer=await timerAtual()
    const marcado=Date.parse(timer.ultima_atividade_conferencia!)
    expect(marcado).toBeGreaterThanOrEqual(inicio);expect(marcado).toBeLessThanOrEqual(fim)
    expect(timer.timer_ultima_acao).toBe(timer.ultima_atividade_conferencia);expect(Date.parse(r.pausa_criada!.fim_pausa as string)).toBe(marcado)
    expect(timer.timer_segundos_totais).toBe(3)
  })
  it('fechado nega antes de atividade',async()=>{await owner("update public.recebimentos set status='fechado'");const antes=await estado();await erro(()=>rpc(),'PT409');expect(await estado()).toEqual(antes)})
})
