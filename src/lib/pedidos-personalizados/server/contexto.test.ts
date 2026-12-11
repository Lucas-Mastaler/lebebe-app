import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextResponse } from 'next/server'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import { checkAccessWindowForUser } from '@/lib/auth/access-window'
import { requireModuleAccess } from '@/lib/auth/module-access'
import { criarMigracaoServidor } from '@/lib/auth/permissoes/migracao-servidor'
import { createServiceClient } from '@/lib/supabase/service'
import { carregarContextoPedidosPersonalizados } from './contexto'

const { exigir, consultar } = vi.hoisted(() => ({ exigir: vi.fn<(chave: string, ...args: unknown[]) => Promise<Response | null>>(async () => null), consultar: vi.fn<ReturnType<typeof criarMigracaoServidor>['consultar']>(async () => null) }))
vi.mock('@/lib/auth/permissoes/migracao-servidor', async importOriginal => ({ ...await importOriginal<typeof import('@/lib/auth/permissoes/migracao-servidor')>(), criarMigracaoServidor: vi.fn(() => ({ exigir, consultar })) }))
vi.mock('@/lib/auth/module-access', () => ({ requireModuleAccess: vi.fn() }))
vi.mock('@/lib/auth/api-auth', () => ({ requireAuthenticatedUser: vi.fn() }))
vi.mock('@/lib/auth/access-window', () => ({ checkAccessWindowForUser: vi.fn() }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))

const USUARIO_ID = '10000000-0000-4000-8000-000000000001'

function resposta(status: number) {
  return NextResponse.json({ ok: false }, { status })
}

function acesso(role = 'user') {
  return {
    ok: true as const,
    user: {} as never,
    email: 'tecnico@example.com',
    allowedUser: { id: USUARIO_ID, email: 'tecnico@example.com', role, ativo: true },
    acessoTotal: role === 'superadmin',
    moduleKey: 'pedidos_personalizados_novo' as const,
    origem: role === 'superadmin' ? 'superadmin' as const : 'perfil' as const,
  }
}

function fromComPerfil(perfil: unknown, erroPerfil: unknown = null) {
  return vi.fn((tabela: string) => {
    if (tabela === 'app_usuarios_perfis') {
      const chain = {
        select: vi.fn(() => chain),
        eq: vi.fn(() => chain),
        maybeSingle: vi.fn(() => Promise.resolve({ data: perfil, error: erroPerfil })),
      }
      return chain
    }
    return builder({
      data: [{ app_unidades: { id: '1', chave: 'bigorrilho', nome: 'BIGORRILHO', ativo: true } }],
      error: null,
    })
  })
}

function builder(resultado: unknown) {
  const chain = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    in: vi.fn(() => chain),
    order: vi.fn(() => Promise.resolve(resultado)),
    maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
  }
  return chain
}

