import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

type Banco = { exec: (sql: string) => Promise<unknown>; query: <T = Record<string, unknown>>(sql: string, args?: unknown[]) => Promise<{ rows: T[] }>; close: () => Promise<void> }
const runtime = process.env.PRANCHETA_PGLITE_RUNTIME
const sql = readFileSync(new URL('../../../supabase/migrations/20261210013734_usuarios_role_status_legados_transacionais.sql', import.meta.url), 'utf8')
const ator = '00000000-0000-4000-8000-000000000001', outroAdmin = '00000000-0000-4000-8000-000000000002'
const alvo = '00000000-0000-4000-8000-000000000003', delegado = '00000000-0000-4000-8000-000000000004'
const protegido = '00000000-0000-4000-8000-000000000005', ausente = '00000000-0000-4000-8000-000000000099'
const perfil = '00000000-0000-4000-8000-000000000010', modulo = '00000000-0000-4000-8000-000000000020'
let db: Banco
const email = (id: string) => id === ator ? 'ator@example.invalid' : id === outroAdmin ? 'outro@example.invalid' : 'delegado@example.invalid'
const role = (valor: string | null = 'superadmin', usuario = alvo, executor = ator, emailAtor: string | null = email(executor)) =>
  db.query('select public.alterar_role_usuario_legado($1,$2,$3,$4,$5,$6) resultado', [executor, emailAtor, usuario, valor, '192.0.2.10', 'fixture-UA'])
const status = (valor: boolean | null = false, usuario = alvo, executor = ator, emailAtor: string | null = email(executor)) =>
  db.query('select public.alterar_status_usuario_legado($1,$2,$3,$4,$5,$6) resultado', [executor, emailAtor, usuario, valor, '192.0.2.10', 'fixture-UA'])
const estado = async () => ({ usuarios: (await db.query('select id,email,role,ativo,updated_at from public.usuarios_permitidos order by id')).rows,
  auditoria: (await db.query('select * from public.auditoria_acessos order by created_at,id')).rows })

