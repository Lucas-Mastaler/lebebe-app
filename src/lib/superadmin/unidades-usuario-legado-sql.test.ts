import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { requireSuperadminUsersAccess } from '@/lib/auth/superadmin-users-access'

vi.mock('@/lib/auth/api-auth', () => ({ requireAuthenticatedUser: vi.fn() }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
type Banco = { exec: (sql: string) => Promise<unknown>; query: <T = Record<string, unknown>>(sql: string, args?: unknown[]) => Promise<{ rows: T[] }>; close: () => Promise<void> }
const runtime = process.env.PRANCHETA_PGLITE_RUNTIME
const ator = '00000000-0000-4000-8000-000000000001', alvo = '00000000-0000-4000-8000-000000000002'
const perfil = '00000000-0000-4000-8000-000000000010', modulo = '00000000-0000-4000-8000-000000000020'
const a = '00000000-0000-4000-8000-000000000031', b = '00000000-0000-4000-8000-000000000032', c = '00000000-0000-4000-8000-000000000033'
const ausente = '00000000-0000-4000-8000-000000000099'
let db: Banco
const executar = async (unidades: string[] | null = [b, c], executor: string | null = ator, usuario: string | null = alvo) =>
  (await db.query('select public.substituir_unidades_usuario_legado($1,$2,$3) resultado', [executor, usuario, unidades])).rows[0].resultado
const estado = async () => ({ vinculos: (await db.query('select * from public.app_usuarios_unidades order by usuario_id,unidade_id')).rows,
  auditoria: (await db.query('select * from public.app_auditoria_permissoes order by created_at,id')).rows })

// Transporte de leitura para o guard REAL, usando as mesmas fixtures que a RPC.
// Não simula a decisão nem abre conexão/Auth fora do PostgreSQL local.
function clienteLeituraSql() {
  return { from(tabela: string) {
    if (!['app_modulos', 'app_perfis_acesso', 'app_usuarios_perfis', 'app_permissoes_usuario', 'app_permissoes_perfil'].includes(tabela)) throw Error('Tabela não prevista')
    const filtros: [string, unknown][] = []
    let campos = ''
    const ler = async (opcional: boolean) => {
      let rows
      if (campos.includes('!inner')) rows = (await db.query(`select x.perfil_id,jsonb_build_object('id',p.id,'chave',p.chave,'nome',p.nome,'ativo',p.ativo) app_perfis_acesso
        from public.app_usuarios_perfis x join public.app_perfis_acesso p on p.id=x.perfil_id where x.usuario_id=$1`, [filtros.find(([k]) => k === 'usuario_id')?.[1]])).rows
      else {
        for (const [coluna] of filtros) if (!['id', 'chave', 'usuario_id', 'perfil_id', 'modulo_id', 'permitido'].includes(coluna)) throw Error('Coluna não prevista')
        rows = (await db.query(`select * from public.${tabela}${filtros.length ? ' where ' + filtros.map(([k], i) => `${k}=$${i + 1}`).join(' and ') : ''}`, filtros.map(([, v]) => v))).rows
      }
      return rows.length === 1 ? { data: rows[0], error: null } : rows.length === 0 && opcional ? { data: null, error: null } : { data: null, error: { code: 'PGRST116' } }
    }
    const q = { select(s: string) { campos = s; return q }, eq(k: string, v: unknown) { filtros.push([k, v]); return q }, single: () => ler(false), maybeSingle: () => ler(true) }
    return q
  } }
}

describe.skipIf(!runtime || !existsSync(runtime))('CON-001 unidades: substituição e auditoria atômicas', () => {
  beforeAll(async () => {
    const { PGlite } = await import(/* @vite-ignore */ pathToFileURL(runtime!).href)
    db = new PGlite() as Banco
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
      create schema permissoes_privado;grant usage on schema public,permissoes_privado to service_role;grant usage on schema permissoes_privado to authenticated;
      create table public.usuarios_permitidos(id uuid primary key,email text not null,ativo boolean not null,role text not null check(role in ('user','superadmin')));
      create table public.app_perfis_acesso(id uuid primary key,chave text not null,nome text not null,ativo boolean not null);
      create table public.app_modulos(id uuid primary key,chave text not null unique,ativo boolean not null,publico boolean not null,somente_superadmin boolean not null);
      create table public.app_usuarios_perfis(id uuid primary key default gen_random_uuid(),usuario_id uuid not null unique references public.usuarios_permitidos(id) on delete cascade,perfil_id uuid not null references public.app_perfis_acesso(id) on delete restrict);
      create table public.app_permissoes_perfil(id uuid primary key default gen_random_uuid(),perfil_id uuid not null references public.app_perfis_acesso(id) on delete cascade,modulo_id uuid not null references public.app_modulos(id) on delete cascade,permitido boolean not null,unique(perfil_id,modulo_id));
      create table public.app_permissoes_usuario(id uuid primary key default gen_random_uuid(),usuario_id uuid not null references public.usuarios_permitidos(id) on delete cascade,modulo_id uuid not null references public.app_modulos(id) on delete cascade,permitido boolean not null,unique(usuario_id,modulo_id));
      create table public.app_unidades(id uuid primary key,chave text not null unique,nome text not null,ativo boolean not null);
      create table public.app_usuarios_unidades(id uuid primary key default gen_random_uuid(),usuario_id uuid not null references public.usuarios_permitidos(id) on delete cascade,unidade_id uuid not null references public.app_unidades(id) on delete restrict,atribuido_por uuid references public.usuarios_permitidos(id),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(usuario_id,unidade_id));
      create table public.app_auditoria_permissoes(id uuid primary key default gen_random_uuid(),ator_usuario_id uuid references public.usuarios_permitidos(id),alvo_usuario_id uuid references public.usuarios_permitidos(id),acao text not null,entidade text not null,entidade_id uuid,antes jsonb,depois jsonb,metadata jsonb,created_at timestamptz not null default now());
      grant select,insert,update,delete on all tables in schema public to service_role;
      alter table public.app_usuarios_unidades enable row level security;alter table public.app_auditoria_permissoes enable row level security;
      insert into public.usuarios_permitidos values('${ator}','ator@example.invalid',true,'superadmin'),('${alvo}','alvo@example.invalid',true,'user');
      insert into public.app_perfis_acesso values('${perfil}','delegado','Delegado',true);
      insert into public.app_modulos values('${modulo}','superadmin_usuarios',true,false,false);
      insert into public.app_unidades values('${a}','a','Unidade A',true),('${b}','b','Unidade B',true),('${c}','c','Unidade C',true);
      create function public.falhar_insert_unidade() returns trigger language plpgsql as $$begin if current_setting('test.falha_insert',true)='sim' and NEW.unidade_id='${c}' then raise exception using errcode='P0098',message='insert_indisponivel';end if;return NEW;end$$;
      create trigger falhar_insert before insert on public.app_usuarios_unidades for each row execute function public.falhar_insert_unidade();
      create function public.falhar_audit_unidade() returns trigger language plpgsql as $$begin if current_setting('test.falha_audit',true)='sim' then raise exception using errcode='P0099',message='audit_indisponivel';end if;return NEW;end$$;
      create trigger falhar_audit before insert on public.app_auditoria_permissoes for each row execute function public.falhar_audit_unidade();`)
    await db.exec(readFileSync('supabase/migrations/20261210002711_unidades_usuarios_legadas_transacionais.sql', 'utf8'))
  }, 30_000)
  beforeEach(async () => {
    vi.resetAllMocks()
    await db.exec(`reset role;set test.falha_insert='';set test.falha_audit='';
      truncate public.app_auditoria_permissoes,public.app_usuarios_unidades,public.app_usuarios_perfis,public.app_permissoes_perfil,public.app_permissoes_usuario;
      update public.usuarios_permitidos set ativo=true,role=case when id='${ator}' then 'superadmin' else 'user' end;
      update public.app_perfis_acesso set ativo=true;update public.app_modulos set ativo=true,publico=false,somente_superadmin=false;update public.app_unidades set ativo=true;
      insert into public.app_usuarios_perfis(usuario_id,perfil_id) values('${ator}','${perfil}');
      insert into public.app_permissoes_perfil(perfil_id,modulo_id,permitido) values('${perfil}','${modulo}',true);
      insert into public.app_usuarios_unidades(usuario_id,unidade_id,atribuido_por) values('${alvo}','${a}','${ator}'),('${alvo}','${b}','${ator}');`)
  })
  afterAll(async () => { if (db) await db.close() })

  it('substitui lista e audita antes/depois/autoria nos mesmos campos legados', async () => {
    expect(await executar()).toEqual({ ok: true })
    const final = await estado()
    expect(final.vinculos.map(x => x.unidade_id)).toEqual([b, c])
    expect(final.vinculos.every(x => x.usuario_id === alvo && x.atribuido_por === ator)).toBe(true)
    expect(final.auditoria).toEqual([expect.objectContaining({ ator_usuario_id: ator, alvo_usuario_id: alvo, acao: 'alterar_unidades_usuario', entidade: 'app_usuarios_unidades', entidade_id: alvo,
      antes: { unidade_ids: [a, b] }, depois: { unidade_ids: [b, c] }, metadata: { usuario_email: 'alvo@example.invalid' } })])
  })
  it('deduplica mantendo primeira ocorrência/ordem no depois e vazio limpa todos os vínculos', async () => {
    await executar([c, b, c])
    expect((await estado()).vinculos.map(x => x.unidade_id)).toEqual([b, c])
    expect((await estado()).auditoria[0].depois).toEqual({ unidade_ids: [c, b] })
    expect(await executar([])).toEqual({ ok: true })
    const final = await estado()
    expect(final.vinculos).toEqual([])
    expect(final.auditoria.find(x => JSON.stringify(x.depois) === JSON.stringify({ unidade_ids: [] }))).toMatchObject({ antes: { unidade_ids: [b, c] } })
  })
  it('falha no segundo insert após delete e primeiro insert reverte IDs/timestamps/lista e não audita', async () => {
    const antes = await estado()
    await db.exec("set test.falha_insert='sim'")
    await expect(executar([b, c])).rejects.toMatchObject({ code: 'P0098' })
    expect(await estado()).toEqual(antes)
  })
  it.each([{ unidades: [b, c] }, { unidades: [] }])('falha real da auditoria reverte substituição $unidades integralmente', async ({ unidades }) => {
    const antes = await estado()
    await db.exec("set test.falha_audit='sim'")
    await expect(executar(unidades)).rejects.toMatchObject({ code: 'P0099' })
    expect(await estado()).toEqual(antes)
  })
  it('repetir sem revisão mantém sucesso/auditoria e recriação de vínculos do legado', async () => {
    await executar()
    const primeiro = await estado()
    await executar()
    const segundo = await estado()
    expect(segundo.vinculos.map(x => x.unidade_id)).toEqual([b, c])
    expect(segundo.vinculos.map(x => x.id)).not.toEqual(primeiro.vinculos.map(x => x.id))
    expect(segundo.auditoria).toHaveLength(2)
  })
  it('duas substituições serializadas não misturam listas; duas auditorias sem alegar CAS/overlap real', async () => {
    expect((await Promise.allSettled([executar([a]), executar([c])])).every(x => x.status === 'fulfilled')).toBe(true)
    const final = await estado()
    expect(final.vinculos).toHaveLength(1)
    expect(final.auditoria).toHaveLength(2)
    const inicial = final.auditoria.find(x => JSON.stringify(x.antes) === JSON.stringify({ unidade_ids: [a, b] }))
    const seguinte = final.auditoria.find(x => x !== inicial)
    expect(seguinte?.antes).toEqual(inicial?.depois)
    expect(seguinte?.depois).toEqual({ unidade_ids: final.vinculos.map(x => x.unidade_id) })
  })
  it.each(['inativa', 'ausente'])('unidade %s revalidada no banco não apaga a lista', async caso => {
    if (caso === 'inativa') await db.exec(`update public.app_unidades set ativo=false where id='${c}'`)
    const antes = await estado()
    await expect(executar([b, caso === 'inativa' ? c : ausente])).rejects.toMatchObject({ code: 'P0001', message: 'unidades_usuario_invalidas' })
    expect(await estado()).toEqual(antes)
  })
  it('ator inativo/ausente e alvo ausente não provocam escrita parcial', async () => {
    const antes = await estado()
    await expect(executar([b], ausente)).rejects.toMatchObject({ code: '42501' })
    await expect(executar([b], ator, ausente)).rejects.toMatchObject({ code: 'P0002' })
    await db.exec(`update public.usuarios_permitidos set ativo=false where id='${ator}'`)
    await expect(executar()).rejects.toMatchObject({ code: '42501' })
    expect(await estado()).toEqual(antes)
  })
  it.each([[null, alvo, [a]], [ator, null, [a]], [ator, alvo, null], [ator, alvo, [null]]])('parâmetros inválidos (%j,%j,%j) não apagam vínculos', async (executor, usuario, unidades) => {
    const antes = await estado()
    await expect(db.query('select public.substituir_unidades_usuario_legado($1,$2,$3)', [executor, usuario, unidades])).rejects.toMatchObject({ code: '22023' })
    expect(await estado()).toEqual(antes)
  })
  it('array SQL multidimensional é rejeitado antes de qualquer mutação', async () => {
    const antes = await estado()
    await expect(db.query(`select public.substituir_unidades_usuario_legado($1,$2,array[['${a}'::uuid,'${b}'::uuid]])`, [ator, alvo])).rejects.toMatchObject({ code: '22023' })
    expect(await estado()).toEqual(antes)
  })
  it('limitado não altera a si ou superadmin; alvo inativo continua permitido', async () => {
    await db.exec(`update public.usuarios_permitidos set role='user' where id='${ator}'`)
    await expect(executar([a], ator, ator)).rejects.toMatchObject({ code: '42501' })
    await db.exec(`update public.usuarios_permitidos set role='superadmin' where id='${alvo}'`)
    await expect(executar()).rejects.toMatchObject({ code: '42501' })
    await db.exec(`update public.usuarios_permitidos set role='user',ativo=false where id='${alvo}'`)
    expect(await executar()).toEqual({ ok: true })
  })
  it('superadmin conserva alteração própria e bypass do módulo, sem alterar role/status/perfil', async () => {
    const usuariosAntes = (await db.query('select * from public.usuarios_permitidos order by id')).rows
    const perfisAntes = (await db.query('select * from public.app_usuarios_perfis order by id')).rows
    await db.exec('update public.app_modulos set ativo=false,somente_superadmin=true')
    expect(await executar([a], ator, ator)).toEqual({ ok: true })
    expect((await db.query('select * from public.usuarios_permitidos order by id')).rows).toEqual(usuariosAntes)
    expect((await db.query('select * from public.app_usuarios_perfis order by id')).rows).toEqual(perfisAntes)
  })
  const matriz = [
    ['perfil delegado', '', true],
    ['sem perfil nem exceção', `delete from public.app_usuarios_perfis where usuario_id='${ator}'`, false],
    ['deny individual prevalece', `insert into public.app_permissoes_usuario(usuario_id,modulo_id,permitido) values('${ator}','${modulo}',false)`, false],
    ['allow individual sem perfil', `delete from public.app_usuarios_perfis where usuario_id='${ator}';insert into public.app_permissoes_usuario(usuario_id,modulo_id,permitido) values('${ator}','${modulo}',true)`, true],
    ['allow individual com perfil inativo', `update public.app_perfis_acesso set ativo=false;insert into public.app_permissoes_usuario(usuario_id,modulo_id,permitido) values('${ator}','${modulo}',true)`, true],
    ['perfil inativo sem exceção', 'update public.app_perfis_acesso set ativo=false', false],
    ['concessão false', 'update public.app_permissoes_perfil set permitido=false', false],
    ['módulo inativo', 'update public.app_modulos set ativo=false', false],
    ['módulo exclusivo superadmin', 'update public.app_modulos set somente_superadmin=true', false],
    ['público precede deny', `update public.app_modulos set publico=true;insert into public.app_permissoes_usuario(usuario_id,modulo_id,permitido) values('${ator}','${modulo}',false)`, true],
  ] as const
  it.each(matriz)('autorização SQL equivale ao guard real: %s', async (_cenario, preparar, permitido) => {
    await db.exec(`update public.usuarios_permitidos set role='user' where id='${ator}'`)
    if (preparar) await db.exec(preparar)
    vi.mocked(createServiceClient).mockReturnValue(clienteLeituraSql() as never)
    vi.mocked(requireAuthenticatedUser).mockResolvedValue({ ok: true, allowedUser: { id: ator, role: 'user', ativo: true }, email: 'ator@example.invalid', user: { id: 'auth-sintetico' } } as never)
    expect((await requireSuperadminUsersAccess()).ok).toBe(permitido)
    const antes = await estado()
    if (permitido) expect(await executar()).toEqual({ ok: true })
    else { await expect(executar()).rejects.toMatchObject({ code: '42501' }); expect(await estado()).toEqual(antes) }
  })
  it('wrapper/privado invoker e search_path vazio: somente serviço executa', async () => {
    for (const assinatura of ['public.substituir_unidades_usuario_legado(uuid,uuid,uuid[])', 'permissoes_privado.substituir_unidades_usuario_legado(uuid,uuid,uuid[])']) {
      expect((await db.query("select has_function_privilege('anon',$1,'EXECUTE') anon,has_function_privilege('authenticated',$1,'EXECUTE') autenticado,has_function_privilege('service_role',$1,'EXECUTE') servico", [assinatura])).rows[0]).toEqual({ anon: false, autenticado: false, servico: true })
      expect((await db.query('select prosecdef,proconfig from pg_proc where oid=$1::regprocedure', [assinatura])).rows[0]).toEqual({ prosecdef: false, proconfig: ['search_path=""'] })
    }
    await db.exec('set role service_role')
    expect(await executar()).toEqual({ ok: true })
  })
})
