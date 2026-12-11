import type { PermissoesDTO } from './contexto'
import type { ChavePermissao } from '../permissoes-app'

export async function carregarPermissoesCliente(): Promise<PermissoesDTO> {
  const res = await fetch('/api/me/permissoes',{cache:'no-store'})
  if (!res.ok) throw Error('permissoes_nao_confirmadas')
  const data = await res.json()
  if (data.ok !== true || typeof data.acessoTotal !== 'boolean' || !Array.isArray(data.chavesPermitidas)
    || !data.chavesPermitidas.every((c: unknown) => typeof c === 'string')) throw Error('permissoes_invalidas')
  const funcionais: PermissoesDTO['funcionais'] = {}
  const recebidas = data.capacidades ?? {}
  if (typeof recebidas !== 'object' || Array.isArray(recebidas)) throw Error('capacidades_invalidas')
  // Valida a projeção do servidor sem importar todo o catálogo administrativo
  // em cada página. O cliente não resolve nem concede autorização.
  for (const [chave,permitido] of Object.entries(recebidas)) {
    if (!/^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/.test(chave) || typeof permitido !== 'boolean') throw Error('capacidade_invalida')
    funcionais[chave as ChavePermissao] = permitido
  }
  const funcionaisPorEntrada: NonNullable<PermissoesDTO['funcionaisPorEntrada']> = {}
  const porEntrada = data.capacidadesPorEntrada ?? {}
  if (typeof porEntrada !== 'object' || porEntrada === null || Array.isArray(porEntrada)) throw Error('entradas_invalidas')
  for (const [entrada, valores] of Object.entries(porEntrada)) {
    if (!/^[a-z][a-z0-9_]*:\/[a-zA-Z0-9_/[\]-]*$/.test(entrada) || !valores || typeof valores !== 'object' || Array.isArray(valores)) throw Error('entrada_invalida')
    const capacidades: Partial<Record<ChavePermissao, boolean>> = {}
    for (const [chave, permitido] of Object.entries(valores)) {
      if (!/^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/.test(chave) || typeof permitido !== 'boolean') throw Error('capacidade_invalida')
      capacidades[chave as ChavePermissao] = permitido
    }
    funcionaisPorEntrada[entrada] = capacidades
  }
  const modulos = { acessoTotal:data.acessoTotal, chavesPermitidas:data.chavesPermitidas as string[],
    perfilChave:typeof data.perfilAtual?.chave === 'string' ? data.perfilAtual.chave : null }
  return { versao:JSON.stringify({modulos,funcionais,funcionaisPorEntrada}), emitidoEm:Date.now(), capacidades:[], somenteComparacao:[], modulos, funcionais, funcionaisPorEntrada }
}
