import { describe, expect, it, vi } from 'vitest'
import { exigirPerfilAvancoStatus } from './avanco-status'
import type { ContextoPedidosPersonalizados } from './contexto'
import type { StatusPedidoPersonalizado } from '../tipos'
import { permiteAvancoStatus, permiteVerAvancoStatus } from '../status-fluxo'

function cenario(perfil: unknown, error: unknown = null, role = 'user') {
  const maybeSingle = vi.fn(async () => ({ data: perfil === null ? null : { app_perfis_acesso: perfil }, error }))
  const q = { select: vi.fn(), eq: vi.fn(), maybeSingle }
  q.select.mockReturnValue(q); q.eq.mockReturnValue(q)
  const from = vi.fn(() => q)
  const contexto = { supabase: { from }, allowedUser: { id: 'ator-confirmado', role, ativo: true } } as unknown as ContextoPedidosPersonalizados
  return { contexto, from, q }
}
const etapas: StatusPedidoPersonalizado[] = ['RASCUNHO', 'VENDA FECHADA', 'AGUARDANDO LAYOUT', 'AGUARDANDO APROVAÇÃO DO CLIENTE', 'EM PRODUÇÃO']
describe('D-013: regra de etapa comum à interface e ao comando humano', () => {
  it.each(['consultora', 'supervisora_loja', 'financeiro', 'gestao', 'pos_venda', null])('rascunho não exige perfil operacional: %s', async chave => {
    const c = cenario(chave ? { chave, ativo: true } : null)
    expect(await exigirPerfilAvancoStatus(c.contexto, 'RASCUNHO')).toBeNull()
    expect(c.from).not.toHaveBeenCalled()
  })
  it.each(etapas)('superadmin conserva bypass do perfil em %s', async etapa => {
    const c = cenario(null, null, 'superadmin')
    expect(await exigirPerfilAvancoStatus(c.contexto, etapa)).toBeNull(); expect(c.from).not.toHaveBeenCalled()
  })
  for (const chave of ['consultora', 'supervisora_loja', 'financeiro', 'gestao', 'pos_venda']) {
    it.each(etapas.slice(1))(`${chave}: pós-Venda Fechada em %s`, async etapa => {
      const c = cenario({ chave, ativo: true })
      const permitido = chave === 'gestao' || chave === 'pos_venda'
      const result = await exigirPerfilAvancoStatus(c.contexto, etapa)
      if (permitido) expect(result).toBeNull(); else expect(result?.status).toBe(403)
      expect(c.from).toHaveBeenCalledExactlyOnceWith('app_usuarios_perfis')
      expect(c.q.select).toHaveBeenCalledExactlyOnceWith('app_perfis_acesso!inner(chave, ativo)')
      expect(c.q.eq).toHaveBeenCalledExactlyOnceWith('usuario_id', 'ator-confirmado')
      expect(permiteAvancoStatus(etapa, chave, false)).toBe(permitido)
      expect(permiteVerAvancoStatus(etapa, chave, false)).toBe(permitido)
    })
  }
  it.each([null, { chave: 'gestao', ativo: false }, { chave: 'gestao' }, { ativo: true }, []])('perfil ausente/inativo/inválido não concede: %j', async perfil => {
    expect((await exigirPerfilAvancoStatus(cenario(perfil).contexto, 'VENDA FECHADA'))?.status).toBe(403)
  })
  it('aceita o relacionamento singular como array sem presumir perfil ativo', async () => {
    expect(await exigirPerfilAvancoStatus(cenario([{ chave: 'pos_venda', ativo: true }]).contexto, 'VENDA FECHADA')).toBeNull()
  })
  it('erro de leitura não recorre a perfil, payload ou permissão antiga', async () => {
    const c = cenario({ chave: 'gestao', ativo: true }, { code: 'XX000' })
    expect((await exigirPerfilAvancoStatus(c.contexto, 'VENDA FECHADA'))?.status).toBe(503)
    c.q.maybeSingle.mockRejectedValueOnce(Error('fixture'))
    expect((await exigirPerfilAvancoStatus(c.contexto, 'VENDA FECHADA'))?.status).toBe(503)
  })
})
