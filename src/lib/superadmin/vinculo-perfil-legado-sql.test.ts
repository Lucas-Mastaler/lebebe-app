import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { requireSuperadminUsersAccess } from '@/lib/auth/superadmin-users-access'
import { validarPerfilAtribuivel } from './usuarios'

vi.mock('@/lib/auth/api-auth', () => ({ requireAuthenticatedUser: vi.fn() }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
type Banco = { exec: (sql: string) => Promise<unknown>; query: <T = Record<string, unknown>>(sql: string, args?: unknown[]) => Promise<{ rows: T[] }>; close: () => Promise<void> }
const runtime = process.env.PRANCHETA_PGLITE_RUNTIME
const ator = '00000000-0000-4000-8000-000000000001', alvo = '00000000-0000-4000-8000-000000000002'
const perfilAtor = '00000000-0000-4000-8000-000000000010', perfil = '00000000-0000-4000-8000-000000000011', outro = '00000000-0000-4000-8000-000000000012'
const modulo = '00000000-0000-4000-8000-000000000020'
let db: Banco
const executar = async (operacao = 'atribuir', perfilId: string | null = perfil, executor = ator, usuario = alvo) =>
  (await db.query('select public.operar_vinculo_perfil_legado($1,$2,$3,$4) resultado', [executor, usuario, operacao, perfilId])).rows[0].resultado
const estado = async () => ({
  vinculos: (await db.query('select * from public.app_usuarios_perfis order by usuario_id')).rows,
  auditoria: (await db.query('select * from public.app_auditoria_permissoes order by created_at,id')).rows,
})

// Adapter somente de transporte: os dois validadores de produção são a referência
// de autorização, lendo as MESMAS fixtures SQL que a RPC. Sem rede ou Auth real.
function clienteLeituraSql() {
  const tabelas = ['app_modulos', 'app_perfis_acesso', 'app_usuarios_perfis', 'app_permissoes_usuario', 'app_permissoes_perfil']
  return { from(tabela: string) {
    if (!tabelas.includes(tabela)) throw Error('Tabela não prevista no adapter')
    const filtros: [string, unknown][] = []
    let campos = ''
    const ler = async (opcional: boolean) => {
      let rows
      if (campos.includes('!inner')) {
        rows = (await db.query(`select x.perfil_id,jsonb_build_object('id',p.id,'chave',p.chave,'nome',p.nome,'ativo',p.ativo) app_perfis_acesso
          from public.app_usuarios_perfis x join public.app_perfis_acesso p on p.id=x.perfil_id where x.usuario_id=$1`, [filtros.find(([k]) => k === 'usuario_id')?.[1]])).rows
      } else {
        for (const [coluna] of filtros) if (!['id', 'chave', 'usuario_id', 'perfil_id', 'modulo_id', 'permitido'].includes(coluna)) throw Error('Coluna não prevista')
        rows = (await db.query(`select * from public.${tabela}${filtros.length ? ' where ' + filtros.map(([k], i) => `${k}=$${i + 1}`).join(' and ') : ''}`, filtros.map(([, v]) => v))).rows
      }
      return rows.length === 1 ? { data: rows[0], error: null } : rows.length === 0 && opcional ? { data: null, error: null } : { data: null, error: { code: 'PGRST116' } }
    }
    const q = { select(s: string) { campos = s; return q }, eq(k: string, v: unknown) { filtros.push([k, v]); return q }, single: () => ler(false), maybeSingle: () => ler(true) }
    return q
  } }
}

describe.skipIf(!runtime || !existsSync(runtime))('CON-001: vínculo de perfil e auditoria atômicos', () => {
  beforeAll(async () => {
    const { PGlite } = await import(/* @vite-ignore */ pathToFileURL(runtime!).href)
    db = new PGlite() as Banco
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
      create schema permissoes_privado;grant usage on schema public,permissoes_privado to service_role;grant usage on schema permissoes_privado to authenticated;
      create table public.usuarios_permitidos(id uuid primary key,email text not null,ativo boolean not null,role text not null check(role in ('user','superadmin')));
      create table public.app_perfis_acesso(id uuid primary key,chave text not null,nome text not null,ativo boolean not null);
      create table public.app_modulos(id uuid primary key,chave text not null,ativo boolean not null,publico boolean not null,somente_superadmin boolean not null);
      create table public.app_usuarios_perfis(id uuid primary key default gen_random_uuid(),usuario_id uuid not null unique references public.usuarios_permitidos(id) on delete cascade,perfil_id uuid not null references public.app_perfis_acesso(id) on delete restrict,atribuido_por uuid references public.usuarios_permitidos(id),created_at timestamptz not null default now(),updated_at timestamptz not null default now());
      create table public.app_permissoes_perfil(id uuid primary key default gen_random_uuid(),perfil_id uuid not null references public.app_perfis_acesso(id) on delete cascade,modulo_id uuid not null references public.app_modulos(id) on delete cascade,permitido boolean not null,unique(perfil_id,modulo_id));
      create table public.app_permissoes_usuario(id uuid primary key default gen_random_uuid(),usuario_id uuid not null references public.usuarios_permitidos(id) on delete cascade,modulo_id uuid not null references public.app_modulos(id) on delete cascade,permitido boolean not null,unique(usuario_id,modulo_id));
      create table public.app_auditoria_permissoes(id uuid primary key default gen_random_uuid(),ator_usuario_id uuid references public.usuarios_permitidos(id),alvo_usuario_id uuid references public.usuarios_permitidos(id),acao text not null,entidade text not null,entidade_id uuid,antes jsonb,depois jsonb,metadata jsonb,created_at timestamptz not null default now());
      grant select,insert,update,delete on all tables in schema public to service_role;
      alter table public.app_usuarios_perfis enable row level security;alter table public.app_auditoria_permissoes enable row level security;
      insert into public.usuarios_permitidos values('${ator}','ator@example.invalid',true,'superadmin'),('${alvo}','alvo@example.invalid',true,'user');
      insert into public.app_perfis_acesso values('${perfilAtor}','delegado','Delegado',true),('${perfil}','operacional','Operacional',true),('${outro}','outro','Outro',true);
      insert into public.app_modulos values('${modulo}','superadmin_usuarios',true,false,false);
      create function public.falhar_auditoria_vinculo() returns trigger language plpgsql as $$begin if current_setting('test.falha_audit',true)='sim' then raise exception using errcode='P0099',message='audit_indisponivel';end if;return NEW;end$$;
      create trigger falhar_auditoria before insert on public.app_auditoria_permissoes for each row execute function public.falhar_auditoria_vinculo();`)
    await db.exec(readFileSync('supabase/migrations/20261209235741_vinculos_perfis_legados_transacionais.sql', 'utf8'))
  }, 30_000)
  beforeEach(async () => {
    vi.resetAllMocks()
    await db.exec(`reset role;set test.falha_audit='';truncate public.app_auditoria_permissoes,public.app_usuarios_perfis,public.app_permissoes_perfil,public.app_permissoes_usuario;
      update public.usuarios_permitidos set ativo=true,role=case when id='${ator}' then 'superadmin' else 'user' end;
      update public.app_perfis_acesso set ativo=true;update public.app_modulos set ativo=true,publico=false,somente_superadmin=false;
      insert into public.app_usuarios_perfis(usuario_id,perfil_id) values('${ator}','${perfilAtor}');
      insert into public.app_permissoes_perfil(perfil_id,modulo_id,permitido) values('${perfilAtor}','${modulo}',true);`)
  })
  afterAll(async () => { if (db) await db.close() })

  it('atribui, substitui e remove preservando os campos de auditoria existentes', async () => {
    expect(await executar()).toEqual({ ok: true })
    const inicial = (await estado()).vinculos.find(x => x.usuario_id === alvo)
    await executar('atribuir', outro)
    const substituido = (await estado()).vinculos.find(x => x.usuario_id === alvo)
    expect(substituido).toMatchObject({ id: inicial?.id, created_at: inicial?.created_at, perfil_id: outro, atribuido_por: ator })
    await executar('remover', null)
    const final = await estado()
    expect(final.vinculos.some(x => x.usuario_id === alvo)).toBe(false)
    expect(final.auditoria).toEqual(expect.arrayContaining([
      expect.objectContaining({ ator_usuario_id: ator, alvo_usuario_id: alvo, acao: 'atribuir_perfil', entidade: 'app_usuarios_perfis', entidade_id: perfil, antes: null, depois: { perfil_id: perfil, perfil_chave: 'operacional' }, metadata: { usuario_email: 'alvo@example.invalid', perfil_nome: 'Operacional' } }),
      expect.objectContaining({ antes: { perfil_id: perfil }, depois: { perfil_id: outro, perfil_chave: 'outro' } }),
      expect.objectContaining({ acao: 'remover_perfil', entidade_id: outro, antes: { perfil_id: outro }, depois: null, metadata: { usuario_email: 'alvo@example.invalid' } }),
    ]))
    expect(final.auditoria).toHaveLength(3)
  })
  it.each(['primeiro', 'substituir', 'remover'])('falha real de auditoria reverte integralmente %s', async caso => {
    if (caso !== 'primeiro') await executar()
    const antes = await estado()
    await db.exec("set test.falha_audit='sim'")
    await expect(executar(caso === 'remover' ? 'remover' : 'atribuir', caso === 'remover' ? null : outro)).rejects.toMatchObject({ code: 'P0099' })
    expect(await estado()).toEqual(antes)
  })
  it('sem revisão, duas atribuições serializadas mantêm duas auditorias e antes coerente; não alega CAS', async () => {
    const resultados = await Promise.allSettled([executar(), executar('atribuir', outro)])
    expect(resultados.every(x => x.status === 'fulfilled')).toBe(true)
    const final = await estado()
    expect(final.vinculos.filter(x => x.usuario_id === alvo)).toHaveLength(1)
    expect(final.auditoria).toHaveLength(2)
    expect(final.auditoria.filter(x => x.antes === null)).toHaveLength(1)
    expect(final.auditoria.filter(x => x.antes !== null)).toHaveLength(1)
    // PGlite serializa o SQL; overlap/ausência de deadlock entre sessões reais fica pendente.
  })
  it('duas remoções serializadas: uma remove/audita e a outra encontra vínculo ausente', async () => {
    await executar()
    const resultados = await Promise.allSettled([executar('remover', null), executar('remover', null)])
    expect(resultados.filter(x => x.status === 'fulfilled')).toHaveLength(1)
    expect(resultados.find(x => x.status === 'rejected')).toMatchObject({ reason: { code: 'P0002', message: 'vinculo_perfil_ausente' } })
    const final = await estado()
    expect(final.auditoria.filter(x => x.acao === 'remover_perfil')).toHaveLength(1)
    expect(final.vinculos.some(x => x.usuario_id === alvo)).toBe(false)
  })
  it('repetir atribuição sem revisão preserva sucesso e auditoria, sem deduplicação nova', async () => {
    await executar()
    expect(await executar()).toEqual({ ok: true })
    expect((await estado()).auditoria).toHaveLength(2)
  })
  it.each([
    [null, alvo, 'atribuir', perfil],
    [ator, null, 'atribuir', perfil],
    [ator, alvo, null, perfil],
    [ator, alvo, 'invalida', perfil],
    [ator, alvo, 'atribuir', null],
    [ator, alvo, 'remover', perfil],
  ])('parâmetros SQL inválidos (%j,%j,%j,%j) não alteram estado', async (executor, usuario, operacao, perfilId) => {
    const antes = await estado()
    await expect(db.query('select public.operar_vinculo_perfil_legado($1,$2,$3,$4)', [executor, usuario, operacao, perfilId])).rejects.toMatchObject({ code: '22023' })
    expect(await estado()).toEqual(antes)
  })
  it('ator inexistente e alvo inexistente são revalidados no banco', async () => {
    const inexistente = '00000000-0000-4000-8000-000000000099'
    const antes = await estado()
    await expect(executar('atribuir', perfil, inexistente)).rejects.toMatchObject({ code: '42501' })
    await expect(executar('atribuir', perfil, ator, inexistente)).rejects.toMatchObject({ code: 'P0002', message: 'vinculo_perfil_usuario_nao_encontrado' })
    expect(await estado()).toEqual(antes)
  })
  it.each([
    ['ator inativo', `update public.usuarios_permitidos set ativo=false where id='${ator}'`, '42501'],
    ['perfil inativo', `update public.app_perfis_acesso set ativo=false where id='${perfil}'`, 'P0001'],
    ['perfil ausente', '', 'P0002'],
  ])('nega %s sem escrita parcial', async (caso, preparar, codigo) => {
    if (preparar) await db.exec(preparar)
    const antes = await estado()
    await expect(executar('atribuir', caso === 'perfil ausente' ? '00000000-0000-4000-8000-000000000099' : perfil)).rejects.toMatchObject({ code: codigo })
    expect(await estado()).toEqual(antes)
  })
  it('remover vínculo ausente conserva 404 SQL e não audita', async () => {
    await expect(executar('remover', null)).rejects.toMatchObject({ code: 'P0002', message: 'vinculo_perfil_ausente' })
    expect((await estado()).auditoria).toEqual([])
  })
  it('limitado não altera a si próprio ou superadmin; pode remover perfil administrativo de usuário comum como no legado', async () => {
    await db.exec(`update public.usuarios_permitidos set role='user' where id='${ator}';`)
    await expect(executar('atribuir', perfil, ator, ator)).rejects.toMatchObject({ code: '42501' })
    await db.exec(`update public.usuarios_permitidos set role='superadmin' where id='${alvo}'`)
    await expect(executar()).rejects.toMatchObject({ code: '42501' })
    await db.exec(`update public.usuarios_permitidos set role='user' where id='${alvo}';insert into public.app_usuarios_perfis(usuario_id,perfil_id) values('${alvo}','${perfilAtor}')`)
    expect(await executar('remover', null)).toEqual({ ok: true })
  })
  it('superadmin pode alterar próprio vínculo e ignora flags do módulo; nunca altera role/status', async () => {
    const usuariosAntes = (await db.query('select * from public.usuarios_permitidos order by id')).rows
    await db.exec('update public.app_modulos set ativo=false,somente_superadmin=true')
    expect(await executar('atribuir', perfil, ator, ator)).toEqual({ ok: true })
    expect(await executar('remover', null, ator, ator)).toEqual({ ok: true })
    expect((await db.query('select * from public.usuarios_permitidos order by id')).rows).toEqual(usuariosAntes)
  })
  it('alvo inativo continua podendo receber perfil: não introduz regra comercial nova', async () => {
    await db.exec(`update public.usuarios_permitidos set role='user' where id='${ator}';update public.usuarios_permitidos set ativo=false where id='${alvo}'`)
    expect(await executar()).toEqual({ ok: true })
  })

  const matriz = [
    ['perfil delegado', '', true],
    ['sem vínculo nem exceção', `delete from public.app_usuarios_perfis where usuario_id='${ator}'`, false],
    ['deny individual prevalece', `insert into public.app_permissoes_usuario(usuario_id,modulo_id,permitido) values('${ator}','${modulo}',false)`, false],
    ['allow individual sem vínculo', `delete from public.app_usuarios_perfis where usuario_id='${ator}';insert into public.app_permissoes_usuario(usuario_id,modulo_id,permitido) values('${ator}','${modulo}',true)`, true],
    ['allow individual com perfil inativo', `update public.app_perfis_acesso set ativo=false where id='${perfilAtor}';insert into public.app_permissoes_usuario(usuario_id,modulo_id,permitido) values('${ator}','${modulo}',true)`, true],
    ['perfil inativo sem exceção', `update public.app_perfis_acesso set ativo=false where id='${perfilAtor}'`, false],
    ['sem concessão', 'update public.app_permissoes_perfil set permitido=false', false],
    ['módulo inativo', 'update public.app_modulos set ativo=false', false],
    ['módulo exclusivo superadmin', 'update public.app_modulos set somente_superadmin=true', false],
    ['módulo público precede deny', `update public.app_modulos set publico=true;insert into public.app_permissoes_usuario(usuario_id,modulo_id,permitido) values('${ator}','${modulo}',false)`, true],
    ['perfil destino administrativo', `insert into public.app_permissoes_perfil(perfil_id,modulo_id,permitido) values('${perfil}','${modulo}',true)`, false],
    ['módulo público não libera perfil destino administrativo', `update public.app_modulos set publico=true;insert into public.app_permissoes_perfil(perfil_id,modulo_id,permitido) values('${perfil}','${modulo}',true)`, false],
    ['concessão destino false não proíbe', `insert into public.app_permissoes_perfil(perfil_id,modulo_id,permitido) values('${perfil}','${modulo}',false)`, true],
  ] as const
  it.each(matriz)('equivalência com guard e validador reais: %s', async (_cenario, preparar, permitido) => {
    await db.exec(`update public.usuarios_permitidos set role='user' where id='${ator}'`)
    if (preparar) await db.exec(preparar)
    const cliente = clienteLeituraSql()
    vi.mocked(createServiceClient).mockReturnValue(cliente as never)
    vi.mocked(requireAuthenticatedUser).mockResolvedValue({ ok: true, allowedUser: { id: ator, role: 'user', ativo: true }, email: 'ator@example.invalid', user: { id: 'auth-sintetico' } } as never)
    const acesso = await requireSuperadminUsersAccess()
    const validacao = acesso.ok ? await validarPerfilAtribuivel(cliente as never, perfil, acesso.acessoLimitadoUsuarios) : null
    expect(acesso.ok && validacao?.ok === true).toBe(permitido)
    const antes = await estado()
    if (permitido) expect(await executar()).toEqual({ ok: true })
    else {
      await expect(executar()).rejects.toMatchObject({ code: '42501' })
      expect(await estado()).toEqual(antes)
    }
  })
  it('wrapper/privado são invoker, search_path vazio e apenas serviço executa', async () => {
    for (const assinatura of ['public.operar_vinculo_perfil_legado(uuid,uuid,text,uuid)', 'permissoes_privado.operar_vinculo_perfil_legado(uuid,uuid,text,uuid)']) {
      expect((await db.query("select has_function_privilege('anon',$1,'EXECUTE') anon,has_function_privilege('authenticated',$1,'EXECUTE') autenticado,has_function_privilege('service_role',$1,'EXECUTE') servico", [assinatura])).rows[0]).toEqual({ anon: false, autenticado: false, servico: true })
      expect((await db.query('select prosecdef,proconfig from pg_proc where oid=$1::regprocedure', [assinatura])).rows[0]).toMatchObject({ prosecdef: false, proconfig: ['search_path=""'] })
    }
    await db.exec('set role service_role')
    expect(await executar()).toEqual({ ok: true })
  })
})
