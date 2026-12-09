import { APP_MODULES, NAVIGATION_GROUPS, getProfilePermissionGroupLabel, getProfilePermissionOrder } from '../modulos-app'
import { CATALOGO_PERMISSOES, obterPermissao, type ChavePermissao, type EntradaPermissao } from '../permissoes-app'

export type Concessoes = Partial<Record<ChavePermissao, boolean>>
export type FiltroPermissoes = 'todas' | 'habilitadas' | 'bloqueadas' | 'alteradas'
export type PaginaPermissoes = { id: string; nome: string; grupo: string; modulo: EntradaPermissao['modulo']; rota: string; entradas: { chave: ChavePermissao; entrada: EntradaPermissao }[] }
const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// A hierarquia é uma projeção do catálogo oficial, nunca outra lista de direitos.
export function paginasDoCatalogo(): PaginaPermissoes[] {
  const paginas = new Map<string, PaginaPermissoes>()
  for (const p of CATALOGO_PERMISSOES) for (const entrada of p.entradas) {
    const id = `${entrada.modulo}:${entrada.rota}`
    if (!paginas.has(id)) {
      const modulo = APP_MODULES.find(m => m.moduleKey === entrada.modulo)!
      const grupo = getProfilePermissionGroupLabel(entrada.modulo) ?? NAVIGATION_GROUPS.find(g => g.items.some(i => i.moduleKey === entrada.modulo))?.label ?? modulo.categoria ?? 'Outros'
      paginas.set(id, { id, nome: ('menuLabel' in modulo ? modulo.menuLabel : modulo.nome), grupo, modulo: entrada.modulo, rota: entrada.rota, entradas: [] })
    }
    if (!paginas.get(id)!.entradas.some(e => e.chave === p.chave)) paginas.get(id)!.entradas.push({ chave: p.chave, entrada })
  }
  return [...paginas.values()].sort((a, b) => getProfilePermissionOrder(a.modulo) - getProfilePermissionOrder(b.modulo))
}

export function consultaDaPagina(pagina: PaginaPermissoes) {
  return pagina.entradas.find(e => e.chave === `${pagina.modulo}.visualizar`)
    ?? pagina.entradas.find(e => obterPermissao(e.chave)?.categoria === 'consulta' && e.entrada.dependencias.length === 0)
}

export function concedida(c: Concessoes, chave: ChavePermissao): boolean {
  if (c[chave] === true) return true
  // Gestão do Hub já inclui consulta; não exige segundo checkbox equivalente.
  return chave === 'hub_vendas_recuperacao.visualizar' && CATALOGO_PERMISSOES.some(p => p.chave.startsWith('hub_vendas_gestao.') && c[p.chave] === true)
}

export function alternativasDependencia(chave: ChavePermissao, origem: EntradaPermissao): readonly EntradaPermissao[] {
  const entradas = obterPermissao(chave)!.entradas
  const rota = entradas.filter(e => e.modulo === origem.modulo && e.rota === origem.rota)
  const modulo = entradas.filter(e => e.modulo === origem.modulo)
  return rota.length ? rota : modulo.length ? modulo : entradas
}

function entradaConsistente(c: Concessoes, entrada: EntradaPermissao, pilha: Set<string>): boolean {
  return entrada.dependencias.every(chave => {
    if (!concedida(c, chave) || pilha.has(chave)) return false
    return alternativasDependencia(chave, entrada).some(e => entradaConsistente(c, e, new Set(pilha).add(chave)))
  })
}
export function dependenciasInvalidas(c: Concessoes): ChavePermissao[] {
  return CATALOGO_PERMISSOES.filter(p => c[p.chave] === true && !p.entradas.some(e => entradaConsistente(c, e, new Set([p.chave])))).map(p => p.chave)
}
export function diferenca(antes: Concessoes, depois: Concessoes) {
  return {
    adicionadas: CATALOGO_PERMISSOES.filter(p => antes[p.chave] !== true && depois[p.chave] === true).map(p => p.chave),
    removidas: CATALOGO_PERMISSOES.filter(p => antes[p.chave] === true && depois[p.chave] !== true).map(p => p.chave),
  }
}
export function temAlteracoes(antes: Concessoes, depois: Concessoes) {
  const d = diferenca(antes, depois)
  return d.adicionadas.length + d.removidas.length > 0
}

// A UI aplica consequências inequívocas imediatamente. Alternativas ambíguas exigem escolha inline.
export function proporAlteracao(atual: Concessoes, itens: { chave: ChavePermissao; entrada: EntradaPermissao }[], habilitar: boolean, escolhas: Record<string, string> = {}) {
  const proxima = { ...atual }
  const pendentes: { chave: ChavePermissao; opcoes: readonly EntradaPermissao[] }[] = []
  function adicionar(chave: ChavePermissao, entrada: EntradaPermissao) {
    proxima[chave] = true
    for (const dep of entrada.dependencias) {
      if (concedida(proxima, dep) && alternativasDependencia(dep, entrada).some(e => entradaConsistente(proxima, e, new Set([dep])))) continue
      const opcoes = alternativasDependencia(dep, entrada)
      // Prefere alternativa já satisfeita; nunca une as alternativas em AND.
      const satisfeita = opcoes.find(e => entradaConsistente(proxima, e, new Set([dep])))
      const escolhida = satisfeita ?? opcoes.find(e => e.id === escolhas[dep]) ?? (opcoes.length === 1 ? opcoes[0] : undefined)
      if (escolhida) adicionar(dep, escolhida)
      else if (!pendentes.some(p => p.chave === dep)) pendentes.push({ chave: dep, opcoes })
    }
  }
  for (const item of itens) {
    if (habilitar) {
      // Uma capacidade compartilhada já consistente não precisa abrir outra página.
      if (concedida(proxima, item.chave) && obterPermissao(item.chave)!.entradas.some(e => entradaConsistente(proxima, e, new Set([item.chave])))) continue
      const existente = obterPermissao(item.chave)!.entradas.find(e => entradaConsistente(proxima, e, new Set([item.chave])))
      adicionar(item.chave, existente ?? item.entrada)
    }
    else delete proxima[item.chave]
  }
  if (!habilitar) {
    let invalidas = dependenciasInvalidas(proxima)
    while (invalidas.length) {
      for (const chave of invalidas) delete proxima[chave]
      invalidas = dependenciasInvalidas(proxima)
    }
  }
  return { proxima, pendentes, ...diferenca(atual, proxima) }
}
export function estadoColetivo(c: Concessoes, chaves: ChavePermissao[]): boolean | 'indeterminate' {
  const n = chaves.filter(k => concedida(c, k)).length
  return n === 0 ? false : n === chaves.length ? true : 'indeterminate'
}
export function filtrarEntradas(pagina: PaginaPermissoes, c: Concessoes, base: Concessoes, busca: string, filtro: FiltroPermissoes) {
  const texto = normalizar(busca.trim())
  return pagina.entradas.filter(({ chave }) => {
    const p = obterPermissao(chave)!
    if (texto && !normalizar([pagina.nome, pagina.modulo, pagina.rota, p.nome, p.descricao, chave].join(' ')).includes(texto)) return false
    return filtro === 'todas' || (filtro === 'habilitadas' && concedida(c, chave)) || (filtro === 'bloqueadas' && !concedida(c, chave)) || (filtro === 'alteradas' && (base[chave] === true) !== (c[chave] === true))
  })
}
