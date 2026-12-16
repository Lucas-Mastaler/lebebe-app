import { describe, it, expect, vi } from 'vitest'
import { criarControladorDelta, consultarContextoParaNovoDelta, classificarRecusaDelta, reciboConfirmaComando } from './comando-delta-cliente'
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const escopo = { recebimentoId:id(1),authUserId:id(2),sessionId:id(3) }
function fixture() { const dados = new Map<string,string>(); const storage = { getItem:vi.fn((k:string)=>dados.get(k)??null),setItem:vi.fn((k:string,v:string)=>{dados.set(k,v)}) }; let n=10;const uuid=vi.fn(()=>id(n++)); return { dados,storage,uuid } }
describe('controlador delta: storage só correlaciona, nunca autoriza ou envia',()=>{
 it('mount/restore/GET não cria IDs nem grava storage',()=>{const f=fixture();const c=criarControladorDelta(f.storage,escopo,f.uuid);expect(c.pendente).toBeNull();expect(f.uuid).not.toHaveBeenCalled();expect(f.storage.setItem).not.toHaveBeenCalled()})
 it('ação cria2IDs uma vez e reload preserva pendente sem gerar/reaplicar',()=>{const f=fixture();const c=criarControladorDelta(f.storage,escopo,f.uuid),p=c.iniciar(id(4),1,1);expect(f.uuid).toHaveBeenCalledTimes(2);const restored=criarControladorDelta(f.storage,escopo,f.uuid);expect(restored.pendente).toEqual(p);expect(f.uuid).toHaveBeenCalledTimes(2);expect(()=>restored.iniciar(id(5),1,1)).toThrow('delta_pendente');expect(f.uuid).toHaveBeenCalledTimes(2)})
 it('novo comando após confirmação reusa contexto e gera só1UUID',()=>{const f=fixture(),c=criarControladorDelta(f.storage,escopo,f.uuid),p=c.iniciar(id(4),1,1);c.confirmar(p);const novo=c.iniciar(id(5),2,-1);expect(novo.commandId).not.toBe(p.commandId);expect(novo.operationContextId).toBe(p.operationContextId);expect(f.uuid).toHaveBeenCalledTimes(3)})
 it('snapshot agregado/recibo ausente não chama confirmar: conserva bloqueio',()=>{const f=fixture(),c=criarControladorDelta(f.storage,escopo,f.uuid),p=c.iniciar(id(4),1,1);expect(c.pendente).toEqual(p);expect(()=>c.iniciar(id(4),1,1)).toThrow();expect(f.uuid).toHaveBeenCalledTimes(2)})
 it.each(['commandId','operationContextId','itemId','recebimentoId','volumeNumero','delta'] as const)('recibo divergente em%s não libera pendência',campo=>{const f=fixture(),c=criarControladorDelta(f.storage,escopo,f.uuid),p=c.iniciar(id(4),1,1);expect(()=>c.confirmar({...p,[campo]:typeof p[campo]==='number'?99:id(99)})).toThrow('comando_delta_divergente');expect(c.pendente).toEqual(p)})
 it('outra sessão não herda contexto nem pendência, mesmo storage',()=>{const f=fixture(),c=criarControladorDelta(f.storage,escopo,f.uuid);c.iniciar(id(4),1,1);const outra=criarControladorDelta(f.storage,{...escopo,sessionId:id(99)},f.uuid);expect(outra.pendente).toBeNull();expect(f.uuid).toHaveBeenCalledTimes(2)})
 it.each(['{','null','{}'])('storage corrompido bloqueia sem apagar ou gerarID: %s',raw=>{const f=fixture();f.storage.getItem.mockReturnValue(raw);const c=criarControladorDelta(f.storage,escopo,f.uuid);expect(c.bloqueado).toBe(true);expect(()=>c.iniciar(id(4),1,1)).toThrow();expect(f.uuid).not.toHaveBeenCalled();expect(f.storage.setItem).not.toHaveBeenCalled()})
 it('falha de escrita storage impede retorno do comando para envio e bloqueia',()=>{const f=fixture();f.storage.setItem.mockImplementation(()=>{throw Error('private')});const c=criarControladorDelta(f.storage,escopo,f.uuid);expect(()=>c.iniciar(id(4),1,1)).toThrow('storage_delta_indisponivel');expect(c.bloqueado).toBe(true)})
 it('falha ao salvar confirmação mantém pendência e não libera próximo delta',()=>{const f=fixture(),c=criarControladorDelta(f.storage,escopo,f.uuid),p=c.iniciar(id(4),1,1);f.storage.setItem.mockImplementation(()=>{throw Error('private')});expect(()=>c.confirmar(p)).toThrow();expect(c.pendente).toEqual(p);expect(c.bloqueado).toBe(true)})
 it('recusa definitiva retira só pendência e conserva contexto já confirmado',()=>{const f=fixture(),c=criarControladorDelta(f.storage,escopo,f.uuid),p=c.iniciar(id(4),1,1);c.confirmar(p);const negado=c.iniciar(id(4),1,-1);c.recusar(negado);const novo=c.iniciar(id(4),1,1);expect(novo.operationContextId).toBe(p.operationContextId)})
})

