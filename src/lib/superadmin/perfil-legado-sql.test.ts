import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

type Banco = { exec: (sql: string) => Promise<unknown>; query: <T = Record<string, unknown>>(sql: string, args?: unknown[]) => Promise<{ rows: T[] }>; close: () => Promise<void> }
const runtime = process.env.PRANCHETA_PGLITE_RUNTIME
const ator = '00000000-0000-4000-8000-000000000001', perfil = '00000000-0000-4000-8000-000000000002'
const modulo = '00000000-0000-4000-8000-000000000003', outro = '00000000-0000-4000-8000-000000000004'
let db: Banco
type Estado = { revisao: string; permissoes: { modulo_id: string; permitido: boolean }[]; janelas: { tipo: string; ativo: boolean; hora_inicio: string | null; hora_fim: string | null; timezone: string }[] }
const executar = async (recurso = 'permissoes', itens: unknown[] | null = null, revisao: string | null = null, executor = ator) =>
  (await db.query<{ resultado: Estado }>('select public.operar_perfil_legado($1,$2,$3,$4::jsonb,$5) resultado', [executor, perfil, recurso, itens === null ? null : JSON.stringify(itens), revisao])).rows[0].resultado
const permissao = (permitido: boolean) => [{ moduloId: modulo, permitido }]
const janela = (ativo = true) => [{ tipo: 'seg_sex', ativo, horaInicio: '07:00', horaFim: '20:00' }]

