import { permiteAvancoStatus } from '../status-fluxo'
import type { StatusPedidoPersonalizado } from '../tipos'
import type { ContextoPedidosPersonalizados } from './contexto'
import { jsonErro } from './http'

// Somente no comando humano, após Auth/módulo/janela e pedido no escopo.
// Não altera as RPCs de serviço nem cria concessões. A RPC conserva estado/versão;
// revogação de perfil entre este preflight e o commit ainda não é serializada.
export async function exigirPerfilAvancoStatus(contexto: ContextoPedidosPersonalizados, origem: StatusPedidoPersonalizado) {
  const acessoTotal = contexto.allowedUser.role === 'superadmin'
  if (permiteAvancoStatus(origem, null, acessoTotal)) return null
  try {
    const { data, error } = await contexto.supabase.from('app_usuarios_perfis')
      .select('app_perfis_acesso!inner(chave, ativo)')
      .eq('usuario_id', contexto.allowedUser.id)
      .maybeSingle()
    if (error) return jsonErro('ERRO_INTERNO', 'Não foi possível confirmar o acesso para avançar este pedido.', 503)
    const bruto = data?.app_perfis_acesso as { chave?: unknown; ativo?: unknown } | { chave?: unknown; ativo?: unknown }[] | null
    const perfil = Array.isArray(bruto) ? bruto[0] : bruto
    if (perfil?.ativo === true && typeof perfil.chave === 'string' && permiteAvancoStatus(origem, perfil.chave, false)) return null
    return jsonErro('ACESSO_NEGADO', 'Acesso negado para avançar este pedido.', 403)
  } catch {
    return jsonErro('ERRO_INTERNO', 'Não foi possível confirmar o acesso para avançar este pedido.', 503)
  }
}
