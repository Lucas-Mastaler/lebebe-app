'use client'

// 1. Provider opt-in. Não está montado no layout nem substitui usePermissoes.
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { PermissoesDTO } from './contexto'
import { criarSessaoPermissoes } from './sessao-cliente'
type Sessao = ReturnType<typeof criarSessaoPermissoes>
const Contexto = createContext<Sessao | null>(null)

export function ProviderPermissoes({ carregar, children }: { carregar: () => Promise<PermissoesDTO>; children: ReactNode }) {
  const [sessao] = useState(() => criarSessaoPermissoes(carregar))
  useEffect(() => {
    void sessao.atualizar()
    function revalidar() { if (document.visibilityState === 'visible') void sessao.aoFoco() }
    function invalidar() { void sessao.invalidar() }
    function sair() { sessao.sair() }
    window.addEventListener('focus', revalidar)
    document.addEventListener('visibilitychange', revalidar)
    window.addEventListener('permissoes-administrativas-alteradas', invalidar)
    window.addEventListener('permissoes-logout', sair)
    return () => {
      window.removeEventListener('focus', revalidar)
      document.removeEventListener('visibilitychange', revalidar)
      window.removeEventListener('permissoes-administrativas-alteradas', invalidar)
      window.removeEventListener('permissoes-logout', sair)
    }
  }, [sessao])
  return <Contexto.Provider value={sessao}>{children}</Contexto.Provider>
}

export function usePermissoesCentrais() {
  const sessao = useContext(Contexto)
  if (!sessao) throw new Error('Provider de permissões ausente')
  const estado = useSyncExternalStore(sessao.assinar, sessao.obterEstado, sessao.obterEstado)
  return { ...estado, invalidar: sessao.invalidar, sair: sessao.sair, aoAlterarVersao: sessao.aoAlterarVersao }
}
