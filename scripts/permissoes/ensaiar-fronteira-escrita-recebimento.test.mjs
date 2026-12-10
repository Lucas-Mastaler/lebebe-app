// Banco descartavel, claims/whitelist/clock simulados; nao Auth Supabase.
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const read = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ids = { ator: id(1), auth: id(2), sessao: id(3), perfil: id(4), janela: id(5), rec: id(6), item: id(7), ctx: id(8), cmd: id(9), modulo: id(10), amp: id(11), nfe: id(12), ni: id(13), vol: id(14) };
const antes = '2026-12-09T20:59:59Z', corte = '2026-12-09T21:00:00Z';
const claims = (extra = {}) => JSON.stringify({ role: 'authenticated', sub: ids.auth, session_id: ids.sessao, email: 'ator@example.invalid', exp: 2208988800, ...extra });
const lab = read('scripts/permissoes/sql/continuidade-recebimento-dev/fronteira-escrita-lab.sql');

export function sqlFixture() {
  const base = read('scripts/permissoes/sql/continuidade-recebimento-dev/base-sintetica.sql');
  const identity = base.slice(0, base.indexOf('create table public.recebimentos'));
  const snapshotSource = read('supabase/migrations/20261209200320_homologacao_permissoes_lote_inicial.sql');
  const at = snapshotSource.indexOf('create or replace function public.consultar_contexto_permissoes');
  const snapshot = snapshotSource.slice(at, snapshotSource.indexOf('$funcao$;', at) + '$funcao$;'.length);
  // Todas as19/14/5colunas das3tabelas, validadas MCP DEV17.12; dados ficticios.
  const domain = `
  create table public.nfe(id uuid primary key,is_os boolean);
  create table public.nfe_itens(id uuid primary key,nfe_id uuid references public.nfe(id),codigo_produto text,descricao text);
  create table public.recebimentos(id uuid primary key default gen_random_uuid(),periodo_inicio date not null,periodo_fim date not null,data_inicio timestamptz not null default now(),data_fim timestamptz,motorista text,quantos_chapas integer,obs text,status text not null default 'aberto',criado_por uuid not null references auth.users(id),created_at timestamptz not null default now(),timer_segundos_totais integer default 0,timer_ultima_acao timestamptz,timer_rodando boolean default false,ultima_atividade_conferencia timestamptz,numero_recebimento bigint not null,tempo_correcao_manual boolean not null default false,tempo_manual_inicio timestamptz,tempo_manual_fim timestamptz,
   check(status in('aberto','fechado','cancelado')),check((not tempo_correcao_manual and tempo_manual_inicio is null and tempo_manual_fim is null)or(tempo_correcao_manual and tempo_manual_inicio is not null and tempo_manual_fim is not null and tempo_manual_fim>tempo_manual_inicio)));
  create table public.recebimento_itens(id uuid primary key default gen_random_uuid(),recebimento_id uuid not null references public.recebimentos(id) on delete cascade,nfe_item_id uuid not null references public.nfe_itens(id) on delete cascade,volumes_previstos_total integer not null default 0,volumes_recebidos_total integer not null default 0,corredor_final text,nivel_final text,divergencia_tipo text,divergencia_obs text,avaria_foto_url text,created_at timestamptz not null default now(),volumes_por_item integer not null default 1,prateleira_final text,refs_display text,
   check(divergencia_tipo is null or divergencia_tipo in('faltou','sobrou','avaria')));
  create table public.recebimento_item_volumes(id uuid primary key default gen_random_uuid(),recebimento_item_id uuid not null references public.recebimento_itens(id) on delete cascade,volume_numero integer not null,qtd_prevista integer not null default 0,qtd_recebida integer not null default 0,unique(recebimento_item_id,volume_numero));
  create table public.recebimento_nfes(recebimento_id uuid references public.recebimentos(id),nfe_id uuid references public.nfe(id));
  create table public.matic_sku(codigo_produto text primary key,ref_meia text,ref_inteira text);
  create function public.is_matic_user() returns boolean language sql stable security definer set search_path='' as $$select coalesce(current_setting('laboratorio.matic',true),'')='true'$$;
  create schema recebimento_autorizacao_privado;
  create function recebimento_autorizacao_privado.usuario_matic_nao_desativado() returns boolean language sql stable security definer set search_path='' as $$select not exists(select 1 from public.usuarios_permitidos where lower(email)=lower(auth.jwt()->>'email') and not ativo)$$;
  grant usage on schema public,recebimento_autorizacao_privado to authenticated;
  grant execute on function recebimento_autorizacao_privado.usuario_matic_nao_desativado() to authenticated;
  grant select,insert,update,delete on public.recebimentos,public.recebimento_itens,public.recebimento_item_volumes to authenticated;
  ${['recebimentos','recebimento_itens','recebimento_item_volumes'].map(t => `alter table public.${t} enable row level security;
   create policy ${t}_select on public.${t} for select using(public.is_matic_user());
   create policy ${t}_insert on public.${t} for insert with check(public.is_matic_user());
   create policy ${t}_update on public.${t} for update using(public.is_matic_user());
   create policy matic_usuario_nao_desativado on public.${t} as restrictive to authenticated using((select recebimento_autorizacao_privado.usuario_matic_nao_desativado())) with check((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()));`).join('\n')}
  create table public.app_modulos(id uuid primary key,chave text unique,ativo boolean,publico boolean,somente_superadmin boolean);
  create table public.app_permissoes_usuario(id uuid primary key default gen_random_uuid(),usuario_id uuid,modulo_id uuid,permitido boolean);
  create table public.app_permissoes_perfil(id uuid primary key default gen_random_uuid(),perfil_id uuid,modulo_id uuid,permitido boolean);
  create table public.app_permissoes(chave text primary key,ativo boolean);
  create table public.app_permissoes_funcionais_perfil(perfil_id uuid,permissao_chave text,permitido boolean);
  create table public.app_permissoes_funcionais_usuario(usuario_id uuid,permissao_chave text,permitido boolean);
  create table public.app_permissoes_versoes(perfil_id uuid,usuario_id uuid,versao bigint);
  create table public.app_permissoes_migracao(modulo_id uuid,modo text,versao bigint);
  create schema permissoes_privado;
  create function permissoes_privado.modos_homologacao(uuid) returns table(modulo_id uuid,modo text) language sql stable as $$select id,current_setting('fixture.modo',true) from public.app_modulos where nullif(current_setting('fixture.modo',true),'') is not null$$;
  create table public.app_janelas_acesso_usuario(id uuid primary key,usuario_id uuid,dias_semana smallint[],hora_inicio time,hora_fim time,timezone text,ativo boolean,vigencia_inicio date,vigencia_fim date,autorizado_por uuid,autorizado_em timestamptz,revogado_em timestamptz);
  insert into auth.users values('${ids.auth}','ator@example.invalid');
  insert into auth.users values('${id(90)}','criador@example.invalid');
  insert into auth.sessions values('${ids.sessao}','${ids.auth}',null);
  insert into public.usuarios_permitidos(id,email) values('${ids.ator}','ator@example.invalid');
  insert into public.app_perfis_acesso values('${ids.perfil}','perfil_fixture',true);
  insert into public.app_usuarios_perfis values('${ids.ator}','${ids.perfil}');
  insert into public.app_janelas_acesso_perfil values('${ids.janela}','${ids.perfil}','seg_sex',true,'08:00','18:00','America/Sao_Paulo');
  insert into public.app_modulos values('${ids.modulo}','recebimento',true,false,false);
  insert into public.app_permissoes_perfil(perfil_id,modulo_id,permitido) values('${ids.perfil}','${ids.modulo}',true);
  insert into public.nfe values('${ids.nfe}',false);
  insert into public.nfe_itens values('${ids.ni}','${ids.nfe}','00042','PRODUTO');
  insert into public.recebimentos(id,periodo_inicio,periodo_fim,criado_por,numero_recebimento) values('${ids.rec}','2026-12-09','2026-12-09','${id(90)}',1);
  insert into public.recebimento_nfes values('${ids.rec}','${ids.nfe}');
  insert into public.recebimento_itens(id,recebimento_id,nfe_item_id,volumes_por_item,volumes_previstos_total) values('${ids.item}','${ids.rec}','${ids.ni}',1,10);
  insert into public.recebimento_item_volumes values('${ids.vol}','${ids.item}',1,10,0);`;
  return identity + domain + snapshot + '\n'
    + read('supabase/migrations/20261103125021_recebimento_conferir_todos.sql') + '\n'
    + read('supabase/migrations/20261210132852_continuidade_delta_normal_recebimento.sql') + '\n'
    + read('supabase/migrations/20261210150938_leitura_factual_retomada_recebimento.sql') + '\n'
    + read('supabase/migrations/20261210170641_continuidade_locks_compartilhados_contexto.sql') + '\n'
    + "select set_config('lebebe.laboratorio_descartavel','fronteira-d028',false);\n" + lab + '\n'
    + "create or replace function recebimento_continuidade_privado.agora() returns timestamptz language sql volatile set search_path='' as $$select current_setting('fixture.agora')::timestamptz$$;\n";
}

