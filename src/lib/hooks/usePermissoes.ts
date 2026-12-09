'use client'

import { usePermissoesCentrais } from '@/lib/auth/permissoes/ProviderPermissoes'

// Uma sessão compartilhada; o backend relê autorização em cada requisição.
export function usePermissoes() {
  const { estado, dados } = usePermissoesCentrais()
  return {
    loading: estado === 'carregando',
    error: estado === 'erro',
    acessoTotal: dados?.modulos?.acessoTotal ?? false,
    chavesPermitidas: dados?.modulos?.chavesPermitidas ?? [],
    perfilChave: dados?.modulos?.perfilChave ?? null,
    capacidades: dados?.funcionais ?? {},
  }
}