it('storage negado na leitura bloqueia sem UUID, escrita ou descarte de IDs',()=>{const f=fixture();f.storage.getItem.mockImplementation(()=>{throw Error('private')});const c=criarControladorDelta(f.storage,escopo,f.uuid);expect(c.bloqueado).toBe(true);expect(()=>c.iniciar(id(4),1,1)).toThrow();expect(f.uuid).not.toHaveBeenCalled();expect(f.storage.setItem).not.toHaveBeenCalled()})
it('storage forjado com escopo divergente não herda contexto nem cria comando',()=>{const f=fixture(),c=criarControladorDelta(f.storage,escopo,f.uuid);c.iniciar(id(4),1,1);const key=[...f.dados.keys()][0],stored=JSON.parse(f.dados.get(key)!);stored.escopo.sessionId=id(99);f.dados.set(key,JSON.stringify(stored));const restored=criarControladorDelta(f.storage,escopo,f.uuid);expect(restored.bloqueado).toBe(true);expect(()=>restored.iniciar(id(4),1,1)).toThrow();expect(f.uuid).toHaveBeenCalledTimes(2)})
it('recibo HTTP deve correlacionar tuple e validar resultado antes de retirar pendência',()=>{
 const f=fixture(),c=criarControladorDelta(f.storage,escopo,f.uuid),p=c.iniciar(id(4),1,1)
 const r={status:'confirmado',efeito_novo:false,contexto_id:p.operationContextId,comando_id:p.commandId,recebimento_id:p.recebimentoId,item_id:p.itemId,volume_numero:1,delta:1,fingerprint:'a'.repeat(32),resultado:{volumes:[{id:id(30),volume_numero:1,qtd_prevista:2,qtd_recebida:1}],item_total_recebido:1,item_total_previsto:2,item_status:'parcial'}}
 expect(reciboConfirmaComando(r,p)).toBe(true)
 for(const v of [{status:'nao_confirmado'},{...r,comando_id:id(99)},{...r,contexto_id:id(99)},{...r,delta:-1},{...r,resultado:{volumes:[]}},{...r,fingerprint:'bad'},{...r,efeito_novo:undefined}]) expect(reciboConfirmaComando(v,p)).toBe(false)
 expect(c.pendente).toEqual(p)
})

it.each([2147483648,Number.MAX_SAFE_INTEGER])('wire volume%s fora int4 não gera UUID nem grava pendência',volume=>{const f=fixture(),c=criarControladorDelta(f.storage,escopo,f.uuid);expect(()=>c.iniciar(id(4),volume,1)).toThrow('comando_delta_invalido');expect(f.uuid).not.toHaveBeenCalled();expect(f.storage.setItem).not.toHaveBeenCalled();expect(c.pendente).toBeNull()})
it('INTMAX é forma válida sem afirmar existência do volume no banco',()=>{const f=fixture(),c=criarControladorDelta(f.storage,escopo,f.uuid);expect(c.iniciar(id(4),2147483647,1).volumeNumero).toBe(2147483647)})
it('volume int4 inválido restaurado de storage bloqueia sem novos IDs',()=>{const f=fixture(),c=criarControladorDelta(f.storage,escopo,f.uuid);c.iniciar(id(4),1,1);const key=[...f.dados.keys()][0],v=JSON.parse(f.dados.get(key)!);v.pendente.volumeNumero=2147483648;f.dados.set(key,JSON.stringify(v));const restored=criarControladorDelta(f.storage,escopo,f.uuid);expect(restored.bloqueado).toBe(true);expect(()=>restored.iniciar(id(4),1,1)).toThrow();expect(f.uuid).toHaveBeenCalledTimes(2)})

