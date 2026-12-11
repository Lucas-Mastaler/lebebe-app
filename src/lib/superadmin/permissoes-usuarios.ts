import type { SuperadminUsersAccessSuccess } from '@/lib/auth/superadmin-users-access'
import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor'

export type CapacidadeUsuarios = 'superadmin_usuarios.visualizar' | 'usuarios.criar' | 'usuarios.perfil_atribuir' | 'usuarios.status_alterar' | 'usuarios.unidades_atribuir'

// Somente após o guard legado: reutiliza sua identidade e mantém delegação/alvos
// nas rotas. O adapter central retorna ao legado fora do isolamento DEV.
export function exigirCapacidadeUsuarios(auth: SuperadminUsersAccessSuccess, chave: CapacidadeUsuarios = 'superadmin_usuarios.visualizar') {
  return exigirCapacidade(auth, chave, gatesConsulta(), { modulo: 'superadmin_usuarios', rota: '/superadmin' })
}
