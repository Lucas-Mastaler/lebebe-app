import { describe, expect, it, vi } from 'vitest'
import { autenticarHomologacao } from './autenticar-homologacao'
describe('autenticação de homologação', () => {
  it('recusa credenciais inválidas sem criar sucesso local', async () => {
    const autenticar = vi.fn().mockResolvedValue({ error: new Error('credenciais inválidas') })
    expect(await autenticarHomologacao(autenticar, ' teste@example.invalid ', 'incorreta')).toBe(false)
    expect(autenticar).toHaveBeenCalledOnce()
  })
  it('aceita apenas o sucesso devolvido pelo Supabase', async () => {
    expect(await autenticarHomologacao(async () => ({ error: null }), 'teste@example.invalid', 'senha')).toBe(true)
  })
})
