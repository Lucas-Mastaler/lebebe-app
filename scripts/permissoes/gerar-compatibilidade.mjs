// 1. Entrada sintética/revisada em JSON; saída é proposta, sem acesso remoto.
import fs from 'node:fs';
import { carregarModuloPuro } from './carregar-modulo-ts.mjs';
const [entrada,saida] = process.argv.slice(2);
if(!entrada||!saida)throw Error('Uso: node scripts/permissoes/gerar-compatibilidade.mjs entrada.json saida.json');
const { gerarPropostaCompatibilidade } = carregarModuloPuro('src/lib/auth/permissoes/compatibilidade.ts');
const alvo = JSON.parse(fs.readFileSync(entrada,'utf8'));
if(!alvo || !Object.keys(alvo).every(k=>['perfil','ativo','modulos','excecoes','evidencias'].includes(k)) || typeof alvo.ativo!=='boolean' || !Array.isArray(alvo.modulos)||!Array.isArray(alvo.excecoes)||!Array.isArray(alvo.evidencias))throw Error('Entrada fora do contrato revisável, sem dados pessoais');
console.log('[PERMISSOES 1/2] Gerando prévia sem persistir concessões.');
const proposta=gerarPropostaCompatibilidade(alvo);
fs.writeFileSync(saida,JSON.stringify(proposta,null,2)+'\n');
console.log('[PERMISSOES 2/2] Prévia gerada; diferenças e dependências exigem revisão.');
