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
  const modulos = { acessoTotal:data.acessoTotal, chavesPermitidas:data.chavesPermitidas as string[],
    perfilChave:typeof data.perfilAtual?.chave === 'string' ? data.perfilAtual.chave : null }
  return { versao:JSON.stringify({modulos,funcionais}), emitidoEm:Date.now(), capacidades:[], somenteComparacao:[], modulos, funcionais }
}