it('POST terminal próprio encerra ctx obsoleto sem gerar ID ou novo envio; só próximo clique inicia',()=>{
 const f=fixture(),c=criarControladorDelta(f.storage,escopo,f.uuid),primeiro=c.iniciar(id(4),1,1);c.confirmar(primeiro)
 const recusado=c.iniciar(id(4),1,1),count=f.uuid.mock.calls.length;c.encerrar(recusado)
 expect(c.pendente).toBeNull();expect(f.uuid).toHaveBeenCalledTimes(count)
 const saved=JSON.parse([...f.dados.values()][0]);expect(saved.contexto).toBeNull();expect(saved.pendente).toBeNull()
 const restored=criarControladorDelta(f.storage,escopo,f.uuid);expect(f.uuid).toHaveBeenCalledTimes(count)
 const novo=restored.iniciar(id(4),1,1);expect(novo.commandId).not.toBe(recusado.commandId);expect(novo.operationContextId).not.toBe(primeiro.operationContextId);expect(f.uuid).toHaveBeenCalledTimes(count+2)
})
it.each(['commandId','operationContextId','itemId','volumeNumero','delta'] as const)('reset terminal não aceita correlação divergente%s',campo=>{
 const f=fixture(),c=criarControladorDelta(f.storage,escopo,f.uuid),p=c.iniciar(id(4),1,1)
 expect(()=>c.encerrar({...p,[campo]:typeof p[campo]==='number'?99:id(99)})).toThrow('comando_delta_divergente');expect(c.pendente).toEqual(p)
})
it('falha storage no reset mantém contexto e pendência anteriores sem gerar novos IDs',()=>{
 const f=fixture(),c=criarControladorDelta(f.storage,escopo,f.uuid),a=c.iniciar(id(4),1,1);c.confirmar(a);const b=c.iniciar(id(4),1,1),saved=[...f.dados.values()][0]
 f.storage.setItem.mockImplementation(()=>{throw Error('private')});expect(()=>c.encerrar(b)).toThrow('storage_delta_indisponivel');expect(c.pendente).toEqual(b);expect(c.bloqueado).toBe(true);expect([...f.dados.values()][0]).toBe(saved);expect(()=>c.iniciar(id(4),1,1)).toThrow();expect(f.uuid).toHaveBeenCalledTimes(3)
})

it.each([null,{}, {status:'recusado'},{status:'nao_confirmado'},{status:'confirmado'}, {status:'contexto_encerrado_extra'}])('HTTP410 sem marker exato conserva pendência incerta: %j',body=>{
 const f=fixture(),c=criarControladorDelta(f.storage,escopo,f.uuid),p=c.iniciar(id(4),1,1)
 const decisao=classificarRecusaDelta(410,body);expect(decisao).toBe('reconciliar');expect(c.pendente).toEqual(p);expect(()=>c.iniciar(id(4),1,1)).toThrow();expect(f.uuid).toHaveBeenCalledTimes(2)
})
it('somente POST410+marker exato é reset;403/400 comuns preservam referência confirmada',()=>{
 expect(classificarRecusaDelta(410,{status:'contexto_encerrado'})).toBe('encerrar')
 for(const status of [400,403]){expect(classificarRecusaDelta(status,{status:'recusado'})).toBe('recusar');expect(classificarRecusaDelta(status,{status:'contexto_encerrado'})).toBe('reconciliar')}
 expect(classificarRecusaDelta(200,{status:'contexto_encerrado'})).toBe('reconciliar')
})

