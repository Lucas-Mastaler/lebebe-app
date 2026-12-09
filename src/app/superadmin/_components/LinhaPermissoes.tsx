'use client'

import { ChevronDown, ChevronRight, Info } from 'lucide-react'
import { useState } from 'react'
import { CheckboxCapacidade as Checkbox } from './CheckboxCapacidade'
import { Button } from '@/components/design-system'
import { CATALOGO_PERMISSOES, obterPermissao } from '@/lib/auth/permissoes-app'
import { concedida, estadoColetivo, type Concessoes, type PaginaPermissoes } from '@/lib/auth/permissoes/editor-modelo'
import { COLUNAS_MATRIZ, itensDaColuna, type ItemMatriz } from '@/lib/auth/permissoes/editor-matriz'

const MODULOS_COM_SUBPAGINAS = new Set(paginasComSubpaginas())
function paginasComSubpaginas() {
  // A rota distingue entradas reais com o mesmo rótulo, sem inventar nomes de páginas.
  const rotas = new Map<string, Set<string>>()
  for (const p of CATALOGO_PERMISSOES) for (const e of p.entradas) {
    if (!rotas.has(e.modulo)) rotas.set(e.modulo, new Set())
    rotas.get(e.modulo)!.add(e.rota)
  }
  return [...rotas].filter(([, r]) => r.size > 1).map(([m]) => m)
}

type PaginaVisivel = PaginaPermissoes & { visiveis: ItemMatriz[] }
type Props = { pagina: PaginaVisivel; concessoes: Concessoes; base: Concessoes; aberta: boolean; disabled: boolean; onToggle: () => void; onChange: (itens: ItemMatriz[], habilitar: boolean) => void }
const GRADE = 'lg:grid lg:grid-cols-[minmax(12rem,2.5fr)_repeat(5,minmax(4rem,1fr))] lg:items-center'
const herdada = (c: Concessoes, item: ItemMatriz) => !c[item.chave] && concedida(c, item.chave)

