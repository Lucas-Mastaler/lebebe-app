import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

type Banco = { exec: (sql: string) => Promise<unknown>; query: <T = Record<string, unknown>>(sql: string, args?: unknown[]) => Promise<{ rows: T[] }>; close: () => Promise<void> }
const runtime = process.env.PRANCHETA_PGLITE_RUNTIME
const migration = readFileSync('supabase/migrations/20261210124444_recebimento_fechamento_com_pendencia.sql', 'utf8')
const assinatura = 'public.fechar_recebimento_com_pendencia(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text)'
const recId = '00000000-0000-4000-8000-000000000101'
const authId = '00000000-0000-4000-8000-000000000102'
const fim = '2026-12-10T15:00:00.000Z'

// Estrutura/constraints/ACL/policies das duas tabelas verificadas por MCP RO
// DEV17.12/PROD17.6 nesta frente. Somente helpers de identidade são fixtures:
// não copiar whitelist real nem simular prova de Auth/RLS nativos Supabase.
function estrutura(destino: 'DEV' | 'PROD') {
  const manual = destino === 'DEV'
    ? '(tempo_manual_inicio IS NOT NULL AND tempo_manual_fim IS NOT NULL AND tempo_manual_fim > tempo_manual_inicio)'
    : '((tempo_manual_inicio IS NULL AND tempo_manual_fim IS NULL) OR (tempo_manual_inicio IS NOT NULL AND tempo_manual_fim IS NOT NULL AND tempo_manual_fim > tempo_manual_inicio))'
  return `create role anon;create role authenticated;create role service_role bypassrls;
    create schema auth;grant usage on schema auth to authenticated;
    create table auth.users(id uuid primary key);
    create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
    create function public.is_matic_user() returns boolean language plpgsql stable security definer ${destino === 'DEV' ? "set search_path=public,pg_temp" : ''} as $$begin return coalesce(auth.jwt()->>'email'='fixture@example.invalid',false);end$$;
    revoke all on function public.is_matic_user() from public;grant execute on function public.is_matic_user() to authenticated,service_role;
    create table public.recebimentos(
      id uuid primary key default gen_random_uuid(),periodo_inicio date not null,periodo_fim date not null,
      data_inicio timestamptz not null default now(),data_fim timestamptz,motorista text,quantos_chapas integer,obs text,
      status text not null default 'aberto',criado_por uuid not null references auth.users(id),created_at timestamptz not null default now(),
      timer_segundos_totais integer default 0,timer_ultima_acao timestamptz,timer_rodando boolean default false,
      ultima_atividade_conferencia timestamptz,numero_recebimento bigint not null,
      tempo_correcao_manual boolean not null default false,tempo_manual_inicio timestamptz,tempo_manual_fim timestamptz,
      constraint recebimentos_status_check check(status in ('aberto','fechado','cancelado')),
      constraint recebimentos_correcao_manual_consistente check(
        (tempo_correcao_manual=false AND tempo_manual_inicio IS NULL AND tempo_manual_fim IS NULL)
        OR (tempo_correcao_manual=true AND ${manual}))
    );
    create table public.recebimento_problemas_pendentes(
      id uuid primary key default gen_random_uuid(),recebimento_id uuid references public.recebimentos(id) on delete set null,
      descricao text not null,resolvido boolean not null default false,resolvido_em timestamptz,
      resolvido_por uuid references auth.users(id),created_at timestamptz not null default now()
    );
    alter table public.recebimentos enable row level security;
    alter table public.recebimento_problemas_pendentes enable row level security;
    grant usage on schema public to anon,authenticated,service_role;
    grant select,insert,update,delete on public.recebimentos,public.recebimento_problemas_pendentes to authenticated;
    grant all on public.recebimentos,public.recebimento_problemas_pendentes to service_role;
    ${destino === 'PROD' ? 'grant all on public.recebimentos,public.recebimento_problemas_pendentes to anon;' : ''}
    create policy recebimentos_select on public.recebimentos for select using(public.is_matic_user());
    create policy recebimentos_insert on public.recebimentos for insert with check(public.is_matic_user());
    create policy recebimentos_update on public.recebimentos for update using(public.is_matic_user());
    create policy recebimento_problemas_pendentes_select on public.recebimento_problemas_pendentes for select using(public.is_matic_user());
    create policy recebimento_problemas_pendentes_insert on public.recebimento_problemas_pendentes for insert with check(public.is_matic_user());
    create policy recebimento_problemas_pendentes_update on public.recebimento_problemas_pendentes for update using(public.is_matic_user());
    ${destino === 'DEV' ? `create schema recebimento_autorizacao_privado;grant usage on schema recebimento_autorizacao_privado to authenticated;
      create function recebimento_autorizacao_privado.usuario_matic_nao_desativado() returns boolean language sql stable security definer set search_path='' as $$select coalesce(current_setting('fixture.inativo',true),'0')<>'1'$$;
      revoke all on function recebimento_autorizacao_privado.usuario_matic_nao_desativado() from public;
      grant execute on function recebimento_autorizacao_privado.usuario_matic_nao_desativado() to authenticated;
      create policy matic_usuario_nao_desativado on public.recebimentos as restrictive for all to authenticated using(recebimento_autorizacao_privado.usuario_matic_nao_desativado()) with check(recebimento_autorizacao_privado.usuario_matic_nao_desativado());
      create policy matic_usuario_nao_desativado on public.recebimento_problemas_pendentes as restrictive for all to authenticated using(recebimento_autorizacao_privado.usuario_matic_nao_desativado()) with check(recebimento_autorizacao_privado.usuario_matic_nao_desativado());` : ''}
    insert into auth.users values('${authId}');
    insert into public.recebimentos(id,periodo_inicio,periodo_fim,criado_por,numero_recebimento,timer_rodando,timer_segundos_totais,timer_ultima_acao)
      values('${recId}','2026-12-01','2026-12-10','${authId}',1,true,120,'2026-12-10T14:00:00Z');
    create schema sgi_privado;create table sgi_privado.sentinela(filial text,numero text,primary key(filial,numero));insert into sgi_privado.sentinela values('a','1'),('b','1');`
}

