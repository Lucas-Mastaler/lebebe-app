// 1. Adapter opt-in: identidade vem do Auth SSR existente, nunca do navegador.
import { requireAuthenticatedUser, type RequireAuthenticatedUserSuccess } from '../api-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { criarAutorizador } from './contexto'
import type { ContextoPermissoes } from './resolvedor'
import type { ChavePermissao } from '../permissoes-app'

function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor)
}
function concessoesValidas(valor: unknown) {
  return ehObjeto(valor) && Object.values(valor).every(v => typeof v === 'boolean')
}
export function normalizarSnapshot(valor: unknown): ContextoPermissoes & { versao: string } {
  if (!ehObjeto(valor) || !ehObjeto(valor.usuario) || typeof valor.usuario.ativo !== 'boolean' || typeof valor.usuario.superadmin !== 'boolean'
    || (valor.perfil !== null && (!ehObjeto(valor.perfil) || typeof valor.perfil.ativo !== 'boolean' || typeof valor.perfil.chave !== 'string'))
    || !Array.isArray(valor.registradas) || !valor.registradas.every(v => typeof v === 'string')
    || !concessoesValidas(valor.perfilConcessoes) || !concessoesValidas(valor.excecoes)
    || !ehObjeto(valor.modulos) || typeof valor.versao !== 'string' || !/^[a-f0-9]{32}$/.test(valor.versao)) throw Error('snapshot_invalido')
  for (const m of Object.values(valor.modulos)) {
    if (!ehObjeto(m) || typeof m.ativo !== 'boolean' || typeof m.permitido !== 'boolean' || typeof m.somenteSuperadmin !== 'boolean'
      || !['legado','comparacao','aplicacao'].includes(String(m.modo))) throw Error('snapshot_invalido')
  }
  // Projeção explícita: nenhum campo extra do banco segue para consumidores.
  return { autenticado: true, leitura: 'ok',
    usuario: { ativo: valor.usuario.ativo, superadmin: valor.usuario.superadmin },
    perfil: valor.perfil === null ? null : { ativo: valor.perfil.ativo, chave: valor.perfil.chave },
    registradas: valor.registradas, perfilConcessoes: valor.perfilConcessoes, excecoes: valor.excecoes,
    modulos: Object.fromEntries(Object.entries(valor.modulos).map(([chave, modulo]) => {
      const m = modulo as { ativo: boolean; permitido: boolean; somenteSuperadmin: boolean; modo: string }
      return [chave, { ativo: m.ativo, permitido: m.permitido, somenteSuperadmin: m.somenteSuperadmin, modo: m.modo }]
    })), versao: valor.versao } as ContextoPermissoes & { versao: string }
}

export async function carregarContextoServidor(autenticacao?: RequireAuthenticatedUserSuccess): Promise<ContextoPermissoes & { versao?: string }> {
  const auth = autenticacao ?? await requireAuthenticatedUser({ requireAllowedUser: true, requireActive: true })
  if (!auth.ok && auth.response.status >= 500) throw Error('falha_leitura')
  if (!auth.ok || !auth.allowedUser) return { autenticado: !auth.ok && auth.response.status !== 401, leitura: 'ok', usuario: null, perfil: null, registradas: [], perfilConcessoes: {}, excecoes: {}, modulos: {} }
  const { data, error } = await createServiceClient().rpc('consultar_contexto_permissoes', { p_usuario: auth.allowedUser.id })
  if (error || !data) throw Error('falha_leitura')
  return normalizarSnapshot(data)
}

export function criarAutorizadorServidor() { return criarAutorizador(carregarContextoServidor) }

// 2. Escrita futura: superadmin autenticado + versão esperada; nenhuma rota a usa.
export async function salvarPermissoesFuncionais(pedido: {
  tipo: 'perfil' | 'usuario'; alvoId: string; versaoEsperada: number; concessoes: Partial<Record<ChavePermissao, boolean>>
}): Promise<{ ok: true; versao: number } | { ok: false; status: number; motivo: string }> {
  const auth = await requireAuthenticatedUser({ requireAllowedUser: true, requireActive: true, requiredRole: 'superadmin' })
  if (!auth.ok || !auth.allowedUser) return { ok: false, status: auth.ok ? 403 : auth.response.status, motivo: 'acesso_negado' }
  if (!Number.isSafeInteger(pedido.versaoEsperada) || pedido.versaoEsperada < 0) return { ok:false,status:422,motivo:'versao_invalida' }
  const { data, error } = await createServiceClient().rpc('alterar_permissoes_funcionais', {
    p_ator: auth.allowedUser.id, p_tipo: pedido.tipo, p_alvo: pedido.alvoId,
    p_versao_esperada: pedido.versaoEsperada, p_concessoes: pedido.concessoes,
  })
  if (error) return { ok:false, status:error.code==='40001'?409:error.code==='42501'?403:error.code==='22023'?422:503,
    motivo:error.code==='40001'?'conflito_versao':'alteracao_nao_confirmada' }
  if (!Number.isSafeInteger(data) || data < 1) return { ok:false,status:503,motivo:'retorno_invalido' }
  return { ok:true,versao:data }
}
