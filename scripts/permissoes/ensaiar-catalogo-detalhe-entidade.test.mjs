import{before,after,beforeEach,afterEach,it}from'node:test';
import assert from'node:assert/strict';
import{readFileSync}from'node:fs';import{execFileSync}from'node:child_process';import{pathToFileURL}from'node:url';
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const claims=JSON.stringify({role:'authenticated',sub:id(2),session_id:id(3),email:'ator@example.invalid',exp:2208988800});
const settings=t=>`select set_config('fixture.agora','${t}',true);select set_config('laboratorio.matic','true',true);select set_config('request.jwt.claims','${claims}',true);set role authenticated;`;
const base=execFileSync(process.execPath,['scripts/permissoes/ensaiar-leitura-get-readonly.test.mjs','--emit-fixture'],{encoding:'utf8',maxBuffer:6_000_000});
const migration=readFileSync('supabase/migrations/20261210231455_recebimento_catalogo_detalhe_por_entidade.sql','utf8');
const fixture=base+'begin;'+migration+`update public.matic_sku set descricao='PRODUTO HOM',corredor_sugerido='A',nivel_sugerido='2',prateleira_sugerida='3',volumes_por_item=2 where codigo_produto='CATALOGO_GLOBAL';
insert into public.matic_sku(codigo_produto,ref_meia,descricao,corredor_sugerido)values('FOREIGN_SKU','999','SECRET_FOREIGN','Z');
update recebimento_continuidade_privado.configuracao set habilitado=true;
${settings('2026-12-09T20:59:59Z')}select public.conferir_delta_recebimento_com_continuidade('${id(8)}','${id(9)}','${id(6)}','${id(7)}',1,1);commit;reset role;`;
if(process.argv.includes('--emit-fixture'))process.stdout.write(fixture);
else{
 let db;const rows=async(s,p=[])=>(await db.query(s,p)).rows;
 const catalog=async(r=id(6))=>(await rows('select public.consultar_catalogo_detalhe_recebimento($1)r',[r]))[0].r;
 const owner=async s=>{await db.exec('reset role;'+s+';set role authenticated');};
 const deny=async(fn,code)=>{await db.exec('savepoint denied');await assert.rejects(fn,e=>e.code===code);await db.exec('rollback to denied;release denied');};
 before(async()=>{const{PGlite}=await import(pathToFileURL(process.env.PRANCHETA_PGLITE_RUNTIME).href);db=new PGlite();await db.exec(fixture);});
 after(async()=>db?.close());
 beforeEach(async()=>db.exec('begin;'+settings('2026-12-09T21:00:00Z')));
 afterEach(async()=>db.exec('rollback;reset role'));
 it('projeção retorna8campos SKU relacionado e nenhuma linha estrangeira, bruto permanece0',async()=>{
  assert.deepEqual(await catalog(),[{codigo_produto:'CATALOGO_GLOBAL',ref_meia:'00042',ref_inteira:'GLOBAL_INTEIRA',descricao:'PRODUTO HOM',corredor_sugerido:'A',nivel_sugerido:'2',prateleira_sugerida:'3',volumes_por_item:2}]);
  assert.equal((await rows('select count(*)::int n from public.matic_sku'))[0].n,0);
 });
 it('sem contexto da entidade indicada não libera catálogo global',async()=>deny(()=>catalog(id(80)),'PT403'));
 it('outra sessão não herda catálogo da operação',async()=>{await db.exec(`select set_config('request.jwt.claims','${JSON.stringify({...JSON.parse(claims),session_id:id(99)})}',true)`);await deny(()=>catalog(),'PT403');});
 it('RLS original adicional de SKU permanece AND',async()=>{await owner('create policy extra_sku_deny on public.matic_sku as restrictive for select to authenticated using(false)');assert.deepEqual(await catalog(),[]);});
 it('RLS original adicional do pai não é contornada',async()=>{await owner('create policy extra_parent_deny on public.recebimentos as restrictive for select to authenticated using(false)');await deny(()=>catalog(),'PT403');});
 it('RLS original das notas não é contornada pela projeção',async()=>{await owner('create policy extra_note_deny on public.nfe_itens as restrictive for select to authenticated using(false)');assert.deepEqual(await catalog(),[]);});
 it('trim JS e zeros são equivalentes inclusive NBSP/BOM',async()=>{
  await owner(`update public.nfe_itens set codigo_produto=U&'\\FEFF 00042\\00A0' where id='${id(13)}'`);
  assert.equal((await catalog()).length,1);
 });
 it('normalização independente confere conjunto de trim JS e vazios',async()=>{
  await db.exec('reset role');
  for(const c of['00042',' 00042 ','\t00042\n','\uFEFF00042\u00a0','','000',' \t ']){
   const expected=c?c.trim().replace(/^0+/,'')||'0':'0';assert.equal((await rows('select recebimento_leitura_privado.normalizar_codigo_detalhe($1)r',[c]))[0].r,expected);
  }
 });
 it('OFF fecha getter e preserva catálogo bruto legado',async()=>{await owner('update recebimento_continuidade_privado.configuracao set habilitado=false');await deny(()=>catalog(),'PT503');assert.equal((await rows('select count(*)::int n from public.matic_sku'))[0].n,2);});
}
