'use client'

import { usePermissoesCentrais } from '@/lib/auth/permissoes/ProviderPermissoes'

// Uma sessão compartilhada; o backend relê autorização em cada requisição.
export function usePermissoes(entrada?: { modulo: string; rota: string }) {
  const { estado, dados } = usePermissoesCentrais()
  return {
    loading: estado === 'carregando',
    error: estado === 'erro',
    acessoTotal: dados?.modulos?.acessoTotal ?? false,
    chavesPermitidas: dados?.modulos?.chavesPermitidas ?? [],
    perfilChave: dados?.modulos?.perfilChave ?? null,
    capacidades: { ...dados?.funcionais, ...(entrada ? dados?.funcionaisPorEntrada?.[`${entrada.modulo}:${entrada.rota}`] : {}) },
  }
}
