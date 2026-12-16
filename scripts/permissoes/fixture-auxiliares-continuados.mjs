// Somente DDL/fixtures fictícias para bancos descartáveis. Nunca é migration.
import {execFileSync}from'node:child_process';import{readFileSync}from'node:fs';
import{pathToFileURL}from'node:url';
export function sqlFixtureAuxiliares(){
 const read=p=>readFileSync(p,'utf8').replaceAll('\r\n','\n');
 const base=execFileSync(process.execPath,['scripts/permissoes/ensaiar-finalizacao-continuada.test.mjs','--emit-fixture'],{encoding:'utf8',maxBuffer:4_000_000});
 const augment=`alter table public.recebimento_os alter id set default gen_random_uuid(),alter recebimento_id set not null,alter os_numero set not null,alter volumes_previstos set default 0,alter volumes_recebidos set default 0,add created_at timestamptz not null default now(),add updated_at timestamptz not null default now(),add unique(recebimento_id,os_numero);
 alter table public.recebimento_os enable row level security;
 grant select,insert,update,delete on public.recebimento_os to authenticated;
 create policy os_ler on public.recebimento_os for select to authenticated using(public.is_matic_user());
 create policy os_inserir on public.recebimento_os for insert to authenticated with check(public.is_matic_user());
 create policy os_editar on public.recebimento_os for update to authenticated using(public.is_matic_user())with check(public.is_matic_user());
 create policy matic_usuario_nao_desativado on public.recebimento_os as restrictive to authenticated using((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()))with check((select recebimento_autorizacao_privado.usuario_matic_nao_desativado()));`;
 const sources=['20261209205740_salvar_recebimento_os_com_versao.sql','20261210215358_recebimento_atividade_recalculo_atomicos.sql','20261210220147_recebimento_item_reset_atomico.sql','20261210221628_recebimento_auxiliares_continuidade_comprovada.sql'];
 return base+augment+sources.map(p=>'begin;'+read('supabase/migrations/'+p)+'commit;').join('\n');
}
if(process.argv.includes('--emit-fixture')&&process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)process.stdout.write(sqlFixtureAuxiliares());
