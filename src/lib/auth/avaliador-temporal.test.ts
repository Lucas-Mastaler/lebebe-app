import { afterEach, describe, expect, it, vi } from 'vitest'
import { createServiceClient } from '@/lib/supabase/service'
import { avaliarAcessoTemporal, type AmpliacaoTemporal, type ContextoContinuidadeTemporal, type EntradaAcessoTemporal, type JanelaPerfilTemporal } from './avaliador-temporal'

vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn(() => { throw Error('Avaliador puro não pode abrir transporte') }) }))

const escopo = { modulo: 'recebimento', atividade: 'conferencia', entidadeId: 'recebimento-fixture', etapa: 'conferencia' }
const janela = (patch: Partial<JanelaPerfilTemporal> = {}): JanelaPerfilTemporal => ({ id: 'janela-perfil', tipo: 'seg_sex', ativo: true, horaInicio: '09:00:00', horaFim: '19:00:00', timezone: 'America/Sao_Paulo', ...patch })
const ampliacao = (patch: Partial<AmpliacaoTemporal> = {}): AmpliacaoTemporal => ({
  id: 'ampliacao-fixture', usuarioId: 'ator-fixture', ativo: true, dataInicio: '2026-12-09', dataFim: '2026-12-10',
  diasSemana: [0, 1, 2, 3, 4, 5, 6], horaInicio: '19:00:00', horaFim: '21:00:00', timezone: 'America/Sao_Paulo',
  autorizadorId: 'autorizador-fixture', autorizadaEm: '2026-12-01T12:00:00.000Z', revogadaEm: null, ...patch,
})
const contexto = (patch: Partial<ContextoContinuidadeTemporal> = {}): ContextoContinuidadeTemporal => ({
  id: 'contexto-fixture', atorId: 'ator-fixture', escopo, fluxoAindaValido: true, encerradoEm: null, revogadoEm: null,
  origem: { tipo: 'perfil', janelaId: 'janela-perfil' },
  prova: { tipo: 'comando_aceito', eventoId: 'evento-fixture', comando: 'confirmar_item', metodo: 'PATCH', efeito: 'mutacao_dominio',
    aceitoEm: '2026-12-09T21:59:59.000Z', inicioPermitido: true,
    janelaInicio: { referenciaId: 'janela-perfil', dataLocal: '2026-12-09', horaInicio: '09:00:00', horaFim: '19:00:00', timezone: 'America/Sao_Paulo' } },
  ...patch,
})
const entrada = (patch: Partial<EntradaAcessoTemporal> = {}): EntradaAcessoTemporal => ({
  agora: new Date('2026-12-09T22:00:00.000Z'), leitura: 'ok', atorId: 'ator-fixture',
  requisitos: { autenticado: true, usuarioAtivo: true, perfilAtivo: true, moduloAtivo: true, moduloPermitido: true, restricoesOperacionaisAtendidas: true },
  janelasPerfil: [janela()], ampliacoes: [], pedido: { tipo: 'iniciar', escopo }, contexto: null, ...patch,
})
const continuar = (patch: Partial<EntradaAcessoTemporal> = {}) => entrada({ pedido: { tipo: 'continuar', escopo }, contexto: contexto(), ...patch })
const negado = (motivo: string) => ({ permitido: false, podeIniciar: false, modo: 'negado', motivo })

afterEach(() => { expect(createServiceClient).not.toHaveBeenCalled() })