if (process.argv.includes('--emit-fixture')) {
  process.stdout.write(sqlFixture());
} else describe('LAB fronteira de escrita, PG17.5/PGlite isolado, nao concorrencia nativa', { concurrency: false }, () => {
  let db, Factory;
  const rows = async (sql, args = []) => (await db.query(sql, args)).rows;
  const owner = async sql => { await db.exec('reset role'); await db.exec(sql); await db.exec('set role authenticated'); };
  const clock = async value => owner(`select set_config('fixture.agora','${value}',true)`);
  const rpc = async (cmd = ids.cmd, ctx = ids.ctx, delta = 1) => (await rows('select public.conferir_delta_recebimento_com_continuidade($1,$2,$3,$4,1,$5) r', [ctx, cmd, ids.rec, ids.item, delta]))[0].r;
  const ordinary = async () => (await rows('select public.consultar_janela_recebimento() r'))[0].r;
  const marker = async (cmd = ids.cmd, ctx = ids.ctx) => rows("select set_config('recebimento_continuidade.comando',$1,true),set_config('recebimento_continuidade.contexto',$2,true)", [cmd, ctx]);
  const prepare = async (cmd = ids.cmd, ctx = ids.ctx, delta = 1) => rows('select recebimento_fronteira_lab.preparar_delta($1,$2,$3,$4,1,$5)', [ctx, cmd, ids.rec, ids.item, delta]);
  const state = async () => {
    await db.exec('reset role');
    const result = {};
    for (const table of ['public.recebimentos','public.recebimento_itens','public.recebimento_item_volumes','recebimento_continuidade_privado.operacoes','recebimento_continuidade_privado.comandos','recebimento_continuidade_privado.auditoria','recebimento_fronteira_lab.intencoes']) result[table] = await rows(`select to_jsonb(x) r from ${table} x order by to_jsonb(x)::text`);
    await db.exec('set role authenticated'); return result;
  };
  const deny = async (operation, code = 'PT403') => {
    const before = await state(); await db.exec('savepoint esperado');
    try { await assert.rejects(operation, error => error.code === code, `Esperado ${code}`); }
    finally { await db.exec('rollback to esperado;release esperado'); }
    assert.deepEqual(await state(), before);
  };
  before(async () => {
    const runtime = process.env.PRANCHETA_PGLITE_RUNTIME;
    assert.ok(runtime && existsSync(runtime), 'Exige runtimePG17 isolado explicito');
    const { PGlite } = await import(pathToFileURL(runtime).href); Factory = PGlite; db = new Factory();
    assert.equal((await rows("select current_setting('server_version_num') v"))[0].v, '170005');
    await db.exec(sqlFixture());
  });
  after(async () => { if (db) await db.close(); });
  beforeEach(async () => { await db.exec(`begin;select set_config('fixture.agora','${antes}',true);select set_config('laboratorio.matic','true',true);select set_config('request.jwt.claims','${claims()}',true);select set_config('request.jwt.claim','',true);select set_config('request.jwt.claim.sub','',true);update recebimento_continuidade_privado.configuracao set habilitado=true;set role authenticated;`); });
  afterEach(async () => { await db.exec('rollback;reset role'); });

  it('canonica4args byteigual8f, RLSSELECT eAuthACL sem ampliacao', async () => {
    assert.equal((await rows("select md5(replace(prosrc,chr(13),'')) h from pg_proc where oid='public.conferir_recebimento_item(uuid,uuid,integer,integer)'::regprocedure"))[0].h, '8f1deb18dcc24b6876a6eee2f3a3df4b');
    await deny(() => rows('select * from recebimento_fronteira_lab.intencoes'), '42501');
    await deny(() => rows('select * from auth.sessions'), '42501');
    await clock(corte); assert.equal((await rows('select count(*)::integer n from public.recebimentos'))[0].n, 1);
  });
  it('wrapper6 divergente aborta LAB antes do DDL e rollback preserva catalogo/dados', async () => {
    const isolado = new Factory();
    const assinatura = 'public.conferir_delta_recebimento_com_continuidade(uuid,uuid,uuid,uuid,integer,integer)';
    const catalogo = `select jsonb_build_object(
      'funcoes',(select jsonb_agg(pg_get_functiondef(p.oid) order by p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in('public','recebimento_continuidade_privado','recebimento_fronteira_lab')),
      'relacoes',(select jsonb_agg(to_jsonb(c) order by c.oid) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in('public','recebimento_continuidade_privado','recebimento_fronteira_lab')),
      'triggers',(select jsonb_agg(to_jsonb(t) order by t.oid) from pg_trigger t where t.tgrelid in('public.recebimentos'::regclass,'public.recebimento_itens'::regclass,'public.recebimento_item_volumes'::regclass)),
      'volume',(select to_jsonb(v) from public.recebimento_item_volumes v),
      'comandos',(select count(*) from recebimento_continuidade_privado.comandos),
      'auditoria',(select count(*) from recebimento_continuidade_privado.auditoria)) estado`;
    try {
      const fixture = sqlFixture(), inicioLab = fixture.indexOf("select set_config('lebebe.laboratorio_descartavel','fronteira-d028',false);");
      assert.ok(inicioLab > 0);
      await isolado.exec(fixture.slice(0, inicioLab));
      assert.equal((await isolado.query('select md5(replace(prosrc,chr(13),\'\')) h from pg_proc where oid=$1::regprocedure', [assinatura])).rows[0].h, '7dd908dbc283279e22226fddc7430018');
      await isolado.exec(`create or replace function ${assinatura.replace('(uuid,uuid,uuid,uuid,integer,integer)', '(p_contexto uuid,p_comando uuid,p_recebimento uuid,p_item uuid,p_volume integer,p_delta integer)')}
        returns jsonb language plpgsql security invoker set search_path='' as $$begin return '{"status":"fixture_outra_versao"}'::jsonb;end$$;`);
      const antes = (await isolado.query(catalogo)).rows[0].estado;
      await isolado.exec("begin;select set_config('lebebe.laboratorio_descartavel','fronteira-d028',true)");
      try { await assert.rejects(() => isolado.exec(lab), error => error.code === 'P0001' && error.message === 'Wrapper6 de continuidade incompatível com esta LAB'); }
      finally { await isolado.exec('rollback'); }
      assert.deepEqual((await isolado.query(catalogo)).rows[0].estado, antes);
      assert.equal((await isolado.query("select to_regnamespace('recebimento_fronteira_lab') n")).rows[0].n, null);
    } finally { await isolado.close(); }
  });
  it('wrapper6 bodyso1PERFORMextra; reader/ator/fontes historicas preservados', async () => {
    const source = read('supabase/migrations/20261210132852_continuidade_delta_normal_recebimento.sql');
    const at = source.indexOf('function public.conferir_delta_recebimento_com_continuidade('), start = source.indexOf('as $$', at) + 5;
    const original = source.slice(start, source.indexOf('$$;', start));
    const body = (await rows("select prosrc from pg_proc where oid='public.conferir_delta_recebimento_com_continuidade(uuid,uuid,uuid,uuid,integer,integer)'::regprocedure"))[0].prosrc;
    assert.equal(body.replace(' perform recebimento_fronteira_lab.preparar_delta(p_contexto,p_comando,p_recebimento,p_item,p_volume,p_delta);\n', ''), original);
    assert.equal((await rows("select md5(replace(prosrc,chr(13),'')) h from pg_proc where oid='recebimento_continuidade_privado.ator_atual()'::regprocedure"))[0].h, '7ad9d06e7385955fad38bbd16da47977');
    assert.equal((await rows("select count(*)::integer n from pg_constraint where conrelid='recebimento_fronteira_lab.intencoes'::regclass and confrelid in('auth.users'::regclass,'auth.sessions'::regclass)"))[0].n, 0);
  });
  it('ordinaryDTOexato dentro/fora, sem contextos nem tickets', async () => {
    assert.deepEqual(await ordinary(), { permitido: true }); await clock(corte); assert.deepEqual(await ordinary(), { permitido: false });
    assert.equal((await state())['recebimento_fronteira_lab.intencoes'].length, 0);
  });
  it('OFF preserva4args foraCorte eRPCordinary503', async () => {
    await owner('update recebimento_continuidade_privado.configuracao set habilitado=false'); await clock(corte);
    await rows('select public.conferir_recebimento_item($1,$2,1,1)', [ids.rec, ids.item]);
    await deny(ordinary, 'PT503'); assert.equal((await state())['recebimento_continuidade_privado.comandos'].length, 0);
  });
  it('SA foraCorte semperfil preserva4args, nao fabrica origem', async () => {
    await owner(`update public.usuarios_permitidos set role='superadmin';delete from public.app_usuarios_perfis`); await clock(corte);
    assert.deepEqual(await ordinary(), { permitido: true }); await rows('select public.conferir_recebimento_item($1,$2,1,1)', [ids.rec, ids.item]);
    assert.equal((await state())['recebimento_continuidade_privado.operacoes'].length, 0);
  });
  it('ON4argsdentrojanela permitelegado semmint, foraCorte nega', async () => {
    await rows('select public.conferir_recebimento_item($1,$2,1,1)', [ids.rec, ids.item]);
    assert.equal((await state())['recebimento_continuidade_privado.comandos'].length, 0); await clock(corte);
    await deny(() => rows('select public.conferir_recebimento_item($1,$2,1,1)', [ids.rec, ids.item]));
  });
  it('6args cria/continua e cadeia2deltas mesmatransacao passaDEFERRED', async () => {
    assert.equal((await rpc()).efeito_novo, true); await clock(corte); assert.equal((await rpc(id(20))).efeito_novo, true);
    await db.exec('set constraints all immediate'); const s = await state(); assert.equal(s['recebimento_fronteira_lab.intencoes'].length, 0);
    assert.equal(s['recebimento_continuidade_privado.comandos'].length, 2);
  });
  it('timezoneclient nao muda snapshotJSON ou continuidade da mesmaTX', async () => {
    await rpc(); await owner("set local timezone='America/Sao_Paulo'"); await clock(corte); await rpc(id(21));
    await db.exec('set constraints all immediate');
  });
  it('getter/replay preservam fato semnovoTicket', async () => {
    await rpc(); await clock(corte); const before = await state(); assert.equal((await rpc()).efeito_novo, false);
    assert.deepEqual(await state(), before);
  });
  it('receiptdeTXanteriornaoautorizaDMLcacheouvolume e replaycontinuafactual', async () => {
    try {
      await rpc(); await db.exec('set constraints all immediate;commit;begin');
      await db.exec(`select set_config('fixture.agora','${corte}',true);select set_config('laboratorio.matic','true',true);select set_config('request.jwt.claims','${claims()}',true);set role authenticated`);
      await marker();
      await deny(() => rows('update public.recebimento_itens set volumes_recebidos_total=1 where id=$1', [ids.item]));
      await deny(() => rows('update public.recebimento_item_volumes set qtd_recebida=qtd_recebida+1 where id=$1', [ids.vol]));
      assert.equal((await rpc()).efeito_novo, false);
    } finally {
      await db.exec('rollback;reset role'); await db.close(); db = new Factory(); await db.exec(sqlFixture()); await db.exec('begin');
    }
  });
  it('savepointnaoforjaTXnova nemdeixaintentaposrollback', async () => {
    const before = await state(); await db.exec('savepoint sub'); await rpc(); await db.exec('set constraints all immediate;rollback to sub;release sub');
    assert.deepEqual(await state(), before);
  });
  it('marcadorGUCsemcap nao autoriza nemreal±1', async () => {
    await marker(); await deny(() => rows('update public.recebimento_item_volumes set qtd_recebida=qtd_recebida+1 where id=$1', [ids.vol]));
  });
  it('intentsemDML/receiptnao inicia, COMMITdeferred nega', async () => {
    await deny(async () => { await prepare(); await db.exec('set constraints all immediate'); }, 'PT409');
  });
  it('cap+realvolume semcache nega e reverte tudo', async () => {
    await deny(async () => { await prepare(); await marker(); await rows('update public.recebimento_item_volumes set qtd_recebida=qtd_recebida+1 where id=$1', [ids.vol]); await db.exec('set constraints all immediate'); }, 'PT409');
  });
  it('falhanaauditoriareverteintentvolumecommandcache', async () => {
    await owner("create function recebimento_fronteira_lab.fixture_falha() returns trigger language plpgsql as $$begin raise sqlstate 'PT409' using message='fixture_audit';end$$;create trigger fixture_falha before insert on recebimento_continuidade_privado.auditoria for each row execute function recebimento_fronteira_lab.fixture_falha()");
    await deny(rpc, 'PT409');
  });
  it('auditoria0rowsnãoconfirma cadeia, rollback completo', async () => {
    await owner("create function recebimento_fronteira_lab.fixture_suprimir() returns trigger language plpgsql as $$begin return null;end$$;create trigger fixture_suprimir before insert on recebimento_continuidade_privado.auditoria for each row execute function recebimento_fronteira_lab.fixture_suprimir()");
    await deny(async () => { await rpc(); await db.exec('set constraints all immediate'); }, 'PT409');
  });
  it('DTOagregadocorrompidonaoéaceito mesmochamadadiretacomcap', async () => {
    await owner(`create function recebimento_fronteira_lab.fixture_dto() returns trigger language plpgsql as $$begin new.resultado:=jsonb_set(new.resultado,'{item_status}','"concluido"'::jsonb);return new;end$$;create trigger fixture_dto before insert on recebimento_continuidade_privado.comandos for each row execute function recebimento_fronteira_lab.fixture_dto()`);
    await deny(async () => { await prepare(); await marker(); await rows('select public.conferir_recebimento_item($1,$2,1,1)', [ids.rec, ids.item]); }, 'PT409');
  });
  it('preparacaochamadadiretamentenaoprovaWrapper: efeito+cachevalidosaceitam', async () => {
    await prepare(); await marker(); await rows('select public.conferir_recebimento_item($1,$2,1,1)', [ids.rec, ids.item]);
    await db.exec('set constraints all immediate'); assert.equal((await state())['recebimento_continuidade_privado.comandos'].length, 1);
  });
  for (const column of ['qtd_prevista','volume_numero']) it(`OLD/NEWvolume protege${column}`, async () => {
    await prepare(); await marker(); await deny(() => rows(`update public.recebimento_item_volumes set qtd_recebida=qtd_recebida+1,${column}=${column}+1 where id=$1`, [ids.vol]), 'PT400');
  });
  for (const update of ["obs='novo'","timer_rodando=true","status='fechado'"]) it(`contextodeltanaoautorizaParent${update}`, async () => {
    await rpc(); await clock(corte); await marker(); await deny(() => rows(`update public.recebimentos set ${update} where id=$1`, [ids.rec]));
  });
  for (const column of ['corredor_final','refs_display','divergencia_obs']) it(`ctxnaoautorizaitem${column}`, async () => {
    await rpc(); await clock(corte); await marker(); await deny(() => rows(`update public.recebimento_itens set ${column}='novo' where id=$1`, [ids.item]));
  });
  it('unmarked diretonaoperaqty/cache/parent foraCorte', async () => {
    await clock(corte);
    await deny(() => rows('update public.recebimento_item_volumes set qtd_recebida=1 where id=$1', [ids.vol]));
    await deny(() => rows('update public.recebimento_itens set volumes_recebidos_total=1 where id=$1', [ids.item]));
    await deny(() => rows("update public.recebimentos set obs='x' where id=$1", [ids.rec]));
  });
  it('INSERTvolume foraCorte naoherdacontexto', async () => {
    await rpc(); await clock(corte); await marker(); await deny(() => rows('insert into public.recebimento_item_volumes(recebimento_item_id,volume_numero,qtd_prevista,qtd_recebida) values($1,2,1,0)', [ids.item]));
  });
  it('INSERTpai/item foraCorte naoherdacontexto', async () => {
    await rpc(); await clock(corte); await marker();
    await deny(() => rows('insert into public.recebimentos(id,periodo_inicio,periodo_fim,criado_por,numero_recebimento) values($1,\'2026-12-09\',\'2026-12-09\',$2,2)', [id(30), id(90)]));
    await deny(() => rows('insert into public.recebimento_itens(id,recebimento_id,nfe_item_id,volumes_previstos_total) values($1,$2,$3,10)', [id(31), ids.rec, ids.ni]));
  });
  it('ordinaryuniaoampliacaocompleta, revogar/NULLnaoconcedem', async () => {
    await clock(corte); assert.deepEqual(await ordinary(), { permitido: false });
    await owner(`insert into public.app_janelas_acesso_usuario values('${ids.amp}','${ids.ator}',array[3]::smallint[],'18:00','19:00','America/Sao_Paulo',true,'2026-12-09','2026-12-09','${ids.ator}','2026-12-08T12:00Z',null)`);
    assert.deepEqual(await ordinary(), { permitido: true });
    await owner('update public.app_janelas_acesso_usuario set ativo=false,revogado_em=now()'); assert.deepEqual(await ordinary(), { permitido: false });
    await owner('update public.app_janelas_acesso_usuario set ativo=true,revogado_em=null,vigencia_inicio=null,autorizado_por=null'); assert.deepEqual(await ordinary(), { permitido: false });
  });
  it('AuthdeletedcomclaimsretidasnaoautorizaescritaehistoriconãopossuiFKAuth', async () => {
    await rpc(); await owner(`delete from auth.users where id='${ids.auth}'`); await deny(ordinary);
    assert.equal((await state())['recebimento_continuidade_privado.comandos'].length, 1);
    await deny(() => rows("update public.recebimentos set obs='x' where id=$1", [ids.rec]));
  });
  it('roleforjadoemuser_metadata naoviraSA', async () => {
    await clock(corte); await owner(`select set_config('request.jwt.claims','${claims({ user_metadata: { role: 'superadmin' } })}',true)`);
    assert.deepEqual(await ordinary(), { permitido: false });
  });
  for (const field of ['is_os','volume_avulso']) it(`capnaoautoriza${field}`, async () => {
    if (field === 'is_os') await owner('update public.nfe set is_os=true');
    else await owner("update public.nfe_itens set descricao='VOLUME';insert into public.matic_sku values('sku','42',null)");
    await deny(rpc);
  });
  for (const sql of [`delete from auth.sessions where id='${ids.sessao}'`,`update auth.sessions set not_after='${antes}'`,`update public.usuarios_permitidos set ativo=false`,`update public.app_perfis_acesso set ativo=false`]) it(`ordinaryfailclosed${sql.split(' ').slice(0,3).join(' ')}`, async () => {
    await owner(sql); await deny(ordinary);
  });
  it('JWTexp vencido nao aproveitaclaimsassinadas', async () => {
    await owner(`select set_config('request.jwt.claims','${claims({ exp: 1 })}',true)`); await deny(ordinary);
  });
  it('modoaplicar503naoignoraresolvedor', async () => { await owner("select set_config('fixture.modo','aplicar',true)"); await deny(ordinary, 'PT503'); });
  it('novoctxforaCorte naominta nemcomcap', async () => { await clock(corte); await deny(rpc); });
});
