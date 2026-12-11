// 1. Store compartilhada por provider. DTO é orientação visual, nunca autorização.
import type { PermissoesDTO } from './contexto'
export type EstadoPermissoes = { estado: 'carregando' | 'pronto' | 'erro' | 'desconectado'; dados: PermissoesDTO | null }

export function criarSessaoPermissoes(carregar: () => Promise<PermissoesDTO>, validadeMs = 30_000, agora = Date.now) {
  let estado: EstadoPermissoes = { estado: 'carregando', dados: null }
  let geracao = 0, validoAte = 0
  let pendente: Promise<void> | null = null
  const ouvintes = new Set<() => void>()
  function publicar(novo: EstadoPermissoes) { estado = novo; for (const ouvir of ouvintes) ouvir() }
  function atualizar(forcar = false): Promise<void> {
    if (estado.estado === 'desconectado') return Promise.resolve()
    if (pendente) return pendente
    if (!forcar && agora() < validoAte) return Promise.resolve()
    const versaoDaBusca = geracao
    publicar({ estado: 'carregando', dados: null })
    pendente = Promise.resolve().then(carregar).then(dados => {
      if (geracao !== versaoDaBusca) return
      validoAte = agora() + validadeMs
      publicar({ estado: 'pronto', dados })
    }).catch(() => {
      if (geracao === versaoDaBusca) publicar({ estado: 'erro', dados: null })
    }).finally(() => { if (geracao === versaoDaBusca) pendente = null })
    return pendente
  }
  function invalidar() {
    if (estado.estado === 'desconectado') return Promise.resolve()
    geracao++; pendente = null; validoAte = 0
    publicar({ estado: 'carregando', dados: null }); return atualizar(true)
  }
  return {
    obterEstado: () => estado,
    assinar: (ouvir: () => void) => { ouvintes.add(ouvir); return () => { ouvintes.delete(ouvir) } },
    atualizar, invalidar,
    reiniciar: () => { geracao++; pendente = null; validoAte = 0; publicar({ estado:'carregando',dados:null }); return atualizar(true) },
    aoFoco: () => atualizar(true),
    aoAlterarVersao: (versao: string) => versao !== estado.dados?.versao ? invalidar() : Promise.resolve(),
    sair: () => { geracao++; pendente = null; validoAte = 0; publicar({ estado: 'desconectado', dados: null }) },
  }
}