describe.skipIf(!runtime || !existsSync(runtime))('CON-001 parcial: PostgreSQL isolado, perfis legados transacionais', () => {
  beforeAll(async () => {
    const { PGlite } = await import(/* @vite-ignore */ pathToFileURL(runtime!).href)
    db = new PGlite() as Banco
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
      create schema permissoes_privado;grant usage on schema public,permissoes_privado to service_role;grant usage on schema permissoes_privado to authenticated;
      create table public.usuarios_permitidos(id uuid primary key,email text not null,ativo boolean not null,role text not null);
      create table public.app_perfis_acesso(id uuid primary key,chave text not null,nome text not null,ativo boolean not null);
      create table public.app_modulos(id uuid primary key,chave text not null,nome text not null,rota_base text,categoria text,ordem integer,ativo boolean not null,publico boolean not null,somente_superadmin boolean not null);
      create table public.app_permissoes_perfil(id uuid primary key default gen_random_uuid(),perfil_id uuid not null references public.app_perfis_acesso(id) on delete cascade,modulo_id uuid not null references public.app_modulos(id) on delete cascade,permitido boolean not null default true,unique(perfil_id,modulo_id));
      create table public.app_janelas_acesso_perfil(id uuid primary key default gen_random_uuid(),perfil_id uuid not null references public.app_perfis_acesso(id) on delete cascade,tipo text not null check(tipo in ('seg_sex','sabado','domingo')),ativo boolean not null default true,hora_inicio time,hora_fim time,timezone text not null default 'America/Sao_Paulo',unique(perfil_id,tipo),check(not ativo or (hora_inicio is not null and hora_fim is not null and hora_fim>hora_inicio)));
      create table public.app_auditoria_permissoes(id uuid primary key default gen_random_uuid(),ator_usuario_id uuid references public.usuarios_permitidos(id),alvo_usuario_id uuid references public.usuarios_permitidos(id),acao text not null,entidade text not null,entidade_id uuid,antes jsonb,depois jsonb,metadata jsonb,created_at timestamptz not null default now());
      grant select,insert,update on public.usuarios_permitidos,public.app_perfis_acesso to service_role;grant select,update on public.app_modulos to service_role;
      grant select,insert,update on public.app_permissoes_perfil,public.app_janelas_acesso_perfil to service_role;grant select,insert on public.app_auditoria_permissoes to service_role;
      alter table public.app_permissoes_perfil enable row level security;alter table public.app_janelas_acesso_perfil enable row level security;alter table public.app_auditoria_permissoes enable row level security;
      insert into public.usuarios_permitidos values('${ator}','fixture@example.invalid',true,'superadmin');
      insert into public.app_perfis_acesso values('${perfil}','teste','Perfil sintético',true);
      insert into public.app_modulos values('${modulo}','dashboard','Dashboard','/',null,1,true,false,false),('${outro}','outro','Outro','/outro',null,2,true,false,false);
      create function public.falhar_audit_perfil() returns trigger language plpgsql as $$begin if current_setting('test.falha_audit',true)='sim' then raise exception using errcode='P0099',message='audit_indisponivel';end if;return NEW;end$$;
      create trigger falhar_audit before insert on public.app_auditoria_permissoes for each row execute function public.falhar_audit_perfil();`)
    await db.exec(readFileSync('supabase/migrations/20261209215513_perfis_legados_transacionais.sql', 'utf8'))
  }, 30_000)
  beforeEach(async () => { await db.exec(`reset role;set test.falha_audit='';truncate public.app_auditoria_permissoes,public.app_permissoes_perfil,public.app_janelas_acesso_perfil;update public.usuarios_permitidos set ativo=true,role='superadmin';update public.app_perfis_acesso set ativo=true;update public.app_modulos set ativo=true,publico=false,somente_superadmin=false;`) })
  afterAll(async () => { if (db) await db.close() })

  it('GET/NOOP não escreve; revisões determinísticas são distintas entre recursos', async () => {
    const antes = await executar(), repetido = await executar(), horarios = await executar('janelas')
    expect(antes.revisao).toMatch(/^[a-f0-9]{64}$/)
    expect(repetido).toEqual(antes)
    expect(horarios.revisao).not.toBe(antes.revisao)
    expect((await db.query('select count(*)::int total from public.app_auditoria_permissoes')).rows[0].total).toBe(0)
  })
  it('salva concessão+auditoria e mantém o upsert parcial', async () => {
    await executar('permissoes', [{ moduloId: outro, permitido: true }])
    const antes = await executar(), depois = await executar('permissoes', permissao(false), antes.revisao)
    expect(depois.revisao).not.toBe(antes.revisao)
    expect(depois.permissoes).toEqual([{ modulo_id: modulo, permitido: false }, { modulo_id: outro, permitido: true }])
    const audit = (await db.query('select ator_usuario_id,antes,depois,metadata from public.app_auditoria_permissoes order by created_at desc limit 1')).rows[0]
    expect(audit).toMatchObject({ ator_usuario_id: ator, antes: { permissoes: [{ modulo_id: outro, permitido: true }] }, depois: { permissoes: [{ modulo_id: modulo, permitido: false }] }, metadata: { revisao_antes: antes.revisao, revisao_depois: depois.revisao, controle_concorrencia: 'revisao_esperada' } })
  })
  it.each(['permissoes', 'janelas'])('falha real no insert de auditoria reverte %s e revisão', async recurso => {
    const antes = await executar(recurso)
    await db.exec("set test.falha_audit='sim'")
    await expect(executar(recurso, recurso === 'permissoes' ? permissao(true) : janela(), antes.revisao)).rejects.toMatchObject({ code: 'P0099' })
    expect(await executar(recurso)).toEqual(antes)
    expect((await db.query('select count(*)::int total from public.app_auditoria_permissoes')).rows[0].total).toBe(0)
  })
  it.each(['permissoes', 'janelas'])('duas gravações concorrentes com mesma revisão: só uma vence em %s', async recurso => {
    const antes = await executar(recurso)
    // PGlite serializa suas conexões; duas chamadas em voo exercitam o mesmo CAS SQL.
    const resultados = await Promise.allSettled([
      executar(recurso, recurso === 'permissoes' ? permissao(true) : janela(), antes.revisao),
      executar(recurso, recurso === 'permissoes' ? permissao(false) : janela(false), antes.revisao),
    ])
    expect(resultados.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    expect(resultados.find(r => r.status === 'rejected')).toMatchObject({ reason: { code: '40001' } })
    expect((await db.query('select count(*)::int total from public.app_auditoria_permissoes')).rows[0].total).toBe(1)
  })
  it('cliente sem revisão permanece compatível e deixa limite explícito na auditoria', async () => {
    await executar('permissoes', permissao(true))
    await executar('permissoes', permissao(false))
    expect((await executar()).permissoes).toEqual([{ modulo_id: modulo, permitido: false }])
    expect((await db.query("select count(*)::int total from public.app_auditoria_permissoes where metadata->>'controle_concorrencia'='legado_sem_revisao'")).rows[0].total).toBe(2)
  })
  it('preserva D-004: dias não enviados, timezone padrão, horas inativas nulas e regra fim>início', async () => {
    await executar('janelas', [{ tipo: 'domingo', ativo: false, horaInicio: '09:00', horaFim: '19:00', timezone: 'UTC' }])
    const depois = await executar('janelas', janela())
    expect(depois.janelas).toEqual(expect.arrayContaining([
      expect.objectContaining({ tipo: 'domingo', ativo: false, hora_inicio: null, hora_fim: null, timezone: 'UTC' }),
      expect.objectContaining({ tipo: 'seg_sex', ativo: true, hora_inicio: '07:00:00', hora_fim: '20:00:00', timezone: 'America/Sao_Paulo' }),
    ]))
    for (const itens of [[{ tipo: 'sabado', ativo: true, horaInicio: '20:00', horaFim: '07:00' }], [{ tipo: 'sabado', ativo: false }, { tipo: 'sabado', ativo: false }]]) {
      await expect(executar('janelas', itens)).rejects.toMatchObject({ code: '22023' })
      expect(await executar('janelas')).toEqual(depois)
    }
  })
  it('nega ator desativado/sem role mesmo passando pelo serviço e leitura do perfil inativo continua', async () => {
    await db.exec("update public.usuarios_permitidos set role='user'")
    await expect(executar()).rejects.toMatchObject({ code: '42501' })
    await db.exec("update public.usuarios_permitidos set role='superadmin',ativo=false")
    await expect(executar('permissoes', permissao(true))).rejects.toMatchObject({ code: '42501' })
    await db.exec('update public.usuarios_permitidos set ativo=true;update public.app_perfis_acesso set ativo=false')
    expect((await executar()).revisao).toMatch(/^[a-f0-9]{64}$/)
    await expect(executar('permissoes', permissao(true))).rejects.toMatchObject({ code: 'P0001' })
  })
  it.each(['ativo=false', 'publico=true', 'somente_superadmin=true'])('revalida módulo %s e não escreve auditoria', async alteracao => {
    await db.exec(`update public.app_modulos set ${alteracao} where id='${modulo}'`)
    await expect(executar('permissoes', permissao(true))).rejects.toMatchObject({ code: '22023' })
    expect((await executar()).permissoes).toEqual([])
    expect((await db.query('select count(*)::int total from public.app_auditoria_permissoes')).rows[0].total).toBe(0)
  })
  it('revisão detecta escrita direta anterior e catálogo alterado, sem depender de contador', async () => {
    const antes = await executar()
    await db.exec(`insert into public.app_permissoes_perfil(perfil_id,modulo_id,permitido) values('${perfil}','${outro}',true)`)
    await expect(executar('permissoes', permissao(true), antes.revisao)).rejects.toMatchObject({ code: '40001' })
    const atual = await executar()
    await db.exec(`update public.app_modulos set ativo=false where id='${outro}'`)
    await expect(executar('permissoes', permissao(true), atual.revisao)).rejects.toMatchObject({ code: '40001' })
  })
  it('somente serviço executa wrapper e ambas funções privadas; invoker não eleva privilégios', async () => {
    for (const assinatura of ['public.operar_perfil_legado(uuid,uuid,text,jsonb,text)', 'permissoes_privado.operar_perfil_legado(uuid,uuid,text,jsonb,text)', 'permissoes_privado.estado_perfil_legado(uuid,text)']) {
      expect((await db.query('select has_function_privilege(\'anon\',$1,\'EXECUTE\') anon,has_function_privilege(\'authenticated\',$1,\'EXECUTE\') autenticado,has_function_privilege(\'service_role\',$1,\'EXECUTE\') servico', [assinatura])).rows[0]).toEqual({ anon: false, autenticado: false, servico: true })
    }
    await db.exec('set role service_role')
    expect((await executar()).revisao).toMatch(/^[a-f0-9]{64}$/)
    expect((await executar('permissoes', permissao(true))).permissoes[0].permitido).toBe(true)
  })
  it('ensaia o arquivo DEV integral com serviço e reverte fixtures/audits sem afetar o catálogo', async () => {
    const moduloAntes = (await db.query('select * from public.app_modulos order by id')).rows
    await db.exec(readFileSync('scripts/permissoes/sql/validar-con001-dev-transacional.sql', 'utf8'))
    expect((await db.query('select * from public.app_modulos order by id')).rows).toEqual(moduloAntes)
    expect((await db.query(`select
      (select count(*)::int from public.usuarios_permitidos) atores,
      (select count(*)::int from public.app_perfis_acesso) perfis,
      (select count(*)::int from public.app_permissoes_perfil) permissoes,
      (select count(*)::int from public.app_janelas_acesso_perfil) janelas,
      (select count(*)::int from public.app_auditoria_permissoes) auditoria`)).rows[0]).toEqual({ atores: 1, perfis: 1, permissoes: 0, janelas: 0, auditoria: 0 })
  })
  it('ensaio DEV aborta antes das inserções se houver colisão com a chave de um perfil', async () => {
    await db.exec("update public.app_perfis_acesso set chave='con001_dev_09f2d37f'")
    try {
      await expect(db.exec(readFileSync('scripts/permissoes/sql/validar-con001-dev-transacional.sql', 'utf8'))).rejects.toMatchObject({ code: 'P0001', message: expect.stringContaining('colisão de fixture') })
      await db.exec('rollback')
      expect((await db.query('select count(*)::int total from public.usuarios_permitidos')).rows[0].total).toBe(1)
      expect((await db.query('select count(*)::int total from public.app_auditoria_permissoes')).rows[0].total).toBe(0)
    } finally { await db.exec("rollback;update public.app_perfis_acesso set chave='teste'") }
  })
})
