// Contrato de handlers/serviços reais, com Auth, RPC, banco e provedor simulados.
// Nenhuma conexão operacional, mensagem ou fechamento externo é executado.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST as pausar } from '@/app/api/hub-vendas/pausar/route'
import { POST as reativar } from '@/app/api/hub-vendas/reativar/route'
import { PATCH as limite } from '@/app/api/hub-vendas/limite/route'
import { POST as fila } from '@/app/api/hub-vendas/filas/[id]/acao/route'
import { POST as fechar } from '@/app/api/digisac/finalizacoes-automaticas/[id]/fechar/route'
import { POST as verificar } from '@/app/api/digisac/finalizacoes-automaticas/[id]/verificar-status/route'
import { fecharRegistroAutomaticoDigisac, type RegistroParaFechar } from '@/lib/digisac/finalizacoesAutomaticas'

const mocks = vi.hoisted(() => ({ auth: vi.fn(), capacidade: vi.fn(), rpc: vi.fn(), from: vi.fn(), raw: vi.fn(), get: vi.fn() }))
vi.mock('@/lib/auth/module-access', () => ({ requireModuleAccess: mocks.auth, requireHubVendasManageAccess: mocks.auth }))
vi.mock('./migracao-servidor', () => ({ exigirCapacidade: mocks.capacidade }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: () => ({ from: mocks.from, rpc: mocks.rpc }) }))
vi.mock('@/lib/digisac/clienteDigisac', () => ({ fetchDigisacRaw: mocks.raw, fetchDigisac: mocks.get }))
const idA = '00000000-0000-4000-8000-000000000001'
const idB = '00000000-0000-4000-8000-000000000002'
const registro = (id = idA): RegistroParaFechar => ({ id, digisac_ticket_id:'ticket-' + id, digisac_contact_id:'contato-' + id,
  service_id:'conexao-sintetica', status:'pendente', protocolo:'SINTETICO', nome_contato:'Cliente sintético', ticket_history_url:null })
const registros = new Map<string, RegistroParaFechar>()
const atualizacoes: { id: string; campos: Record<string, unknown> }[] = []
let erroBanco = false
let conexaoHabilitada = true
function query(tabela: string) {
  let id = ''; let campos: Record<string, unknown> | null = null
  const resultado = () => ({ data: campos ? null : tabela === 'digisac_conexoes_automacao' ? (conexaoHabilitada ? { id:'conexao-sintetica' } : null) : registros.get(id) ?? null,
    error: campos && erroBanco ? { message:'falha_persistencia_sintetica' } : null })
  const q = {
    select() { return q }, update(valor: Record<string, unknown>) { campos = valor; return q },
    eq(chave: string, valor: string) { if (chave === 'id') { id = valor; if (campos) atualizacoes.push({ id, campos }) } return q },
    single() { return Promise.resolve(resultado()) }, maybeSingle() { return Promise.resolve(resultado()) },
    then(resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) { return Promise.resolve(resultado()).then(resolve, reject) },
  }
  return q
}
beforeEach(() => {
  vi.clearAllMocks(); registros.clear(); registros.set(idA, registro()); atualizacoes.length = 0; erroBanco = false; conexaoHabilitada = true
  mocks.auth.mockResolvedValue({ ok:true, email:'operador-sintetico@example.invalid', allowedUser:{ id:'permitido-sintetico', ativo:true } })
  mocks.capacidade.mockResolvedValue(null); mocks.from.mockImplementation(query)
  mocks.raw.mockResolvedValue(new Response(null, { status:204 })); mocks.get.mockResolvedValue({ isOpen:false })
  mocks.rpc.mockImplementation(async (nome: string, parametros: Record<string, unknown>) => ({ error:null, data:{ ok:true,
    pausada:nome.includes('pausar'), motivo:parametros.p_motivo, atualizado_em:'2026-12-09T12:00:00Z',
    valor_anterior:1, valor_novo:parametros.p_novo_limite, fila_id:parametros.p_fila_id, status:'cancelada' } }))
})
const req = (body: Record<string, unknown>, metodo = 'POST') => new NextRequest('http://localhost/api/sintetico', { method:metodo, body:JSON.stringify(body) })
const ctx = (id = idA) => ({ params:Promise.resolve({ id }) })

