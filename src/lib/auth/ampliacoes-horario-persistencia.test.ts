import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

type Banco = { exec: (sql: string) => Promise<unknown>; query: <T = Record<string, unknown>>(sql: string, args?: unknown[]) => Promise<{ rows: T[] }>; close: () => Promise<void> }
type Snapshot = { usuario_id: string; usuario_ativo: boolean; perfil_ativo: boolean; referencia: string; revisao: string; janelas: Record<string, unknown>[] }
const runtime = process.env.PRANCHETA_PGLITE_RUNTIME
const migration = readFileSync('supabase/migrations/20261210033629_ampliacoes_individuais_horario_temporarias.sql', 'utf8')
const ator = '00000000-0000-4000-8000-000000000001', alvo = '00000000-0000-4000-8000-000000000002'
const outro = '00000000-0000-4000-8000-000000000003', sa2 = '00000000-0000-4000-8000-000000000004'
const perfil = '00000000-0000-4000-8000-000000000010', janela = '00000000-0000-4000-8000-000000000020'
const janela2 = '00000000-0000-4000-8000-000000000021', ausente = '00000000-0000-4000-8000-000000000099'
let db: Banco
let hoje: string
let legadoMigrado: Record<string, unknown>
const dados = (patch: Record<string, unknown> = {}) => ({ diasSemana: [0, 1, 2, 3, 4, 5, 6], horaInicio: '00:00:00', horaFim: '24:00:00', vigenciaInicio: hoje, vigenciaFim: hoje, ...patch })
const ler = async (executor: string | null = ator, usuario: string | null = alvo) =>
  (await db.query<{ resultado: Snapshot }>('select public.consultar_ampliacoes_horario_usuario($1,$2) resultado', [executor, usuario])).rows[0].resultado
const operar = async (operacao = 'criar', corpo: unknown = dados(), revisao?: string, executor: string | null = ator, usuario: string | null = alvo, id: string | null = janela) =>
  (await db.query<{ resultado: Snapshot }>('select public.operar_ampliacao_horario_usuario($1,$2,$3,$4,$5::jsonb,$6) resultado',
    [executor, usuario, operacao, id, corpo === null ? null : JSON.stringify(corpo), revisao ?? (await ler()).revisao])).rows[0].resultado
const estado = async () => ({ janelas: (await db.query('select * from public.app_janelas_acesso_usuario order by id')).rows,
  auditoria: (await db.query('select * from public.app_auditoria_permissoes order by created_at,id')).rows })
const legado = async () => db.query(`insert into public.app_janelas_acesso_usuario(id,usuario_id,dias_semana,hora_inicio,hora_fim)
  values($1,$2,'{0,1,2,3,4,5,6}','00:00','24:00')`, [janela, alvo])

