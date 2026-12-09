type ResultadoPagina<T> = { data: T[] | null; count: number | null; error: { message: string; code?: string } | null }

// Range é inclusivo. Cada fábrica deve preservar os mesmos filtros e ordenar
// por uma chave única; count impede confundir limite REST menor com fim da base.
export async function lerConsultaCompleta<T>(
  consultar: (inicio: number, fim: number) => PromiseLike<ResultadoPagina<T>>,
  etapa: string,
): Promise<T[]> {
  const linhas: T[] = []
  const tamanho = 1000
  let total: number | null = null
  while (total === null || linhas.length < total) {
    const resultado = await consultar(linhas.length, linhas.length + tamanho - 1)
    if (resultado.error) throw new Error(`${etapa}: ${resultado.error.code ?? 'consulta_falhou'}`)
    if (!Array.isArray(resultado.data) || !Number.isSafeInteger(resultado.count) || resultado.count! < 0) throw new Error(`${etapa}: pagina_invalida`)
    total ??= resultado.count
    if (resultado.data.length === 0 && linhas.length < total!) throw new Error(`${etapa}: pagina_incompleta`)
    linhas.push(...resultado.data)
    if (linhas.length >= total!) break
  }
  return linhas
}