it('adota contexto auxiliar real antes do primeiro delta: só gera commandId real',()=>{
 const f=fixture(),c=criarControladorDelta(f.storage,escopo,f.uuid)
 c.adotarContextoExistente({recebimento_id:escopo.recebimentoId,contexto_id:id(70),permitido:true})
 expect(f.uuid).not.toHaveBeenCalled();const p=c.iniciar(id(4),1,1);expect(p.operationContextId).toBe(id(70));expect(f.uuid).toHaveBeenCalledTimes(1)
})
it('pending incerto e restaurado nunca troca IDs por lookup',async()=>{
 const f=fixture(),c=criarControladorDelta(f.storage,escopo,f.uuid),p=c.iniciar(id(4),1,1),saved=[...f.dados.values()][0]
 const fetchMock=vi.spyOn(globalThis,'fetch')
 try{const restored=criarControladorDelta(f.storage,escopo,f.uuid);expect(()=>restored.adotarContextoExistente({recebimento_id:escopo.recebimentoId,contexto_id:id(70),permitido:true})).toThrow();await expect(consultarContextoParaNovoDelta(restored,escopo.recebimentoId)).rejects.toThrow();expect(restored.pendente).toEqual(p);expect([...f.dados.values()][0]).toBe(saved);expect(fetchMock).not.toHaveBeenCalled();expect(f.uuid).toHaveBeenCalledTimes(2)}finally{fetchMock.mockRestore()}
})
it('lookup factual sem contexto não cria IDs/início; clique seguinte passa decisão ao mutator',async()=>{
 const f=fixture(),c=criarControladorDelta(f.storage,escopo,f.uuid),fetchMock=vi.spyOn(globalThis,'fetch').mockResolvedValue(Response.json({recebimento_id:escopo.recebimentoId,contexto_id:null,permitido:false}))
 try{await consultarContextoParaNovoDelta(c,escopo.recebimentoId);expect(c.possuiContexto).toBe(false);expect(f.uuid).not.toHaveBeenCalled();expect(f.storage.setItem).not.toHaveBeenCalled();expect(fetchMock).toHaveBeenCalledExactlyOnceWith(`/api/recebimento/${escopo.recebimentoId}/contexto`,{method:'GET',cache:'no-store'})}finally{fetchMock.mockRestore()}
})
it.each([null,{}, {recebimento_id:id(99),contexto_id:id(70),permitido:true},{recebimento_id:escopo.recebimentoId,contexto_id:null,permitido:true},{recebimento_id:escopo.recebimentoId,contexto_id:id(70),permitido:false}])('lookup inválido%j não gera nem envia comando',async dto=>{
 const f=fixture(),c=criarControladorDelta(f.storage,escopo,f.uuid),fetchMock=vi.spyOn(globalThis,'fetch').mockResolvedValue(Response.json(dto))
 try{await expect(consultarContextoParaNovoDelta(c,escopo.recebimentoId)).rejects.toThrow();expect(c.pendente).toBeNull();expect(c.possuiContexto).toBe(false);expect(f.uuid).not.toHaveBeenCalled();expect(f.storage.setItem).not.toHaveBeenCalled();expect(fetchMock).toHaveBeenCalledTimes(1)}finally{fetchMock.mockRestore()}
})
it('lookup em voo não substitui comando criado enquanto aguardava resposta',async()=>{
 const f=fixture(),c=criarControladorDelta(f.storage,escopo,f.uuid);let responder!:(r:Response)=>void
 const fetchMock=vi.spyOn(globalThis,'fetch').mockImplementation(()=>new Promise(resolve=>{responder=resolve}))
 try{const consulta=consultarContextoParaNovoDelta(c,escopo.recebimentoId),p=c.iniciar(id(4),1,1);responder(Response.json({recebimento_id:escopo.recebimentoId,contexto_id:id(70),permitido:true}));await expect(consulta).rejects.toThrow();expect(c.pendente).toEqual(p);expect(f.uuid).toHaveBeenCalledTimes(2)}finally{fetchMock.mockRestore()}
})
