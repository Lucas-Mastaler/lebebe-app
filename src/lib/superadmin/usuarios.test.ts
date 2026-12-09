import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isUuidList, validarPerfilAtribuivel } from './usuarios'

describe('AUT-005: atribuição por administrador limitado', () => {
  function banco(permissao: unknown, error: unknown = null, ativo = true) {
    return { from: vi.fn((tabela: string) => {
      const resultado = tabela === 'app_perfis_acesso' ? { data: { id: 'perfil', chave: 'sintetico', nome: 'Sintético', ativo } }
        : tabela === 'app_modulos' ? { data: { id: 'modulo' } } : { data: permissao, error }
      const q = { select: vi.fn(), eq: vi.fn(), single: vi.fn(async () => resultado), maybeSingle: vi.fn(async () => resultado) }
      q.select.mockReturnValue(q); q.eq.mockReturnValue(q); return q
    }) } as unknown as SupabaseClient
  }
  it('nega com erro técnico quando não consegue confirmar ausência de privilégio administrativo', async () => {
    expect(await validarPerfilAtribuivel(banco(null, { code: 'XX000' }), 'perfil', true)).toMatchObject({ ok: false, status: 503 })
  })
  it('ausência confirmada permite; concessão administrativa continua proibida', async () => {
    expect(await validarPerfilAtribuivel(banco(null), 'perfil', true)).toMatchObject({ ok: true })
    expect(await validarPerfilAtribuivel(banco({ id: 'concessao' }), 'perfil', true)).toMatchObject({ ok: false, status: 403 })
  })
  it('superadmin preserva atribuição e perfil inativo segue proibido', async () => {
    expect(await validarPerfilAtribuivel(banco(null, { code: 'XX000' }), 'perfil', false)).toMatchObject({ ok: true })
    expect(await validarPerfilAtribuivel(banco(null, null, false), 'perfil', false)).toMatchObject({ ok: false, status: 422 })
  })
})

describe('isUuidList', () => {
  it('aceita lista de strings nao vazias', () => {
    expect(isUuidList(['unidade-1', 'unidade-2'])).toBe(true)
  })

  it('rejeita valores que nao sao listas de strings', () => {
    expect(isUuidList('unidade-1')).toBe(false)
    expect(isUuidList(['unidade-1', ''])).toBe(false)
    expect(isUuidList(['unidade-1', 10])).toBe(false)
  })
})
