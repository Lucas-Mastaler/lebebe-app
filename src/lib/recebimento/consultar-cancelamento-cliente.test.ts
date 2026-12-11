import{it,expect,vi,afterEach}from'vitest'
import{consultarCancelamentoCliente}from'./consultar-cancelamento-cliente'
const id='00000000-0000-4000-8000-000000000005'
afterEach(()=>vi.restoreAllMocks())
it('confirma só GET factual próprio, sem repetir comando',async()=>{const f=vi.spyOn(globalThis,'fetch').mockResolvedValue(Response.json({recebimento_id:id,confirmado:true}));expect(await consultarCancelamentoCliente(id)).toBe(true);expect(f).toHaveBeenCalledExactlyOnceWith(`/api/recebimento/${id}/cancelar`,{method:'GET',cache:'no-store'})})
it.each([null,{},[],{recebimento_id:id,confirmado:false},{recebimento_id:'outro',confirmado:true},{recebimento_id:id,confirmado:true,extra:1}])('shape%j não confirma nem repete POST',async body=>{const f=vi.spyOn(globalThis,'fetch').mockResolvedValue(Response.json(body));expect(await consultarCancelamentoCliente(id)).toBeFalsy();expect(f).toHaveBeenCalledTimes(1)})
it('resposta perdida da consulta não é retry',async()=>{const f=vi.spyOn(globalThis,'fetch').mockRejectedValue(Error('fixture'));expect(await consultarCancelamentoCliente(id)).toBe(false);expect(f).toHaveBeenCalledTimes(1)})
