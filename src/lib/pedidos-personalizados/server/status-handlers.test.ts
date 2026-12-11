import { NextResponse } from 'next/server'
import { describe, expect, it, vi } from 'vitest'
import type { ContextoPedidosPersonalizados } from './contexto'
import { transicionarStatus, type DependenciasApiStatus } from './status-handlers'

const PEDIDO = '10000000-0000-4000-8000-000000000001'
const USUARIO = '20000000-0000-4000-8000-000000000001'
const UNIDADE = '30000000-0000-4000-8000-000000000001'
const EVENTO = '40000000-0000-4000-8000-000000000001'

function contexto(): ContextoPedidosPersonalizados {
  const perfil = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn(async () => ({ data: { app_perfis_acesso: { chave: 'gestao', ativo: true } }, error: null })) }
  perfil.select.mockReturnValue(perfil); perfil.eq.mockReturnValue(perfil)
  return {
    supabase: { from: vi.fn(() => perfil) } as unknown as ContextoPedidosPersonalizados['supabase'],
    allowedUser: { id: USUARIO, email: 'teste@example.com', role: 'user' } as ContextoPedidosPersonalizados['allowedUser'],
    moduloAutorizado: 'pedidos_personalizados_gestao',
    verificarCapacidade: vi.fn(async () => null),
    unidades: [{ id: UNIDADE, chave: 'bigorrilho', nome: 'BIGORRILHO', nomeExibicao: 'BIGORRILHO' }],
  }
}

function deps(status = 'VENDA FECHADA', overrides: Record<string, unknown> = {}) {
  const repo = {
    buscarPedidoNoEscopo: vi.fn().mockResolvedValue({ data: { id: PEDIDO, unidade_id: UNIDADE, status, version: 1, fornecedor: { chave: 'moriah_tapetes' }, numero_lancamento: '0001', numero_pedido_compra: '123', data_pedido_fornecedor: '2026-08-06', comprador: 'ANA', data_entrega: '2026-08-20' }, error: null }),
    transicionarStatus: vi.fn().mockResolvedValue({ data: { evento_id: EVENTO, status: 'AGUARDANDO LAYOUT', version: 2 }, error: null }),
    ...overrides,
  }
  return {
    repo,
    deps: {
      carregarContexto: vi.fn().mockResolvedValue({ ok: true, contexto: contexto() }),
      criarRepositorio: vi.fn().mockReturnValue(repo),
    } as unknown as DependenciasApiStatus,
  }
}

function request(body: unknown) {
  return new Request('http://localhost/status', { method: 'POST', body: JSON.stringify(body) })
}

function contextoPerfil(chave: string | null, ativo = true) {
  const ctx = contexto()
  const q = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn(async () => ({ data: chave === null ? null : { app_perfis_acesso: { chave, ativo } }, error: null })) }
  q.select.mockReturnValue(q); q.eq.mockReturnValue(q)
  ctx.supabase = { from: vi.fn(() => q) } as unknown as ContextoPedidosPersonalizados['supabase']
  return ctx
}

