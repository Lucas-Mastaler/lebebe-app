import { describe, expect, it, vi, beforeEach } from 'vitest'
import { POST, GET } from './route'
import { validateMaticUser } from '@/lib/auth/matic-auth'
import { createClient } from '@/lib/supabase/server'

vi.mock('@/lib/auth/matic-auth', () => ({
  validateMaticUser: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}))
const rpc = vi.fn()

function builder(result: unknown, onInsert: (payload: unknown) => void) {
  const chain: Record<string, unknown> = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    in: vi.fn(() => chain),
    or: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    order: vi.fn(() => chain),
    range: vi.fn(() => chain),
    insert: vi.fn((payload: unknown) => {
      onInsert(payload)
      return chain
    }),
    single: vi.fn(() => Promise.resolve(result)),
    then: (resolve: (value: unknown) => unknown, reject: (reason?: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  }
  return chain
}

function mockSupabase(queues: Record<string, unknown[]>, insertLog: Record<string, unknown[]>) {
  vi.mocked(createClient).mockResolvedValue({
    rpc,
    from: vi.fn((table: string) => {
      const queue = queues[table]
      if (!queue || queue.length === 0) throw new Error(`Sem mock para tabela ${table}`)
      return builder(queue.shift(), (payload) => {
        insertLog[table] = insertLog[table] || []
        insertLog[table].push(payload)
      })
    }),
  } as never)
}

describe('POST /api/recebimento', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    rpc.mockResolvedValue({data:{id:'rec-1',repetida:false},error:null})
    vi.mocked(validateMaticUser).mockResolvedValue({ authorized: true, userId: 'user-1' } as never)
  })

  it('não cria recebimento_itens para linha de NFe com ref batendo em produto cadastrado mas descrição contendo VOLUME (caso real do recebimento 33)', async () => {
    const insertLog: Record<string, unknown[]> = {}

    mockSupabase(
      {
        nfe_itens: [
          {
            data: [
              { id: 'ni-normal-1', nfe_id: 'nfe-1', codigo_produto: '00099999', descricao: 'PRODUTO NORMAL SEM VOLUME', quantidade: 2, volumes_por_item: 1, volumes_previstos_total: 2 },
              { id: 'ni-vol-1', nfe_id: 'nfe-1', codigo_produto: '00061714', descricao: 'VOLUME 01- OFF WHITE/FREIJO/ECO', quantidade: 2, volumes_por_item: 1, volumes_previstos_total: 2 },
            ],
            error: null,
          },
        ],
        nfe: [{ data: [{ id: 'nfe-1', numero_nf: '296631', is_os: false }], error: null }],
        matic_sku: [
          {
            data: [
              { codigo_produto: '17996', descricao: 'BERCO ZUPY NEW MATIC', ref_meia: null, ref_inteira: '61714', corredor_sugerido: null, nivel_sugerido: null, prateleira_sugerida: null, volumes_por_item: 2 },
            ],
          },
        ],
        recebimentos: [{ data: { id: 'rec-1' }, error: null }],
        recebimento_nfes: [{ error: null }],
        recebimento_itens: [{ data: { id: 'ri-1' }, error: null }],
        recebimento_item_volumes: [{ error: null }],
      },
      insertLog
    )

    const request = new Request('https://example.com/api/recebimento', {
      method: 'POST',
      body: JSON.stringify({
        periodo_inicio: '2026-08-18',
        periodo_fim: '2026-08-24',
        nfe_ids: ['nfe-1'],
      }),
    }) as never

    const response = await POST(request)
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body.id).toBe('rec-1')

    // Só o produto normal deve gerar recebimento_itens — a linha de volume avulso não.
    const agrupados = rpc.mock.calls[0][1].p_itens
    expect(agrupados).toHaveLength(1)
    expect(agrupados[0]).toMatchObject({
      nfe_item_id: 'ni-normal-1',
      volumes_previstos_total: 2,
      quantidade_total: 2,
    })
    expect(Object.values(insertLog).flat()).toHaveLength(0)
    expect(rpc).toHaveBeenCalledTimes(1)
  })
})


describe('Recebimento: resumo da lista e falha transacional',()=>{
  beforeEach(()=>{vi.clearAllMocks();vi.mocked(validateMaticUser).mockResolvedValue({authorized:true,userId:'user-sintetico'})})
  it.each([['normal',true],['os',true],['nenhuma',false]])('mantém indicador de divergência %s sem consultar detalhe',async(tipo,esperado)=>{
    const from=vi.fn(()=>builder({data:[{id:'rec-sintetico',status:'fechado',recebimento_nfes:[],recebimento_itens:[{volumes_previstos_total:2,volumes_recebidos_total:1,divergencia_tipo:tipo==='normal'?'faltou':null}],recebimento_os:[{os_numero:'OS-SINTETICA',volumes_previstos:1,volumes_recebidos:0,divergencia_tipo:tipo==='os'?'avaria':null}]}],count:1,error:null},()=>{}))
    vi.mocked(createClient).mockResolvedValue({from} as never)
    const res=await GET(new Request('https://example.invalid/api/recebimento') as never)
    const json=await res.json()
    expect(res.status).toBe(200);expect(json.data[0].tem_divergencias).toBe(esperado)
    expect(json.data[0]).toMatchObject({total_previsto:2,total_recebido:1})
    expect(from).toHaveBeenCalledTimes(1);expect(from).toHaveBeenCalledWith('recebimentos')
  })
  it('falha da RPC retorna erro, sem sucesso201 ou escritas avulsas',async()=>{
    const escritas:Record<string,unknown[]>={}
    mockSupabase({nfe_itens:[{data:[],error:null}],nfe:[{data:[{id:'nfe-sintetica',numero_nf:'0000',is_os:true}],error:null}],matic_sku:[{data:[],error:null}]},escritas)
    rpc.mockResolvedValue({data:null,error:{code:'XX000',message:'interno'}})
    const res=await POST(new Request('https://example.invalid/api/recebimento',{method:'POST',body:JSON.stringify({periodo_inicio:'2026-12-01',periodo_fim:'2026-12-09',nfe_ids:['nfe-sintetica'],operacao_id:'00000000-0000-4000-8000-000000000001'})}) as never)
    expect(res.status).toBe(500);expect(Object.values(escritas).flat()).toEqual([])
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc.mock.calls[0][1]).toMatchObject({p_operacao:'00000000-0000-4000-8000-000000000001',p_itens:[]})
    expect(JSON.stringify(await res.json())).not.toContain('interno')
  })
  it.each(['notas','catalogo'])('falha ao ler %s bloqueia antes de criar com agrupamento incompleto',async etapa=>{
    const escritas:Record<string,unknown[]>={}
    mockSupabase({nfe_itens:[{data:[],error:null}],nfe:[etapa==='notas'?{data:null,error:{code:'XX000'}}:{data:[{id:'nfe-sintetica',numero_nf:'0000',is_os:true}],error:null}],matic_sku:[{data:null,error:{code:'XX000'}}]},escritas)
    const res=await POST(new Request('https://example.invalid/api/recebimento',{method:'POST',body:JSON.stringify({periodo_inicio:'2026-12-01',periodo_fim:'2026-12-09',nfe_ids:['nfe-sintetica']})}) as never)
    expect(res.status).toBe(500);expect(rpc).not.toHaveBeenCalled();expect(Object.values(escritas).flat()).toEqual([])
  })

})
