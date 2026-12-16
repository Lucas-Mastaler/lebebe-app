import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { criarSnapshotFinalizacao, type SnapshotFinalizacao } from './preparar-finalizacao-local'
type Banco = { exec: (sql: string) => Promise<unknown>; query: <T = Record<string, unknown>>(sql: string, args?: unknown[]) => Promise<{ rows: T[] }>; close: () => Promise<void> }
const runtime = process.env.PRANCHETA_PGLITE_RUNTIME
const recId='00000000-0000-4000-8000-000000000101',authId='00000000-0000-4000-8000-000000000102'
const nf='00000000-0000-4000-8000-000000000103',ni='00000000-0000-4000-8000-000000000104',item='00000000-0000-4000-8000-000000000105',vol='00000000-0000-4000-8000-000000000106'
const assinatura='public.finalizar_recebimento_local_validado(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text,jsonb)'
const migration=readFileSync('supabase/migrations/20261210165622_recebimento_finalizacao_snapshot_local.sql','utf8')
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

// Metadados DEV/PROD MCP RO desta frente; Auth/Matic são SOMENTE fixtures.
// Sem usuário real, whitelist copiada, HTTP, serviço remoto ou fixture comercial.
const dominio=`
 create table public.nfe(id uuid primary key,numero_nf text,peso_total numeric,volumes_total integer,is_os boolean);
 create table public.nfe_assistencias(id uuid primary key,nfe_id uuid references public.nfe on delete cascade,os_oc_numero text);
 create table public.nfe_itens(id uuid primary key,nfe_id uuid references public.nfe on delete cascade,codigo_produto text,descricao text,quantidade integer);
 create table public.recebimento_nfes(recebimento_id uuid references public.recebimentos on delete cascade,nfe_id uuid references public.nfe on delete cascade,primary key(recebimento_id,nfe_id));
 create table public.recebimento_itens(id uuid primary key,recebimento_id uuid not null references public.recebimentos on delete cascade,nfe_item_id uuid not null references public.nfe_itens on delete cascade,volumes_previstos_total integer not null default0,volumes_recebidos_total integer not null default0,divergencia_tipo text check(divergencia_tipo in('faltou','sobrou','avaria') or divergencia_tipo is null),divergencia_obs text,volumes_por_item integer not null default1,corredor_final text,nivel_final text,prateleira_final text);
 create table public.recebimento_item_volumes(id uuid primary key,recebimento_item_id uuid not null references public.recebimento_itens on delete cascade,volume_numero integer not null,qtd_prevista integer not null default0,qtd_recebida integer not null default0,unique(recebimento_item_id,volume_numero));
 create table public.recebimento_os(id uuid primary key,recebimento_id uuid references public.recebimentos on delete cascade,os_numero text,volumes_previstos integer,volumes_recebidos integer,divergencia_tipo text,divergencia_obs text);
 create table public.recebimento_pausas(id uuid primary key,recebimento_id uuid not null references public.recebimentos,ultima_atividade timestamptz not null,inicio_pausa timestamptz not null,fim_pausa timestamptz not null,duracao_pausa_segundos integer not null check(duracao_pausa_segundos>0),status text not null default 'pendente' check(status in('pendente','revisado')),decisao text check(decisao is null or decisao in('trabalhando','pausado','editado')),periodo_trabalhado_inicio timestamptz,periodo_trabalhado_fim timestamptz,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(recebimento_id,ultima_atividade),check(fim_pausa>inicio_pausa and inicio_pausa>=ultima_atividade),check((status='pendente' and decisao is null) or (status='revisado' and decisao is not null)),check(decisao is distinct from 'editado' or(periodo_trabalhado_inicio is not null and periodo_trabalhado_fim is not null and periodo_trabalhado_fim>periodo_trabalhado_inicio and periodo_trabalhado_inicio>=inicio_pausa and periodo_trabalhado_fim<=fim_pausa)));
 create table public.matic_sku(codigo_produto text primary key,descricao text not null default '',ativo boolean not null default true,volumes_por_item integer not null default1,corredor_sugerido text,nivel_sugerido text,ref_meia text,ref_inteira text,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),prateleira_sugerida text);
`.replaceAll('default0','default 0').replaceAll('default1','default 1')
function snapshotBase(): SnapshotFinalizacao {
 const s=criarSnapshotFinalizacao()
 s.recebimento=[{data_inicio:'2026-12-10T14:00:00Z',status:'aberto',timer_rodando:false,timer_segundos_totais:3600,timer_ultima_acao:null,ultima_atividade_conferencia:null}]
 s.links=[{nfe_id:nf,nfe:{is_os:false,numero_nf:'001',volumes_total:2,nfe_assistencias:[]}}]
 s.itens=[{id:item,nfe_item_id:ni,volumes_previstos_total:2,volumes_recebidos_total:0,divergencia_tipo:null}]
 s.volumes=[{id:vol,recebimento_item_id:item,volume_numero:1,qtd_prevista:2,qtd_recebida:2}]
 s.classificacao_itens=[{id:ni,nfe_id:nf,codigo_produto:'00042',descricao:'Armario',quantidade:1}]
 s.classificacao_sku=[{ref_meia:'00042',ref_inteira:null}]
 s.aprendizado=[{nfe_item_id:ni,volumes_por_item:2,corredor_final:'C',nivel_final:'N',prateleira_final:'P',nfe_itens:{codigo_produto:'00042'}}]
 s.nfes=[{nfe:{numero_nf:'001',peso_total:10,volumes_total:2}}]
 s.totais=[{volumes_recebidos_total:0}]
 return s
}
for(const destino of ['DEV','PROD'] as const) describe.skipIf(!runtime||!existsSync(runtime))(`Finalização snapshot shape ${destino} PG17.5 isolado`,()=>{
 let db:Banco,s:SnapshotFinalizacao,canonicalHash:unknown
 const rows=async<T=Record<string,unknown>>(sql:string,args:unknown[]=[]) => (await db.query<T>(sql,args)).rows
 const fechar=(snapshot:unknown=s,manual=false)=>rows<{r:{status:string}}>('select public.finalizar_recebimento_local_validado($1,$2,$3,$4,$5,$6,$7,$8) r',[recId,'2026-12-10T15:00:00Z',3600,manual,null,null,'pendencia',snapshot])
 async function estado(){await db.exec('reset role');const data={};for(const t of ['recebimentos','recebimento_itens','recebimento_item_volumes','matic_sku','recebimento_problemas_pendentes','recebimento_pausas'])Object.assign(data,{[t]:await rows(`select * from public.${t} order by 1`)});await db.exec('set role authenticated');return data}
 async function falha(code:string,call=()=>fechar()){await db.exec('savepoint falha');try{await expect(call()).rejects.toMatchObject({code})}finally{await db.exec('rollback to falha;release falha')}}
 beforeAll(async()=>{const{PGlite}=await import(/* @vite-ignore */pathToFileURL(runtime!).href);db=new PGlite() as Banco;expect((await rows("select current_setting('server_version_num') n"))[0].n).toBe('170005');await db.exec(estrutura(destino));await db.exec(dominio);for(const t of ['nfe','nfe_assistencias','nfe_itens','recebimento_nfes','recebimento_itens','recebimento_item_volumes','recebimento_os','recebimento_pausas','matic_sku'])await db.exec(`alter table public.${t} enable row level security;grant select,insert,update,delete on public.${t} to authenticated;create policy fixture on public.${t} to authenticated using(public.is_matic_user()) with check(public.is_matic_user());`);await db.exec(readFileSync('supabase/migrations/20261210124444_recebimento_fechamento_com_pendencia.sql','utf8'));canonicalHash=(await rows("select md5(pg_get_functiondef('public.fechar_recebimento_com_pendencia(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text)'::regprocedure)) hash"))[0].hash;await db.exec(migration)},30000)
 afterAll(async()=>db?.close())
 beforeEach(async()=>{await db.exec(`begin;update public.recebimentos set data_inicio='2026-12-10T14:00:00Z',timer_rodando=false,timer_segundos_totais=3600,timer_ultima_acao=null where id='${recId}';insert into public.nfe values('${nf}','001',10,2,false);insert into public.nfe_itens values('${ni}','${nf}','00042','Armario',1);insert into public.recebimento_nfes values('${recId}','${nf}');insert into public.recebimento_itens values('${item}','${recId}','${ni}',2,0,null,null,2,'C','N','P');insert into public.recebimento_item_volumes values('${vol}','${item}',1,2,2);insert into public.matic_sku(codigo_produto,ref_meia,corredor_sugerido) values('interno','00042','antigo');set local request.jwt.claims='{"email":"fixture@example.invalid"}';set local role authenticated;`);s=snapshotBase()})
 afterEach(async()=>db.exec('rollback'))
 it('confirma cache+SKU+timer+fecho+pendência na mesma transação',async()=>{expect((await fechar())[0].r).toEqual({status:'fechado'});const a=await estado() as Record<string,Array<Record<string,unknown>>>;expect(a.recebimentos[0]).toMatchObject({status:'fechado',timer_segundos_totais:3600,timer_rodando:false});expect(a.recebimento_itens[0].volumes_recebidos_total).toBe(2);expect(a.matic_sku[0]).toMatchObject({codigo_produto:'interno',ref_meia:'42',corredor_sugerido:'C',nivel_sugerido:'N',prateleira_sugerida:'P',volumes_por_item:2});expect(a.recebimento_problemas_pendentes).toHaveLength(1)})
 for(const[t,change]of [['recebimentos',"timer_segundos_totais=3601"],['recebimento_itens',"divergencia_tipo='avaria'"],['recebimento_item_volumes','qtd_recebida=1'],['nfe',"numero_nf='002'"],['nfe_itens',"codigo_produto='43'"],['recebimento_nfes',null],['matic_sku',"ref_meia='43'"]] as const)it(`CAS ${t} protege o plano sem qualquer escrita`,async()=>{await db.exec('reset role');await db.exec(change?`update public.${t} set ${change}`:`delete from public.${t}`);await db.exec('set role authenticated');const before=await estado();await falha('40001');expect(await estado()).toEqual(before)})
 for(const[t,event]of [['recebimento_itens','update'],['matic_sku','insert or update'],['recebimentos','update'],['recebimento_problemas_pendentes','insert']] as const)it(`falha em ${t} reverte inclusive escritas anteriores`,async()=>{await db.exec(`reset role;create function public.falhar()returns trigger language plpgsql as $$begin raise exception using errcode='23514',message='fixture';end$$;create trigger falha before ${event} on public.${t} for each row execute function public.falhar();set role authenticated;`);const before=await estado();await falha('23514');expect(await estado()).toEqual(before)})
 for(const[t,event]of [['recebimento_itens','update'],['matic_sku','insert or update'],['recebimento_problemas_pendentes','insert']] as const)it(`zero-row ${t} não confirma fechamento`,async()=>{await db.exec(`reset role;create function public.ignorar()returns trigger language plpgsql as $$begin return null;end$$;create trigger ignorar before ${event} on public.${t} for each row execute function public.ignorar();set role authenticated;`);const before=await estado();await falha('42501');expect(await estado()).toEqual(before)})
 it('INSERT referência fantasma detectado pelo snapshot',async()=>{await db.exec("insert into public.matic_sku(codigo_produto,ref_meia)values('fantasma','42')");const before=await estado();await falha('40001');expect(await estado()).toEqual(before)})
 it('falsos/extra/missing snapshots não são autorização',async()=>{await falha('22023',()=>fechar(null));await falha('22023',()=>fechar({...s,extra:[]}));const{totais:_,...faltando}=s;void _;await falha('22023',()=>fechar(faltando))})
 it('DTO já fechado e ausente preservados sem efeitos',async()=>{await db.exec("update public.recebimentos set status='cancelado'");const before=await estado();expect((await fechar())[0].r).toEqual({status:'ja_fechado'});expect(await estado()).toEqual(before)})
 it('sem Matic não entra na transação',async()=>{await db.exec("set local request.jwt.claims='{}'");await falha('42501')})
 for(const role of ['anon','service_role'])it(`${role} não executa RPC`,async()=>{await db.exec(`reset role;set local role ${role}`);await falha('42501')})
 it('constraint manual divergente é preservada com rollback',async()=>{if(destino==='DEV'){const before=await estado();await falha('23514',()=>fechar(s,true));expect(await estado()).toEqual(before)}else expect((await fechar(s,true))[0].r.status).toBe('fechado')})
 it('ACL/INVOKER/search_path e canônica aplicada não mudam',async()=>{await db.exec('reset role');const a=await rows("select p.prosecdef,p.proconfig,has_function_privilege('authenticated',p.oid,'EXECUTE') app,has_function_privilege('anon',p.oid,'EXECUTE') anon,has_function_privilege('service_role',p.oid,'EXECUTE') service from pg_proc p where p.oid=$1::regprocedure",[assinatura]);expect(a[0]).toMatchObject({prosecdef:false,app:true,anon:false,service:false});const b=await rows("select md5(pg_get_functiondef('public.fechar_recebimento_com_pendencia(uuid,timestamptz,integer,boolean,timestamptz,timestamptz,text)'::regprocedure)) hash");expect(b[0].hash).toBe(canonicalHash)})
 it('duas chamadas não reaplicam aprendizado nem pendência',async()=>{await fechar();const before=await estado();expect((await fechar())[0].r.status).toBe('ja_fechado');expect(await estado()).toEqual(before)})
 it('snapshot com campo timestamp equivalente UTC preserva microssegundos',async()=>{await db.exec("update public.recebimentos set timer_ultima_acao='2026-12-10T14:00:00.123456Z'");s.recebimento[0].timer_ultima_acao='2026-12-10T11:00:00.123456-03:00';expect((await fechar())[0].r.status).toBe('fechado')})
 it('diferença de um microssegundo não é perdida pelo CAS',async()=>{await db.exec("update public.recebimentos set timer_ultima_acao='2026-12-10T14:00:00.123456Z'");s.recebimento[0].timer_ultima_acao='2026-12-10T14:00:00.123457Z';const before=await estado();await falha('40001');expect(await estado()).toEqual(before)})
 it('estado estranho em linha, nulidade e campo extra são recusados',async()=>{const before=await estado();s.itens[0]={...s.itens[0],volumes_recebidos_total:9};await falha('40001');expect(await estado()).toEqual(before)})
 for(const code of ['00042','\u00a00042\ufeff','\u168000042\u200a','\u202800042\u2029','000','  ','abc','Ä42','0_42','\u180e00042'])it(`normalização JS integral:${JSON.stringify(code)}`,async()=>{
  await db.query('update public.nfe_itens set codigo_produto=$1',[code]);s.classificacao_itens[0].codigo_produto=code;s.aprendizado[0].nfe_itens.codigo_produto=code;
  const norm=code.trim().replace(/^0+/,'')||'0';await fechar();await db.exec('reset role');const learned=await rows<{codigo_produto:string;ref_meia:string}>('select codigo_produto,ref_meia from public.matic_sku where ref_meia=$1',[norm]);expect(learned).toHaveLength(1);expect(learned[0].codigo_produto).toBe(norm==='42'?'interno':norm)
 })
 it('ref_inteira não substitui ref_meia na seleção de aprendizado',async()=>{await db.exec("update public.matic_sku set ref_meia='99',ref_inteira='42'");s.classificacao_sku=[{ref_meia:'99',ref_inteira:'42'}];await fechar();await db.exec('reset role');expect(await rows("select codigo_produto from public.matic_sku where ref_meia='42'")).toEqual([{codigo_produto:'42'}])})
 it('campos falsy não limpam sugestões existentes',async()=>{await db.exec("update public.recebimento_itens set volumes_por_item=0,corredor_final='',nivel_final=null,prateleira_final='' ");s.aprendizado[0]={...s.aprendizado[0],volumes_por_item:0,corredor_final:'',nivel_final:null,prateleira_final:''};await fechar();await db.exec('reset role');expect((await rows('select volumes_por_item,corredor_sugerido from public.matic_sku'))[0]).toEqual({volumes_por_item:1,corredor_sugerido:'antigo'})})
 it('refs duplicadas permanecem permitidas sem critério novo de desempate',async()=>{await db.exec("insert into public.matic_sku(codigo_produto,ref_meia)values('outro','42')");s.classificacao_sku.push({ref_meia:'42',ref_inteira:null});await fechar();await db.exec('reset role');const winners=await rows<{codigo_produto:string}>("select codigo_produto from public.matic_sku where corredor_sugerido='C'");expect(winners).toHaveLength(1);expect(['interno','outro']).toContain(winners[0].codigo_produto)})
 it('falha no segundo upsert também reverte primeiro SKU e cache',async()=>{s.aprendizado.push(structuredClone(s.aprendizado[0]));await db.exec(`reset role;insert into public.recebimento_itens select '00000000-0000-4000-8000-000000000107',recebimento_id,nfe_item_id,volumes_previstos_total,volumes_recebidos_total,divergencia_tipo,divergencia_obs,volumes_por_item,corredor_final,nivel_final,prateleira_final from public.recebimento_itens;create sequence public.calls;grant all on public.calls to authenticated;create function public.segunda()returns trigger language plpgsql as $$begin if nextval('public.calls')>=3 then raise exception using errcode='23514',message='segunda';end if;return new;end$$;create trigger segunda before insert or update on public.matic_sku for each row execute function public.segunda();set role authenticated;`);s.itens.push({...s.itens[0],id:'00000000-0000-4000-8000-000000000107'});s.totais.push({volumes_recebidos_total:0});const before=await estado();await falha('23514');expect(await estado()).toEqual(before)})

 it('pausa revisada persistida participa integralmente do CAS',async()=>{await db.exec(`insert into public.recebimento_pausas(id,recebimento_id,ultima_atividade,inicio_pausa,fim_pausa,duracao_pausa_segundos,status,decisao)values('${vol}','${recId}','2026-12-10T13:00:00Z','2026-12-10T13:05:00Z','2026-12-10T13:30:00Z',1500,'revisado','trabalhando')`);s.pausas=(await rows<{r:SnapshotFinalizacao['pausas'][number]}>('select to_jsonb(p) r from public.recebimento_pausas p')).map(x=>x.r);await db.exec("update public.recebimento_pausas set decisao='pausado'");const before=await estado();await falha('40001');expect(await estado()).toEqual(before)})
 it('cache normal com RLS UPDATEzero não confirma nem aprende SKU',async()=>{await db.exec('reset role;create policy negar_update on public.recebimento_itens as restrictive for update to authenticated using(false);set role authenticated');const before=await estado();await falha('42501');expect(await estado()).toEqual(before)})
 it('SKU com RLS INSERTnegado reverte o cache já corrigido',async()=>{await db.exec('reset role;create policy negar_insert on public.matic_sku as restrictive for insert to authenticated with check(false);set role authenticated');const before=await estado();await falha('42501');expect(await estado()).toEqual(before)})
 it('item OS ligado mantém cache original e tracking OS participa do CAS',async()=>{await db.exec(`update public.nfe set is_os=true;insert into public.recebimento_os values('${vol}','${recId}','os-nf-001',2,2,null,null)`);s.links[0].nfe!.is_os=true;s.mapeamento_os=[{id:ni,nfe_id:nf}];s.classificacao_itens=[];s.classificacao_sku=[];s.volumes=[];s.os=[{os_numero:'os-nf-001',volumes_previstos:2,volumes_recebidos:2,divergencia_tipo:null,divergencia_obs:null}];await fechar();await db.exec('reset role');expect((await rows('select volumes_recebidos_total n from public.recebimento_itens'))[0].n).toBe(0)})
 it('duplicata antiga do item OS: somente primeiro é excluído do cache normal',async()=>{const second='00000000-0000-4000-8000-000000000107',secondVol='00000000-0000-4000-8000-000000000108';await db.exec(`update public.nfe set is_os=true;insert into public.recebimento_itens select '${second}',recebimento_id,nfe_item_id,2,0,'avaria',null,volumes_por_item,corredor_final,nivel_final,prateleira_final from public.recebimento_itens;insert into public.recebimento_item_volumes values('${secondVol}','${second}',1,2,1)`);s.links[0].nfe!.is_os=true;s.mapeamento_os=[{id:ni,nfe_id:nf}];s.classificacao_itens=[];s.classificacao_sku=[];s.volumes=[{id:secondVol,recebimento_item_id:second,volume_numero:1,qtd_prevista:2,qtd_recebida:1}];s.itens.push({...s.itens[0],id:second,divergencia_tipo:'avaria'});s.aprendizado.push(structuredClone(s.aprendizado[0]));s.divergencias=[{nfe_item_id:ni,divergencia_tipo:'avaria',divergencia_obs:null}];s.codigos_divergencias=[{id:ni,codigo_produto:'00042'}];s.totais.push({volumes_recebidos_total:0});await fechar();await db.exec('reset role');expect(await rows('select volumes_recebidos_total n from public.recebimento_itens order by id')).toEqual([{n:0},{n:1}])})

 it('helper retornando NULL reverte cache/SKU e não confirma sucesso',async()=>{await db.exec(`reset role;create or replace function public.fechar_recebimento_com_pendencia(p_recebimento uuid,p_data_fim timestamptz,p_duracao_segundos integer,p_correcao_manual boolean,p_manual_inicio timestamptz,p_manual_fim timestamptz,p_problema text)returns jsonb language sql security invoker set search_path='' as $$select null::jsonb$$;set role authenticated;`);const before=await estado();await falha('42501');expect(await estado()).toEqual(before)})
 it('projeção escalar contém mais de10000itens semcap e não é SETOF',async()=>{await db.exec(`insert into public.nfe_itens select gen_random_uuid(),'${nf}','x','Extra',1 from generate_series(1,10001)`);const data=await rows<{n:number}>("select jsonb_array_length(public.ler_dados_finalizacao_recebimento($1,'classificacao_itens',null)) n",[recId]);expect(data[0].n).toBe(10002);await db.exec('reset role');expect((await rows("select proretset from pg_proc where oid='public.ler_dados_finalizacao_recebimento(uuid,text,uuid)'::regprocedure"))[0].proretset).toBe(false)})
 it('projeção literal fechada e item somente para volumes',async()=>{for(const[key,id]of [['itens',item],['volumes',null],['select * from auth.users',null],[null,null]])await falha('22023',()=>rows('select public.ler_dados_finalizacao_recebimento($1,$2,$3)',[recId,key,id]));expect((await rows<{r:unknown[]}>("select public.ler_dados_finalizacao_recebimento($1,'volumes',$2) r",[recId,'00000000-0000-4000-8000-000000000999']))[0].r).toEqual([])})
 it('reader preserva ACL/Matic/INVOKER sem locks ou DML',async()=>{const before=await estado();await rows("select public.ler_dados_finalizacao_recebimento($1,'aprendizado',null)",[recId]);expect(await estado()).toEqual(before);await db.exec("set local request.jwt.claims='{}'");await falha('42501',()=>rows("select public.ler_dados_finalizacao_recebimento($1,'itens',null)",[recId]));await db.exec('reset role');expect((await rows("select prosecdef,proretset,provolatile,has_function_privilege('anon',oid,'EXECUTE') anon,has_function_privilege('service_role',oid,'EXECUTE') service,has_function_privilege('authenticated',oid,'EXECUTE') app from pg_proc where oid='public.ler_dados_finalizacao_recebimento(uuid,text,uuid)'::regprocedure"))[0]).toMatchObject({prosecdef:false,proretset:false,provolatile:'v',anon:false,service:false,app:true})})

 it('reader interno NULL não se confunde com conjunto vazio no CAS',async()=>{await db.exec(`reset role;create or replace function public.ler_dados_finalizacao_recebimento(p_recebimento uuid,p_leitura text,p_item uuid default null)returns jsonb language sql security invoker set search_path='' as $$select null::jsonb$$;set role authenticated;`);const before=await estado();await falha('22023');expect(await estado()).toEqual(before)})

 for(const invalido of [false,true])it(`outbox na transação Snapshot real: payload inválido=${invalido}`,async()=>{
  await db.exec(`reset role;create function auth.uid()returns uuid language sql as $$select '${authId}'::uuid$$;`)
  await db.exec(readFileSync('supabase/migrations/20261210214022_recebimento_integracoes_duraveis.sql','utf8'))
  await db.exec('set role authenticated')
  const before=await estado()
  const call=()=>rows<{r:{status:string}}>('select public.finalizar_recebimento_com_integracoes($1,$2,$3,$4,$5,$6,$7,$8,$9) r',
   [recId,'2026-12-10T15:00:00Z',3600,false,null,null,'pendencia',s,invalido?{sheets:{}}:{sheets:{valor:1},vps:{valor:2,recebimentoId:recId,finalizadoEm:'2026-12-10T15:00:00Z'},calendar:{valor:3,recebimentoId:recId}}])
  if(invalido){await falha('22023',call);expect(await estado()).toEqual(before)}else{
   expect((await call())[0].r).toEqual({status:'fechado'})
   const after=await estado() as Record<string,Array<Record<string,unknown>>>
   expect(after.recebimentos[0].status).toBe('fechado');expect(after.matic_sku[0].corredor_sugerido).toBe('C')
   expect(after.recebimento_itens[0].volumes_recebidos_total).toBe(2);expect(after.recebimento_problemas_pendentes).toHaveLength(1)
  }
  await db.exec('reset role')
  expect(await rows('select payload from recebimento_integracoes_privado.entregas order by ordem')).toEqual(invalido?[]:[{payload:{valor:1}},{payload:{valor:2,recebimentoId:recId,finalizadoEm:'2026-12-10T15:00:00Z'}},{payload:{valor:3,recebimentoId:recId}}])
 })

})