describe('contexto e escopo de pedidos personalizados', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    exigir.mockResolvedValue(null)
    vi.mocked(requireAuthenticatedUser).mockResolvedValue({
      ok: true,
      user: {} as never,
      email: 'tecnico@example.com',
      allowedUser: { id: USUARIO_ID, email: 'tecnico@example.com', role: 'user', ativo: true },
    })
    vi.mocked(checkAccessWindowForUser).mockResolvedValue({
      ok: true,
      permitido: true,
      motivo: 'dentro_da_janela',
      tipoJanelaAtual: 'seg_sex',
      agoraLocal: 'agora',
      janelaAplicada: null,
    })
  })

  it('nega capacidade antes de ler unidades, custos ou criar cliente de dados', async () => {
    vi.mocked(requireModuleAccess).mockResolvedValue(acesso())
    exigir.mockResolvedValue(resposta(403))
    const resultado = await carregarContextoPedidosPersonalizados(['pedidos_personalizados_novo'], { capacidade: 'pedidos_personalizados.criar' })
    expect(resultado.ok).toBe(false)
    if (!resultado.ok) expect(resultado.response.status).toBe(403)
    expect(createServiceClient).not.toHaveBeenCalled()
    expect(criarMigracaoServidor).toHaveBeenCalledTimes(1)
    expect(exigir).toHaveBeenCalledWith('pedidos_personalizados.criar', expect.objectContaining({ horario: { aplica: true, permitido: true } }), { modulo: 'pedidos_personalizados_novo', rota: '/pedidos-personalizados/novo' })
  })

  it('mantém OR de opções compartilhadas sem repetir Auth ou snapshot', async () => {
    vi.mocked(requireModuleAccess).mockResolvedValueOnce(acesso()).mockResolvedValueOnce({ ...acesso(), moduleKey: 'pedidos_personalizados_gestao' })
    exigir.mockResolvedValueOnce(resposta(403)).mockResolvedValueOnce(null)
    vi.mocked(createServiceClient).mockReturnValue({ from: vi.fn(() => builder({ data: [], error: null })) } as never)
    const resultado = await carregarContextoPedidosPersonalizados(['pedidos_personalizados_novo','pedidos_personalizados_gestao'])
    expect(resultado.ok).toBe(true)
    if (resultado.ok) expect(resultado.contexto.moduloAutorizado).toBe('pedidos_personalizados_gestao')
    expect(requireAuthenticatedUser).toHaveBeenCalledTimes(1)
    expect(criarMigracaoServidor).toHaveBeenCalledTimes(1)
    expect(exigir.mock.calls.map(chamada => chamada[0])).toEqual(['pedidos_personalizados_novo.visualizar','pedidos_personalizados_gestao.visualizar'])
  })

  it('preserva 401 sem testar o segundo módulo', async () => {
    vi.mocked(requireAuthenticatedUser).mockResolvedValue({ ok: false, response: resposta(401) })
    const resultado = await carregarContextoPedidosPersonalizados(['pedidos_personalizados_novo', 'pedidos_personalizados_gestao'])
    expect(resultado.ok).toBe(false)
    if (!resultado.ok) expect(resultado.response.status).toBe(401)
    expect(requireModuleAccess).not.toHaveBeenCalled()
  })

  it('preserva 403 para usuário permitido inativo', async () => {
    vi.mocked(requireAuthenticatedUser).mockResolvedValue({ ok: false, response: resposta(403) })
    const resultado = await carregarContextoPedidosPersonalizados(['pedidos_personalizados_novo'])
    expect(resultado.ok).toBe(false)
    if (!resultado.ok) expect(resultado.response.status).toBe(403)
    expect(requireModuleAccess).not.toHaveBeenCalled()
  })

  it('nega usuário sem nenhum dos dois módulos', async () => {
    vi.mocked(requireModuleAccess).mockResolvedValue({ ok: false, response: resposta(403) })
    const resultado = await carregarContextoPedidosPersonalizados(['pedidos_personalizados_novo', 'pedidos_personalizados_gestao'])
    expect(resultado.ok).toBe(false)
    if (!resultado.ok) expect(resultado.response.status).toBe(403)
    expect(requireModuleAccess).toHaveBeenCalledTimes(2)
    expect(requireAuthenticatedUser).toHaveBeenCalledTimes(1)
  })

  it('aceita usuário com apenas o módulo novo', async () => {
    vi.mocked(requireModuleAccess).mockResolvedValueOnce(acesso())
    vi.mocked(createServiceClient).mockReturnValue({
      from: vi.fn(() => builder({ data: [], error: null })),
    } as never)
    const resultado = await carregarContextoPedidosPersonalizados(['pedidos_personalizados_novo', 'pedidos_personalizados_gestao'])
    expect(resultado.ok).toBe(true)
    if (resultado.ok) expect(resultado.contexto.moduloAutorizado).toBe('pedidos_personalizados_novo')
    expect(requireModuleAccess).toHaveBeenCalledTimes(1)
  })

  it('aceita usuário com apenas o módulo de gestão', async () => {
    vi.mocked(requireModuleAccess)
      .mockResolvedValueOnce({ ok: false, response: resposta(403) })
      .mockResolvedValueOnce({ ...acesso(), moduleKey: 'pedidos_personalizados_gestao' })
    vi.mocked(createServiceClient).mockReturnValue({
      from: vi.fn(() => builder({ data: [], error: null })),
    } as never)
    const resultado = await carregarContextoPedidosPersonalizados(['pedidos_personalizados_novo', 'pedidos_personalizados_gestao'])
    expect(resultado.ok).toBe(true)
    if (resultado.ok) expect(resultado.contexto.moduloAutorizado).toBe('pedidos_personalizados_gestao')
    expect(requireModuleAccess).toHaveBeenNthCalledWith(
      2,
      'pedidos_personalizados_gestao',
      expect.objectContaining({
        ok: true,
        allowedUser: expect.objectContaining({ id: USUARIO_ID }),
      }),
    )
    expect(requireAuthenticatedUser).toHaveBeenCalledTimes(1)
  })

  it('filtra pos_venda e mantém uma ou várias unidades do usuário', async () => {
    vi.mocked(requireModuleAccess).mockResolvedValue(acesso())
    vi.mocked(createServiceClient).mockReturnValue({
      from: vi.fn(() => builder({
        data: [
          { app_unidades: { id: '1', chave: 'bigorrilho', nome: 'BIGORRILHO', ativo: true } },
          { app_unidades: { id: '2', chave: 'portao', nome: 'PORTAO', ativo: true } },
          { app_unidades: { id: '3', chave: 'pos_venda', nome: 'POS VENDA', ativo: true } },
          { app_unidades: { id: '4', chave: 'feira', nome: 'FEIRA', ativo: false } },
        ],
        error: null,
      })),
    } as never)
    const resultado = await carregarContextoPedidosPersonalizados(['pedidos_personalizados_novo'])
    expect(resultado.ok).toBe(true)
    if (resultado.ok) {
      expect(resultado.contexto.unidades.map((unidade) => unidade.chave)).toEqual(['bigorrilho', 'portao'])
      expect(resultado.contexto.unidades[1].nomeExibicao).toBe('PORTÃO')
    }
  })

  it('superadmin recebe somente as quatro unidades do módulo', async () => {
    vi.mocked(requireModuleAccess).mockResolvedValue(acesso('superadmin'))
    const from = vi.fn(() => builder({
      data: [
        { id: '1', chave: 'bigorrilho', nome: 'BIGORRILHO', ativo: true },
        { id: '2', chave: 'portao', nome: 'PORTAO', ativo: true },
        { id: '3', chave: 'marechal', nome: 'MARECHAL', ativo: true },
        { id: '4', chave: 'feira', nome: 'FEIRA', ativo: true },
      ],
      error: null,
    }))
    vi.mocked(createServiceClient).mockReturnValue({ from } as never)
    const resultado = await carregarContextoPedidosPersonalizados(['pedidos_personalizados_gestao'])
    expect(resultado.ok).toBe(true)
    if (resultado.ok) expect(resultado.contexto.unidades).toHaveLength(4)
    expect(from).toHaveBeenCalledWith('app_unidades')
  })

  it('não consulta unidades quando a rota não precisa desse escopo', async () => {
    vi.mocked(requireModuleAccess).mockResolvedValue(acesso('superadmin'))
    const from = vi.fn()
    vi.mocked(createServiceClient).mockReturnValue({ from } as never)

    const resultado = await carregarContextoPedidosPersonalizados(
      ['pedidos_personalizados_novo'],
      { carregarUnidades: false },
    )

    expect(resultado.ok).toBe(true)
    if (resultado.ok) expect(resultado.contexto.unidades).toEqual([])
    expect(from).not.toHaveBeenCalled()
  })

  it.each([
    ['consultora', false],
    ['supervisora_loja', false],
    ['gestao', true],
    ['pos_venda', true],
  ])('resolve custo interno para o perfil %s', async (chave, esperado) => {
    vi.mocked(requireModuleAccess).mockResolvedValue(acesso())
    vi.mocked(createServiceClient).mockReturnValue({
      from: fromComPerfil({ app_perfis_acesso: { chave, ativo: true } }),
    } as never)
    const resultado = await carregarContextoPedidosPersonalizados(['pedidos_personalizados_gestao'])
    expect(resultado.ok).toBe(true)
    if (resultado.ok) expect(resultado.contexto.podeVerCustoInterno).toBe(esperado)
  })

  it('superadmin vê custo sem consultar o perfil', async () => {
    vi.mocked(requireModuleAccess).mockResolvedValue(acesso('superadmin'))
    const from = vi.fn(() => builder({ data: [], error: null }))
    vi.mocked(createServiceClient).mockReturnValue({ from } as never)
    const resultado = await carregarContextoPedidosPersonalizados(['pedidos_personalizados_gestao'])
    expect(resultado.ok).toBe(true)
    if (resultado.ok) expect(resultado.contexto.podeVerCustoInterno).toBe(true)
    expect(from).not.toHaveBeenCalledWith('app_usuarios_perfis')
  })

  it.each([
    ['erro na consulta', { data: null, error: { message: 'falha' } }],
    ['perfil ausente', { data: null, error: null }],
    ['perfil inativo', { data: { app_perfis_acesso: { chave: 'gestao', ativo: false } }, error: null }],
    ['chave inválida', { data: { app_perfis_acesso: { chave: 1, ativo: true } }, error: null }],
  ])('omite custo quando a autorização falha: %s', async (_nome, respostaPerfil) => {
    vi.mocked(requireModuleAccess).mockResolvedValue(acesso())
    vi.mocked(createServiceClient).mockReturnValue({
      from: fromComPerfil(respostaPerfil.data, respostaPerfil.error),
    } as never)
    const resultado = await carregarContextoPedidosPersonalizados(['pedidos_personalizados_gestao'])
    expect(resultado.ok).toBe(true)
    if (resultado.ok) expect(resultado.contexto.podeVerCustoInterno).toBe(false)
  })

  it('omite custo quando a consulta de perfil lança exceção', async () => {
    vi.mocked(requireModuleAccess).mockResolvedValue(acesso())
    vi.mocked(createServiceClient).mockReturnValue({
      from: vi.fn((tabela: string) => {
        if (tabela === 'app_usuarios_perfis') throw new Error('falha')
        return builder({
          data: [{ app_unidades: { id: '1', chave: 'bigorrilho', nome: 'BIGORRILHO', ativo: true } }],
          error: null,
        })
      }),
    } as never)
    const resultado = await carregarContextoPedidosPersonalizados(['pedidos_personalizados_gestao'])
    expect(resultado.ok).toBe(true)
    if (resultado.ok) expect(resultado.contexto.podeVerCustoInterno).toBe(false)
  })

  it('bloqueia fora da janela e não cria service role', async () => {
    vi.mocked(requireModuleAccess).mockResolvedValue(acesso())
    vi.mocked(checkAccessWindowForUser).mockResolvedValue({
      ok: false,
      permitido: false,
      motivo: 'fora_da_janela',
      tipoJanelaAtual: 'seg_sex',
      agoraLocal: 'agora',
      janelaAplicada: null,
    })
    const resultado = await carregarContextoPedidosPersonalizados(['pedidos_personalizados_novo'])
    expect(resultado.ok).toBe(false)
    if (!resultado.ok) expect(resultado.response.status).toBe(403)
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it.each<[string, boolean, boolean]>([
    ['gestao', true, true], ['gestao', false, false], ['pos_venda', true, true],
    ['pos_venda', false, false], ['consultora', true, false], ['supervisora_loja', true, false],
  ])('custo funcional exige sigilo fixo e concessão: %s / %s', async (chave, permitido, esperado) => {
    vi.mocked(requireModuleAccess).mockResolvedValue({ ...acesso(), moduleKey: 'pedidos_personalizados_gestao' })
    vi.mocked(createServiceClient).mockReturnValue({ from: fromComPerfil({ app_perfis_acesso: { chave, ativo: true } }) } as never)
    consultar.mockResolvedValue({ permitido, motivo: 'sintetico', status: permitido ? 200 : 403, modo: 'aplicacao' })
    const resultado = await carregarContextoPedidosPersonalizados(['pedidos_personalizados_gestao'])
    expect(resultado.ok).toBe(true)
    if (resultado.ok) expect(resultado.contexto.podeVerCustoInterno).toBe(esperado)
    expect(consultar).toHaveBeenCalledWith('financeiro.custos_visualizar', expect.any(Object),
      { modulo: 'pedidos_personalizados_gestao', rota: '/pedidos-personalizados' }, !['consultora', 'supervisora_loja'].includes(chave))
  })
  it('falha de leitura funcional omite custos sem impedir o pedido permitido', async () => {
    vi.mocked(requireModuleAccess).mockResolvedValue({ ...acesso(), moduleKey: 'pedidos_personalizados_gestao' })
    vi.mocked(createServiceClient).mockReturnValue({ from: fromComPerfil({ app_perfis_acesso: { chave: 'gestao', ativo: true } }) } as never)
    consultar.mockResolvedValue({ permitido: false, motivo: 'falha_leitura', status: 503, modo: 'aplicacao' })
    const resultado = await carregarContextoPedidosPersonalizados(['pedidos_personalizados_gestao'])
    expect(resultado.ok).toBe(true)
    if (resultado.ok) expect(resultado.contexto.podeVerCustoInterno).toBe(false)
  })
  it('legado preserva custo permitido e não exige entrada inexistente no Novo Pedido', async () => {
    vi.mocked(requireModuleAccess).mockResolvedValue({ ...acesso(), moduleKey: 'pedidos_personalizados_gestao' })
    vi.mocked(createServiceClient).mockReturnValue({ from: fromComPerfil({ app_perfis_acesso: { chave: 'gestao', ativo: true } }) } as never)
    consultar.mockResolvedValue(null)
    const legado = await carregarContextoPedidosPersonalizados(['pedidos_personalizados_gestao'])
    expect(legado.ok && legado.contexto.podeVerCustoInterno).toBe(true)
    consultar.mockClear()
    vi.mocked(requireModuleAccess).mockResolvedValue(acesso())
    const novo = await carregarContextoPedidosPersonalizados(['pedidos_personalizados_novo'])
    expect(novo.ok).toBe(true)
    expect(consultar).not.toHaveBeenCalled()
  })

})
