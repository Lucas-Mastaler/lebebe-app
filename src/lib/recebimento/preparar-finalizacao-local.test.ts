import { describe, expect, it, vi } from 'vitest'
import { criarSnapshotFinalizacao, capturarLeituraFinalizacao, prepararFinalizacaoLocal, lerDadosFinalizacao } from './preparar-finalizacao-local'
import type { EntradaPlanoFinalizacao } from './plano-finalizacao'
function entrada(total=3600): EntradaPlanoFinalizacao { return { referenciaIso:'2026-12-10T15:00:00.000Z',recebimento:{status:'aberto',timer_rodando:false,timer_segundos_totais:total,timer_ultima_acao:null,ultima_atividade_conferencia:null},itensNormais:[],registrosOS:[],pausas:[],manual:{} } }
describe('Preparação consumida de finalização sem I/O',()=>{
 it('captura cache antes da correção em RAM, sem compartilhar objetos',()=>{const s=criarSnapshotFinalizacao(),itens=[{id:'i',volumes_recebidos_total:0}];capturarLeituraFinalizacao(s,'itens',itens);itens[0].volumes_recebidos_total=2;expect(s.itens).toEqual([{id:'i',volumes_recebidos_total:0}])})
 it('snapshot ordena assistências apenas na cópia, preservando a ordem operacional',()=>{const s=criarSnapshotFinalizacao(),linhas=[{nfe:{nfe_assistencias:[{id:'b'},{id:'a'}]}}];capturarLeituraFinalizacao(s,'links',linhas);expect(s.links[0].nfe?.nfe_assistencias.map(a=>a.id)).toEqual(['a','b']);expect(linhas[0].nfe.nfe_assistencias.map(a=>a.id)).toEqual(['b','a'])})
 it('não confunde vazio confirmado com mutação de snapshot posterior',()=>{const a=criarSnapshotFinalizacao(),b=criarSnapshotFinalizacao();a.os.push({os_numero:'os',volumes_previstos:0,volumes_recebidos:0,divergencia_tipo:null,divergencia_obs:null});expect(b.os).toEqual([])})
 it.each([43200,43201])('limite %s segundos usa o plano central sem escrita',total=>{const s=criarSnapshotFinalizacao(),antes=structuredClone(s),r=prepararFinalizacaoLocal(entrada(total),s);expect(r.plano.ok).toBe(total===43200);expect(s).toEqual(antes)})
 it('duração direta mantém precedência e dispensa pausa pendente no plano',()=>{const e=entrada(50000);e.manual={duracaoSegundos:7200};e.pausas=[{status:'pendente',decisao:null,duracao_pausa_segundos:3600,periodo_trabalhado_inicio:null,periodo_trabalhado_fim:null}];expect(prepararFinalizacaoLocal(e,criarSnapshotFinalizacao()).plano).toMatchObject({ok:true,duracaoOficialSegundos:7200,correcaoManualAplicada:true})})
})


describe('Leitura escalar fechada de finalização',()=>{
 it('preserva coleção acima do MaxRows5 sem range/limit e vincula volume ao item',async()=>{const data=Array.from({length:12},(_,n)=>({id:`volume-${n}`})),client={rpc:vi.fn().mockResolvedValue({data,error:null})};expect((await lerDadosFinalizacao(client as never,'rec','volumes','item')).data).toHaveLength(12);expect(client.rpc).toHaveBeenCalledExactlyOnceWith('ler_dados_finalizacao_recebimento',{p_recebimento:'rec',p_leitura:'volumes',p_item:'item'})})
 it('array vazio confirmado continua legítimo',async()=>{const client={rpc:vi.fn().mockResolvedValue({data:[],error:null})};expect(await lerDadosFinalizacao(client as never,'rec','itens')).toEqual({data:[],error:null})})
 for(const data of [null,{},42,'private'])it(`shape inválido${typeof data} não vira vazio`,async()=>{const client={rpc:vi.fn().mockResolvedValue({data,error:null})};expect((await lerDadosFinalizacao(client as never,'rec','itens')).data).toBeNull();expect(client.rpc).toHaveBeenCalledTimes(1)})
 it('erro não transporta detalhes privados nem usa fallback',async()=>{const client={rpc:vi.fn().mockResolvedValue({data:[],error:{code:'42501',message:'PRIVATE',details:'SECRET'}})};const r=await lerDadosFinalizacao(client as never,'rec','itens');expect(r).toEqual({data:null,error:{code:'42501'}});expect(JSON.stringify(r)).not.toMatch(/PRIVATE|SECRET/);expect(client.rpc).toHaveBeenCalledTimes(1)})
 it('throw mantém leitura indeterminada sem repetir',async()=>{const client={rpc:vi.fn().mockRejectedValue(new Error('SECRET'))};expect(await lerDadosFinalizacao(client as never,'rec','itens')).toEqual({data:null,error:null});expect(client.rpc).toHaveBeenCalledTimes(1)})
})
