export type TrechoArquivo = {
  texto: string
  pagina: number
  x: number
  y: number
  largura: number
  altura: number
}

export type ResultadoArquivo = { pagina: number; trechos: TrechoArquivo[] }

export function normalizarBusca(texto: string) {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ').trim()
}

/** Preserva a página e as caixas originais, inclusive em frases divididas pelo PDF/OCR. */
export function buscarNoArquivo(trechos: TrechoArquivo[], consulta: string): ResultadoArquivo[] {
  const termo = normalizarBusca(consulta)
  if (!termo) return []
  const paginas = new Map<number, TrechoArquivo[]>()
  for (const trecho of trechos) {
    if (!normalizarBusca(trecho.texto)) continue
    const itens = paginas.get(trecho.pagina) ?? []
    itens.push(trecho)
    paginas.set(trecho.pagina, itens)
  }
  const resultados: ResultadoArquivo[] = []
  for (const [pagina, itens] of paginas) {
    let texto = ''
    const intervalos = itens.map((trecho) => {
      if (texto) texto += ' '
      const inicio = texto.length
      texto += normalizarBusca(trecho.texto)
      return { trecho, inicio, fim: texto.length }
    })
    let inicio = texto.indexOf(termo)
    while (inicio !== -1) {
      const fim = inicio + termo.length
      resultados.push({ pagina, trechos: intervalos.filter((i) => i.inicio < fim && i.fim > inicio).map((i) => i.trecho) })
      inicio = texto.indexOf(termo, fim)
    }
  }
  return resultados
}