describe('handler de transicao de status', () => {
  it.each(['consultora', 'supervisora_loja'])('D-013: %s continua fechando o rascunho, sem exigir perfil operacional', async chave => {
    const c = deps('RASCUNHO'), ctx = contextoPerfil(chave)
    vi.mocked(c.deps.carregarContexto).mockResolvedValue({ ok: true, contexto: ctx })
    expect((await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'VENDA FECHADA', numeroLancamento: '123' }), PEDIDO, c.deps)).status).toBe(200)
    expect(ctx.supabase.from).not.toHaveBeenCalled()
    expect(ctx.verificarCapacidade).toHaveBeenCalledWith('pedidos_personalizados.status_alterar', expect.anything(), expect.anything())
    expect(c.repo.transicionarStatus).toHaveBeenCalledWith(expect.objectContaining({ p_status_destino: 'VENDA FECHADA', p_usuario_id: USUARIO, p_expected_version: 1 }))
  })
  it.each(['moriah_tapetes', 'lebebe_exclusive', 'decorisi'])('D-013: consultora não avança após Venda fechada em %s', async fornecedor => {
    const rpcDecorisi = vi.fn(), c = deps('VENDA FECHADA', {
      buscarPedidoNoEscopo: vi.fn().mockResolvedValue({ data: { status: 'VENDA FECHADA', fornecedor: { chave: fornecedor } }, error: null }),
      transicionarStatusDecorisi: rpcDecorisi,
    })
    const ctx = contextoPerfil('consultora')
    vi.mocked(c.deps.carregarContexto).mockResolvedValue({ ok: true, contexto: ctx })
    const destino = fornecedor === 'moriah_tapetes' ? 'AGUARDANDO LAYOUT' : 'EM PRODUÇÃO'
    const response = await transicionarStatus(request({ expectedVersion: 1, statusDestino: destino, comprador: 'GESTAO' }), PEDIDO, c.deps)
    expect(response.status).toBe(403)
    expect(c.repo.transicionarStatus).not.toHaveBeenCalled(); expect(rpcDecorisi).not.toHaveBeenCalled()
  })
  it.each(['gestao', 'pos_venda'])('D-013: perfil ativo %s conserva avanço e conflito de versão', async chave => {
    const c = deps(), ctx = contextoPerfil(chave)
    vi.mocked(c.deps.carregarContexto).mockResolvedValue({ ok: true, contexto: ctx })
    expect((await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'AGUARDANDO LAYOUT' }), PEDIDO, c.deps)).status).toBe(200)
    c.repo.transicionarStatus.mockResolvedValueOnce({ data: null, error: { code: 'P0003', message: 'CONFLITO_VERSAO' } })
    expect((await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'AGUARDANDO LAYOUT' }), PEDIDO, c.deps)).status).toBe(409)
  })
  it('D-013: superadmin avança sem vínculo de perfil; o módulo/escopo continuam anteriores', async () => {
    const c = deps(), ctx = contextoPerfil(null)
    ctx.allowedUser.role = 'superadmin'
    vi.mocked(c.deps.carregarContexto).mockResolvedValue({ ok: true, contexto: ctx })
    expect((await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'AGUARDANDO LAYOUT' }), PEDIDO, c.deps)).status).toBe(200)
    expect(ctx.supabase.from).not.toHaveBeenCalled()
  })
  it('D-013: perfil forjado no body é rejeitado sem consulta nem RPC', async () => {
    const c = deps(), ctx = contextoPerfil('consultora')
    vi.mocked(c.deps.carregarContexto).mockResolvedValue({ ok: true, contexto: ctx })
    expect((await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'AGUARDANDO LAYOUT', perfilChave: 'gestao' }), PEDIDO, c.deps)).status).toBe(422)
    expect(ctx.supabase.from).not.toHaveBeenCalled(); expect(c.deps.criarRepositorio).not.toHaveBeenCalled()
  })
  it('D-013: pedido fora do escopo retorna404 antes de ler perfil ou avançar', async () => {
    const c = deps('VENDA FECHADA', { buscarPedidoNoEscopo: vi.fn().mockResolvedValue({ data: null, error: null }) }), ctx = contextoPerfil('gestao')
    vi.mocked(c.deps.carregarContexto).mockResolvedValue({ ok: true, contexto: ctx })
    expect((await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'AGUARDANDO LAYOUT' }), PEDIDO, c.deps)).status).toBe(404)
    expect(ctx.supabase.from).not.toHaveBeenCalled(); expect(c.repo.transicionarStatus).not.toHaveBeenCalled()
    expect(c.repo.buscarPedidoNoEscopo).toHaveBeenCalledWith(PEDIDO, [UNIDADE])
  })
  it('D-013: falha de leitura do perfil retorna503 sem chamada de transição', async () => {
    const c = deps(), ctx = contextoPerfil('gestao')
    vi.mocked(ctx.supabase.from).mockImplementationOnce(() => { throw Error('fixture_indisponivel') })
    vi.mocked(c.deps.carregarContexto).mockResolvedValue({ ok: true, contexto: ctx })
    expect((await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'AGUARDANDO LAYOUT' }), PEDIDO, c.deps)).status).toBe(503)
    expect(c.repo.transicionarStatus).not.toHaveBeenCalled()
  })
  it('cancelar mantém capacidade própria e não ganha a restrição de perfil do avanço', async () => {
    const c = deps(), ctx = contextoPerfil('consultora')
    vi.mocked(c.deps.carregarContexto).mockResolvedValue({ ok: true, contexto: ctx })
    expect((await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'CANCELADO', justificativa: 'Solicitação do cliente' }), PEDIDO, c.deps)).status).toBe(200)
    expect(ctx.supabase.from).not.toHaveBeenCalled()
    expect(ctx.verificarCapacidade).toHaveBeenCalledExactlyOnceWith('pedidos_personalizados.cancelar', expect.anything(), expect.anything())
  })
  it('nega cancelar antes de consultar pedido ou chamar RPC', async () => {
    const cenario = deps()
    const ctx = contexto()
    const verificar = vi.fn(async () => NextResponse.json({ ok: false, message: 'Negado' }, { status: 403 }))
    ctx.verificarCapacidade = verificar
    vi.mocked(cenario.deps.carregarContexto).mockResolvedValue({ ok: true, contexto: ctx })
    const response = await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'CANCELADO', justificativa: 'Solicitação sintética' }), PEDIDO, cenario.deps)
    expect(response.status).toBe(403)
    expect(verificar).toHaveBeenCalledWith('pedidos_personalizados.cancelar', expect.anything(), { modulo: 'pedidos_personalizados_gestao', rota: '/pedidos-personalizados' })
    expect(cenario.deps.criarRepositorio).not.toHaveBeenCalled()
  })
  it('ausência do verificador não concede cancelamento', async () => {
    const cenario = deps()
    const ctx = contexto(); delete ctx.verificarCapacidade
    vi.mocked(cenario.deps.carregarContexto).mockResolvedValue({ ok: true, contexto: ctx })
    expect((await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'CANCELADO', justificativa: 'Solicitação sintética' }), PEDIDO, cenario.deps)).status).toBe(503)
    expect(cenario.deps.criarRepositorio).not.toHaveBeenCalled()
  })
  it('aplica a capacidade própria de avanço D-013 antes da consulta sem usar cancelar', async () => {
    const cenario = deps()
    const ctx = contexto()
    ctx.verificarCapacidade = vi.fn(async () => NextResponse.json({ ok: false, message: 'Negado' }, { status: 403 }))
    vi.mocked(cenario.deps.carregarContexto).mockResolvedValue({ ok: true, contexto: ctx })
    expect((await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'AGUARDANDO LAYOUT' }), PEDIDO, cenario.deps)).status).toBe(403)
    expect(ctx.verificarCapacidade).toHaveBeenCalledExactlyOnceWith('pedidos_personalizados.status_alterar', expect.anything(), { modulo: 'pedidos_personalizados_gestao', rota: '/pedidos-personalizados' })
    expect(cenario.deps.criarRepositorio).not.toHaveBeenCalled()
  })

  it.each([null, { code: 'P0001', message: 'TRANSICAO_STATUS_INVALIDA' }])('delega o caminho direto Decorisi à composição validada pela RPC: %j', async (error) => {
    const transicionarStatusDecorisi = vi.fn().mockResolvedValue({ data: { evento_id: EVENTO, status: 'EM PRODUÇÃO', version: 2 }, error })
    const cenario = deps('VENDA FECHADA', {
      buscarPedidoNoEscopo: vi.fn().mockResolvedValue({ data: { id: PEDIDO, status: 'VENDA FECHADA', fornecedor: { chave: 'decorisi' } }, error: null }),
      transicionarStatusDecorisi,
    })
    const response = await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'EM PRODUÇÃO', numeroPedidoCompra: '123', dataPedidoFornecedor: '2026-10-14', comprador: 'Teste', dataEntrega: '2026-10-24' }), PEDIDO, cenario.deps)
    expect(response.status).toBe(error ? 422 : 200)
    expect(transicionarStatusDecorisi).toHaveBeenCalledWith(expect.objectContaining({ p_status_destino: 'EM PRODUÇÃO', p_expected_version: 1, p_usuario_id: USUARIO }))
    expect(cenario.repo.transicionarStatus).not.toHaveBeenCalled()
  })
  it('executa a transicao permitida com usuario e versao', async () => {
    const cenario = deps()
    const response = await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'AGUARDANDO LAYOUT' }), PEDIDO, cenario.deps)
    expect(response.status).toBe(200)
    expect(cenario.repo.transicionarStatus).toHaveBeenCalledWith(expect.objectContaining({ p_pedido_id: PEDIDO, p_usuario_id: USUARIO, p_expected_version: 1 }))
    expect(await response.json()).toMatchObject({ eventoId: EVENTO, status: 'AGUARDANDO LAYOUT', version: 2 })
  })

  it('rejeita atalho antes da RPC', async () => {
    const cenario = deps()
    const response = await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'EM PRODUÇÃO', numeroPedidoCompra: '123', dataPedidoFornecedor: '2026-08-06', comprador: 'ANA' }), PEDIDO, cenario.deps)
    expect(response.status).toBe(422)
    expect(cenario.repo.transicionarStatus).not.toHaveBeenCalled()
  })

  it('encaminha transições operacionais Decorisi para a RPC própria', async () => {
    const transicionarStatusDecorisi = vi.fn().mockResolvedValue({
      data: { evento_id: EVENTO, status: 'AGUARDANDO LAYOUT', version: 2 },
      error: null,
    })
    const cenario = deps('VENDA FECHADA', {
      buscarPedidoNoEscopo: vi.fn().mockResolvedValue({
        data: { id: PEDIDO, unidade_id: UNIDADE, status: 'VENDA FECHADA', version: 1, fornecedor: { chave: 'decorisi' } },
        error: null,
      }),
      transicionarStatusDecorisi,
    })
    const response = await transicionarStatus(
      request({ expectedVersion: 1, statusDestino: 'AGUARDANDO LAYOUT', numeroPedidoCompra: '123', dataPedidoFornecedor: '2026-08-06', comprador: 'ANA' }),
      PEDIDO,
      cenario.deps,
    )
    expect(response.status).toBe(200)
    expect(transicionarStatusDecorisi).toHaveBeenCalledWith(expect.objectContaining({
      p_pedido_id: PEDIDO,
      p_usuario_id: USUARIO,
      p_expected_version: 1,
      p_status_destino: 'AGUARDANDO LAYOUT',
    }))
    expect(cenario.repo.transicionarStatus).not.toHaveBeenCalled()
  })

  it('impede fechar rascunho Decorisi pelo endpoint genérico', async () => {
    const transicionarStatusDecorisi = vi.fn()
    const cenario = deps('RASCUNHO', {
      buscarPedidoNoEscopo: vi.fn().mockResolvedValue({
        data: { id: PEDIDO, unidade_id: UNIDADE, status: 'RASCUNHO', version: 1, fornecedor: { chave: 'decorisi' } },
        error: null,
      }),
      transicionarStatusDecorisi,
    })
    const response = await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'VENDA FECHADA' }), PEDIDO, cenario.deps)
    expect(response.status).toBe(422)
    expect((await response.json()).erro).toBe('FECHAMENTO_DECORISI_REQUER_COTACAO')
    expect(transicionarStatusDecorisi).not.toHaveBeenCalled()
  })

  it('exige lançamento antes de fechar a venda somente para Moriah', async () => {
    for (const fornecedor of ['moriah_tapetes']) {
      const cenario = deps('RASCUNHO', {
        buscarPedidoNoEscopo: vi.fn().mockResolvedValue({
          data: { id: PEDIDO, unidade_id: UNIDADE, status: 'RASCUNHO', version: 1, fornecedor: { chave: fornecedor }, numero_lancamento: null },
          error: null,
        }),
      })
      const response = await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'VENDA FECHADA' }), PEDIDO, cenario.deps)
      expect(response.status).toBe(422)
      expect((await response.json()).erro).toBe('NUMERO_LANCAMENTO_OBRIGATORIO')
      expect(cenario.repo.transicionarStatus).not.toHaveBeenCalled()
    }
  })

  it('encaminha o lançamento na mesma operação de fechamento para qualquer fornecedor', async () => {
    for (const fornecedor of ['moriah_tapetes', 'lebebe_exclusive']) {
      const transicionarStatusRepo = vi.fn().mockResolvedValue({
        data: { evento_id: EVENTO, status: 'VENDA FECHADA', version: 2 },
        error: null,
      })
      const cenario = deps('RASCUNHO', {
        buscarPedidoNoEscopo: vi.fn().mockResolvedValue({
          data: { id: PEDIDO, unidade_id: UNIDADE, status: 'RASCUNHO', version: 1, fornecedor: { chave: fornecedor }, numero_lancamento: null },
          error: null,
        }),
        transicionarStatus: transicionarStatusRepo,
      })
      const response = await transicionarStatus(
        request({ expectedVersion: 1, statusDestino: 'VENDA FECHADA', numeroLancamento: '000123' }),
        PEDIDO,
        cenario.deps,
      )

      expect(response.status).toBe(200)
      expect(transicionarStatusRepo).toHaveBeenCalledWith(expect.objectContaining({
        p_status_destino: 'VENDA FECHADA',
        p_numero_lancamento: '000123',
      }))
    }
  })

  it('bloqueia Exclusive em produção sem lançamento e encaminha o lançamento válido na mesma RPC', async () => {
    const bloqueado = deps('VENDA FECHADA', {
      buscarPedidoNoEscopo: vi.fn().mockResolvedValue({ data: { id: PEDIDO, unidade_id: UNIDADE, status: 'VENDA FECHADA', version: 1, fornecedor: { chave: 'lebebe_exclusive' }, numero_lancamento: null }, error: null }),
    })
    const respostaBloqueada = await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'EM PRODUÇÃO', numeroPedidoCompra: '123', dataPedidoFornecedor: '2026-08-06', comprador: 'ANA', dataEntrega: '2026-08-20' }), PEDIDO, bloqueado.deps)
    expect(respostaBloqueada.status).toBe(422)
    expect((await respostaBloqueada.json()).mensagem).toBe('Informe o número de lançamento da venda antes de continuar.')
    const transicionarStatusRepo = vi.fn().mockResolvedValue({ data: { evento_id: EVENTO, status: 'EM PRODUÇÃO', version: 2 }, error: null })
    const valido = deps('VENDA FECHADA', {
      buscarPedidoNoEscopo: vi.fn().mockResolvedValue({ data: { id: PEDIDO, unidade_id: UNIDADE, status: 'VENDA FECHADA', version: 1, fornecedor: { chave: 'lebebe_exclusive' }, numero_lancamento: null, numero_pedido_compra: '123', data_pedido_fornecedor: '2026-08-06', comprador: 'ANA', data_entrega: '2026-08-20' }, error: null }),
      transicionarStatus: transicionarStatusRepo,
    })
    const respostaValida = await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'EM PRODUÇÃO', numeroLancamento: '65459', numeroPedidoCompra: '123', dataPedidoFornecedor: '2026-08-06', comprador: 'ANA', dataEntrega: '2026-08-20' }), PEDIDO, valido.deps)
    expect(respostaValida.status).toBe(200)
    expect(transicionarStatusRepo).toHaveBeenCalledWith(expect.objectContaining({ p_numero_lancamento: '65459' }))
  })

  it('nao revela pedido fora do escopo', async () => {
    const cenario = deps('VENDA FECHADA', { buscarPedidoNoEscopo: vi.fn().mockResolvedValue({ data: null, error: null }) })
    expect((await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'AGUARDANDO LAYOUT' }), PEDIDO, cenario.deps)).status).toBe(404)
  })

  it('mapeia conflito de versao sem alteracao parcial', async () => {
    const cenario = deps('VENDA FECHADA', { transicionarStatus: vi.fn().mockResolvedValue({ data: null, error: { code: 'P0003', message: 'CONFLITO_VERSAO' } }) })
    const response = await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'AGUARDANDO LAYOUT' }), PEDIDO, cenario.deps)
    expect(response.status).toBe(409)
    expect((await response.json()).erro).toBe('CONFLITO_VERSAO')
  })

  it('exige a previsão para produção e justificativa de cancelamento', async () => {
    const producao = deps('AGUARDANDO APROVAÇÃO DO CLIENTE', { buscarPedidoNoEscopo: vi.fn().mockResolvedValue({ data: { id: PEDIDO, unidade_id: UNIDADE, status: 'AGUARDANDO APROVAÇÃO DO CLIENTE', version: 1, fornecedor: { chave: 'moriah_tapetes' }, numero_pedido_compra: '123', data_pedido_fornecedor: '2026-08-06', comprador: 'ANA', data_entrega: null }, error: null }) })
    expect((await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'EM PRODUÇÃO' }), PEDIDO, producao.deps)).status).toBe(422)
    const cancelamento = deps()
    expect((await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'CANCELADO' }), PEDIDO, cancelamento.deps)).status).toBe(422)
  })

  it('exige e encaminha a data manual de recebimento', async () => {
    const cenario = deps('EM PRODUÇÃO')
    expect((await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'RECEBIDO' }), PEDIDO, cenario.deps)).status).toBe(422)
    const response = await transicionarStatus(request({ expectedVersion: 1, statusDestino: 'RECEBIDO', dataRecebimento: '2026-08-06' }), PEDIDO, cenario.deps)
    expect(response.status).toBe(200)
    expect(cenario.repo.transicionarStatus).toHaveBeenLastCalledWith(expect.objectContaining({ p_data_entrega: '2026-08-06' }))
  })

  it('rejeita data do pedido ao fornecedor futura na transicao para AGUARDANDO LAYOUT', async () => {
    const cenario = deps()
    const response = await transicionarStatus(
      request({ expectedVersion: 1, statusDestino: 'AGUARDANDO LAYOUT', numeroPedidoCompra: '123', dataPedidoFornecedor: '2099-01-01', comprador: 'ANA' }),
      PEDIDO,
      cenario.deps,
    )
    expect(response.status).toBe(422)
    const body = await response.json()
    expect(body.mensagem).toContain('não pode ser futura')
    expect(cenario.repo.transicionarStatus).not.toHaveBeenCalled()
  })
})
