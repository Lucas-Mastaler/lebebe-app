import { useSyncExternalStore } from 'react'
import { periodoDe, type Periodo } from './periodo'

const INTERVALO_MS = 30_000

function acompanhar(avisar: () => void) {
  const relogio = window.setInterval(avisar, INTERVALO_MS)
  document.addEventListener('visibilitychange', avisar)
  return () => {
    window.clearInterval(relogio)
    document.removeEventListener('visibilitychange', avisar)
  }
}

/**
 * Período atual, que se atualiza sozinho com a tela aberta. `inicial` é o
 * período calculado no servidor, para o HTML já chegar com a cena certa.
 */
export function usePeriodo(inicial: Periodo): Periodo {
  return useSyncExternalStore(acompanhar, () => periodoDe(new Date()), () => inicial)
}
