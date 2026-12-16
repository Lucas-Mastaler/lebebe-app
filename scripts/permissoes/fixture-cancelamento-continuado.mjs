import{readFileSync}from'node:fs';import{sqlFixtureAuxiliares}from'./fixture-auxiliares-continuados.mjs';
import{pathToFileURL}from'node:url';
export const sqlFixtureCancelamento=()=>sqlFixtureAuxiliares()+'\nbegin;'+readFileSync('supabase/migrations/20261210223824_recebimento_cancelamento_continuidade_comprovada.sql','utf8').replaceAll('\r\n','\n')+'\ncommit;';
if(process.argv.includes('--emit-fixture')&&process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)process.stdout.write(sqlFixtureCancelamento());
