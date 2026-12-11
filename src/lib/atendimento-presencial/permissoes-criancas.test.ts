import { describe, expect, it } from 'vitest'
import { alterouVinculosCriancas } from './permissoes-criancas'
describe('capacidade de cadastrar/vincular crianças no autosave', () => {
  it('detecta inclusão, remoção e troca do vínculo, inclusive com a mesma quantidade', () => {
    const anterior = [{ id: 'a', criancaPermanenteId: 'permanente-a' }]
    expect(alterouVinculosCriancas(anterior, [...anterior, { id: 'b' }])).toBe(true)
    expect(alterouVinculosCriancas(anterior, [])).toBe(true)
    expect(alterouVinculosCriancas(anterior, [{ id: 'a', criancaPermanenteId: 'permanente-b' }])).toBe(true)
    expect(alterouVinculosCriancas(anterior, [{ id: 'novo' }])).toBe(true)
  })
  it('não permite substituir um vínculo distinto por duplicação do outro', () => {
    const a = { id: 'a', criancaPermanenteId: 'permanente-a' }
    const b = { id: 'b', criancaPermanenteId: 'permanente-b' }
    expect(alterouVinculosCriancas([a, b], [a, a])).toBe(true)
    expect(alterouVinculosCriancas([a, a], [a, a])).toBe(false)
    expect(alterouVinculosCriancas([a, a, b], [b, a, a])).toBe(false)
  })
  it('não bloqueia reordenação nem gravação dos outros campos do rascunho', () => {
    const a = [{ id: 'a' }, { id: 'b', criancaPermanenteId: 'permanente-b' }]
    expect(alterouVinculosCriancas(a, [...a].reverse())).toBe(false)
    expect(alterouVinculosCriancas([], [])).toBe(false)
  })
})