describe.skipIf(!runtime || !existsSync(runtime))('D026: persistência proposta de ampliações, PostgreSQL local sem Auth/consumidores', () => {
  beforeAll(async () => {
    const { PGlite } = await import(/* @vite-ignore */ pathToFileURL(runtime!).href)
    db = new PGlite() as Banco
    // Metadados mínimos confirmados MCP DEV/PROD; só identidades sintéticas locais.
    // Não replica/altera trigger de superadmin, schema C nem auth.users.
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
      grant usage on schema public to anon,authenticated,service_role;
      create table public.usuarios_permitidos(id uuid primary key,email text not null,role text not null check(role in ('user','superadmin')),ativo boolean not null);
      create table public.app_perfis_acesso(id uuid primary key,chave text not null,nome text not null,ativo boolean not null);
      create table public.app_usuarios_perfis(id uuid primary key default gen_random_uuid(),usuario_id uuid not null unique references public.usuarios_permitidos(id) on delete cascade,perfil_id uuid not null references public.app_perfis_acesso(id) on delete restrict);
      create table public.app_janelas_acesso_usuario(id uuid primary key default gen_random_uuid(),usuario_id uuid not null references public.usuarios_permitidos(id) on delete cascade,
        dias_semana smallint[] not null,hora_inicio time not null,hora_fim time not null,timezone text not null default 'America/Sao_Paulo',ativo boolean not null default true,
        created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
        constraint chk_janela_dias_validos check(dias_semana <@ array[0,1,2,3,4,5,6]::smallint[] and array_length(dias_semana,1)>=1),
        constraint chk_janela_hora_fim_maior_inicio check(hora_fim>hora_inicio));
      create table public.app_auditoria_permissoes(id uuid primary key default gen_random_uuid(),ator_usuario_id uuid references public.usuarios_permitidos(id),alvo_usuario_id uuid references public.usuarios_permitidos(id),
        acao text not null,entidade text not null,entidade_id uuid,antes jsonb,depois jsonb,metadata jsonb,created_at timestamptz not null default now());
      alter table public.app_janelas_acesso_usuario enable row level security;
      alter table public.app_auditoria_permissoes enable row level security;
      grant select,insert,update,delete on all tables in schema public to service_role;
      create function public.update_updated_at_column() returns trigger language plpgsql as $$begin NEW.updated_at=now();return NEW;end$$;
      create trigger update_app_janelas_acesso_usuario_updated_at before update on public.app_janelas_acesso_usuario for each row execute function public.update_updated_at_column();
      create function public.falhar_auditoria_fixture() returns trigger language plpgsql as $$begin
        if current_setting('test.falha_auditoria',true)='sim' then raise exception using errcode='P0098',message='auditoria_fixture_indisponivel';end if;return NEW;end$$;
      create trigger falhar_auditoria_fixture before insert on public.app_auditoria_permissoes for each row execute function public.falhar_auditoria_fixture();
      create function public.falhar_janela_fixture() returns trigger language plpgsql as $$begin
        if current_setting('test.falha_janela',true)='sim' then raise exception using errcode='P0097',message='janela_fixture_indisponivel';end if;return NEW;end$$;
      create trigger falhar_janela_fixture before insert or update on public.app_janelas_acesso_usuario for each row execute function public.falhar_janela_fixture();
      insert into public.usuarios_permitidos values('${ator}','ator@example.invalid','superadmin',true),('${alvo}','alvo@example.invalid','user',true),
        ('${outro}','outro@example.invalid','user',true),('${sa2}','sa2@example.invalid','superadmin',true);
      insert into public.app_perfis_acesso values('${perfil}','fixture','Fixture',true);`)
    await legado()
    await db.exec(migration)
    legadoMigrado = (await db.query('select * from public.app_janelas_acesso_usuario')).rows[0]
    hoje = (await db.query<{ hoje: string }>("select ((clock_timestamp() at time zone 'America/Sao_Paulo')::date)::text hoje")).rows[0].hoje
  }, 30_000)
  beforeEach(async () => {
    await db.exec(`reset role;set timezone='UTC';set test.falha_auditoria='';set test.falha_janela='';
      truncate public.app_auditoria_permissoes,public.app_janelas_acesso_usuario,public.app_usuarios_perfis;
      update public.usuarios_permitidos set ativo=true,role=case when id in ('${ator}','${sa2}') then 'superadmin' else 'user' end;
      update public.app_perfis_acesso set ativo=true;
      insert into public.app_usuarios_perfis(usuario_id,perfil_id) values('${alvo}','${perfil}');`)
  })
  afterAll(async () => { if (db) await db.close() })

  it('instala sem população, sem schema Auth/C, sem escrever usuários/perfis e sem consumidor', async () => {
    expect(await estado()).toEqual({ janelas: [], auditoria: [] })
    expect((await db.query("select nspname from pg_namespace where nspname in ('auth','permissoes_privado')")).rows).toEqual([])
    const usuarios = (await db.query('select * from public.usuarios_permitidos order by id')).rows
    const vinculos = (await db.query('select * from public.app_usuarios_perfis order by id')).rows
    await operar()
    expect((await db.query('select * from public.usuarios_permitidos order by id')).rows).toEqual(usuarios)
    expect((await db.query('select * from public.app_usuarios_perfis order by id')).rows).toEqual(vinculos)
    expect(migration).not.toMatch(/create\s+(table|policy|trigger)|alter\s+table\s+public\.usuarios_permitidos|\bdo\s+\$/i)
  })
  it('RPCs INVOKER/caminho vazio, execução só serviço e ACL/RLS das tabelas preservadas', async () => {
    const funcoes = (await db.query(`select p.proname,p.prosecdef,p.proconfig,
      has_function_privilege('anon',p.oid,'execute') anon,has_function_privilege('authenticated',p.oid,'execute') authenticated,
      has_function_privilege('service_role',p.oid,'execute') service from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and p.proname in ('consultar_ampliacoes_horario_usuario','operar_ampliacao_horario_usuario') order by proname`)).rows
    expect(funcoes).toHaveLength(2)
    for (const f of funcoes) expect(f).toMatchObject({ prosecdef: false, proconfig: ['search_path=""', 'TimeZone=UTC'], anon: false, authenticated: false, service: true })
    const tabelas = (await db.query(`select relname,relrowsecurity,has_table_privilege('authenticated',oid,'select') auth_select,
      has_table_privilege('service_role',oid,'select,insert,update,delete') service from pg_class
      where relname in ('app_janelas_acesso_usuario','app_auditoria_permissoes') order by relname`)).rows
    for (const t of tabelas) expect(t).toMatchObject({ relrowsecurity: true, auth_select: false, service: true })
    await db.exec('set role authenticated')
    await expect(ler()).rejects.toMatchObject({ code: '42501' })
    await expect(db.query('select * from public.app_janelas_acesso_usuario')).rejects.toMatchObject({ code: '42501' })
    await db.exec('reset role;set role service_role')
    expect((await operar()).janelas).toHaveLength(1)
  })
  it.each(['sem_path', 'path_dev'])('trigger updated_at canônico funciona sob caminho vazio: %s', async caso => {
    await db.exec(caso === 'path_dev' ? "alter function public.update_updated_at_column() set search_path=public,extensions,pg_temp" : 'alter function public.update_updated_at_column() reset all')
    await db.exec('set role service_role')
    const criado = await operar()
    const editado = await operar('alterar', dados({ horaInicio: '00:00:01' }), criado.revisao)
    expect(editado.janelas[0]).toMatchObject({ id: janela, hora_inicio: '00:00:01' })
  })
  it('leitura própria/SA usa IDs públicos, sem confiar identidade/role de body ou Auth UUID ausente', async () => {
    expect((await ler(alvo)).usuario_id).toBe(alvo)
    await expect(ler(outro)).rejects.toMatchObject({ code: '42501' })
    await expect(ler(ausente)).rejects.toMatchObject({ code: '42501' })
    await expect(ler(ator, ausente)).rejects.toMatchObject({ code: 'P0002' })
    await db.exec(`update public.usuarios_permitidos set ativo=false where id='${alvo}'`)
    expect((await ler()).usuario_ativo).toBe(false)
    await expect(ler(alvo)).rejects.toMatchObject({ code: '42501' })
    await expect(operar('criar', dados(), undefined, ausente)).rejects.toMatchObject({ code: '42501' })
  })
  it.each(['ator_inativo', 'ator_comum', 'alvo_inativo', 'perfil_inativo', 'sem_perfil'])('criação recusa cadastro/revalidação atual: %s', async caso => {
    if (caso === 'ator_inativo') await db.exec(`update public.usuarios_permitidos set ativo=false where id='${ator}'`)
    if (caso === 'ator_comum') await db.exec(`update public.usuarios_permitidos set role='user' where id='${ator}'`)
    if (caso === 'alvo_inativo') await db.exec(`update public.usuarios_permitidos set ativo=false where id='${alvo}'`)
    if (caso === 'perfil_inativo') await db.exec('update public.app_perfis_acesso set ativo=false')
    if (caso === 'sem_perfil') await db.exec('delete from public.app_usuarios_perfis')
    const antes = await estado()
    await expect(operar('criar', dados(), '0'.repeat(64))).rejects.toMatchObject({ code: caso.startsWith('ator_') ? '42501' : 'P0001' })
    expect(await estado()).toEqual(antes)
  })
  it('legado incompleto segue NULL, sem vigência concedida; revogação não fabrica autorizador', async () => {
    expect(legadoMigrado).toMatchObject({ id: janela, ativo: true, vigencia_inicio: null, vigencia_fim: null, autorizado_por: null, autorizado_em: null, revogado_em: null })
    await legado()
    expect((await ler()).janelas[0]).toMatchObject({ ativo: true, vigencia_inicio: null, vigencia_fim: null, autorizado_por: null, autorizado_em: null, contrato_temporal_completo: false, vigente: false })
    const antes = await estado()
    await expect(operar('alterar')).rejects.toMatchObject({ code: '22023', message: 'ampliacao_legada_sem_contrato' })
    expect(await estado()).toEqual(antes)
    const revogado = await operar('revogar', null)
    expect(revogado.janelas[0]).toMatchObject({ ativo: false, autorizado_por: null, autorizado_em: null, vigente: false })
    expect(revogado.janelas[0].revogado_em).toBeTruthy()
  })
  it('cria contrato completo com relógio/autorizador do DB e auditoria atômica; revisão ignora relógio', async () => {
    const vazio = await ler()
    const criado = await operar('criar', dados({ diasSemana: [6, 0, 1, 1, 2, 3, 4] }), vazio.revisao)
    expect(criado.janelas[0]).toMatchObject({ id: janela, usuario_id: alvo, dias_semana: [0, 1, 2, 3, 4, 6], timezone: 'America/Sao_Paulo', autorizado_por: ator,
      vigencia_inicio: hoje, vigencia_fim: hoje, contrato_temporal_completo: true, revogado_em: null })
    expect(criado.janelas[0].autorizado_em).toBeTruthy()
    expect(criado.revisao).not.toBe(vazio.revisao)
    expect((await ler(alvo)).revisao).toBe(criado.revisao)
    expect((await ler()).revisao).toBe(criado.revisao)
    expect((await estado()).auditoria).toEqual([expect.objectContaining({ ator_usuario_id: ator, alvo_usuario_id: alvo, entidade_id: janela,
      entidade: 'app_janelas_acesso_usuario', acao: 'criar_ampliacao_horario', antes: null, metadata: { revisao_antes: vazio.revisao } })])
  })
  it('vigência usa dia/relógio BRT do servidor e expira na leitura, sem aceitar relógio do cliente', async () => {
    const criado = await operar()
    expect(criado.janelas[0].vigente).toBe(true)
    const periodo = (await db.query<{ amanha: string; ontem: string }>("select ((clock_timestamp() at time zone 'America/Sao_Paulo')::date+1)::text amanha,((clock_timestamp() at time zone 'America/Sao_Paulo')::date-1)::text ontem")).rows[0]
    const futuro = await operar('alterar', dados({ vigenciaInicio: periodo.amanha, vigenciaFim: periodo.amanha }))
    expect(futuro.janelas[0]).toMatchObject({ ativo: true, vigente: false })
    const vencido = await operar('alterar', dados({ vigenciaInicio: periodo.ontem, vigenciaFim: periodo.ontem }))
    expect(vencido.janelas[0]).toMatchObject({ ativo: true, vigente: false })
    const antes = await estado()
    await ler()
    expect(await estado()).toEqual(antes)
    await expect(operar('alterar', dados({ agora: '2099-01-01T00:00:00Z' }))).rejects.toMatchObject({ code: '22023' })
  })
  it.each(['alvo', 'perfil', 'timezone', 'autorizacao_futura'])('vigência calculada fecha dados/cadastro corrente inválido: %s', async caso => {
    await operar()
    if (caso === 'alvo') await db.exec(`update public.usuarios_permitidos set ativo=false where id='${alvo}'`)
    if (caso === 'perfil') await db.exec('update public.app_perfis_acesso set ativo=false')
    if (caso === 'timezone') await db.exec("update public.app_janelas_acesso_usuario set timezone='UTC'")
    if (caso === 'autorizacao_futura') await db.exec("update public.app_janelas_acesso_usuario set autorizado_em=clock_timestamp()+interval '1 day'")
    expect((await ler()).janelas[0].vigente).toBe(false)
  })
  it('edição preserva identidade e snapshot anterior auditado sem reescrever recibos futuros', async () => {
    const criado = await operar()
    const editado = await operar('alterar', dados({ horaInicio: '00:00:01' }), criado.revisao, sa2)
    expect(editado.janelas[0]).toMatchObject({ id: janela, usuario_id: alvo, autorizado_por: sa2, hora_inicio: '00:00:01' })
    expect(editado.revisao).not.toBe(criado.revisao)
    const audit = (await estado()).auditoria.find(x => x.acao === 'alterar_ampliacao_horario')!
    expect(audit.antes).toMatchObject({ id: janela, autorizado_por: ator, hora_inicio: '00:00:00' })
    expect(audit.depois).toMatchObject({ id: janela, autorizado_por: sa2, hora_inicio: '00:00:01' })
    expect(audit.metadata).toEqual({ revisao_antes: criado.revisao })
  })
  it('CAS detecta concorrente/resposta perdida sem duplicar eventos ou misturar alterações', async () => {
    const vazio = await ler()
    const criado = await operar('criar', dados(), vazio.revisao)
    const antes = await estado()
    await expect(operar('criar', dados(), vazio.revisao)).rejects.toMatchObject({ code: '40001' })
    await expect(operar('alterar', dados({ horaInicio: '01:00' }), vazio.revisao)).rejects.toMatchObject({ code: '40001' })
    expect(await estado()).toEqual(antes)
    const editado = await operar('alterar', dados({ horaInicio: '02:00' }), criado.revisao)
    await expect(operar('alterar', dados({ horaInicio: '03:00' }), criado.revisao)).rejects.toMatchObject({ code: '40001' })
    expect((await ler()).revisao).toBe(editado.revisao)
    expect((await estado()).auditoria).toHaveLength(2)
  })
  it('revisão e timestamps serializados independem do timezone da conexão', async () => {
    const criado = await operar()
    await db.exec("set timezone='Pacific/Auckland'")
    const leitura = await ler()
    expect(leitura.revisao).toBe(criado.revisao)
    expect(leitura.janelas).toEqual(criado.janelas)
    expect((await operar('alterar', dados({ horaInicio: '01:00' }), criado.revisao)).janelas[0]).toMatchObject({ hora_inicio: '01:00:00' })
  })
  it.each(['alvo_inativo', 'perfil_inativo', 'sem_perfil'])('revogar continua possível para retirar origem: %s', async caso => {
    await operar()
    if (caso === 'alvo_inativo') await db.exec(`update public.usuarios_permitidos set ativo=false where id='${alvo}'`)
    if (caso === 'perfil_inativo') await db.exec('update public.app_perfis_acesso set ativo=false')
    if (caso === 'sem_perfil') await db.exec('delete from public.app_usuarios_perfis')
    const revogado = await operar('revogar', null)
    expect(revogado.janelas[0]).toMatchObject({ ativo: false, vigente: false })
    const antes = await estado()
    expect((await operar('revogar', null, revogado.revisao)).revisao).toBe(revogado.revisao)
    expect(await estado()).toEqual(antes)
  })
  it('revogação é explícita, não reativada por edit e exige ID novo para outra autorização', async () => {
    await operar()
    const revogado = await operar('revogar', null)
    await expect(operar('alterar', dados(), revogado.revisao)).rejects.toMatchObject({ code: 'P0001', message: 'ampliacao_revogada' })
    await expect(operar('criar', dados(), revogado.revisao)).rejects.toMatchObject({ code: '23505' })
    const novo = await operar('criar', dados(), revogado.revisao, ator, alvo, janela2)
    expect(novo.janelas).toHaveLength(2)
    expect(novo.janelas.find(x => x.id === janela)).toMatchObject({ ativo: false, vigente: false })
    expect(novo.janelas.find(x => x.id === janela2)).toMatchObject({ ativo: true, vigente: true })
  })
  it.each(['criar', 'alterar', 'revogar'])('falha de auditoria reverte %s, timestamps e revisão integralmente', async operacao => {
    if (operacao !== 'criar') await operar()
    const antes = await estado(), revisao = (await ler()).revisao
    await db.exec("set test.falha_auditoria='sim'")
    await expect(operar(operacao, operacao === 'revogar' ? null : dados({ horaInicio: '01:00' }), revisao)).rejects.toMatchObject({ code: 'P0098' })
    expect(await estado()).toEqual(antes)
    expect((await ler()).revisao).toBe(revisao)
  })
  it.each(['criar', 'alterar', 'revogar'])('falha da escrita %s não deixa auditoria órfã', async operacao => {
    if (operacao !== 'criar') await operar()
    const antes = await estado()
    await db.exec("set test.falha_janela='sim'")
    await expect(operar(operacao, operacao === 'revogar' ? null : dados())).rejects.toMatchObject({ code: 'P0097' })
    expect(await estado()).toEqual(antes)
  })
  it.each([
    { diasSemana: [] }, { diasSemana: [7] }, { diasSemana: [-1] }, { diasSemana: [1.5] }, { diasSemana: ['1'] }, { diasSemana: [null] }, { diasSemana: null },
    { horaInicio: '19:00', horaFim: '09:00' }, { horaInicio: '24:00', horaFim: '24:00' }, { horaFim: '24:01' }, { horaFim: '09:00:00.5' },
    { horaInicio: null }, { horaFim: '9:00' }, { vigenciaInicio: '2026-02-30' }, { vigenciaFim: '2026-13-01' }, { vigenciaInicio: '0000-01-01' },
    { vigenciaInicio: '2026-12-10', vigenciaFim: '2026-12-09' }, { vigenciaInicio: null }, { autorizadoPor: outro }, { usuarioId: outro }, { ativo: true }, { timezone: 'UTC' },
  ])('entrada estrita rejeita %j sem efeito', async patch => {
    const antes = await estado()
    await expect(operar('criar', dados(patch))).rejects.toMatchObject({ code: '22023' })
    expect(await estado()).toEqual(antes)
  })
  it.each([null, [], 'objeto', 1])('body não objeto %j é rejeitado', async body => {
    await expect(operar('criar', body)).rejects.toMatchObject({ code: '22023' })
    expect(await estado()).toEqual({ janelas: [], auditoria: [] })
  })
  it('revisão/IDs/operação/ausência/escopo são obrigatórios e não adotam linha de outro usuário', async () => {
    const revisao = (await ler()).revisao
    await expect(operar('criar', dados(), revisao, ator, alvo, null)).rejects.toMatchObject({ code: '22023' })
    await expect(operar('criar', dados(), revisao, null)).rejects.toMatchObject({ code: '22023' })
    await expect(operar('excluir', dados(), revisao)).rejects.toMatchObject({ code: '22023' })
    await expect(operar('criar', dados(), 'revision')).rejects.toMatchObject({ code: '22023' })
    await expect(operar('alterar', dados(), revisao)).rejects.toMatchObject({ code: 'P0002' })
    await expect(operar('revogar', null, revisao)).rejects.toMatchObject({ code: 'P0002' })
    await db.query(`insert into public.app_janelas_acesso_usuario(id,usuario_id,dias_semana,hora_inicio,hora_fim) values($1,$2,'{1}','09:00','19:00')`, [janela, outro])
    const antes = await estado()
    await expect(operar('alterar', dados(), revisao)).rejects.toMatchObject({ code: 'P0002' })
    await expect(operar('criar', dados(), revisao)).rejects.toMatchObject({ code: '23505' })
    expect(await estado()).toEqual(antes)
  })
  it('constraints rejeitam autorização parcial/revogação ativa e preservam FK autorizador RESTRICT', async () => {
    await legado()
    await expect(db.exec("update public.app_janelas_acesso_usuario set vigencia_inicio=current_date")).rejects.toMatchObject({ code: '23514' })
    await expect(db.exec("update public.app_janelas_acesso_usuario set revogado_em=clock_timestamp()")).rejects.toMatchObject({ code: '23514' })
    await db.exec('truncate public.app_janelas_acesso_usuario')
    await operar()
    await expect(db.exec(`delete from public.usuarios_permitidos where id='${ator}'`)).rejects.toMatchObject({ code: '23503' })
    expect((await ler()).janelas).toHaveLength(1)
  })
  it('revisão null e parâmetros de leitura null falham sem efeito', async () => {
    await expect(ler(null)).rejects.toMatchObject({ code: '22023' })
    await expect(ler(ator, null)).rejects.toMatchObject({ code: '22023' })
    await expect(db.query('select public.operar_ampliacao_horario_usuario($1,$2,$3,$4,$5::jsonb,$6)', [ator, alvo, 'criar', janela, JSON.stringify(dados()), null])).rejects.toMatchObject({ code: '22023' })
    expect(await estado()).toEqual({ janelas: [], auditoria: [] })
  })
  it('dia excluído não concede e revogação recusa body que tentaria alterar o contrato', async () => {
    const dia = (await db.query<{ dia: number }>("select extract(dow from clock_timestamp() at time zone 'America/Sao_Paulo')::int dia")).rows[0].dia
    const criado = await operar('criar', dados({ diasSemana: [(dia + 1) % 7] }))
    expect(criado.janelas[0].vigente).toBe(false)
    const antes = await estado()
    await expect(operar('revogar', dados(), criado.revisao)).rejects.toMatchObject({ code: '22023' })
    expect(await estado()).toEqual(antes)
  })
  it('transação descartável cria/edita/revoga e rollback deixa zero linhas próprias/auditoria', async () => {
    await db.exec('begin')
    await operar()
    await operar('alterar', dados({ horaInicio: '00:00:01' }))
    await operar('revogar', null)
    expect((await estado()).auditoria).toHaveLength(3)
    await db.exec('rollback')
    expect(await estado()).toEqual({ janelas: [], auditoria: [] })
  })
})
