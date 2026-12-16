// 1. Evidência explícita por capacidade: backend permissivo não prova direito.
import { CATALOGO_PERMISSOES, type ChavePermissao } from '../permissoes-app'
import type { AppModuleKey } from '../modulos-app'
export type EvidenciaCompatibilidade = {
  chave: ChavePermissao
  interface: boolean
  backend: boolean
  regraConfirmada: boolean
}
export type AlvoCompatibilidade = {
  perfil: string | null
  ativo: boolean
  modulos: readonly AppModuleKey[]
  excecoes: readonly { modulo: AppModuleKey; permitido: boolean }[]
  evidencias: readonly EvidenciaCompatibilidade[]
}

export function gerarPropostaCompatibilidade(alvo: AlvoCompatibilidade) {
  const propostas = CATALOGO_PERMISSOES.map(p => {
    const evidencia = alvo.evidencias.find(e => e.chave === p.chave)
    const entradas = p.entradas.filter(e => {
      const excecao = alvo.excecoes.find(x => x.modulo === e.modulo)
      return excecao ? excecao.permitido : alvo.modulos.includes(e.modulo)
    })
    const dependencias = entradas.map(e => ({ entrada: e.id, modulo: e.modulo, dependencias: e.dependencias }))
    const pendencias = [...p.pendencias]
    if (p.chave === 'promocoes_mes.vigentes_visualizar') pendencias.push('leitores_ativos_inclusive_sem_perfil')
    if (p.entradas.some(e => e.modulo === 'recebimento')) pendencias.push('preservar_whitelist_e_D-004')
    if (evidencia && (!evidencia.regraConfirmada || evidencia.interface !== evidencia.backend)) pendencias.push('divergencia_interface_backend_regra')
    if (!evidencia) pendencias.push('direito_nao_confirmado')
    const propor = alvo.ativo && entradas.length > 0 && evidencia?.regraConfirmada === true && evidencia.interface && evidencia.backend && pendencias.length === 0
    return { chave: p.chave, propor, dependencias, pendencias, restricoes: [...new Set(p.entradas.map(e => e.regrasPreservadas))] }
  })
  // 2. Não publicar proposta incoerente: pelo menos uma entrada precisa de todos os pré-requisitos.
  let mudou = true
  while (mudou) {
    mudou = false
    for (const p of propostas) if (p.propor && !p.dependencias.some(e => e.dependencias.every(d => propostas.some(x => x.chave === d && x.propor)))) {
      p.propor = false; p.pendencias.push('dependencia_sem_proposta'); mudou = true
    }
  }
  return { ...alvo, somentePrevia: true as const, propostas }
}
