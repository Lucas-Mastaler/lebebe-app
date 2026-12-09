// 1. Seed deriva do catálogo oficial; não concede direitos ou cria módulos antigos.
import fs from 'node:fs';
import { carregarModuloPuro } from './carregar-modulo-ts.mjs';
const { CATALOGO_PERMISSOES, validarCatalogo, VERSAO_CATALOGO } = carregarModuloPuro('src/lib/auth/permissoes-app.ts');
const erros = validarCatalogo(); if(erros.length) throw Error(erros.join('\n'));
const arquivo = process.argv.find(a=>a.endsWith('_catalogo_permissoes_funcionais.sql'));
if(!arquivo)throw Error('Informe o arquivo da migration criada pela CLI');
const literal = valor => "'" + String(valor).replaceAll("'","''") + "'";
const linhas = CATALOGO_PERMISSOES.map(p => `(${literal(p.chave)},${literal(p.nome)},${literal(p.descricao)},(select id from public.app_modulos where chave=${literal(p.entradas[0].modulo)}),${literal(p.categoria)},${literal(p.sensibilidade)},${p.ordem},${literal(JSON.stringify(p.entradas))}::jsonb,${VERSAO_CATALOGO})`);
const sql = '-- Gerado de src/lib/auth/permissoes-app.ts. Nenhuma concessão funcional.\n'+
  '-- modulo_id NULL indica módulo ainda ausente no destino; entradas preservam a referência declarada.\n'+
  'insert into public.app_permissoes(chave,nome,descricao,modulo_id,categoria,sensibilidade,ordem,entradas,versao_catalogo) values\n'+linhas.join(',\n')+';\n';
if(process.argv.includes('--verificar')) { if(fs.readFileSync(arquivo,'utf8').replace(/\r\n/g,'\n')!==sql.replace(/\r\n/g,'\n'))throw Error('Seed diverge do catálogo oficial'); }
else fs.writeFileSync(arquivo,sql);
console.log('[PERMISSOES 1/1] Catálogo SQL consistente: '+CATALOGO_PERMISSOES.length+' capacidades, zero concessões.');
