import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { isDescricaoVolumeAvulso } from './volume-avulso'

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
const depoisCorte = '2026-12-09T21:00:00Z'
const claims = (session = ids.sessao) => JSON.stringify({ role: 'authenticated', sub: ids.auth, session_id: session, email: 'ator@example.invalid', exp: 2208988800 })
type Envelope = { status: string; efeito_novo?: boolean; resultado?: { item_total_recebido: number }; [key: string]: unknown }

describe.skipIf(!runtime || !existsSync(runtime))('Piloto SQL consumível delta normal, OFF por padrão, PG17.5 isolado', () => {
  let db: Banco
  let configInicial: unknown
  const rows = async <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows
  const owner = async (sql: string) => { await db.exec('reset role'); await db.exec(sql); await db.exec('set role authenticated') }
  const agora = (time: string) => owner(`select set_config('fixture.agora','${time}',true)`)
  const params = (cmd = ids.comando, ctx = ids.contexto, delta = 1, rec = ids.rec, item = ids.item) => [ctx, cmd, rec, item, 1, delta]
  const rpc = async (args = params(), getter = false) => (await rows<{ resultado: Envelope }>(`select public.${getter ? 'consultar_comando_delta_recebimento' : 'conferir_delta_recebimento_com_continuidade'}($1,$2,$3,$4,$5,$6) resultado`, args))[0].resultado
  const retomada = async (recebimento = ids.rec) => (await rows<{ resultado: { recebimento_id: string; permitido: boolean } }>('select public.consultar_retomada_recebimento($1) resultado', [recebimento]))[0].resultado
  async function erro(fn: () => Promise<unknown>, code: string) {
    await db.exec('savepoint esperado')
    try { await expect(fn()).rejects.toMatchObject({ code }) }
    finally { await db.exec('rollback to esperado;release esperado') }
  }
  async function estado() {
    await db.exec('reset role')
    const value = {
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

  it('instala OFF, sem conceder Auth/table/serviço, e RPCs públicas INVOKER', async () => {
    expect(configInicial).toEqual([{ id: true, habilitado: false, epoch: 1 }])
    const fns = await rows("select proname,prosecdef,proconfig,has_function_privilege('anon',oid,'execute') anon,has_function_privilege('service_role',oid,'execute') service,has_function_privilege('authenticated',oid,'execute') cliente from pg_proc where proname in('conferir_delta_recebimento_com_continuidade','consultar_comando_delta_recebimento') order by proname")
    expect(fns).toHaveLength(2)
    for (const f of fns) expect(f).toMatchObject({ prosecdef: false, proconfig: ['search_path=""'], anon: false, service: false, cliente: true })
    await erro(() => rows('select * from recebimento_continuidade_privado.operacoes'), '42501')
    await erro(() => rows('select * from auth.sessions'), '42501')
  })
  it('OFF nega wrapper sem DML; canônica antiga fora da faixa não emite contexto', async () => {
    await owner('update recebimento_continuidade_privado.configuracao set habilitado=false')
    const antes = await estado()
    await erro(() => rpc(), 'PT503')
    expect(await estado()).toEqual(antes)
    await agora(depoisCorte)
    await rows('select public.conferir_recebimento_item($1,$2,1,1)', [ids.rec, ids.item])
    expect((await estado()).operacoes).toEqual([])
    expect((await estado()).volumes[0].qtd_recebida).toBe(1)
  })
  it('primeiro delta cria contexto+recibo+audit; novo comando após corte usa o MESMO contexto', async () => {
    expect(await rpc()).toMatchObject({ status: 'confirmado', efeito_novo: true, contexto_id: ids.contexto, comando_id: ids.comando, resultado: { item_total_recebido: 1 } })
    const inicio = (await estado()).operacoes[0]
    await agora(depoisCorte)
    expect(await rpc(params(uuid(20)))).toMatchObject({ status: 'confirmado', efeito_novo: true, resultado: { item_total_recebido: 2 } })
    const atual = await estado()
    expect(atual.operacoes).toEqual([inicio])
    expect(atual.comandos).toHaveLength(2)
    expect(atual.auditoria).toHaveLength(2)
    expect(atual.itens[0].volumes_recebidos_total).toBe(2)
    await db.exec('set constraints all immediate')
  })
  it('replay e getter reconciliam com efeito_novo=false sem renovar início/audit/volume', async () => {
    await rpc()
    const antes = await estado()
    await agora(depoisCorte)
    expect(await rpc()).toMatchObject({ efeito_novo: false, resultado: { item_total_recebido: 1 } })
    expect(await rpc(params(), true)).toMatchObject({ efeito_novo: false, resultado: { item_total_recebido: 1 } })
    expect(await estado()).toEqual(antes)
    expect(await rpc(params(uuid(40)), true)).toEqual({ status: 'nao_confirmado' })
  })
  it('getter antes de qualquer comando só devolve indeterminado, sem mint', async () => {
    const antes = await estado()
    expect(await rpc(params(), true)).toEqual({ status: 'nao_confirmado' })
    expect(await estado()).toEqual(antes)
  })
  it('marcador não prova aggregate nem wrapper: delta direto sem cache reverte no commit', async () => {
    const antes = await estado()
    await erro(async () => {
      await rows("select set_config('recebimento_continuidade.contexto',$1,true),set_config('recebimento_continuidade.comando',$2,true)", [ids.contexto, ids.comando])
      await rows('update public.recebimento_item_volumes set qtd_recebida=qtd_recebida+1 where recebimento_item_id=$1', [ids.item])
      await db.exec('set constraints all immediate')
    }, 'PT409')
    expect(await estado()).toEqual(antes)
  })
  it.each([
    `select set_config('request.jwt.claim','{"role":"authenticated"}',true)`,
    `select set_config('request.jwt.claim.sub','${uuid(40)}',true)`,
    `select set_config('request.jwt.claims','${JSON.stringify({ ...JSON.parse(claims()), exp: 1 })}',true)`,
    `select set_config('request.jwt.claims','${JSON.stringify({ ...JSON.parse(claims()), email: 'outra@example.invalid' })}',true)`,
    `select set_config('laboratorio.matic','false',true)`,
  ])('par/claims/whitelist não confirmados negam antes do efeito (%s)', async sql => {
    await owner(sql)
    const antes = await estado()
    await erro(() => rpc(), 'PT403')
    expect(await estado()).toEqual(antes)
  })
  it.each([depoisCorte, '2026-12-09T21:00:01Z'])('novo contexto em%s nega, sem backfill', async time => {
    await agora(time)
    const antes = await estado()
    await erro(() => rpc(), 'PT403')
    expect(await estado()).toEqual(antes)
  })
  it.each(['08:00:00', '17:59:59'])('início permite limite válido%s', async hora => {
    await agora(`2026-12-09T${hora === '08:00:00' ? '11:00:00' : '20:59:59'}Z`)
    expect((await rpc()).efeito_novo).toBe(true)
  })
  it('ampliação vigente permite início, expiração natural permite novos deltas no mesmo contexto', async () => {
    await owner(`update public.app_janelas_acesso_perfil set ativo=false;insert into public.app_janelas_acesso_usuario values('${ids.ampliacao}','${ids.ator}',array[3]::smallint[],'18:00','19:00','America/Sao_Paulo',true,'2026-12-09','2026-12-09','${ids.ator}','2026-12-09T15:00Z',null)`)
    await agora('2026-12-09T21:30:00Z')
    await rpc()
    expect((await estado()).operacoes[0]).toMatchObject({ origem_tipo: 'ampliacao', origem_id: ids.ampliacao })
    await agora('2026-12-10T03:01:00Z')
    expect((await rpc(params(uuid(20)))).efeito_novo).toBe(true)
    await owner(`update public.app_janelas_acesso_usuario set ativo=false,revogado_em='2026-12-10T03:02Z'`)
    await agora('2026-12-10T03:02:00Z')
    const antes = await estado()
    await erro(() => rpc(params(uuid(21))), 'PT410')
    expect(await estado()).toEqual(antes)
    expect((await rpc(params(), true)).efeito_novo).toBe(false)
  })
  it('NULL legado e ampliação futura não concedem início', async () => {
    await owner(`update public.app_janelas_acesso_perfil set ativo=false;insert into public.app_janelas_acesso_usuario(id,usuario_id,dias_semana,hora_inicio,hora_fim,timezone,ativo) values('${ids.ampliacao}','${ids.ator}',array[3]::smallint[],'08:00','20:00','America/Sao_Paulo',true)`)
    await erro(() => rpc(), 'PT403')
    await owner(`update public.app_janelas_acesso_usuario set vigencia_inicio='2026-12-10',vigencia_fim='2026-12-11',autorizado_por='${ids.ator}',autorizado_em='2026-12-09T15:00Z'`)
    await erro(() => rpc(), 'PT403')
    expect((await estado()).operacoes).toEqual([])
  })
  it('edição normal da faixa conserva snapshot; retirada da origem nega continuidade', async () => {
    await rpc()
    const origem = (await estado()).operacoes[0]
    await owner("update public.app_janelas_acesso_perfil set hora_inicio='10:00',hora_fim='11:00'")
    await agora(depoisCorte)
    await rpc(params(uuid(20)))
    expect((await estado()).operacoes[0]).toEqual(origem)
    await owner('update public.app_janelas_acesso_perfil set ativo=false')
    const antes = await estado()
    await erro(() => rpc(params(uuid(21))), 'PT410')
    expect(await estado()).toEqual(antes)
  })
  it.each(['fechado', 'cancelado'])('%s invalida permanentemente, mesmo que outro DML reabra; getter só fatos', async status => {
    await rpc()
    await db.exec(`update public.recebimentos set status='${status}'`)
    expect((await estado()).operacoes[0].encerrado_em).not.toBeNull()
    const fechado = await estado()
    // Canônica preservada pode negar409 antes do trigger de contexto.
    await erro(() => rpc(params(uuid(20))), 'PT409')
    expect(await estado()).toEqual(fechado)
    expect((await rpc()).efeito_novo).toBe(false)
    expect((await rpc(params(), true)).efeito_novo).toBe(false)
    await db.exec("update public.recebimentos set status='aberto'")
    await agora(depoisCorte)
    const antes = await estado()
    await erro(() => rpc(params(uuid(20))), 'PT410')
    expect(await estado()).toEqual(antes)
    expect((await rpc(params(), true)).efeito_novo).toBe(false)
    expect((await estado()).auditoria).toHaveLength(2)
  })
  it('OFF/ON incrementa epoch e não ressuscita contexto anterior', async () => {
    await rpc()
    await owner('update recebimento_continuidade_privado.configuracao set habilitado=false')
    expect((await rpc(params(), true)).efeito_novo).toBe(false)
    await owner('update recebimento_continuidade_privado.configuracao set habilitado=true')
    const antes = await estado()
    await erro(() => rpc(params(uuid(20))), 'PT410')
    expect(await estado()).toEqual(antes)
    expect((await estado()).comandos).toHaveLength(1)
  })
  it.each([antesCorte, depoisCorte])('após410 por epoch, novo contexto respeita a janela atual em%s', async instante => {
    await rpc()
    await owner('update recebimento_continuidade_privado.configuracao set habilitado=false;update recebimento_continuidade_privado.configuracao set habilitado=true')
    await agora(instante)
    const antes = await estado()
    await erro(() => rpc(params(uuid(20))), 'PT410')
    expect(await estado()).toEqual(antes)
    expect(await rpc(params(uuid(20)), true)).toEqual({ status: 'nao_confirmado' })
    if (instante === antesCorte) {
      expect(await rpc(params(uuid(21), uuid(30)))).toMatchObject({ contexto_id: uuid(30), efeito_novo: true, resultado: { item_total_recebido: 2 } })
    } else {
      await erro(() => rpc(params(uuid(21), uuid(30))), 'PT403')
      expect(await estado()).toEqual(antes)
    }
  })
  it('revogação do contexto próprio dá410 com rollback; getter e replay permanecem fatos', async () => {
    await rpc()
    await owner('update recebimento_continuidade_privado.operacoes set revogado_em=iniciado_em')
    const antes = await estado()
    await erro(() => rpc(params(uuid(20))), 'PT410')
    expect(await estado()).toEqual(antes)
    expect(await rpc(params(uuid(20)), true)).toEqual({ status: 'nao_confirmado' })
    expect((await rpc(params(), true)).efeito_novo).toBe(false)
    expect((await rpc()).efeito_novo).toBe(false)
    expect(await estado()).toEqual(antes)
  })
  it.each(['comparacao', 'aplicacao'])('modo%s retorna503 sem ignorar matriz', async modo => {
    await owner(`select set_config('fixture.modo','${modo}',true)`)
    await erro(() => rpc(), 'PT503')
    expect((await estado()).volumes[0].qtd_recebida).toBe(0)
  })
  it.each(['update public.usuarios_permitidos set ativo=false', 'update public.app_perfis_acesso set ativo=false', 'update public.app_modulos set ativo=false', 'update public.app_permissoes_perfil set permitido=false'])('gate atual nega após%s', async sql => {
    await owner(sql)
    await erro(() => rpc(), 'PT403')
    expect((await estado()).comandos).toEqual([])
  })
  it('troca de perfil não herda contexto, mesmo com módulo permitido no novo perfil', async () => {
    await rpc()
    await owner(`insert into public.app_perfis_acesso values('${uuid(30)}','novo',true);update public.app_usuarios_perfis set perfil_id='${uuid(30)}';insert into public.app_permissoes_perfil(perfil_id,modulo_id,permitido) values('${uuid(30)}','${ids.modulo}',true)`)
    await agora(depoisCorte)
    const antes = await estado()
    await erro(() => rpc(params(uuid(20))), 'PT410')
    expect(await estado()).toEqual(antes)
  })
  it.each(['delete from auth.sessions', `update auth.sessions set not_after='2026-12-09T19:00Z'`])('logout/limiteAuth impede novos deltas (%s)', async sql => {
    await rpc()
    await owner(sql)
    await erro(() => rpc(params(uuid(20))), 'PT403')
    await erro(() => rpc(params(), true), 'PT403')
    expect((await estado()).comandos).toHaveLength(1)
  })
  it.each(['exp', 'not_after'])('%s vencido durante classificação nega no instante de aceite', async limite => {
    await rpc() // contexto válido: o corte do horário não é a causa da negativa
    if (limite === 'exp') {
      const j = { ...JSON.parse(claims()), exp: Date.parse(depoisCorte) / 1000 }
      await owner(`select set_config('request.jwt.claims','${JSON.stringify(j)}',true)`)
    } else await owner(`update auth.sessions set not_after='${depoisCorte}'`)
    await owner(`create or replace function recebimento_continuidade_privado.item_normal(p_recebimento uuid,p_item uuid) returns boolean language plpgsql volatile security definer set search_path='' as $$begin perform set_config('fixture.agora','2026-12-09T21:00:01Z',true);return true;end$$`)
    const antes = await estado()
    await erro(() => rpc(params(uuid(20))), 'PT403')
    expect(await estado()).toEqual(antes)
  })
  it('outro par de sessão não pode usar contexto nem enxergar recibo', async () => {
    await rpc()
    // Mesmo um contexto de epoch antigo continua403 para sessão estrangeira:
    // ownership precisa ser resolvido antes do sinal terminal410 próprio.
    await owner(`update recebimento_continuidade_privado.configuracao set habilitado=false;update recebimento_continuidade_privado.configuracao set habilitado=true;insert into auth.sessions values('${uuid(30)}','${ids.auth}',null);select set_config('request.jwt.claims','${claims(uuid(30))}',true)`)
    const antes = await estado()
    expect(await rpc(params(), true)).toEqual({ status: 'nao_confirmado' })
    await erro(() => rpc(params(uuid(20))), 'PT403')
    expect(await estado()).toEqual(antes)
  })
  it('contexto de outro recebimento dá403 sem alterar o segundo domínio', async () => {
    await rpc()
    await owner(`insert into public.recebimentos values('${uuid(30)}','aberto');insert into public.recebimento_itens values('${uuid(31)}','${uuid(30)}',1,10,0,null);insert into public.recebimento_item_volumes(recebimento_item_id,volume_numero,qtd_prevista,qtd_recebida) values('${uuid(31)}',1,10,0)`)
    const antes = await estado()
    await erro(() => rpc(params(uuid(20), ids.contexto, 1, uuid(30), uuid(31))), 'PT403')
    expect(await estado()).toEqual(antes)
  })
  it.each([[0, 1], [1, 2]])('parâmetros inválidos volume%s/delta%s preservam400, sem410 ou efeito', async (volume, delta) => {
    const antes = await estado()
    const args = params()
    args[4] = volume; args[5] = delta
    await erro(() => rpc(args), 'PT400')
    await erro(() => rpc(args, true), 'PT400')
    expect(await estado()).toEqual(antes)
  })
  it('comando reutilizado com delta diferente conflita sem efeito nem auditoria extra', async () => {
    await rpc()
    const antes = await estado()
    await erro(() => rpc(params(ids.comando, ids.contexto, -1)), 'PT409')
    expect(await estado()).toEqual(antes)
  })
  it.each(['operacoes', 'comandos', 'auditoria'])('falha INSERT%s reverte delta/cache/contexto/recibo/audit', async tabela => {
    await owner(`create function public.falha_fixture() returns trigger language plpgsql as $$begin raise exception using errcode='P0099',message='fixture';end$$;create trigger falha before insert on recebimento_continuidade_privado.${tabela} for each row execute function public.falha_fixture()`)
    const antes = await estado()
    await erro(() => rpc(), 'P0099')
    expect(await estado()).toEqual(antes)
  })
  it('falha audit de encerramento DBON reverte status e contexto juntos', async () => {
    await rpc()
    await owner("create function public.falha_encerramento_fixture() returns trigger language plpgsql as $$begin if NEW.acao='contexto_encerrado' then raise exception using errcode='P0099',message='fixture';end if;return NEW;end$$;create trigger falha before insert on recebimento_continuidade_privado.auditoria for each row execute function public.falha_encerramento_fixture()")
    const antes = await estado()
    await erro(() => db.exec("update public.recebimentos set status='fechado'"), 'P0099')
    expect(await estado()).toEqual(antes)
    expect(await rows('select status from public.recebimentos')).toEqual([{ status: 'aberto' }])
  })
  it('old-app ON sem marcador não emite contexto; bulk segue canônica sem recibo', async () => {
    await agora(depoisCorte)
    await rows('select public.conferir_recebimento_item($1,$2,null,null)', [ids.rec, ids.item])
    expect((await estado()).operacoes).toEqual([])
    expect((await estado()).itens[0].volumes_recebidos_total).toBe(10)
  })
  it('história imutável, sem persistir GUCs ao final e sem alterar SGI', async () => {
    await rpc()
    await db.exec('reset role')
    await erro(() => db.exec('delete from recebimento_continuidade_privado.comandos'), 'PT403')
    expect(await rows("select current_setting('recebimento_continuidade.comando',true) cmd,current_setting('recebimento_continuidade.contexto',true) ctx")).toEqual([{ cmd: '', ctx: '' }])
    await db.exec('reset role')
    expect(await rows('select * from sgi_privado.sentinela order by filial')).toEqual([{ filial: 'a', numero: '1' }, { filial: 'b', numero: '1' }])
  })
  it('SA sem perfil conserva canônica legada; envelope novo503 não cria contexto', async () => {
    await owner("update public.usuarios_permitidos set role='superadmin';delete from public.app_usuarios_perfis")
    await agora(depoisCorte)
    await erro(() => rpc(), 'PT503')
    await rows('select public.conferir_recebimento_item($1,$2,1,1)', [ids.rec, ids.item])
    expect((await estado()).volumes[0].qtd_recebida).toBe(1)
    expect((await estado()).operacoes).toEqual([])
  })
  it('normalização SQL reproduz trimECMAScript/zeros/case sensível, sem normalizaçãoUnicode adicional', async () => {
    const trims = '\u0009\u000a\u000b\u000c\u000d\u0020\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff'
    await db.exec('reset role')
    for (const code of [null, '', '0', '0000', '00042', '00AbC', '00abc', trims + '00042' + trims, '\u200b00042\u200b', '00é', '００４２', '\u00850042\u0085']) {
      const expected = !code ? '0' : code.trim().replace(/^0+/, '') || '0'
      expect((await rows('select recebimento_continuidade_privado.normalizar_codigo($1) codigo', [code]))[0].codigo).toBe(expected)
    }
    expect(readFileSync('src/app/api/recebimento/[id]/route.ts', 'utf8')).toContain("return code.trim().replace(/^0+/, '') || '0'")
  })
  it.each(['VOLUME', 'VOLUME 01', 'éVOLUMEé', '_VOLUME_', '1VOLUME1', 'VOLUMES', 'volume-01', 'VOLUME\n01', 'VOLÜME', 'évolume_'])('paridade wordboundary JS real em%s', async descricao => {
    await db.exec('reset role')
    await db.query('update public.nfe_itens set descricao=$1', [descricao])
    await db.exec("insert into public.matic_sku values('sku','42',null)")
    expect((await rows('select recebimento_continuidade_privado.item_normal($1,$2) normal', [ids.rec, ids.item]))[0].normal).toBe(!isDescricaoVolumeAvulso(descricao))
  })
  it('VOLUME semSKU, refvazia, códigoNULL e NI ausente continuam normais; avulso real nega', async () => {
    await owner("update public.nfe_itens set descricao='VOLUME 01'")
    expect((await rpc()).efeito_novo).toBe(true)
    await owner("insert into public.matic_sku values('sku','',null)")
    expect((await rpc(params(uuid(20)))).efeito_novo).toBe(true)
    await owner("update public.matic_sku set ref_inteira='00042'")
    await erro(() => rpc(params(uuid(21))), 'PT403')
    await owner('update public.nfe_itens set codigo_produto=null')
    expect((await rpc(params(uuid(22)))).efeito_novo).toBe(true)
    await owner('update public.recebimento_itens set nfe_item_id=null')
    expect((await rpc(params(uuid(23)))).efeito_novo).toBe(true)
  })
  it('OS somente seNFe ligada ao recebimento, preservando a associação do detalhe', async () => {
    await owner('update public.nfe set is_os=true')
    await erro(() => rpc(), 'PT403')
    await owner('delete from public.recebimento_nfes')
    expect((await rpc()).efeito_novo).toBe(true)
  })

  describe('leitura factual de retomada: somente recebimento_id/permitido, sem mint', () => {
    it('sem contexto ou recebimento conhecido devolve falso uniforme, sem usar statusaberto como início', async () => {
      const antes = await estado()
      expect(await retomada()).toEqual({ recebimento_id: ids.rec, permitido: false })
      expect(await retomada(uuid(90))).toEqual({ recebimento_id: uuid(90), permitido: false })
      expect(await estado()).toEqual(antes)
    })
    it('contexto aceito permite depois do corte e repetição não muda domínio/história/config', async () => {
      await rpc()
      await agora(depoisCorte)
      const antes = await estado()
      await db.exec('reset role')
      const config = await rows('select * from recebimento_continuidade_privado.configuracao')
      await db.exec('set role authenticated')
      for (let i = 0; i < 3; i++) expect(await retomada()).toEqual({ recebimento_id: ids.rec, permitido: true })
      expect(await estado()).toEqual(antes)
      await db.exec('reset role')
      expect(await rows('select * from recebimento_continuidade_privado.configuracao')).toEqual(config)
    })
    it('configuração OFF retorna falso sem transformar falha de Auth em concessão', async () => {
      await rpc()
      await owner('update recebimento_continuidade_privado.configuracao set habilitado=false')
      const antes = await estado()
      expect(await retomada()).toEqual({ recebimento_id: ids.rec, permitido: false })
      expect(await estado()).toEqual(antes)
      await owner("select set_config('laboratorio.matic','false',true)")
      await erro(() => retomada(), 'PT403')
    })
    it('epoch novo não retoma contexto antigo; novo comando aceito cria evidência própria', async () => {
      await rpc()
      await owner('update recebimento_continuidade_privado.configuracao set habilitado=false;update recebimento_continuidade_privado.configuracao set habilitado=true')
      expect(await retomada()).toEqual({ recebimento_id: ids.rec, permitido: false })
      await rpc(params(uuid(20), uuid(30)))
      expect(await retomada()).toEqual({ recebimento_id: ids.rec, permitido: true })
    })
    it.each(['fechado', 'cancelado'])('pai%s e tombstone após reabrir retornam falso', async status => {
      await rpc()
      await db.exec(`update public.recebimentos set status='${status}'`)
      expect(await retomada()).toEqual({ recebimento_id: ids.rec, permitido: false })
      await db.exec("update public.recebimentos set status='aberto'")
      const antes = await estado()
      expect(await retomada()).toEqual({ recebimento_id: ids.rec, permitido: false })
      expect(await estado()).toEqual(antes)
    })
    it('revogação explícita do contexto retorna falso sem renovar ou transferir', async () => {
      await rpc()
      await owner('update recebimento_continuidade_privado.operacoes set revogado_em=iniciado_em')
      const antes = await estado()
      expect(await retomada()).toEqual({ recebimento_id: ids.rec, permitido: false })
      expect(await estado()).toEqual(antes)
    })
    it('início persistido no futuro não autoriza retomada', async () => {
      await rpc()
      await agora('2026-12-09T20:59:58Z')
      expect(await retomada()).toEqual({ recebimento_id: ids.rec, permitido: false })
    })
    it.each([['exp', true], ['not_after', true], ['exp', false], ['not_after', false]] as const)('%s vencido entre bridge e decisão de retomada preserva403 (ON=%s)', async (limite, ligado) => {
      await rpc()
      if (!ligado) await owner('update recebimento_continuidade_privado.configuracao set habilitado=false')
      if (limite === 'exp') {
        const j = { ...JSON.parse(claims()), exp: Date.parse(depoisCorte) / 1000 }
        await owner(`select set_config('request.jwt.claims','${JSON.stringify(j)}',true)`)
      } else await owner(`update auth.sessions set not_after='${depoisCorte}'`)
      // Clock apenas da fixture: todos os checks no ator_atual ainda são válidos;
      // o primeiro instante após sua saída já ultrapassou o limite Auth.
      await owner(`create or replace function recebimento_continuidade_privado.agora() returns timestamptz language plpgsql volatile set search_path='' as $$declare contexto text;begin get diagnostics contexto=PG_CONTEXT;if position('ator_atual' in contexto)>0 then return '${antesCorte}'::timestamptz;end if;return '2026-12-09T21:00:01Z'::timestamptz;end$$`)
      const antes = await estado()
      await erro(() => retomada(), 'PT403')
      expect(await estado()).toEqual(antes)
    })
    it('perfil de origem precisa continuar sendo o perfil atual, sem herança de contexto', async () => {
      await rpc()
      await owner(`insert into public.app_perfis_acesso values('${uuid(30)}','perfil_novo',true);update public.app_usuarios_perfis set perfil_id='${uuid(30)}';insert into public.app_permissoes_perfil(perfil_id,modulo_id,permitido) values('${uuid(30)}','${ids.modulo}',true)`)
      expect(await retomada()).toEqual({ recebimento_id: ids.rec, permitido: false })
    })
    it.each(['update public.app_janelas_acesso_perfil set ativo=false', 'delete from public.app_janelas_acesso_perfil'])('origem de perfil indisponível retorna falso (%s)', async sql => {
      await rpc()
      await owner(sql)
      expect(await retomada()).toEqual({ recebimento_id: ids.rec, permitido: false })
    })
    it('editar faixa atual não revoga o snapshot aceito', async () => {
      await rpc()
      await owner("update public.app_janelas_acesso_perfil set hora_inicio='10:00',hora_fim='11:00'")
      await agora(depoisCorte)
      expect(await retomada()).toEqual({ recebimento_id: ids.rec, permitido: true })
    })
    it('ampliação expirada naturalmente mantém retomada; revogação explícita nega', async () => {
      await owner(`update public.app_janelas_acesso_perfil set ativo=false;insert into public.app_janelas_acesso_usuario values('${ids.ampliacao}','${ids.ator}',array[3]::smallint[],'18:00','19:00','America/Sao_Paulo',true,'2026-12-09','2026-12-09','${ids.ator}','2026-12-09T15:00Z',null)`)
      await agora('2026-12-09T21:30:00Z')
      await rpc()
      await agora('2026-12-10T03:01:00Z')
      const antes = await estado()
      expect(await retomada()).toEqual({ recebimento_id: ids.rec, permitido: true })
      expect(await estado()).toEqual(antes)
      await owner("update public.app_janelas_acesso_usuario set ativo=false,revogado_em='2026-12-10T03:02Z'")
      expect(await retomada()).toEqual({ recebimento_id: ids.rec, permitido: false })
    })
    it('outra sessão tem falso uniforme, não recebe IDs de contexto/histórico', async () => {
      await rpc()
      await owner(`insert into auth.sessions values('${uuid(30)}','${ids.auth}',null);select set_config('request.jwt.claims','${claims(uuid(30))}',true)`)
      const antes = await estado()
      expect(await retomada()).toEqual({ recebimento_id: ids.rec, permitido: false })
      expect(await estado()).toEqual(antes)
    })
    it('outro ator/Auth não herda evidência de trabalho', async () => {
      await rpc()
      const j = { ...JSON.parse(claims(uuid(32))), sub: uuid(31), email: 'outro@example.invalid' }
      await owner(`insert into auth.users values('${uuid(31)}','outro@example.invalid');insert into auth.sessions values('${uuid(32)}','${uuid(31)}',null);insert into public.usuarios_permitidos(id,email) values('${uuid(33)}','outro@example.invalid');insert into public.app_usuarios_perfis values('${uuid(33)}','${ids.perfil}');select set_config('request.jwt.claims','${JSON.stringify(j)}',true)`)
      expect(await retomada()).toEqual({ recebimento_id: ids.rec, permitido: false })
    })
    it.each([
      `update recebimento_continuidade_privado.operacoes set inicio_comando_id='${uuid(90)}'`,
      `update recebimento_continuidade_privado.comandos set recebimento_id='${uuid(90)}'`,
      "update recebimento_continuidade_privado.comandos set aceito_em=aceito_em+interval '1second'",
      'delete from recebimento_continuidade_privado.auditoria',
      "update recebimento_continuidade_privado.auditoria set criado_em=criado_em+interval '1second'",
    ])('primeiro recibo/auditoria não correlacionados não constituem início (%s)', async sql => {
      await rpc()
      // Corrupção APENAS da fixture descartável, para provar failclosed da leitura.
      // Nenhum trigger/tabela do core real é alterado pela migration de leitura.
      await owner(`set constraints all immediate;alter table recebimento_continuidade_privado.operacoes disable trigger operacao_imutavel;alter table recebimento_continuidade_privado.comandos disable trigger comando_imutavel;alter table recebimento_continuidade_privado.auditoria disable trigger auditoria_imutavel;${sql}`)
      const antes = await estado()
      expect(await retomada()).toEqual({ recebimento_id: ids.rec, permitido: false })
      expect(await estado()).toEqual(antes)
    })
    it.each([
      ['delete from auth.sessions', 'PT403'],
      ['update public.usuarios_permitidos set ativo=false', 'PT403'],
      ['update public.app_perfis_acesso set ativo=false', 'PT403'],
      ['update public.app_modulos set ativo=false', 'PT403'],
      ['update public.app_permissoes_perfil set permitido=false', 'PT403'],
      ["select set_config('fixture.modo','aplicacao',true)", 'PT503'],
      ["select set_config('fixture.modo','comparacao',true)", 'PT503'],
    ])('negação/erro atual preserva%s/%s sem virar false silencioso', async (sql, code) => {
      await rpc()
      await owner(sql)
      const antes = await estado()
      await erro(() => retomada(), code)
      expect(await estado()).toEqual(antes)
    })
    it('RPC INVOKER/pathvazio e helperSECDEFown com EXEC sóauthenticated', async () => {
      const meta = await rows("select n.nspname schema,p.prosecdef,p.proconfig,has_function_privilege('anon',p.oid,'EXECUTE') anon,has_function_privilege('authenticated',p.oid,'EXECUTE') cliente,has_function_privilege('service_role',p.oid,'EXECUTE') service from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.proname in('consultar_retomada_recebimento','ler_retomada_recebimento') order by n.nspname")
      expect(meta).toEqual([
        { schema: 'public', prosecdef: false, proconfig: ['search_path=""'], anon: false, cliente: true, service: false },
        { schema: 'recebimento_continuidade_privado', prosecdef: true, proconfig: ['search_path=""', 'TimeZone=UTC'], anon: false, cliente: true, service: false },
      ])
      for (const role of ['anon', 'service_role']) {
        await db.exec(`reset role;set role ${role}`)
        await erro(() => retomada(), '42501')
      }
    })
    it('recebimento NULL é erro400, nunca um DTO com UUID nulo', async () => {
      await erro(() => rows('select public.consultar_retomada_recebimento(null)'), 'PT400')
    })
  })
})
