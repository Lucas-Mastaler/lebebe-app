import type { CapacidadeUsuarios } from './permissoes-usuarios'

export function projetarAcoesUsuarios(estado: { loading: boolean; error: boolean; capacidades: Partial<Record<CapacidadeUsuarios, boolean>> }) {
  const consultar = !estado.loading && !estado.error && estado.capacidades['superadmin_usuarios.visualizar'] !== false
  return {
    consultar,
    criar: consultar && estado.capacidades['usuarios.criar'] !== false,
    perfil: consultar && estado.capacidades['usuarios.perfil_atribuir'] !== false,
    status: consultar && estado.capacidades['usuarios.status_alterar'] !== false,
    unidades: consultar && estado.capacidades['usuarios.unidades_atribuir'] !== false,
  }
}