export default function LinhaPermissoes({ pagina, concessoes, base, aberta, disabled, onToggle, onChange }: Props) {
  const [informacoes, setInformacoes] = useState<Set<string>>(new Set())
  const selecionadas = estadoColetivo(concessoes, pagina.visiveis.map(e => e.chave))
  const alterada = pagina.entradas.some(e => (base[e.chave] === true) !== (concessoes[e.chave] === true))
  const id = `pagina-${pagina.entradas[0].entrada.id}`
  return <div className={aberta ? 'bg-primary/[0.025]' : 'bg-white'}>
    <div className={`${GRADE} px-3 py-1.5`}>
      <div className="flex min-w-0 items-center gap-1">
        <Button variant="ghost" size="sm" className="h-auto min-h-9 min-w-0 flex-1 justify-start whitespace-normal px-1 text-left text-slate-800" aria-label={`${aberta ? 'Recolher' : 'Expandir'} ${pagina.nome} ${pagina.rota}`} aria-expanded={aberta} aria-controls={id} onClick={onToggle}>
          {aberta ? <ChevronDown className="size-4 shrink-0 text-primary" /> : <ChevronRight className="size-4 shrink-0 text-slate-400" />}<span className="min-w-0 break-words">{pagina.nome}{MODULOS_COM_SUBPAGINAS.has(pagina.modulo) && <span className="block break-all text-[11px] font-normal text-slate-400">{pagina.rota}</span>}</span>{alterada && <span className="size-1.5 shrink-0 rounded-full bg-amber-500" aria-label="Página com alterações não salvas" />}
        </Button>
      </div>
      <div className="grid grid-cols-5 gap-1 pb-1 pt-1 lg:contents">
        {COLUNAS_MATRIZ.map(coluna => {
          const itens = itensDaColuna(pagina, pagina.visiveis, coluna.id)
          const coletiva = estadoColetivo(concessoes, itens.map(e => e.chave))
          const incluida = itens.length > 0 && itens.every(e => herdada(concessoes, e))
          return <div key={coluna.id} className="flex min-w-0 flex-col items-center justify-center">
            <span className="text-center text-[11px] text-slate-500 lg:hidden">{coluna.nome}</span>
            {itens.length ? <label className="flex min-h-9 min-w-9 cursor-pointer items-center justify-center" title={`${itens.length} ${itens.length === 1 ? 'permissão' : 'permissões'}: ${itens.map(e => obterPermissao(e.chave)!.nome).join('; ')}${incluida ? ' (incluído pela gestão)' : ''}`}><Checkbox checked={coletiva} disabled={disabled || incluida} aria-label={`${pagina.nome}: ${coluna.nome} (${pagina.rota})${incluida ? ' — incluído pela gestão' : ''}`} onCheckedChange={() => onChange(itens, coletiva !== true)} /></label> : <span className="flex min-h-9 items-center text-slate-300" title={itensDaColuna(pagina, pagina.entradas, coluna.id).length ? 'Permissões fora da busca atual' : 'Operação inexistente'} aria-label={`${pagina.nome}: ${coluna.nome} ${itensDaColuna(pagina, pagina.entradas, coluna.id).length ? 'fora da busca' : 'inexistente'}`}>—</span>}
          </div>
        })}
      </div>
    </div>
    {aberta && <div id={id} className="border-t border-slate-100 px-4 pb-3 pt-2 lg:pl-10">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="break-all text-xs text-slate-400">{pagina.rota}</span>
        <label className="flex min-h-9 cursor-pointer items-center gap-2 text-xs font-medium text-primary"><Checkbox aria-label={`${pagina.nome}: todas as permissões visíveis (${pagina.rota})`} checked={selecionadas} disabled={disabled} onCheckedChange={() => onChange(pagina.visiveis, selecionadas !== true)} />Todas as {pagina.visiveis.length} permissões visíveis</label>
      </div>
      <div className="grid gap-x-5 gap-y-1 lg:grid-cols-2">
        {pagina.visiveis.map(item => {
          const p = obterPermissao(item.chave)!
          const incluida = herdada(concessoes, item)
          const mudou = (base[item.chave] === true) !== (concessoes[item.chave] === true)
          return <div key={item.chave} className="flex min-w-0 flex-wrap items-start gap-1">
            <label className="flex min-h-10 min-w-0 flex-1 cursor-pointer items-start gap-2 py-2 text-sm text-slate-700"><Checkbox className="mt-0.5 shrink-0" checked={concedida(concessoes, item.chave)} disabled={disabled || incluida} aria-label={`${pagina.nome}: ${p.nome} (${pagina.rota})`} onCheckedChange={v => onChange([item], v === true)} /><span className="min-w-0 break-words">{p.nome}{mudou && <span className="ml-1 text-xs text-amber-700">· alterada</span>}{incluida && <span className="block text-xs text-slate-500">Incluído pela gestão</span>}</span></label>
            <Button variant="ghost" size="sm" className="mt-1 min-h-9 shrink-0 px-2" aria-label={`Informações: ${p.nome}`} aria-expanded={informacoes.has(item.chave)} aria-controls={`info-${item.entrada.id}`} onClick={() => setInformacoes(atual => { const n = new Set(atual); if (n.has(item.chave)) n.delete(item.chave); else n.add(item.chave); return n })}><Info className="size-3.5" /></Button>
            {informacoes.has(item.chave) && <div id={`info-${item.entrada.id}`} className="basis-full space-y-1 border-l-2 border-slate-200 pb-2 pl-3 text-xs leading-relaxed text-slate-500"><p>{p.descricao}</p>{p.entradas.length > 1 && <p>Compartilhada entre páginas. Uma entrada válida é suficiente.</p>}<p>{item.entrada.regrasPreservadas}</p>{!!p.pendencias.length && <p>Decisões pendentes: {p.pendencias.join('; ')}.</p>}{p.sensibilidade === 'custo_interno' && <p>O sigilo de consultora e supervisora continua obrigatório.</p>}</div>}
          </div>
        })}
      </div>
    </div>}
  </div>
}
