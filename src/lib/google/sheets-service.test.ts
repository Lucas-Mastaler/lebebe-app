import{afterEach,beforeEach,describe,expect,it,vi}from'vitest'
const m=vi.hoisted(()=>({get:vi.fn(),batch:vi.fn(),header:vi.fn(),append:vi.fn(),refresh:vi.fn(),credentials:vi.fn()}))
vi.mock('googleapis',()=>({google:{sheets:()=>({spreadsheets:{get:m.get,batchUpdate:m.batch,values:{update:m.header,append:m.append}}})}}))
vi.mock('google-auth-library',()=>({OAuth2Client:class{setCredentials=m.credentials;refreshAccessToken=m.refresh}}))
import{enviarRecebimentoParaPlanilha,type DadosRecebimentoPlanilha}from'./sheets-service'
const dados:DadosRecebimentoPlanilha={carimbo:'fixture',quem_finalizou:'fixture@example.invalid',horario_inicio:'10:00:00',horario_fim:'11:00:00',tempo_total_formatado:'01:00:00',quantidade_chapas:1,motorista_ajudou:'Sim',quantos_kilos:1,quantos_volumes:1,problemas_recebimento:'',numero_nfs:'NF-FIXTURE',problema_proximos_carregamentos:'',outros_problemas:''}
beforeEach(()=>{
 vi.clearAllMocks();for(const k of['GOOGLE_OAUTH_CLIENT_ID','GOOGLE_OAUTH_CLIENT_SECRET','GOOGLE_OAUTH_REFRESH_TOKEN','GOOGLE_SHEET_RECEBIMENTO_ID'])vi.stubEnv(k,'fixture-local')
 vi.spyOn(console,'log').mockImplementation(()=>{});vi.spyOn(console,'error').mockImplementation(()=>{})
 m.refresh.mockResolvedValue({credentials:{access_token:'fixture-secret'}});m.get.mockResolvedValue({data:{sheets:[{properties:{title:'Recebimentos'}}]}})
 m.append.mockResolvedValue({data:{spreadsheetId:'fixture-local',updates:{updatedRows:1,updatedRange:'Recebimentos!A2:M2'}}})
 m.batch.mockResolvedValue({data:{}});m.header.mockResolvedValue({data:{}})
})
afterEach(()=>{vi.unstubAllEnvs();vi.restoreAllMocks()})
describe('Sheets sem retry de escrita e ACK explícito, SDK/provedor simulados',()=>{
 it('confirma somente ACK de uma linha no documento correto e envia13campos uma vez',async()=>{
  expect(await enviarRecebimentoParaPlanilha(dados)).toEqual({sucesso:true});expect(m.append).toHaveBeenCalledTimes(1)
  expect(m.append).toHaveBeenCalledWith(expect.objectContaining({spreadsheetId:'fixture-local',range:'Recebimentos!A:M',requestBody:{values:[[...Object.values(dados)]]}}),{retry:false})
  expect(JSON.stringify(vi.mocked(console.log).mock.calls)).not.toContain(dados.quem_finalizou)
 })
 it('criação de aba e cabeçalhos também não repetem escrita',async()=>{
  m.get.mockResolvedValue({data:{sheets:[]}});expect(await enviarRecebimentoParaPlanilha(dados)).toEqual({sucesso:true})
  expect(m.batch).toHaveBeenCalledTimes(1);expect(m.batch.mock.calls[0][1]).toEqual({retry:false})
  expect(m.header).toHaveBeenCalledTimes(1);expect(m.header.mock.calls[0][1]).toEqual({retry:false})
 })
 it.each([{},null,{spreadsheetId:'outro',updates:{updatedRows:1,updatedRange:'Recebimentos!A2:M2'}},{spreadsheetId:'fixture-local',updates:{updatedRows:0,updatedRange:'Recebimentos!A2:M2'}},{spreadsheetId:'fixture-local',updates:{updatedRows:2,updatedRange:'Recebimentos!A2:M3'}},{spreadsheetId:'fixture-local',updates:{updatedRows:1}},{spreadsheetId:'fixture-local',updates:{updatedRows:1,updatedRange:'Outra!A2:M2'}}])('resposta não confirmada não vira sucesso nem novo append %#',async data=>{
  m.append.mockResolvedValue({data});expect(await enviarRecebimentoParaPlanilha(dados)).toMatchObject({sucesso:false});expect(m.append).toHaveBeenCalledTimes(1)
 })
 it('timeout após possível persistência não repete e não expõe erro bruto',async()=>{
  m.append.mockRejectedValue(Object.assign(Error('PRIVATE_TOKEN'),{response:{data:{error:'PRIVATE_PAYLOAD'}}}))
  const r=await enviarRecebimentoParaPlanilha(dados);expect(r.sucesso).toBe(false);expect(m.append).toHaveBeenCalledTimes(1)
  expect(JSON.stringify([r,vi.mocked(console.error).mock.calls])).not.toMatch(/PRIVATE_TOKEN|PRIVATE_PAYLOAD/)
 })
 it('falha OAuth não loga secret e não chega ao append',async()=>{
  m.refresh.mockRejectedValue(Error('PRIVATE_TOKEN'));expect((await enviarRecebimentoParaPlanilha(dados)).sucesso).toBe(false)
  expect(m.append).not.toHaveBeenCalled();expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('PRIVATE_TOKEN')
 })
})
