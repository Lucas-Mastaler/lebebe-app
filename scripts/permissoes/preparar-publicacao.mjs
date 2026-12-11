// Proposta local revisável: não carrega env, credencial, SDK ou transporte.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { carregarModuloPuro } from './carregar-modulo-ts.mjs';
const dir='docs/projetos/auditoria-geral-permissoes';
const fonte=dir+'/compatibilidade-operacional-revisada.json';
const bytes=fs.readFileSync(fonte),matriz=JSON.parse(bytes);
const {prepararPropostaCarga}=carregarModuloPuro('src/lib/auth/permissoes/planejar-ativacao.ts');
const {dependenciasInvalidas}=carregarModuloPuro('src/lib/auth/permissoes/editor-modelo.ts');
const {CAPACIDADES_INTEGRADAS}=carregarModuloPuro('src/lib/auth/permissoes/capacidades-integradas.ts');
const integradas=new Set(CAPACIDADES_INTEGRADAS);
const perfis=matriz.perfis.filter(p=>p.ativo).map(p=>({perfil:p.perfil,...prepararPropostaCarga(matriz.linhas.filter(l=>integradas.has(l.chave)).map(l=>({chave:l.chave,...l.perfis[p.perfil]})))}));
for(const perfil of perfis)perfil.dependenciasInvalidas=dependenciasInvalidas(perfil.concessoes);
const proposta={somenteProposta:true,aplicarAoBanco:false,revalidacaoOperacional:'pendente; matriz histórica não prova comportamento por usuário',codigoBase:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),fonte,fonteSha256:createHash('sha256').update(bytes).digest('hex'),capacidadesIntegradas:integradas.size,perfis};
fs.writeFileSync(dir+'/carga-inicial-proposta-d021.json',JSON.stringify(proposta,null,2)+'\n');
console.log(JSON.stringify({somenteProposta:true,aplicarAoBanco:false,capacidadesIntegradas:integradas.size,perfis:perfis.map(p=>({perfil:p.perfil,concessoes:Object.keys(p.concessoes).length,pendentes:p.pendentes.length,dependenciasInvalidas:p.dependenciasInvalidas}))}));
