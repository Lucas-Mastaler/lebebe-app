import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

type Banco = { exec: (sql: string) => Promise<unknown>; query: <T = Record<string, unknown>>(sql: string, args?: unknown[]) => Promise<{ rows: T[] }>; close: () => Promise<void> }
const runtime = process.env.PRANCHETA_PGLITE_RUNTIME
const sessao = '00000000-0000-4000-8000-000000000001', ator = '00000000-0000-4000-8000-000000000002', operacao = '00000000-0000-4000-8000-000000000003'
let db: Banco
const executar = (acao = 'bloquear-24h', op = operacao, usuario = ator, alvo = sessao) => db.query<{ resultado: { ok: boolean; reutilizado: boolean } }>('select public.controlar_atendimento_automatico($1,$2,$3,$4) resultado', [alvo, usuario, acao, op])
const estado = async () => (await db.query(`select s.status,s.estado,s.pausa_ate,s.bloqueio_permanente,(select count(*)::int from public.atendimento_automatico_bloqueios) bloqueios,(select count(*)::int from public.atendimento_automatico_eventos) eventos,(select count(*)::int from public.atendimento_automatico_controle_operacoes) recibos from public.atendimento_automatico_sessoes s where s.id='${sessao}'`)).rows[0]

describe.skipIf(!runtime || !existsSync(runtime))('CON-011: controle administrativo transacional em PostgreSQL isolado', () => {
  beforeAll(async () => {
    const { PGlite } = await import(/* @vite-ignore */ pathToFileURL(runtime!).href)
    db = new PGlite() as Banco
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
      create table public.usuarios_permitidos(id uuid primary key,email text,ativo boolean);
      create table public.atendimento_automatico_sessoes(id uuid primary key,digisac_contact_id text,telefone text,status text not null,estado text not null,pausa_ate timestamptz,bloqueio_permanente boolean default false,updated_at timestamptz default now());
      create table public.atendimento_automatico_bloqueios(id uuid primary key default gen_random_uuid(),digisac_contact_id text,telefone text,tipo text not null,motivo text,bloqueado_por text,bloqueado_ate timestamptz,ativo boolean default true,updated_at timestamptz default now());
      create table public.atendimento_automatico_eventos(id uuid primary key default gen_random_uuid(),sessao_id uuid not null references public.atendimento_automatico_sessoes(id),tipo text not null,descricao text,metadata jsonb);
      grant usage on schema public to service_role;grant select on public.usuarios_permitidos to service_role;grant select,insert,update on public.atendimento_automatico_sessoes,public.atendimento_automatico_bloqueios,public.atendimento_automatico_eventos to service_role;
      insert into public.usuarios_permitidos values('${ator}','sintetico@example.invalid',true);
      insert into public.atendimento_automatico_sessoes(id,digisac_contact_id,telefone,status,estado) values('${sessao}','contato-sintetico','00000000000','ativa','inicio');
    `)
    await db.exec(readFileSync('supabase/migrations/20261209210506_atendimento_automatico_controle_transacional.sql', 'utf8'))
    await db.exec(`create function public.falhar_controle() returns trigger language plpgsql as $$begin if current_setting('test.falha',true)=TG_TABLE_NAME then raise exception using errcode='P0099',message='falha_injetada';end if;return NEW;end$$;`)
    for (const tabela of ['atendimento_automatico_bloqueios','atendimento_automatico_sessoes','atendimento_automatico_eventos','atendimento_automatico_controle_operacoes']) await db.exec(`create trigger falhar before insert or update on public.${tabela} for each row execute function public.falhar_controle()`)
  }, 30_000)
  afterAll(async () => { if (db) await db.close() })
  beforeEach(async () => { await db.exec("begin;set test.falha=''") })
  afterEach(async () => { await db.exec('rollback;reset role') })

  it('bloqueia por exatamente 24h, registra autoria/evento e repete sem duplicar ou renovar', async () => {
    expect((await executar()).rows[0].resultado).toMatchObject({ ok: true, reutilizado: false })
    const antes = await estado()
    expect(antes).toMatchObject({ status: 'bloqueado_24h', estado: 'bloqueado_24h', bloqueios: 1, eventos: 1, recibos: 1 })
    expect((await db.query('select extract(epoch from (bloqueado_ate-now()))::int segundos,bloqueado_por from public.atendimento_automatico_bloqueios')).rows[0]).toEqual({ segundos: 86400, bloqueado_por: 'sintetico@example.invalid' })
    expect((await executar()).rows[0].resultado.reutilizado).toBe(true)
    expect(await estado()).toEqual(antes)
  })
  it('mantém bloqueio permanente sem prazo e desbloqueia contato, sessão e histórico juntos', async () => {
    await executar('bloquear-cliente')
    expect(await estado()).toMatchObject({ status: 'bloqueado_permanente', estado: 'bloqueado_permanente', bloqueio_permanente: true })
    expect((await db.query('select bloqueado_ate from public.atendimento_automatico_bloqueios')).rows[0].bloqueado_ate).toBeNull()
    await executar('desbloquear-cliente','00000000-0000-4000-8000-000000000004')
    expect(await estado()).toMatchObject({ status: 'ativa', estado: 'inicio', pausa_ate: null, bloqueio_permanente: false, eventos: 2, recibos: 2 })
    expect((await db.query('select ativo from public.atendimento_automatico_bloqueios')).rows[0].ativo).toBe(false)
  })
  it('para sem duplicar histórico na repetição da mesma operação', async () => {
    await executar('parar');await executar('parar')
    expect(await estado()).toMatchObject({ status: 'finalizado', estado: 'finalizado', bloqueios: 0, eventos: 1, recibos: 1 })
    await expect(executar('parar','00000000-0000-4000-8000-000000000004')).rejects.toMatchObject({ code: '22023' })
  })
  it.each(['atendimento_automatico_bloqueios','atendimento_automatico_sessoes','atendimento_automatico_eventos','atendimento_automatico_controle_operacoes'])('falha em %s reverte todas as etapas e não deixa recibo de sucesso', async tabela => {
    await db.exec(`set test.falha='${tabela}';savepoint efeito`)
    await expect(executar()).rejects.toMatchObject({ code: 'P0099' })
    await db.exec('rollback to savepoint efeito')
    expect(await estado()).toMatchObject({ status: 'ativa', estado: 'inicio', bloqueios: 0, eventos: 0, recibos: 0 })
    await db.exec("set test.falha=''")
    await executar()
    expect(await estado()).toMatchObject({ bloqueios: 1, eventos: 1, recibos: 1 })
  })
  it('falha de evento ao desbloquear preserva bloqueio e estado anteriores', async () => {
    await executar('bloquear-cliente')
    await db.exec("set test.falha='atendimento_automatico_eventos';savepoint efeito")
    await expect(executar('desbloquear-cliente','00000000-0000-4000-8000-000000000004')).rejects.toMatchObject({ code: 'P0099' })
    await db.exec('rollback to savepoint efeito')
    expect(await estado()).toMatchObject({ status: 'bloqueado_permanente', bloqueio_permanente: true, eventos: 1, recibos: 1 })
    expect((await db.query('select ativo from public.atendimento_automatico_bloqueios')).rows[0].ativo).toBe(true)
  })
  it('não retorna recibo de outra ação, alvo ou executor', async () => {
    await executar()
    for (const [acao,usuario,alvo] of [['parar',ator,sessao],['bloquear-24h',ator,'00000000-0000-4000-8000-000000000005']]) {
      await db.exec('savepoint identidade')
      await expect(executar(acao,operacao,usuario,alvo)).rejects.toMatchObject({ code: '22023' })
      await db.exec('rollback to savepoint identidade')
    }
    await db.exec(`update public.usuarios_permitidos set ativo=false where id='${ator}'`)
    await expect(executar()).rejects.toMatchObject({ code: '42501' })
  })
  it('nega execução e recibos diretos para anon/authenticated; serviço executa por RPC', async () => {
    expect((await db.query("select has_function_privilege('anon','public.controlar_atendimento_automatico(uuid,uuid,text,uuid)','EXECUTE') anon,has_function_privilege('authenticated','public.controlar_atendimento_automatico(uuid,uuid,text,uuid)','EXECUTE') autenticado,has_table_privilege('authenticated','public.atendimento_automatico_controle_operacoes','SELECT') recibo")).rows[0]).toEqual({ anon: false, autenticado: false, recibo: false })
    await db.exec('set role service_role')
    expect((await executar()).rows[0].resultado.ok).toBe(true)
  })
})
