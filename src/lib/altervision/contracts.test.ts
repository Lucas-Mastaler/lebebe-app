import { describe, expect, it } from 'vitest'
import { parseDaily, parseHourly, parseResolution } from './contracts'
import { ADJUSTED_FIXTURE, DAILY_FIXTURE, HOURLY_FIXTURE, RESOLUTION_FIXTURE } from './fixtures'
describe('contratos AlterVision documentados e resolução explícita', () => {
  it('não inventa configuração ou associação numérica', () => {
    expect(parseResolution(undefined)).toBeNull()
    expect(parseHourly([{store_identifier:1510, day:'2026-10-19',hour:10,count:3}], {}).rows).toEqual([])
    expect(parseHourly(HOURLY_FIXTURE, RESOLUTION_FIXTURE.hourly).rows[0]).toEqual({storeId:1510,day:'2026-10-19',hour:10,count:0})
  })
  it('cada fonte resolve seu identificador independente', () => {
    expect(parseDaily(DAILY_FIXTURE, RESOLUTION_FIXTURE.daily).rows[0].count).toBe(4)
    expect(parseDaily(ADJUSTED_FIXTURE, RESOLUTION_FIXTURE.adjusted).rows[0].count).toBe(5)
    expect(parseDaily(DAILY_FIXTURE, RESOLUTION_FIXTURE.adjusted).unknown).toBe(true)
    expect(parseResolution(JSON.stringify(RESOLUTION_FIXTURE))).toEqual(RESOLUTION_FIXTURE)
  })
  it.each(['{}','not-json',JSON.stringify({...RESOLUTION_FIXTURE,timezone:'UTC'}),JSON.stringify({...RESOLUTION_FIXTURE,hourly:{a:1510,b:1510}}),JSON.stringify({...RESOLUTION_FIXTURE,hourly:{a:999}})])('rejeita resolução insegura %s', raw => expect(() => parseResolution(raw)).toThrow())
  it.each([-1,1.5,'4',null])('rejeita contagem inválida %s', count => expect(() => parseHourly([{...HOURLY_FIXTURE[0],count}],RESOLUTION_FIXTURE.hourly)).toThrow())
  it.each([24,-1,10.5])('rejeita hora inválida %s', hour => expect(() => parseHourly([{...HOURLY_FIXTURE[0],hour}],RESOLUTION_FIXTURE.hourly)).toThrow())
  it('rejeita duplicatas, formato horário inventado e datas inválidas', () => {
    expect(() => parseHourly([HOURLY_FIXTURE[0],HOURLY_FIXTURE[0]],RESOLUTION_FIXTURE.hourly)).toThrow()
    expect(() => parseDaily({'2026-02-30':{x:1}},{})).toThrow()
    expect(() => parseHourly({day:'2026-10-19',count:1},{})).toThrow()
  })
  it.each([
    ['Le Bébé - Marechal', 'Le Bébé - Hauer'],
    ['Le Bébé - Hauer', 'Le Bébé - Marechal'],
    ['LEBEBE MARECHAL', 'Le Bébé - Hauer'],
  ])('resolve o alias %s → %s sem alterar o ID', (configurado, recebido) => {
    const mapping = { [configurado]: 1510 }
    expect(parseHourly([{store_identifier:recebido, day:'2026-12-17', hour:10, count:5}], mapping)).toEqual({rows:[{storeId:1510, day:'2026-12-17', hour:10, count:5}], unknown:false})
    expect(parseDaily({'2026-12-17':{[recebido]:7}},mapping)).toEqual({rows:[{storeId:1510,day:'2026-12-17',count:7}],unknown:false})
  })
  it('aceita os dois aliases configurados, mas rejeita associação a outra filial', () => {
    const raw = {timezone:'America/Sao_Paulo', hourly:{'Le Bébé - Hauer':1510,'Le Bébé - Marechal':1510},daily:{},adjusted:{}}
    expect(parseResolution(JSON.stringify(raw))).toEqual(raw)
    expect(() => parseResolution(JSON.stringify({...raw,hourly:{'Le Bébé - Hauer':1546}}))).toThrow()
  })
  it('não infere Hauer a partir de ID numérico ou identificador sem nome confirmado', () => {
    const mappings: Record<string, number>[] = [{}, {'1510':1510}, {'synthetic-m':1510}]
    for (const mapping of mappings) {
      expect(parseDaily({'2026-12-17':{'Le Bébé - Hauer':7}},mapping)).toEqual({rows:[],unknown:true})
    }
  })
  it('rejeita duas contagens da mesma loja/dia/hora com aliases diferentes', () => {
    const mapping = {'Le Bébé - Marechal':1510}
    expect(() => parseDaily({'2026-12-17':{'Le Bébé - Hauer':7,'Le Bébé - Marechal':7}},mapping)).toThrow()
    expect(() => parseHourly(['Le Bébé - Hauer','Le Bébé - Marechal'].map(store_identifier => ({store_identifier,day:'2026-12-17',hour:10,count:5})),mapping)).toThrow()
  })
})