describe.skipIf(!runtime || !existsSync(runtime))('CON-001 role/status: RPCs reais em PGlite, sem Auth/DB/provedor externo', () => {
  beforeAll(async () => {
    const { PGlite } = await import(/* @vite-ignore */ pathToFileURL(runtime!).href)
    db = new PGlite() as Banco
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
      create table public.usuarios_permitidos(id uuid primary key,email text not null unique,role text not null check(role in ('user','superadmin')),ativo boolean not null,updated_at timestamptz default now());
      create table public.auditoria_acessos(id uuid primary key default gen_random_uuid(),acao text not null,email text,ip text,user_agent text,metadata jsonb,created_at timestamptz not null default now());
      create table public.app_perfis_acesso(id uuid primary key,chave text not null unique,ativo boolean not null);
      create table public.app_modulos(id uuid primary key,chave text not null unique,ativo boolean not null,publico boolean not null,somente_superadmin boolean not null);
      create table public.app_usuarios_perfis(usuario_id uuid primary key references public.usuarios_permitidos(id) on delete cascade,perfil_id uuid not null references public.app_perfis_acesso(id));
      create table public.app_permissoes_perfil(perfil_id uuid references public.app_perfis_acesso(id),modulo_id uuid references public.app_modulos(id),permitido boolean not null,primary key(perfil_id,modulo_id));
      create table public.app_permissoes_usuario(usuario_id uuid references public.usuarios_permitidos(id),modulo_id uuid references public.app_modulos(id),permitido boolean not null,primary key(usuario_id,modulo_id));
      alter table public.usuarios_permitidos enable row level security;alter table public.auditoria_acessos enable row level security;
      grant select,insert,update,delete on all tables in schema public to service_role;
      -- Cláusulas do trigger real conferidas MCP DEV/PROD; identidades substituídas
      -- explicitamente por fixtures. Não é cópia de identidades protegidas reais.
      create function public.validar_superadmin_ativo() returns trigger language plpgsql as $$declare superadmin_count integer;begin
        if TG_OP='DELETE' then
          select count(*) into superadmin_count from public.usuarios_permitidos where role='superadmin' and ativo and id<>OLD.id;
          if superadmin_count=0 then raise exception 'Não é permitido remover o último superadmin ativo';end if;return OLD;
        elsif TG_OP='UPDATE' then
          if OLD.role='superadmin' and OLD.ativo then
            if not NEW.ativo or NEW.role<>'superadmin' then
              select count(*) into superadmin_count from public.usuarios_permitidos where role='superadmin' and ativo and id<>OLD.id;
              if superadmin_count=0 then raise exception 'Não é permitido desativar ou alterar o último superadmin ativo';end if;
            end if;
          end if;
          if OLD.email in ('protegido@example.invalid','protegido2@example.invalid') and not NEW.ativo then raise exception 'Não é permitido desativar os superadmins iniciais';end if;
          return NEW;
        end if;return NEW;
      end$$;
      create trigger trigger_validar_superadmin_ativo before delete or update on public.usuarios_permitidos for each row execute function public.validar_superadmin_ativo();
      create function public.updated_at_fixture() returns trigger language plpgsql as $$begin NEW.updated_at=now();return NEW;end$$;
      create trigger updated_at before update on public.usuarios_permitidos for each row execute function public.updated_at_fixture();
      create function public.falha_usuario_fixture() returns trigger language plpgsql as $$begin if current_setting('test.falha_update',true)='1' then raise exception using errcode='P0097',message='update_indisponivel';end if;return NEW;end$$;
      create trigger falha_usuario before update on public.usuarios_permitidos for each row execute function public.falha_usuario_fixture();
      create function public.falha_audit_fixture() returns trigger language plpgsql as $$begin if current_setting('test.falha_audit',true)='1' then raise exception using errcode='P0098',message='audit_indisponivel';end if;return NEW;end$$;
      create trigger falha_audit before insert on public.auditoria_acessos for each row execute function public.falha_audit_fixture();`)
    await db.exec(sql)
  })
  beforeEach(async () => {
    await db.exec(`reset role;select set_config('test.falha_update','0',false);select set_config('test.falha_audit','0',false);
      truncate public.usuarios_permitidos,public.auditoria_acessos,public.app_usuarios_perfis,public.app_permissoes_usuario,public.app_permissoes_perfil,public.app_perfis_acesso,public.app_modulos cascade;
      insert into public.usuarios_permitidos(id,email,role,ativo) values
        ('${ator}','ator@example.invalid','superadmin',true),('${outroAdmin}','outro@example.invalid','superadmin',true),
        ('${alvo}','alvo@example.invalid','user',true),('${delegado}','delegado@example.invalid','user',true),('${protegido}','protegido@example.invalid','user',true);
      insert into public.app_perfis_acesso values('${perfil}','delegado',true);
      insert into public.app_modulos values('${modulo}','superadmin_usuarios',true,false,false);
      insert into public.app_usuarios_perfis values('${delegado}','${perfil}');
      insert into public.app_permissoes_perfil values('${perfil}','${modulo}',true);
      set role service_role;`)
  })
  afterAll(async () => { await db?.close() })

  it('instala sem schema C; RPCs INVOKER, search_path vazio e execução só serviço', async () => {
    expect((await db.query("select to_regnamespace('permissoes_privado') n")).rows[0].n).toBeNull()
    const funcoes = (await db.query<{ prosecdef: boolean; proconfig: string[]; anon: boolean; authenticated: boolean; service: boolean }>(`select p.prosecdef,p.proconfig,
      has_function_privilege('anon',p.oid,'execute') anon,has_function_privilege('authenticated',p.oid,'execute') authenticated,
      has_function_privilege('service_role',p.oid,'execute') service from pg_proc p where p.proname in ('alterar_role_usuario_legado','alterar_status_usuario_legado')`)).rows
    expect(funcoes).toHaveLength(2)
    for (const f of funcoes) { expect(f.prosecdef).toBe(false); expect(f.proconfig).toEqual(['search_path=""']); expect([f.anon,f.authenticated,f.service]).toEqual([false,false,true]) }
  })
  it('role e auditoria mantêm ação, ator, contexto e metadata legados', async () => {
    await role()
    const e = await estado()
    expect(e.usuarios.find(u => u.id===alvo)?.role).toBe('superadmin')
    expect(e.auditoria).toHaveLength(1)
    expect(e.auditoria[0]).toMatchObject({ acao: 'ROLE_ALTERADA', email: 'ator@example.invalid', ip: '192.0.2.10', user_agent: 'fixture-UA', metadata: {
      usuario_alvo: 'alvo@example.invalid', usuario_alvo_id: alvo, role_anterior: 'user', role_nova: 'superadmin',
    } })
  })
  it.each([false,true])('status %s e auditoria mantêm metadata sem acrescentar campo', async ativo => {
    await status(ativo)
    const e = await estado()
    expect(e.usuarios.find(u => u.id===alvo)?.ativo).toBe(ativo)
    expect(e.auditoria[0]).toMatchObject({ acao: ativo?'USUARIO_DESBLOQUEADO':'USUARIO_BLOQUEADO', email:'ator@example.invalid', metadata:{usuario_alvo:'alvo@example.invalid',usuario_alvo_id:alvo,role_anterior:'user'} })
    expect(Object.keys(e.auditoria[0].metadata as object).sort()).toEqual(['role_anterior','usuario_alvo','usuario_alvo_id'])
  })
  it.each(['role','status'] as const)('%s: erro de auditoria reverte valor e updated_at', async tipo => {
    const antes = await estado(); await db.exec("select set_config('test.falha_audit','1',false)")
    await expect(tipo==='role'?role():status()).rejects.toMatchObject({ code:'P0098' })
    expect(await estado()).toEqual(antes)
  })
  it.each(['role','status'] as const)('%s: erro da mutação não grava auditoria', async tipo => {
    const antes = await estado(); await db.exec("select set_config('test.falha_update','1',false)")
    await expect(tipo==='role'?role():status()).rejects.toMatchObject({ code:'P0097' })
    expect(await estado()).toEqual(antes)
  })
  it.each(['role','status'] as const)('%s: ator inativo, ausente ou email forjado não altera alvo', async tipo => {
    const operar = tipo==='role'?() => role('superadmin',alvo,ator,'forjado@example.invalid'):() => status(false,alvo,ator,'forjado@example.invalid')
    const antes = await estado(); await expect(operar()).rejects.toMatchObject({code:'42501'}); expect(await estado()).toEqual(antes)
    await expect(tipo==='role'?role('superadmin',alvo,ausente):status(false,alvo,ausente)).rejects.toMatchObject({code:'42501'})
    await db.exec(`update public.usuarios_permitidos set ativo=false where id='${ator}'`)
    await expect(tipo==='role'?role():status()).rejects.toMatchObject({code:'42501'})
    expect((await estado()).auditoria).toEqual([])
  })
  it.each(['role','status'] as const)('%s: alvo ausente mantém erro identificável', async tipo => {
    await expect(tipo==='role'?role('user',ausente):status(false,ausente)).rejects.toMatchObject({code:'P0002',message:'usuario_administracao_nao_encontrado'})
  })
  it.each(['anon','authenticated'])('papel %s não executa nenhuma das RPCs', async papel => {
    const antes=await estado();await db.exec(`set role ${papel}`)
    await expect(role()).rejects.toMatchObject({code:'42501'})
    await expect(status()).rejects.toMatchObject({code:'42501'})
    await db.exec('reset role;set role service_role')
    expect(await estado()).toEqual(antes)
  })
  it('delegado com perfil pode alterar status de usuário comum, mas não role', async () => {
    await status(false,alvo,delegado)
    await expect(role('superadmin',alvo,delegado)).rejects.toMatchObject({code:'42501'})
    expect((await estado()).auditoria).toHaveLength(1)
  })
  it.each([ator,delegado])('delegado não altera status de superadmin/próprio %s', async usuario => {
    await expect(status(false,usuario,delegado)).rejects.toMatchObject({code:'42501'})
    expect((await estado()).auditoria).toEqual([])
  })
  it('deny individual prevalece sobre perfil; allow individual dispensa perfil', async () => {
    await db.exec(`insert into public.app_permissoes_usuario values('${delegado}','${modulo}',false)`)
    await expect(status(false,alvo,delegado)).rejects.toMatchObject({code:'42501'})
    await db.exec(`update public.app_permissoes_usuario set permitido=true;delete from public.app_usuarios_perfis where usuario_id='${delegado}'`)
    await status(false,alvo,delegado)
    expect((await estado()).auditoria).toHaveLength(1)
  })
  it.each(['modulo_inativo','somente_superadmin','perfil_inativo','sem_concessao'])('delegado negado: %s', async caso => {
    if(caso==='modulo_inativo') await db.exec('update public.app_modulos set ativo=false')
    if(caso==='somente_superadmin') await db.exec('update public.app_modulos set somente_superadmin=true')
    if(caso==='perfil_inativo') await db.exec('update public.app_perfis_acesso set ativo=false')
    if(caso==='sem_concessao') await db.exec('delete from public.app_permissoes_perfil')
    await expect(status(false,alvo,delegado)).rejects.toMatchObject({code:'42501'})
  })
  it('módulo público mantém acesso delegado mesmo com exceção negativa', async () => {
    await db.exec(`update public.app_modulos set publico=true;insert into public.app_permissoes_usuario values('${delegado}','${modulo}',false)`)
    await status(false,alvo,delegado)
  })
  it('superadmin conserva bypass do módulo inativo/ausente; status delegado recusa módulo ausente', async () => {
    await db.exec('delete from public.app_permissoes_perfil;delete from public.app_modulos')
    await status(false)
    await expect(status(true,alvo,delegado)).rejects.toMatchObject({code:'42501'})
    expect((await estado()).auditoria).toHaveLength(1)
  })
  it('status revalida perfil/exceção atuais e não aceita autorização antiga de preflight', async () => {
    await db.exec(`update public.app_permissoes_perfil set permitido=false`)
    await expect(status(false,alvo,delegado)).rejects.toMatchObject({code:'42501'})
    expect((await estado()).auditoria).toEqual([])
  })
  it.each(['role','status'] as const)('%s conserva contagem mais restritiva para superadmin inativo', async tipo => {
    await db.exec(`update public.usuarios_permitidos set role='user' where id='${outroAdmin}';update public.usuarios_permitidos set role='superadmin',ativo=false where id='${alvo}'`)
    await expect(tipo==='role'?role('user'):status(false)).rejects.toMatchObject({message:'usuario_administracao_ultimo_superadmin'})
  })
  it('proteção sequencial cruzada role/status conserva um superadmin; não simula sessões concorrentes', async () => {
    await role('user',outroAdmin)
    await expect(status(false,ator)).rejects.toMatchObject({message:'usuario_administracao_ultimo_superadmin'})
    expect((await estado()).auditoria).toHaveLength(1)
  })
  it('trigger protegido continua rejeitando status sem auditoria nem regra nova de role', async () => {
    await expect(status(false,protegido)).rejects.toMatchObject({code:'P0001',message:'Não é permitido desativar os superadmins iniciais'})
    await role('superadmin',protegido); await role('user',protegido)
    expect((await estado()).auditoria).toHaveLength(2)
  })
  it('superadmin conserva alteração própria quando há outro ativo; repetição sem CAS gera outro evento', async () => {
    await status(true,ator);await status(true,ator)
    expect((await estado()).auditoria).toHaveLength(2)
  })
  it('role conserva rebaixamento próprio quando há outro superadmin; próxima chamada revalida ator', async () => {
    await role('user',ator)
    await expect(role()).rejects.toMatchObject({code:'42501'})
    expect((await estado()).auditoria).toHaveLength(1)
  })
  it('alteração sucessiva usa metadata atual sob lock, sem exigir revisão do preflight', async () => {
    await role('superadmin')
    await status(false)
    expect((await estado()).auditoria.find(a=>a.acao==='USUARIO_BLOQUEADO')?.metadata).toMatchObject({role_anterior:'superadmin'})
  })
  it.each(['role','status'] as const)('%s recusa valor nulo ou inválido sem efeitos', async tipo => {
    const antes=await estado()
    await expect(tipo==='role'?role('administrador'):status(null)).rejects.toMatchObject({code:'22023'})
    expect(await estado()).toEqual(antes)
  })
  it('parâmetros obrigatórios nulos não criam auditoria', async () => {
    const antes=await estado()
    await expect(role(null)).rejects.toMatchObject({code:'22023'})
    await expect(db.query('select public.alterar_role_usuario_legado(null,$1,$2,$3,$4,$5)',['ator@example.invalid',alvo,'user','unknown','unknown'])).rejects.toMatchObject({code:'22023'})
    await expect(db.query('select public.alterar_status_usuario_legado($1,$2,null,$3,$4,$5)',[ator,'ator@example.invalid',false,'unknown','unknown'])).rejects.toMatchObject({code:'22023'})
    expect(await estado()).toEqual(antes)
  })
  it.each(['role','status'] as const)('%s: email do ator conserva regex ECMAScript, limite255 e unidades UTF-16', async tipo => {
    const operar=(valor:string|null) => tipo==='role'?role('superadmin',alvo,ator,valor):status(false,alvo,ator,valor)
    const valido='😀'.repeat(120)+'a'.repeat(5)+'@x.invalid'
    expect(valido.length).toBe(255)
    await db.query('update public.usuarios_permitidos set email=$1 where id=$2',[valido,ator])
    await operar(valido)
    for(const invalido of [valido+'a','sem-arroba','x@y','x@@y.invalid','x\uFEFF@y.invalid','x\u00A0@y.invalid','x\n@y.invalid']){
      await db.query('update public.usuarios_permitidos set email=$1 where id=$2',[invalido,ator])
      const antes=await estado()
      await expect(operar(invalido)).rejects.toMatchObject({code:'22023',message:'usuario_administracao_auditoria_invalida'})
      expect(await estado()).toEqual(antes)
    }
    await expect(operar(null)).rejects.toMatchObject({code:'42501'})
  })
  it.each(['role','status'] as const)('%s: metadata rasa compacta preserva escapes/astral e limite2048 de JSON.stringify', async tipo => {
    const metadata=(targetEmail:string) => ({usuario_alvo:targetEmail,usuario_alvo_id:alvo,role_anterior:'user',...(tipo==='role'?{role_nova:'superadmin'}:{})})
    const seed='aspas " barra \\ controles \b\t\n\f\r\u0001 astral 😀'
    const targetEmail=seed+'a'.repeat(2048-JSON.stringify(metadata(seed)).length)
    expect(JSON.stringify(metadata(targetEmail)).length).toBe(2048)
    await db.query('update public.usuarios_permitidos set email=$1 where id=$2',[targetEmail,alvo])
    if(tipo==='role')await role();else await status()
    expect((await estado()).auditoria[0].metadata).toEqual(metadata(targetEmail))
    // Restaura somente a fixture para repetir a mesma operação com2049 unidades.
    await db.query("update public.usuarios_permitidos set email=$1,role='user',ativo=true where id=$2",[targetEmail+'a',alvo])
    const antes=await estado()
    await expect(tipo==='role'?role():status()).rejects.toMatchObject({code:'22023',message:'usuario_administracao_auditoria_invalida'})
    expect(await estado()).toEqual(antes)
  })
  it('rollback explícito reverte também auditoria; ambas RPCs usam mutex comum antes dos locks ordenados', async () => {
    const antes=await estado();await db.exec('begin');await role();await status();await db.exec('rollback')
    expect(await estado()).toEqual(antes)
    const corpos=(await db.query<{prosrc:string}>("select prosrc from pg_proc where proname in ('alterar_role_usuario_legado','alterar_status_usuario_legado')")).rows
    expect(corpos).toHaveLength(2)
    for(const {prosrc} of corpos){expect(prosrc).toContain("hashtextextended('lebebe:con001:role-status',0)");expect(prosrc.indexOf('pg_advisory_xact_lock')).toBeLessThan(prosrc.indexOf('order by u.id for update'))}
  })
})