for (const destino of ['DEV', 'PROD'] as const) {
  describe.skipIf(!runtime || !existsSync(runtime))(`Fechamento local consumido — shape ${destino}, PostgreSQL17.5 isolado`, () => {
    let db: Banco
    const rows = async <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows
    const fechar = (problema: string | null = 'problema futuro', manual = false, inicio: string | null = null, manualFim: string | null = null, id = recId) =>
      rows<{ resultado: { status: string } }>('select public.fechar_recebimento_com_pendencia($1,$2,$3,$4,$5,$6,$7) resultado', [id, fim, 3600, manual, inicio, manualFim, problema])
    async function erro(fn: () => Promise<unknown>, code: string) {
      await db.exec('savepoint esperado')
      try { await expect(fn()).rejects.toMatchObject({ code }) }
      finally { await db.exec('rollback to esperado;release esperado') }
    }
    async function estado() {
      await db.exec('reset role')
      const resultado = { recebimentos: await rows('select * from public.recebimentos order by id'), problemas: await rows('select * from public.recebimento_problemas_pendentes order by id') }
      await db.exec('set role authenticated')
      return resultado
    }
    beforeAll(async () => {
      const { PGlite } = await import(/* @vite-ignore */ pathToFileURL(runtime!).href)
      db = new PGlite() as Banco
      expect((await rows("select current_setting('server_version_num') version"))[0].version).toBe('170005')
      await db.exec(estrutura(destino))
      await db.exec(migration)
    }, 30_000)
    afterAll(async () => { if (db) await db.close() })
    beforeEach(async () => {
      await db.exec(`begin;select set_config('request.jwt.claims','{"email":"fixture@example.invalid"}',true);set role authenticated;`)
    })
    afterEach(async () => { await db.exec('rollback;reset role') })

    it.each([null, '', 'problema futuro'])('fecha e salva somente pendência não vazia (%s)', async problema => {
      expect(await fechar(problema)).toEqual([{ resultado: { status: 'fechado' } }])
      const atual = await estado()
      expect(atual.recebimentos[0]).toMatchObject({ status: 'fechado', timer_rodando: false, timer_segundos_totais: 3600, tempo_correcao_manual: false, tempo_manual_inicio: null, tempo_manual_fim: null })
      expect(new Date(atual.recebimentos[0].data_fim as string).toISOString()).toBe(fim)
      expect(new Date(atual.recebimentos[0].timer_ultima_acao as string).toISOString()).toBe(fim)
      expect(atual.problemas).toHaveLength(problema ? 1 : 0)
      if (problema) expect(atual.problemas[0]).toMatchObject({ recebimento_id: recId, descricao: problema, resolvido: false })
    })
    it('ausente e fechado/cancelado não escrevem nem duplicam pendências', async () => {
      expect(await fechar(null, false, null, null, '00000000-0000-4000-8000-000000000199')).toEqual([{ resultado: { status: 'ausente' } }])
      await fechar()
      expect(await fechar()).toEqual([{ resultado: { status: 'ja_fechado' } }])
      expect((await estado()).problemas).toHaveLength(1)
      await db.exec("update public.recebimentos set status='cancelado'")
      expect(await fechar()).toEqual([{ resultado: { status: 'ja_fechado' } }])
    })
    it.each(['update', 'insert'])('falha %s reverte UPDATE e INSERT da unidade inteira', async etapa => {
      const antes = await estado()
      await db.exec('reset role')
      await db.exec(`create function public.falhar_fixture() returns trigger language plpgsql as $$begin raise exception using errcode='P0099',message='falha fixture';end$$;
        create trigger falha before ${etapa} on public.${etapa === 'update' ? 'recebimentos' : 'recebimento_problemas_pendentes'} for each row execute function public.falhar_fixture();set role authenticated`)
      await erro(() => fechar(), 'P0099')
      expect(await estado()).toEqual(antes)
    })
    it.each(['update', 'insert'])('%s sem linha afetada jamais confirma fechado', async etapa => {
      const antes = await estado()
      await db.exec('reset role')
      await db.exec(`create function public.ignorar_fixture() returns trigger language plpgsql as $$begin return null;end$$;
        create trigger ignorar before ${etapa} on public.${etapa === 'update' ? 'recebimentos' : 'recebimento_problemas_pendentes'} for each row execute function public.ignorar_fixture();set role authenticated`)
      await erro(() => fechar(), '42501')
      expect(await estado()).toEqual(antes)
    })
    it('RLS INSERT negado reverte fechamento já atualizado', async () => {
      const antes = await estado()
      await db.exec('reset role;drop policy recebimento_problemas_pendentes_insert on public.recebimento_problemas_pendentes;set role authenticated')
      await erro(() => fechar(), '42501')
      expect(await estado()).toEqual(antes)
    })
    it('RLS UPDATE negado não produz confirmação nem pendência', async () => {
      const antes = await estado()
      await db.exec('reset role;drop policy recebimentos_update on public.recebimentos;set role authenticated')
      expect(await fechar()).toEqual([{ resultado: { status: 'ausente' } }])
      expect(await estado()).toEqual(antes)
    })
    it('identidade fora da whitelist fixture não recebe capacidade de escrever', async () => {
      const antes = await estado()
      await db.exec(`select set_config('request.jwt.claims','{"email":"fora@example.invalid"}',true)`)
      await erro(() => fechar(), '42501')
      expect(await estado()).toEqual(antes)
    })
    if (destino === 'DEV') it('restritiva de usuário desativado mantém linha oculta e sem efeito', async () => {
      const antes = await estado()
      await db.exec("select set_config('fixture.inativo','1',true)")
      expect(await fechar()).toEqual([{ resultado: { status: 'ausente' } }])
      expect(await estado()).toEqual(antes)
    })
    it('preserva constraint manual específica sem relaxar duração direta', async () => {
      const antes = await estado()
      if (destino === 'DEV') {
        await erro(() => fechar(null, true), '23514')
        expect(await estado()).toEqual(antes)
      } else {
        expect(await fechar(null, true)).toEqual([{ resultado: { status: 'fechado' } }])
        expect((await estado()).recebimentos[0]).toMatchObject({ tempo_correcao_manual: true, tempo_manual_inicio: null, tempo_manual_fim: null })
      }
    })
    it('início/fim válidos permanecem aceitos e inválidos revertem ambas escritas', async () => {
      const antes = await estado()
      await erro(() => fechar('texto', true, fim, '2026-12-10T14:00:00Z'), '23514')
      expect(await estado()).toEqual(antes)
      expect(await fechar('texto', true, '2026-12-10T14:00:00Z', fim)).toEqual([{ resultado: { status: 'fechado' } }])
    })
    it('INVOKER, search_path vazio, execute somente authenticated', async () => {
      const meta = await rows(`select prosecdef,proconfig,has_function_privilege('anon',oid,'execute') anon,has_function_privilege('authenticated',oid,'execute') authenticated,has_function_privilege('service_role',oid,'execute') service from pg_proc where oid='${assinatura}'::regprocedure`)
      expect(meta).toEqual([{ prosecdef: false, proconfig: ['search_path=""'], anon: false, authenticated: true, service: false }])
      for (const papel of ['anon', 'service_role']) {
        await db.exec(`reset role;set role ${papel}`)
        await erro(() => fechar(), '42501')
      }
    })
    it('aplicação antiga conserva UPDATE/INSERT e os defaults de pendência', async () => {
      await db.exec(`update public.recebimentos set status='fechado',data_fim='${fim}' where id='${recId}';
        insert into public.recebimento_problemas_pendentes(recebimento_id,descricao) values('${recId}','legado')`)
      const atual = await estado()
      expect(atual.recebimentos[0].status).toBe('fechado')
      expect(atual.problemas[0]).toMatchObject({ descricao: 'legado', resolvido: false, resolvido_em: null, resolvido_por: null })
    })
    it('preflight impede sobrescrever função existente', async () => {
      await db.exec('reset role')
      await erro(() => db.exec(migration), 'P0001')
    })
    it.each([
      'alter table public.recebimentos disable row level security',
      'revoke update on public.recebimentos from authenticated',
      'alter table public.recebimentos alter column timer_segundos_totais type bigint',
      'alter table public.recebimentos drop constraint recebimentos_correcao_manual_consistente',
      'alter table public.recebimento_problemas_pendentes drop constraint recebimento_problemas_pendentes_recebimento_id_fkey',
      "create function public.extra_fixture() returns trigger language plpgsql as $$begin return NEW;end$$;create trigger extra before update on public.recebimentos for each row execute function public.extra_fixture()",
    ])('preflight recusa drift antes de criar função (%s)', async drift => {
      await db.exec(`reset role;drop function ${assinatura};${drift}`)
      await erro(() => db.exec(migration), 'P0001')
      expect(await rows(`select to_regprocedure('${assinatura}')::text funcao`)).toEqual([{ funcao: null }])
    })
    it('contrato de parâmetros inválido não escreve', async () => {
      const antes = await estado()
      for (const [dataFim, segundos] of [[null, 3600], [fim, -1], ['infinity', 3600]]) {
        await erro(() => rows('select public.fechar_recebimento_com_pendencia($1,$2,$3,false,null,null,null)', [recId, dataFim, segundos]), '22023')
        expect(await estado()).toEqual(antes)
      }
    })
    it('não altera sentinela composta SGI', async () => {
      await fechar()
      await db.exec('reset role')
      expect(await rows('select * from sgi_privado.sentinela order by filial')).toEqual([{ filial: 'a', numero: '1' }, { filial: 'b', numero: '1' }])
    })
  })
}