describe('Hub — caminhos positivos preservam contrato e autorização', () => {
  it.each([[pausar, 'hub_vendas_pausar_automacao', true], [reativar, 'hub_vendas_reativar_automacao', false]] as const)(
    '%s encaminha comando confirmado e identidade do servidor', async (handler, rpc, pausada) => {
      const resposta = await handler(req({ confirmado:true, motivo:'ensaio isolado', email:'ignorar-cliente@example.invalid' }))
      expect(resposta.status).toBe(200)
      expect((await resposta.json()).pausada).toBe(pausada)
      expect(mocks.rpc).toHaveBeenCalledWith(rpc, { p_email:'operador-sintetico@example.invalid', p_motivo:'ensaio isolado' })
      expect(mocks.capacidade).toHaveBeenCalledWith(expect.objectContaining({ ok:true }), 'hub_vendas_gestao.estado_alterar')
    })
  it('altera limite válido com o adapter real e uma única RPC', async () => {
    const resposta = await limite(req({ confirmado:true, limite:2 }, 'PATCH'))
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toMatchObject({ ok:true, valorAnterior:1, valorNovo:2 })
    expect(mocks.rpc).toHaveBeenCalledTimes(1)
  })
  it.each([
    ['cancelar_agendada', 'hub_vendas_cancelar_fila_agendada'], ['reprocessar_erro', 'hub_vendas_reprocessar_fila_erro'],
    ['liberar_analise_manual', 'hub_vendas_liberar_analise_manual'],
  ])('%s mantém alvo e RPC corretos', async (acao, rpc) => {
    const resposta = await fila(req({ confirmado:true, acao, motivo:'ensaio' }), ctx())
    expect(resposta.status).toBe(200)
    expect(mocks.rpc).toHaveBeenCalledWith(rpc, expect.objectContaining({ p_fila_id:idA, p_email:'operador-sintetico@example.invalid' }))
  })
  it('não executa a mutação sem a confirmação operacional existente', async () => {
    expect((await pausar(req({ motivo:'ensaio', confirmado:false }))).status).toBe(400)
    expect(mocks.rpc).not.toHaveBeenCalled()
  })
  it('transição rejeitada pela RPC continua 409, sem segunda tentativa', async () => {
    mocks.rpc.mockResolvedValue({ data:null, error:{ message:'Transição inválida: estado alterado' } })
    expect((await fila(req({ confirmado:true, acao:'reprocessar_erro' }), ctx())).status).toBe(409)
    expect(mocks.rpc).toHaveBeenCalledTimes(1)
  })
  it('timeout da RPC não vira sucesso nem retry automático', async () => {
    mocks.rpc.mockRejectedValue(new Error('timeout sintético'))
    expect((await pausar(req({ confirmado:true, motivo:'ensaio' }))).status).toBe(500)
    expect(mocks.rpc).toHaveBeenCalledTimes(1)
  })
  it('respostas concorrentes em ordem inversa preservam o alvo de cada comando', async () => {
    const resolver = new Map<string, (v: unknown) => void>()
    mocks.rpc.mockImplementation((_nome: string, parametros: { p_fila_id:string }) => new Promise(resolve => resolver.set(parametros.p_fila_id, resolve)))
    const a = fila(req({ confirmado:true, acao:'reprocessar_erro' }), ctx(idA))
    const b = fila(req({ confirmado:true, acao:'reprocessar_erro' }), ctx(idB))
    await vi.waitFor(() => expect(resolver.size).toBe(2))
    resolver.get(idB)!({ data:{ ok:true, fila_id:idB, status:'pendente' }, error:null })
    resolver.get(idA)!({ data:{ ok:true, fila_id:idA, status:'pendente' }, error:null })
    expect(await (await a).json()).toMatchObject({ filaId:idA })
    expect(await (await b).json()).toMatchObject({ filaId:idB })
    // Não é ensaio de lock/transação PostgreSQL: apenas contrato concorrente do adapter.
  })
})

