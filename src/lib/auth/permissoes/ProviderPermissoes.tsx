'use client'

// Sessão compartilhada do shell operacional; a demonstração tem estado próprio.
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { PermissoesDTO } from './contexto'
import { criarSessaoPermissoes } from './sessao-cliente'
import { createClient } from '@/lib/supabase/client'
type Sessao = ReturnType<typeof criarSessaoPermissoes>
const Contexto = createContext<Sessao | null>(null)

export function ProviderPermissoes({ carregar, children }: { carregar: () => Promise<PermissoesDTO>; children: ReactNode }) {
  const [sessao] = useState(() => criarSessaoPermissoes(carregar))
  useEffect(() => {
    void sessao.atualizar()
    function revalidar() { if (document.visibilityState === 'visible') void sessao.aoFoco() }
    function invalidar() { void sessao.invalidar() }
    function sair() { sessao.sair() }
    let identidade: string | null | undefined
    const { data: { subscription } } = createClient().auth.onAuthStateChange((evento, session) => {
      const novaIdentidade = session?.user.id ?? null
      if (evento === 'SIGNED_OUT') sessao.sair()
      else if (identidade !== undefined && novaIdentidade !== identidade) void sessao.reiniciar()
      identidade = novaIdentidade
    })
    window.addEventListener('focus', revalidar)
    document.addEventListener('visibilitychange', revalidar)
    window.addEventListener('permissoes-administrativas-alteradas', invalidar)
    window.addEventListener('permissoes-logout', sair)
    return () => {
      subscription.unsubscribe()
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
