'use client'

import { ChevronDown, ChevronRight } from 'lucide-react'
import { CheckboxCapacidade as Checkbox } from './CheckboxCapacidade'
import { Button } from '@/components/design-system'
import { CATALOGO_PERMISSOES, obterPermissao } from '@/lib/auth/permissoes-app'
import { consultaDaPagina, concedida, estadoColetivo, type Concessoes, type PaginaPermissoes } from '@/lib/auth/permissoes/editor-modelo'
import { COLUNAS_MATRIZ, itensDaColuna, type ItemMatriz } from '@/lib/auth/permissoes/editor-matriz'
import InformacaoPermissao from './InformacaoPermissao'

const MODULOS_COM_SUBPAGINAS = new Set(paginasComSubpaginas())
function paginasComSubpaginas() {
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
  const consulta = consultaDaPagina(pagina)
  const funcionalidades = pagina.visiveis.filter(item => item.chave !== consulta?.chave)
  const expansivel = funcionalidades.length > 0
  const expandida = expansivel && aberta
  const selecionadas = estadoColetivo(concessoes, pagina.visiveis.map(e => e.chave))
  const alterada = pagina.entradas.some(e => (base[e.chave] === true) !== (concessoes[e.chave] === true))
  const id = `pagina-${pagina.entradas[0].entrada.id}`

  const titulo = <>
    <span className="min-w-0 break-words font-semibold">{pagina.nome}
      {!expandida && MODULOS_COM_SUBPAGINAS.has(pagina.modulo) && <span className="ml-6 block break-all text-xs font-normal text-slate-400">{pagina.rota}</span>}
    </span>
    {alterada && <span className="size-1.5 shrink-0 rounded-full bg-amber-500" aria-label="Página com alterações não salvas" />}
  </>

  return <div className="bg-white" data-pagina-permissoes={pagina.id}>
    <div className={`${GRADE} px-3 py-1`}>
      <div className="flex min-w-0 items-center gap-1 pl-6">
        {expansivel ? <Button variant="ghost" size="sm" className="h-auto min-h-9 min-w-0 flex-1 justify-start whitespace-normal px-0 text-left text-sm text-slate-800 has-[>svg]:px-0" aria-label={`${expandida ? 'Recolher' : 'Expandir'} ${pagina.nome} ${pagina.rota}`} aria-expanded={expandida} aria-controls={id} onClick={onToggle}>
          {expandida ? <ChevronDown className="size-4 shrink-0 text-primary" /> : <ChevronRight className="size-4 shrink-0 text-slate-400" />}{titulo}
        </Button> : <>
          <div className="flex min-h-9 min-w-0 flex-1 items-center gap-2 text-sm text-slate-800">
            <span className="flex h-8 w-4 shrink-0 items-center justify-center">{consulta && <InformacaoPermissao chave={consulta.chave} label={pagina.nome} />}</span>
            {titulo}
          </div>
        </>}
      </div>
      <div className="grid grid-cols-5 gap-1 pb-1 pt-1 lg:contents">
        {COLUNAS_MATRIZ.map(coluna => {
          const itens = itensDaColuna(pagina, pagina.visiveis, coluna.id)
          const coletiva = estadoColetivo(concessoes, itens.map(e => e.chave))
          const incluida = itens.length > 0 && itens.every(e => herdada(concessoes, e))
          const ausente = itensDaColuna(pagina, pagina.entradas, coluna.id).length === 0
          return <div key={coluna.id} className="flex min-w-0 flex-col items-center justify-center">
            <span className="text-center text-[11px] text-slate-500 lg:hidden">{coluna.nome}</span>
            {itens.length ? <label className="flex min-h-9 min-w-9 cursor-pointer items-center justify-center" title={`${itens.length} ${itens.length === 1 ? 'permissão' : 'permissões'}: ${itens.map(e => obterPermissao(e.chave)!.nome).join('; ')}${incluida ? ' (incluído pela gestão)' : ''}`}><Checkbox checked={coletiva} disabled={disabled || incluida} aria-label={`${pagina.nome}: ${coluna.nome} (${pagina.rota})${incluida ? ' — incluído pela gestão' : ''}`} onCheckedChange={() => onChange(itens, coletiva !== true)} /></label> : <span className="flex min-h-9 items-center text-slate-300" title={ausente ? 'Operação inexistente' : 'Permissões fora da busca atual'} aria-label={`${pagina.nome}: ${coluna.nome} ${ausente ? 'inexistente' : 'fora da busca'}`}>—</span>}
          </div>
        })}
      </div>
    </div>
    {expandida && <div id={id} className="ml-18 mr-3 border-l border-slate-200 pb-2 pl-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1">
        <span className="break-all text-xs text-slate-400">{pagina.rota}</span>
        <label className="flex min-h-8 cursor-pointer items-center gap-2 text-xs font-medium text-primary"><Checkbox aria-label={`${pagina.nome}: todas as permissões visíveis (${pagina.rota})`} checked={selecionadas} disabled={disabled} onCheckedChange={() => onChange(pagina.visiveis, selecionadas !== true)} />Todas as {pagina.visiveis.length} permissões visíveis</label>
      </div>
      <div className="grid gap-x-5 lg:grid-cols-2">
        {funcionalidades.map(item => {
          const p = obterPermissao(item.chave)!
          const incluida = herdada(concessoes, item)
          const mudou = (base[item.chave] === true) !== (concessoes[item.chave] === true)
          return <div key={item.chave} className="flex min-w-0 items-start gap-1">
            <Checkbox id={`capacidade-${item.entrada.id}`} className="mt-1.5 shrink-0" checked={concedida(concessoes, item.chave)} disabled={disabled || incluida} aria-label={`${pagina.nome}: ${p.nome} (${pagina.rota})`} onCheckedChange={v => onChange([item], v === true)} />
            <InformacaoPermissao chave={item.chave} label={p.nome} />
            <label htmlFor={`capacidade-${item.entrada.id}`} className="min-h-8 min-w-0 flex-1 cursor-pointer break-words py-1 text-xs leading-5 text-slate-600">{p.nome}{mudou && <span className="ml-1 text-amber-700">· alterada</span>}{incluida && <span className="block text-slate-500">Incluído pela gestão</span>}</label>
          </div>
        })}
      </div>
    </div>}
  </div>
}
