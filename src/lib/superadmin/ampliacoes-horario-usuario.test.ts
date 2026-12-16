import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createServiceClient } from '@/lib/supabase/service'
import { dadosAmpliacaoValidos, operarAmpliacoesUsuario } from './ampliacoes-horario-usuario'
vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
const ator = '00000000-0000-4000-8000-000000000001', alvo = '00000000-0000-4000-8000-000000000002', id = '00000000-0000-4000-8000-000000000003'
const revisao = 'a'.repeat(64)
const dados = { diasSemana: [1, 2, 3, 4, 5], horaInicio: '19:00', horaFim: '21:00', vigenciaInicio: '2026-12-09', vigenciaFim: '2026-12-10' }
const janela = () => ({ id, usuario_id: alvo, dias_semana: [1], hora_inicio: '19:00:00', hora_fim: '21:00:00', timezone: 'America/Sao_Paulo', ativo: true,
  vigencia_inicio: '2026-12-09', vigencia_fim: '2026-12-10', autorizado_por: ator, autorizado_em: '2026-12-09T12:00:00+00:00', revogado_em: null, contrato_temporal_completo: true, vigente: false })
const snapshot = () => ({ usuario_id: alvo, usuario_ativo: true, perfil_ativo: true, referencia: '2026-12-09T22:00:00+00:00', revisao, janelas: [janela()] })
const rpc = vi.fn()
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(createServiceClient).mockReturnValue({ rpc } as never)
  rpc.mockResolvedValue({ data: snapshot(), error: null })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
describe('D026 adapter RPC administrativo: mocks explícitos, sem transporte real', () => {
  it('consulta com UUID público e projeta somente DTO administrativo', async () => {
    rpc.mockResolvedValue({ data: { ...snapshot(), email: 'campo-descartado', token: 'campo-descartado', segredo: 'campo-descartado', janelas: [{ ...janela(), custo: 'campo-descartado' }] }, error: null })
    const r = await operarAmpliacoesUsuario(ator, alvo)
    expect(rpc).toHaveBeenCalledExactlyOnceWith('consultar_ampliacoes_horario_usuario', { p_ator: ator, p_usuario: alvo })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.snapshot).toMatchObject({ usuarioId: alvo, usuarioAtivo: true, perfilAtivo: true, revisao, janelas: [{ id, autorizadorId: ator, vigente: false }] })
    expect(JSON.stringify(r)).not.toContain('campo-descartado')
  })
  it.each(['criar', 'alterar', 'revogar'] as const)('envia %s uma única vez para a transação existente, sem CRUD direto/retry', async operacao => {
    const comando = { operacao, janelaId: id, revisaoEsperada: revisao, dados: operacao === 'revogar' ? null : dados }
    expect((await operarAmpliacoesUsuario(ator, alvo, comando)).ok).toBe(true)
    expect(rpc).toHaveBeenCalledExactlyOnceWith('operar_ampliacao_horario_usuario', {
      p_ator: ator, p_usuario: alvo, p_operacao: operacao, p_janela: id, p_dados: comando.dados, p_revisao_esperada: revisao,
    })
  })
  it.each([['40001', 409], ['23505', 409], ['42501', 403], ['P0002', 404], ['P0001', 422], ['22023', 400], ['22P02', 400], ['PGRST202', 503], ['42883', 503], ['08006', 503]] as const)('traduz %s em %s, sem expor mensagem SQL nem renovar revisão', async (code, status) => {
    rpc.mockResolvedValue({ data: null, error: { code, message: 'segredo-fixture-nao-expor', details: 'segredo-fixture-nao-expor' } })
    const r = await operarAmpliacoesUsuario(ator, alvo)
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.response.status).toBe(status)
    expect(r.response.headers.get('Cache-Control')).toBe('no-store')
    const body = await r.response.json()
    expect(JSON.stringify(body)).not.toContain('segredo-fixture')
    expect(body.conflito).toBe(status === 409 ? true : undefined)
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('segredo-fixture')
  })
  it.each([null, [], {}, { ...snapshot(), usuario_id: ator }, { ...snapshot(), revisao: 'curta' }, { ...snapshot(), janelas: [janela(), janela()] },
    { ...snapshot(), janelas: [{ ...janela(), usuario_id: ator }] }, { ...snapshot(), janelas: [{ ...janela(), vigencia_inicio: null }] },
    { ...snapshot(), janelas: [{ ...janela(), dias_semana: [7] }] }, { ...snapshot(), janelas: [{ ...janela(), vigente: 'true' }] },
  ])('retorno inválido %j falha fechado com 503', async data => {
    rpc.mockResolvedValue({ data, error: null })
    const r = await operarAmpliacoesUsuario(ator, alvo)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.response.status).toBe(503)
  })
  it('legado completo em NULL continua explícito sem virar concessão', async () => {
    rpc.mockResolvedValue({ data: { ...snapshot(), janelas: [{ ...janela(), vigencia_inicio: null, vigencia_fim: null, autorizado_por: null, autorizado_em: null, contrato_temporal_completo: false, vigente: false }] }, error: null })
    const r = await operarAmpliacoesUsuario(ator, alvo)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.snapshot.janelas[0]).toMatchObject({ contratoTemporalCompleto: false, vigente: false, autorizadorId: null })
  })
  it('transporte que lança não confirma operação nem repete comando', async () => {
    rpc.mockRejectedValue(Error('segredo-fixture-nao-expor'))
    const r = await operarAmpliacoesUsuario(ator, alvo)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.response.status).toBe(503)
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('segredo-fixture')
  })
  it('UUID inválido para antes do cliente de serviço', async () => {
    expect((await operarAmpliacoesUsuario('sem-uuid', alvo)).ok).toBe(false)
    expect(createServiceClient).not.toHaveBeenCalled()
  })
  it.each([{ diasSemana: [] }, { diasSemana: [1.2] }, { diasSemana: ['1'] }, { diasSemana: [7] }, { horaInicio: '19:00', horaFim: '19:00:00' },
    { horaInicio: '24:00', horaFim: '21:00' }, { vigenciaInicio: '2026-02-30' }, { vigenciaFim: '2026-12-08' }, { autorizadoPor: ator },
  ])('validação estrutural rejeita %j antes do comando', patch => expect(dadosAmpliacaoValidos({ ...dados, ...patch })).toBe(false))
  it('permite o fim 24:00 e não impõe limite/TTL de concessão novo', () => expect(dadosAmpliacaoValidos({ ...dados, horaFim: '24:00', vigenciaFim: '2099-12-31' })).toBe(true))
})
