import{afterEach,beforeEach,describe,expect,it,vi}from'vitest'
import{dispararAutomacaoBaixaEncomendas}from'./automacao-vps'
const fetchMock=vi.fn()
beforeEach(()=>{vi.clearAllMocks();vi.stubGlobal('fetch',fetchMock);vi.stubEnv('AUTOMACAO_VPS_URL','https://fixture.invalid');vi.stubEnv('AUTOMACAO_VPS_TOKEN','fixture-secret');vi.spyOn(console,'log').mockImplementation(()=>{});vi.spyOn(console,'error').mockImplementation(()=>{})})
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();vi.restoreAllMocks()})
describe('VPS uma tentativa, sem dados brutos em erro',()=>{
 it('sucesso HTTP é ACK de envio e mantém payload original',async()=>{
  fetchMock.mockResolvedValue({ok:true});expect(await dispararAutomacaoBaixaEncomendas('rec','fim','fixture@example.invalid')).toEqual({sucesso:true})
  expect(fetchMock).toHaveBeenCalledTimes(1);expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({evento:'recebimento_finalizado',recebimentoId:'rec',finalizadoEm:'fim',usuarioEmail:'fixture@example.invalid'})
 })
 it('erro HTTP não loga corpo nem reenvia',async()=>{
  const text=vi.fn(async()=>'PRIVATE_BODY');fetchMock.mockResolvedValue({ok:false,status:503,text})
  expect(await dispararAutomacaoBaixaEncomendas('rec','fim','fixture@example.invalid')).toEqual({sucesso:false,erro:'HTTP 503'})
  expect(fetchMock).toHaveBeenCalledTimes(1);expect(text).not.toHaveBeenCalled();expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('PRIVATE_BODY')
 })
 it('resposta perdida preserva incerteza sem repetir ou serializar erro',async()=>{
  fetchMock.mockRejectedValue(Error('PRIVATE_TOKEN'));const r=await dispararAutomacaoBaixaEncomendas('rec','fim','fixture@example.invalid')
  expect(r.sucesso).toBe(false);expect(fetchMock).toHaveBeenCalledTimes(1);expect(JSON.stringify([r,vi.mocked(console.error).mock.calls])).not.toContain('PRIVATE_TOKEN')
 })
})
