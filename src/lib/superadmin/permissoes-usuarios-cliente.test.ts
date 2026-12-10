import { describe, expect, it } from 'vitest'
import { projetarAcoesUsuarios } from './permissoes-usuarios-cliente'

describe('ações de Usuários pela projeção central', () => {
  const legado = { loading: false, error: false, capacidades: {} }
  it('ausência de concessões aplicadas conserva ações legadas sem conceder capacidade nova', () => {
    expect(projetarAcoesUsuarios(legado)).toEqual({ consultar: true, criar: true, perfil: true, status: true, unidades: true })
  })
  it.each([{ loading: true, error: false }, { loading: false, error: true }])('leitura não confirmada %j não habilita ações', estado => {
    expect(Object.values(projetarAcoesUsuarios({ ...legado, ...estado }))).toEqual([false, false, false, false, false])
  })
  it('consulta negada prevalece mesmo com ações explicitamente permitidas', () => {
    expect(Object.values(projetarAcoesUsuarios({ ...legado, capacidades: { 'superadmin_usuarios.visualizar': false, 'usuarios.criar': true, 'usuarios.perfil_atribuir': true, 'usuarios.status_alterar': true, 'usuarios.unidades_atribuir': true } }))).toEqual([false, false, false, false, false])
  })
  it.each([
    ['usuarios.criar', 'criar'], ['usuarios.perfil_atribuir', 'perfil'],
    ['usuarios.status_alterar', 'status'], ['usuarios.unidades_atribuir', 'unidades'],
  ] as const)('deny em %s restringe somente a ação correspondente', (chave, acao) => {
    const resultado = projetarAcoesUsuarios({ ...legado, capacidades: { [chave]: false } })
    expect(resultado[acao]).toBe(false)
    expect(Object.entries(resultado).filter(([nome]) => nome !== acao).every(([, permitido]) => permitido)).toBe(true)
  })
})
