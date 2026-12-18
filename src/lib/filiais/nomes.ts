// Alias de nomes comerciais. IDs e chaves persistidos continuam estáveis.
export function ehNomeFilialHauer(nome: string): boolean {
  const normalizado = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]/g, '')
  return ['hauer', 'marechal', 'lebebehauer', 'lebebemarechal', 'lojahauer', 'lojamarechal', 'hauermarechal'].includes(normalizado)
}

export function nomeFilialAtual(nome: string): string
export function nomeFilialAtual(nome: string | null | undefined): string | null | undefined
export function nomeFilialAtual(nome: string | null | undefined): string | null | undefined {
  if (typeof nome !== 'string' || !ehNomeFilialHauer(nome)) return nome
  return /^le/i.test(nome.trim()) ? 'LEBEBE HAUER' : 'Hauer'
}
