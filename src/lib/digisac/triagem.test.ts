import { describe, expect, it, vi } from 'vitest'
vi.mock('@/lib/supabase/service', () => ({createServiceClient:vi.fn()}))
vi.mock('./transferencia', () => ({transferirContatoParaDepartamento:vi.fn()}))
import { detectarLojaPorResposta, normalizarTextoDigisac } from './triagem'

describe('triagem com nome atual e anterior da loja', () => {
  it.each(['2', 'Marechal', 'Loja Marechal', 'Le Bébé Marechal', 'Lebebe Hauer', 'Le Bébé - Hauer'])('encaminha a escolha explícita %s para Hauer', texto => {
    expect(detectarLojaPorResposta(normalizarTextoDigisac(texto))).toBe('hauer')
  })
  it('preserva outras lojas e não infere a escolha de um endereço ou frase', () => {
    expect(detectarLojaPorResposta(normalizarTextoDigisac('1'))).toBe('bigorrilho')
    expect(detectarLojaPorResposta(normalizarTextoDigisac('Portão'))).toBe('portao')
    expect(detectarLojaPorResposta(normalizarTextoDigisac('Avenida Marechal Floriano'))).toBeNull()
  })
})