describe('DigiSac — provedor simulado, sucesso, erro e recuperação', () => {
  it('handler autorizado executa o serviço real com um POST simulado e persiste conclusão', async () => {
    const resposta = await fechar(req({}), ctx())
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toMatchObject({ ok:true, registroId:idA })
    expect(mocks.raw).toHaveBeenCalledTimes(1)
    expect(mocks.raw).toHaveBeenCalledWith('/contacts/contato-' + idA + '/ticket/close', expect.objectContaining({ method:'POST' }))
    expect(atualizacoes).toEqual([{ id:idA, campos:expect.objectContaining({ status:'finalizado', erro:null }) }])
  })
  it('HTTP de erro seguido de confirmação fechada reconcilia sem repetir fechamento', async () => {
    mocks.raw.mockResolvedValue(new Response('falha sintética', { status:500 }))
    const resposta = await fecharRegistroAutomaticoDigisac(registro(), { from:mocks.from } as never)
    expect(resposta.ok).toBe(true); expect(resposta.aviso).toContain('confirmado como fechado')
    expect(mocks.raw).toHaveBeenCalledTimes(1)
    expect(atualizacoes[0].campos.status).toBe('finalizado')
  })
  it('HTTP de erro com chamado ainda aberto mantém erro, sem alegar conclusão', async () => {
    mocks.raw.mockResolvedValue(new Response('falha sintética', { status:500 })); mocks.get.mockResolvedValue({ isOpen:true })
    const resposta = await fecharRegistroAutomaticoDigisac(registro(), { from:mocks.from } as never)
    expect(resposta.ok).toBe(false); expect(atualizacoes[0].campos.status).toBe('erro')
    expect(mocks.raw).toHaveBeenCalledTimes(1)
  })
  it('timeout seguido de consulta confirmada fechada recupera sem reenviar comando', async () => {
    mocks.raw.mockRejectedValue(new Error('timeout sintético'))
    const resposta = await fecharRegistroAutomaticoDigisac(registro(), { from:mocks.from } as never)
    expect(resposta.ok).toBe(true); expect(resposta.aviso).toContain('apos erro de comunicacao')
    expect(mocks.raw).toHaveBeenCalledTimes(1)
  })
  it('timeout também na verificação preserva resultado não confirmado', async () => {
    mocks.raw.mockRejectedValue(new Error('timeout sintético')); mocks.get.mockRejectedValue(new Error('consulta indisponível'))
    const resposta = await fecharRegistroAutomaticoDigisac(registro(), { from:mocks.from } as never)
    expect(resposta.ok).toBe(false); expect(atualizacoes.every(a => a.campos.status !== 'finalizado')).toBe(true)
    expect(mocks.raw).toHaveBeenCalledTimes(1); expect(mocks.get).toHaveBeenCalledTimes(2)
  })
  it('falha local após sucesso externo expõe aviso de reconciliação e não repete POST', async () => {
    erroBanco = true
    const resposta = await fechar(req({}), ctx())
    expect(await resposta.json()).toMatchObject({ ok:true, aviso:'Chamado fechado no Digisac, mas erro ao atualizar banco' })
    expect(mocks.raw).toHaveBeenCalledTimes(1)
    // Contrato legado explícito: estado local durável não foi confirmado. Não é rollback externo.
  })
  it('verificação positiva atualiza somente o registro consultado sem comando de fechamento', async () => {
    const resposta = await verificar(req({}), ctx())
    expect(resposta.status).toBe(200)
    expect((await resposta.json()).ok).toBe(true)
    expect(mocks.raw).not.toHaveBeenCalled(); expect(atualizacoes[0].id).toBe(idA)
  })
  it('conexão desabilitada e status finalizado conservam barreiras anteriores', async () => {
    conexaoHabilitada = false
    expect((await fechar(req({}), ctx())).status).toBe(403)
    registros.set(idA, { ...registro(), status:'finalizado' })
    expect((await fechar(req({}), ctx())).status).toBe(409)
    expect(mocks.raw).not.toHaveBeenCalled()
  })
  it('duas operações de registros distintos não trocam persistência quando o provedor responde invertido', async () => {
    const resolver = new Map<string, (v: Response) => void>()
    mocks.raw.mockImplementation((url: string) => new Promise<Response>(resolve => resolver.set(url, resolve)))
    const a = fecharRegistroAutomaticoDigisac(registro(idA), { from:mocks.from } as never)
    const b = fecharRegistroAutomaticoDigisac(registro(idB), { from:mocks.from } as never)
    resolver.get('/contacts/contato-' + idB + '/ticket/close')!(new Response(null, { status:204 }))
    resolver.get('/contacts/contato-' + idA + '/ticket/close')!(new Response(null, { status:204 }))
    expect((await a).id).toBe(idA); expect((await b).id).toBe(idB)
    expect(atualizacoes.map(a => a.id)).toEqual([idB, idA])
    // Não prova idempotência do mesmo registro: o caminho legado não contém claim/CAS.
  })
})