describe('D026: horário puro, sem Auth/DB, grants ou consumidores operacionais', () => {
  it.each([
    ['2026-12-09T11:59:59.999Z', false], ['2026-12-09T12:00:00.000Z', true],
    ['2026-12-09T21:59:59.999Z', true], ['2026-12-09T22:00:00.000Z', false],
  ] as const)('perfil mantém início inclusivo/fim exclusivo em BRT: %s', (agora, permitido) => {
    expect(avaliarAcessoTemporal(entrada({ agora: new Date(agora) })).permitido).toBe(permitido)
  })
  it.each(['2026-12-12T15:00:00.000Z', '2026-12-13T15:00:00.000Z'])('sem faixa de sábado/domingo não herda seg_sex: %s', agora => {
    expect(avaliarAcessoTemporal(entrada({ agora: new Date(agora) }))).toEqual(negado('fora_da_janela'))
  })
  it.each([['sabado', '2026-12-12T15:00:00.000Z'], ['domingo', '2026-12-13T15:00:00.000Z']] as const)('faixa %s é independente', (tipo, agora) => {
    expect(avaliarAcessoTemporal(entrada({ agora: new Date(agora), janelasPerfil: [janela({ tipo })] }))).toMatchObject({ permitido: true, modo: 'perfil' })
  })
  it('dia BRT difere do UTC: sexta local permanece seg_sex no sábado UTC', () => {
    const e = entrada({ agora: new Date('2026-12-12T00:30:00.000Z'), janelasPerfil: [janela({ horaInicio: '21:00:00', horaFim: '22:00:00' })] })
    expect(avaliarAcessoTemporal(e)).toMatchObject({ permitido: true, modo: 'perfil' })
  })
  it('representação Intl de meia-noite não muda a data BRT nem vira hora24 do dia seguinte', () => {
    const e = entrada({ agora: new Date('2026-12-10T03:00:00.000Z'), janelasPerfil: [janela({ horaInicio: '00:00:00', horaFim: '00:01:00' })] })
    expect(avaliarAcessoTemporal(e)).toMatchObject({ permitido: true, modo: 'perfil' })
  })
  it.each([
    ['2026-12-09T22:00:00.000Z', true], ['2026-12-10T00:00:00.000Z', false],
    ['2026-12-08T22:00:00.000Z', false], ['2026-12-10T22:00:00.000Z', true], ['2026-12-11T22:00:00.000Z', false],
  ] as const)('ampliação tem vigência por data BRT e horário com fim exclusivo: %s', (agora, permitido) => {
    expect(avaliarAcessoTemporal(entrada({ agora: new Date(agora), janelasPerfil: [], ampliacoes: [ampliacao()] })).permitido).toBe(permitido)
  })
  it('perfil OU ampliação: exceção não restringe o perfil nem preenche a lacuna entre intervalos', () => {
    const base = { janelasPerfil: [janela({ horaInicio: '08:00:00', horaFim: '12:00:00' })], ampliacoes: [ampliacao({ horaInicio: '14:00:00', horaFim: '16:00:00' })] }
    expect(avaliarAcessoTemporal(entrada({ ...base, agora: new Date('2026-12-09T14:00:00.000Z') }))).toMatchObject({ permitido: true, modo: 'perfil' })
    expect(avaliarAcessoTemporal(entrada({ ...base, agora: new Date('2026-12-09T16:00:00.000Z') }))).toEqual(negado('fora_da_janela'))
    expect(avaliarAcessoTemporal(entrada({ ...base, agora: new Date('2026-12-09T18:00:00.000Z') }))).toMatchObject({ permitido: true, modo: 'ampliacao' })
  })
  it('data final inclusiva termina na virada BRT, não na virada UTC', () => {
    const a = ampliacao({ dataFim: '2026-12-09', horaFim: '24:00:00' })
    expect(avaliarAcessoTemporal(entrada({ agora: new Date('2026-12-10T02:59:59.999Z'), ampliacoes: [a] }))).toMatchObject({ permitido: true, modo: 'ampliacao' })
    expect(avaliarAcessoTemporal(entrada({ agora: new Date('2026-12-10T03:00:00.000Z'), ampliacoes: [a] }))).toEqual(negado('fora_da_janela'))
  })
  it('data inicial/final e dias da semana são BRT, sem tratar sexta UTC como sexta local', () => {
    const a = ampliacao({ dataInicio: '2026-12-10', dataFim: '2026-12-10', diasSemana: [4], horaInicio: '21:00:00', horaFim: '22:00:00' })
    expect(avaliarAcessoTemporal(entrada({ agora: new Date('2026-12-11T00:30:00.000Z'), ampliacoes: [a] }))).toMatchObject({ permitido: true, modo: 'ampliacao' })
    expect(avaliarAcessoTemporal(entrada({ agora: new Date('2026-12-11T00:30:00.000Z'), ampliacoes: [{ ...a, diasSemana: [5] }] }))).toEqual(negado('fora_da_janela'))
  })
  it('exceção explícita pode ampliar dia sem faixa ativa, mantendo perfil ativo obrigatório', () => {
    const a = ampliacao({ dataFim: '2026-12-13', diasSemana: [0], horaInicio: '09:00:00', horaFim: '13:00:00' })
    expect(avaliarAcessoTemporal(entrada({ agora: new Date('2026-12-13T15:00:00.000Z'), ampliacoes: [a] }))).toMatchObject({ permitido: true, modo: 'ampliacao' })
    expect(avaliarAcessoTemporal(entrada({ ampliacoes: [ampliacao({ usuarioId: 'outro-ator' })] }))).toEqual(negado('fora_da_janela'))
  })
  it.each(['autenticado', 'usuarioAtivo', 'perfilAtivo', 'moduloAtivo', 'moduloPermitido', 'restricoesOperacionaisAtendidas'] as const)('%s falso impede até exceção/continuidade válidas', campo => {
    const base = continuar({ ampliacoes: [ampliacao()] })
    expect(avaliarAcessoTemporal({ ...base, requisitos: { ...base.requisitos, [campo]: false } })).toEqual(negado('restricao_atual'))
  })
  it('falha de leitura não vira ausência legítima nem fallback permissivo', () => {
    expect(avaliarAcessoTemporal(continuar({ leitura: 'falha', ampliacoes: [ampliacao()] }))).toEqual(negado('falha_leitura'))
  })
  it('janela inativa aceita horas nulas, mas não autoriza', () => {
    expect(avaliarAcessoTemporal(entrada({ agora: new Date('2026-12-09T15:00:00.000Z'), janelasPerfil: [janela({ ativo: false, horaInicio: null, horaFim: null })] }))).toEqual(negado('fora_da_janela'))
  })
  it.each([
    null, undefined, {}, { ...entrada(), agora: new Date('invalid') }, { ...entrada(), agora: new Date('+012000-12-09T15:00:00.000Z') }, { ...entrada(), leitura: 'desconhecida' },
    { ...entrada(), requisitos: {} }, { ...entrada(), atorId: '' }, { ...entrada(), pedido: { tipo: 'qualquer', escopo } },
    { ...entrada(), janelasPerfil: [janela(), janela()] }, { ...entrada(), ampliacoes: [ampliacao(), ampliacao()] },
    { ...entrada(), janelasPerfil: [janela(), janela({ tipo: 'sabado' })] },
    { ...entrada(), janelasPerfil: [janela({ horaFim: '08:00:00' })] }, { ...entrada(), janelasPerfil: [janela({ horaInicio: null })] },
    { ...entrada(), ampliacoes: [{ ...ampliacao(), dataInicio: undefined }] },
    { ...entrada(), ampliacoes: [ampliacao({ dataFim: '2026-02-30' })] },
    { ...entrada(), ampliacoes: [ampliacao({ dataInicio: '2026-12-11', dataFim: '2026-12-09' })] },
    { ...entrada(), ampliacoes: [ampliacao({ diasSemana: [] })] }, { ...entrada(), ampliacoes: [ampliacao({ diasSemana: [7] })] },
    { ...entrada(), ampliacoes: [ampliacao({ diasSemana: [1.5] })] }, { ...entrada(), ampliacoes: [ampliacao({ autorizadorId: '' })] },
    { ...entrada(), ampliacoes: [ampliacao({ autorizadaEm: '2026-12-11T00:00:00.000Z' })] },
    { ...entrada(), ampliacoes: [ampliacao({ timezone: 'UTC' })] }, { ...entrada(), janelasPerfil: [janela({ timezone: 'UTC' })] },
    { ...entrada(), ampliacoes: [ampliacao({ horaInicio: '21:00:00', horaFim: '19:00:00' })] },
    { ...entrada(), ampliacoes: [ampliacao({ autorizadaEm: '2026-12-01T12:00:00+00:00' })] },
    { ...entrada(), janelasPerfil: Array(1) }, { ...entrada(), ampliacoes: Array(1) },
    { ...entrada(), ampliacoes: [{ ...ampliacao(), diasSemana: Array(1) }] },
    { ...entrada(), janelasPerfil: [{ ...janela(), tipo: { toString: () => 'seg_sex' } }] },
  ])('dados incompletos/corrompidos falham fechados sem converter tipos: %#', e => {
    expect(avaliarAcessoTemporal(e)).toEqual(negado('dados_invalidos'))
  })
  it('data bissexta válida não é rejeitada por formato, data inexistente não é normalizada silenciosamente', () => {
    const a = ampliacao({ dataInicio: '2028-02-29', dataFim: '2028-02-29' })
    expect(avaliarAcessoTemporal(entrada({ agora: new Date('2028-02-29T22:00:00.000Z'), ampliacoes: [a] }))).toMatchObject({ permitido: true, modo: 'ampliacao' })
  })
  it('continuidade comprovada fora do horário é limitada ao contexto; não inicia outra atividade', () => {
    expect(avaliarAcessoTemporal(continuar())).toEqual({ permitido: true, podeIniciar: false, modo: 'continuidade', contextoId: 'contexto-fixture' })
    expect(avaliarAcessoTemporal(entrada({ contexto: contexto() }))).toEqual(negado('fora_da_janela'))
    expect(avaliarAcessoTemporal(continuar({ contexto: null }))).toEqual(negado('continuidade_ausente'))
  })
  it.each(['modulo', 'atividade', 'entidadeId', 'etapa'] as const)('continuidade não troca %s', campo => {
    expect(avaliarAcessoTemporal(continuar({ pedido: { tipo: 'continuar', escopo: { ...escopo, [campo]: 'outro-escopo' } } }))).toEqual(negado('escopo_divergente'))
  })
  it('continuidade não transfere ator, nem reabre fluxo encerrado/revogado/inválido', () => {
    expect(avaliarAcessoTemporal(continuar({ contexto: contexto({ atorId: 'outro-ator' }) }))).toEqual(negado('escopo_divergente'))
    expect(avaliarAcessoTemporal(continuar({ contexto: contexto({ encerradoEm: '2026-12-09T22:00:00.000Z' }) }))).toEqual(negado('contexto_encerrado'))
    expect(avaliarAcessoTemporal(continuar({ contexto: contexto({ revogadoEm: '2026-12-09T22:00:00.000Z' }) }))).toEqual(negado('contexto_revogado'))
    expect(avaliarAcessoTemporal(continuar({ contexto: contexto({ fluxoAindaValido: false }) }))).toEqual(negado('fluxo_invalido'))
  })
  it.each([
    { janelasPerfil: [] }, { janelasPerfil: [janela({ id: 'outra-janela' })] },
    { janelasPerfil: [janela({ ativo: false, horaInicio: null, horaFim: null })] },
    { janelasPerfil: [janela({ tipo: 'sabado' })] },
  ])('perfil ativo não basta sem origem existente/ativa e compatível com o aceite: %#', ({ janelasPerfil }) => {
    expect(avaliarAcessoTemporal(continuar({ janelasPerfil }))).toEqual(negado('origem_revogada'))
  })
  it('origem de perfil permanece válida após o cutoff e em outro dia; verifica o instante do aceite', () => {
    expect(avaliarAcessoTemporal(continuar())).toMatchObject({ permitido: true, podeIniciar: false, modo: 'continuidade' })
    expect(avaliarAcessoTemporal(continuar({ agora: new Date('2026-12-12T23:00:00.000Z') }))).toMatchObject({ permitido: true, podeIniciar: false, modo: 'continuidade' })
  })
  it('editar horários da faixa ativa não revoga retroativamente a janela comprovada no recibo', () => {
    expect(avaliarAcessoTemporal(continuar({ janelasPerfil: [janela({ horaInicio: '19:30:00', horaFim: '20:30:00' })] }))).toMatchObject({ permitido: true, podeIniciar: false, modo: 'continuidade' })
  })
  it.each([
    { ...contexto(), prova: { ...contexto().prova, tipo: 'pagina_aberta' } },
    { ...contexto(), prova: { ...contexto().prova, tipo: 'estado_aberto' } },
    { ...contexto(), prova: { ...contexto().prova, metodo: 'GET' } },
    { ...contexto(), prova: { ...contexto().prova, metodo: 'HEAD' } },
    { ...contexto(), prova: { ...contexto().prova, efeito: 'polling' } },
    { ...contexto(), prova: { ...contexto().prova, eventoId: '' } },
    { ...contexto(), prova: { ...contexto().prova, inicioPermitido: false } },
    { ...contexto(), prova: { ...contexto().prova, aceitoEm: undefined } },
    { ...contexto(), prova: { ...contexto().prova, aceitoEm: '2026-12-10T12:00:00.000Z' } },
    { ...contexto(), revogadoEm: '2026-12-11T12:00:00.000Z' },
    { ...contexto(), encerradoEm: '2026-12-01T12:00:00.000Z' },
  ])('página/GET/estado/polling ou recibo inconsistente não provam início: %#', c => {
    expect(avaliarAcessoTemporal({ ...continuar(), contexto: c })).toEqual(negado('dados_invalidos'))
  })
  it('recibo precisa caber na janela aceita, sem backdate ou troca de autorização por booleano', () => {
    const prova = contexto().prova
    for (const patch of [
      { aceitoEm: '2026-12-09T22:00:00.000Z' },
      { janelaInicio: { ...prova.janelaInicio, dataLocal: '2026-12-08' } },
      { janelaInicio: { ...prova.janelaInicio, referenciaId: 'outra-janela' } },
    ]) expect(avaliarAcessoTemporal(continuar({ contexto: contexto({ prova: { ...prova, ...patch } }) }))).toEqual(negado('prova_invalida'))
  })
  it('expiração natural impede novo início mas permite concluir o trabalho aceito na ampliação; revogação invalida a origem', () => {
    const a = ampliacao({ dataFim: '2026-12-09' })
    const base = contexto(), c = contexto({ origem: { tipo: 'ampliacao', ampliacaoId: a.id }, prova: { ...base.prova,
      aceitoEm: '2026-12-09T23:59:59.000Z', janelaInicio: { ...base.prova.janelaInicio, referenciaId: a.id, horaInicio: '19:00:00', horaFim: '21:00:00' } } })
    const e = continuar({ agora: new Date('2026-12-10T23:00:00.000Z'), ampliacoes: [a], contexto: c })
    expect(avaliarAcessoTemporal(e)).toMatchObject({ permitido: true, podeIniciar: false, modo: 'continuidade' })
    expect(avaliarAcessoTemporal({ ...e, pedido: { tipo: 'iniciar', escopo } })).toEqual(negado('fora_da_janela'))
    for (const origem of [{ ...a, ativo: false }, { ...a, revogadaEm: '2026-12-10T00:00:00.000Z' }]) {
      expect(avaliarAcessoTemporal({ ...e, ampliacoes: [origem] })).toEqual(negado('origem_revogada'))
    }
    expect(avaliarAcessoTemporal({ ...e, ampliacoes: [] })).toEqual(negado('origem_revogada'))
    expect(avaliarAcessoTemporal({ ...e, ampliacoes: [{ ...a, usuarioId: 'outro-ator' }] })).toEqual(negado('origem_revogada'))
    // A vigência e as horas aceitas são fatos do recibo confiável, não da versão
    // atual editada pelo administrador. O acesso novo segue a faixa atual.
    const editada = { ...a, dataInicio: '2026-12-10', dataFim: '2026-12-20', horaInicio: '08:00:00', horaFim: '09:00:00' }
    expect(avaliarAcessoTemporal({ ...e, ampliacoes: [editada] })).toMatchObject({ permitido: true, podeIniciar: false, modo: 'continuidade' })
    expect(avaliarAcessoTemporal({ ...e, ampliacoes: [editada], pedido: { tipo: 'iniciar', escopo } })).toEqual(negado('fora_da_janela'))
  })
  it('não inventa TTL: recibo existente e fluxo ainda comprovadamente válido não expiram só pela idade', () => {
    expect(avaliarAcessoTemporal(continuar({ agora: new Date('2027-01-01T23:00:00.000Z') }))).toMatchObject({ permitido: true, modo: 'continuidade', podeIniciar: false })
  })
  it('exceção revogada nunca retira o horário normal do perfil', () => {
    expect(avaliarAcessoTemporal(entrada({ agora: new Date('2026-12-09T15:00:00.000Z'), ampliacoes: [ampliacao({ ativo: false })] }))).toMatchObject({ permitido: true, modo: 'perfil' })
  })
  it('não transforma janela atual em continuidade nem altera dados/instante ou cria contexto', () => {
    const e = entrada({ agora: new Date('2026-12-09T15:00:00.000Z') }), antes = JSON.stringify(e)
    Object.freeze(e); Object.freeze(e.janelasPerfil); Object.freeze(e.requisitos)
    expect(avaliarAcessoTemporal(e)).toEqual({ permitido: true, podeIniciar: true, modo: 'perfil', referenciaId: 'janela-perfil' })
    expect(JSON.stringify(e)).toBe(antes)
  })
  it('ausência de requisito não equivale a true', () => {
    const requisitos = Object.fromEntries(Object.entries(entrada().requisitos).filter(([campo]) => campo !== 'perfilAtivo'))
    expect(avaliarAcessoTemporal({ ...entrada(), requisitos })).toEqual(negado('dados_invalidos'))
  })
})
