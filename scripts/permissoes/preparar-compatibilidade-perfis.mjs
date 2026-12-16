// 1. Perfil + módulos confirmados: somente consultas básicas entram na prévia inicial.
// Ações sem evidência conjunta da interface/backend/regra ficam explicitamente pendentes.
import fs from 'node:fs';
import { carregarModuloPuro } from './carregar-modulo-ts.mjs';
const base='docs/projetos/auditoria-geral-permissoes/';
const origem=JSON.parse(fs.readFileSync(base+'compatibilidade-modulos-20261209.json','utf8'));
const { CATALOGO_PERMISSOES }=carregarModuloPuro('src/lib/auth/permissoes-app.ts');
const { gerarPropostaCompatibilidade }=carregarModuloPuro('src/lib/auth/permissoes/compatibilidade.ts');
const perfis=origem.perfis.map(alvo=>{
  const evidencias=CATALOGO_PERMISSOES.filter(p=>p.entradas.some(e=>e.dependencias.length===0&&alvo.modulos.includes(e.modulo))).map(p=>({chave:p.chave,interface:true,backend:true,regraConfirmada:true}));
  const r=gerarPropostaCompatibilidade({...alvo,excecoes:[],evidencias});
  return {perfil:r.perfil,ativo:r.ativo,modulos:r.modulos,excecoes:r.excecoes,
    capacidadesPropostas:r.propostas.filter(p=>p.propor).map(p=>p.chave),
    revisaoPorCapacidade:r.propostas.map(({chave,propor,dependencias,pendencias})=>({chave,propor,dependencias,pendencias})),
    restricoes:'Todas as regrasPreservadas das entradas do catálogo continuam obrigatórias; nenhuma concessão foi gravada.'};
});
fs.writeFileSync(base+'compatibilidade-perfis-preliminar.json',JSON.stringify({somentePrevia:true,fonte:origem.fonte,criterio:'Consulta básica do módulo confirmado; ações e diferenças precisam de revisão por capacidade antes da carga.',perfis},null,2)+'\n');
console.log('[PERMISSOES 1/1] Prévia de '+perfis.length+' perfis preparada, sem operações remotas.');
