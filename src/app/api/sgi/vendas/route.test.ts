import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const state = vi.hoisted(() => ({authorized:true,filters:[] as Array<{column:string;values:string[]}>}))
vi.mock('@/lib/auth/sgi-auth', () => ({validateComercialUser:async () => ({authorized:state.authorized})}))
vi.mock('@/lib/supabase/server', () => ({createClient:async () => ({
  from: () => {
    let columns = ''
    const rows = [{filial:'LEBEBE MARECHAL',valor_total:10},{filial:'LEBEBE HAUER',valor_total:20}]
    const query = {
      select: (value:string) => {columns=value;return query},
      order: () => query, range: () => query,
      in: (column:string,values:string[]) => {state.filters.push({column,values});return query},
      then: (resolve:(value:unknown)=>unknown) => Promise.resolve({data:rows,count:columns.startsWith('id,')?2:null,error:null}).then(resolve),
    }
    return query
  },
})}))
import { POST } from './route'

beforeEach(() => {state.authorized=true;state.filters=[]})

describe('filtro de vendas SGI após renomeação da filial', () => {
  it.each([{filial:'LEBEBE MARECHAL'},{filiais:['LEBEBE HAUER']},{filiais:['LEBEBE MARECHAL','LEBEBE HAUER']}])('lista e cards consultam os dois nomes para %j', async body => {
    const response = await POST(new NextRequest('http://localhost/api/sgi/vendas',{method:'POST',body:JSON.stringify(body)}))
    expect(response.status).toBe(200)
    expect(state.filters).toEqual([
      {column:'filial',values:['LEBEBE HAUER','LEBEBE MARECHAL']},
      {column:'filial',values:['LEBEBE HAUER','LEBEBE MARECHAL']},
    ])
    const result = await response.json()
    expect(result.vendas.map((row:{filial:string}) => row.filial)).toEqual(['LEBEBE HAUER','LEBEBE HAUER'])
    expect(result.cards.valor_total).toBe(30)
    expect(result.total).toBe(2)
  })
  it('mantém a autorização existente', async () => {
    state.authorized=false
    expect((await POST(new NextRequest('http://localhost/api/sgi/vendas',{method:'POST',body:'{}'}))).status).toBe(403)
    expect(state.filters).toEqual([])
  })
})
