'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Check, ChevronDown, ChevronRight, Layers, Pencil, Search } from 'lucide-react'
import { CheckboxCapacidade as Checkbox } from './CheckboxCapacidade'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Alert, Badge, Button, Card, CardContent, Input, useAsyncAction } from '@/components/design-system'
import { CATALOGO_PERMISSOES, obterPermissao } from '@/lib/auth/permissoes-app'
import { consultaDaPagina, concedida, dependenciasInvalidas, diferenca, estadoColetivo, filtrarEntradas, paginasDoCatalogo, proporAlteracao, temAlteracoes } from '@/lib/auth/permissoes/editor-modelo'
import { COLUNAS_MATRIZ, itensDaColuna, type ItemMatriz } from '@/lib/auth/permissoes/editor-matriz'
import { criarEditorStore, type PerfilEditor, type TransporteEditor } from '@/lib/auth/permissoes/editor-store'
import LinhaPermissoes from './LinhaPermissoes'

const PAGINAS = paginasDoCatalogo()
const nome = (chave: string) => obterPermissao(chave)?.nome ?? chave
const GRADE = 'lg:grid lg:grid-cols-[minmax(12rem,2.5fr)_repeat(5,minmax(4rem,1fr))] lg:items-center'
type EscolhaPendente = { itens: ItemMatriz[]; habilitar: boolean; escolhas: Record<string, string> }

export default function EditorCapacidades({ transporte, demonstracao = false }: { transporte: TransporteEditor; demonstracao?: boolean }) {
  const store = useMemo(() => criarEditorStore(transporte), [transporte])
  const estado = useSyncExternalStore(store.assinar, store.obter, store.obter)
  const [lista, setLista] = useState<{ perfis: PerfilEditor[]; carregando: boolean; erro: boolean }>({ perfis: [], carregando: true, erro: false })
  const [tentativa, setTentativa] = useState(0)
  const [busca, setBusca] = useState('')
  const [modulo, setModulo] = useState('todos')
  const [expandidas, setExpandidas] = useState<Set<string>>(new Set())
  const [recolhidos, setRecolhidos] = useState<Set<string>>(new Set())
  const [aviso, setAviso] = useState('')
  const [pendencia, setPendencia] = useState<EscolhaPendente | null>(null)
  const [destino, setDestino] = useState<{ tipo: 'perfil'; id: string } | { tipo: 'url'; href: string } | { tipo: 'recarregar' } | null>(null)
  const alterado = temAlteracoes(estado.base, estado.rascunho)
  const diff = diferenca(estado.base, estado.rascunho)
  const quantidade = diff.adicionadas.length + diff.removidas.length
  const paginas = PAGINAS.filter(p => modulo === 'todos' || p.modulo === modulo).map(pagina => ({ ...pagina, visiveis: filtrarEntradas(pagina, estado.rascunho, estado.base, busca, 'todas') })).filter(p => p.visiveis.length)
  const grupos = [...new Set(paginas.map(p => p.grupo))]
  const modulos = PAGINAS.filter((p, i, todas) => todas.findIndex(a => a.modulo === p.modulo) === i)
  const totalPaginas = PAGINAS.filter(p => { const consulta = consultaDaPagina(p); return consulta && concedida(estado.rascunho, consulta.chave) }).length
  const totalCapacidades = CATALOGO_PERMISSOES.filter(p => concedida(estado.rascunho, p.chave)).length
  const propostaPendente = pendencia ? proporAlteracao(estado.rascunho, pendencia.itens, pendencia.habilitar, pendencia.escolhas) : null
  const bloqueado = estado.salvando || estado.somenteLeitura || !!pendencia

  useEffect(() => {
    let ativo = true
    transporte.listar().then(perfis => { if (ativo) setLista({ perfis, carregando: false, erro: false }) })
      .catch(() => { if (ativo) setLista({ perfis: [], carregando: false, erro: true }) })
    return () => { ativo = false }
  }, [transporte, tentativa])

  useEffect(() => {
    function antesDeSair(e: BeforeUnloadEvent) { if (alterado || estado.salvando) { e.preventDefault(); e.returnValue = '' } }
    function link(e: MouseEvent) {
      const alvo = e.target instanceof Element ? e.target.closest('a[href]') : null
      if (alvo instanceof HTMLAnchorElement && (alterado || estado.salvando) && alvo.target !== '_blank' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault(); e.stopPropagation(); if (!estado.salvando) setDestino({ tipo: 'url', href: alvo.href })
      }
    }
    function navegar(e: Event) {
      if (!(e instanceof CustomEvent) || (!alterado && !estado.salvando)) return
      e.preventDefault(); if (!estado.salvando) setDestino({ tipo: 'url', href: e.detail.href })
    }
    window.addEventListener('beforeunload', antesDeSair)
    document.addEventListener('click', link, true)
    window.addEventListener('perfis-antes-de-navegar', navegar)
    return () => { window.removeEventListener('beforeunload', antesDeSair); document.removeEventListener('click', link, true); window.removeEventListener('perfis-antes-de-navegar', navegar) }
  }, [alterado, estado.salvando])

  function selecionar(id: string) {
    if (id === estado.perfilId || estado.salvando) return
    if (alterado) setDestino({ tipo: 'perfil', id })
    else { setExpandidas(new Set()); setPendencia(null); setAviso(''); void store.selecionar(id) }
  }
  function confirmarDescarte() {
    if (!destino || estado.salvando) return
    store.descartar(); setPendencia(null); setAviso('')
    if (destino.tipo === 'url') window.location.assign(destino.href)
    else { setExpandidas(new Set()); void store.selecionar(destino.tipo === 'perfil' ? destino.id : estado.perfilId, true) }
    setDestino(null)
  }
  function alterar(itens: ItemMatriz[], habilitar: boolean, escolhas: Record<string, string> = {}) {
    if (estado.salvando || estado.somenteLeitura) return
    const proposta = proporAlteracao(estado.rascunho, itens, habilitar, escolhas)
    if (proposta.pendentes.length) { setPendencia({ itens, habilitar, escolhas }); return }
    store.editar(proposta.proxima); setPendencia(null)
    const solicitadas = new Set(itens.map(i => i.chave))
    const automaticas = [...proposta.adicionadas, ...proposta.removidas].filter(c => !solicitadas.has(c))
    const compartilhadas = itens.filter(i => obterPermissao(i.chave)!.entradas.length > 1).map(i => i.chave)
    setAviso([automaticas.length ? `Dependências ajustadas automaticamente: ${automaticas.map(nome).join('; ')}.` : '', compartilhadas.length ? `Permissões compartilhadas atualizadas nas páginas relacionadas: ${[...new Set(compartilhadas)].map(nome).join('; ')}.` : ''].filter(Boolean).join(' '))
  }
  const salvar = useAsyncAction(async () => {
    if (await store.salvar()) { setAviso(''); window.dispatchEvent(new Event('permissoes-administrativas-alteradas')) }
  })
  const podeSalvar = alterado && estado.estado === 'pronto' && !bloqueado && !estado.conflito && dependenciasInvalidas(estado.rascunho).length === 0

  return <div className="min-w-0 space-y-4" aria-busy={estado.salvando}>
    {!demonstracao && <h2 className="text-lg font-bold text-slate-900">Gerenciamento de perfis</h2>}
    <Card className="shadow-none">
      <CardContent className="space-y-3">
        <div className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(12rem,1fr)_minmax(12rem,1fr)_minmax(12rem,1fr)_auto]">
          <div className="min-w-0 space-y-1.5"><label htmlFor="perfil-capacidades" className="text-xs font-semibold text-slate-700">Perfil</label>
            <Select value={estado.perfilId} onValueChange={selecionar} disabled={lista.carregando || lista.erro || estado.salvando}>
              <SelectTrigger id="perfil-capacidades" className="w-full"><SelectValue placeholder="Escolha um perfil" /></SelectTrigger>
              <SelectContent position="popper" align="start">{lista.perfis.map(p => <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="min-w-0 space-y-1.5"><label htmlFor="busca-capacidades" className="text-xs font-semibold text-slate-700">Buscar página ou recurso</label><div className="relative"><Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" /><Input id="busca-capacidades" className="pl-9" placeholder="Ex.: recebimento" value={busca} onChange={e => setBusca(e.target.value)} /></div></div>
          <div className="min-w-0 space-y-1.5"><label htmlFor="modulo-capacidades" className="text-xs font-semibold text-slate-700">Módulo</label><Select value={modulo} onValueChange={setModulo}><SelectTrigger id="modulo-capacidades" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todos">Todos os módulos</SelectItem>{modulos.map(p => <SelectItem key={p.modulo} value={p.modulo}>{p.nome}</SelectItem>)}</SelectContent></Select></div>
          <div className="flex min-h-9 flex-wrap items-center gap-2" aria-label="Resumo do perfil"><Badge tone="brand"><Layers className="mr-1 size-3.5" />{totalPaginas} {totalPaginas === 1 ? 'página habilitada' : 'páginas habilitadas'}</Badge><Badge tone="info"><Check className="mr-1 size-3.5" />{totalCapacidades} {totalCapacidades === 1 ? 'permissão habilitada' : 'permissões habilitadas'}</Badge></div>
        </div>
        <p className="text-xs text-slate-500">{demonstracao ? 'Demonstração · dados de teste nesta sessão. Nenhum acesso real é alterado.' : 'Preparação em DEV · perfis operacionais somente leitura. Acessos atuais preservados.'}</p>
        {lista.carregando && <p role="status" className="text-sm text-slate-500">Carregando perfis…</p>}
        {lista.erro && <Alert tone="danger" title="Não foi possível carregar os perfis"><Button variant="secondary" onClick={() => { setLista({ perfis: [], carregando: true, erro: false }); setTentativa(t => t + 1) }}>Tentar novamente</Button></Alert>}
      </CardContent>
    </Card>
    {destino && <Alert tone="warning" title="Descartar alterações antes de continuar?"><p>Sua edição ainda não foi salva.</p><div className="mt-2 flex flex-wrap gap-2"><Button variant="secondary" onClick={() => setDestino(null)}>Continuar editando</Button><Button variant="destructive" onClick={confirmarDescarte}>Descartar e continuar</Button></div></Alert>}
    {estado.estado === 'vazio' && <p className="py-10 text-center text-sm text-slate-500">Selecione um perfil para configurar suas permissões.</p>}
    {estado.estado === 'carregando' && <p role="status">Carregando permissões…</p>}
    {estado.erro && <Alert tone="danger" title="Operação não confirmada">{estado.erro}{estado.estado === 'erro' && <Button onClick={() => void store.selecionar(estado.perfilId, true)} variant="secondary">Tentar novamente</Button>}{estado.conflito && <Button variant="secondary" onClick={() => setDestino({ tipo: 'recarregar' })}>Recarregar versão atual</Button>}</Alert>}
    {aviso && <p role="status" className="border-l-2 border-primary/40 pl-3 text-xs leading-relaxed text-slate-600">{aviso}</p>}
    {propostaPendente && pendencia && <Alert tone="info" title="Escolha por onde liberar o acesso necessário"><p className="mb-2">Existem caminhos alternativos. Escolha a página que será habilitada.</p>{propostaPendente.pendentes.map(p => <div key={p.chave} className="my-2 space-y-1"><label htmlFor={`dependencia-${p.chave}`} className="text-sm font-semibold">{nome(p.chave)}</label><Select onValueChange={id => alterar(pendencia.itens, pendencia.habilitar, { ...pendencia.escolhas, [p.chave]: id })}><SelectTrigger id={`dependencia-${p.chave}`} className="w-full"><SelectValue placeholder="Escolha uma página" /></SelectTrigger><SelectContent>{p.opcoes.map(e => <SelectItem key={e.id} value={e.id}>{PAGINAS.find(pagina => pagina.modulo === e.modulo && pagina.rota === e.rota)?.nome ?? e.modulo} · {e.rota}</SelectItem>)}</SelectContent></Select></div>)}<Button variant="ghost" onClick={() => setPendencia(null)}>Cancelar esta seleção</Button></Alert>}
    {estado.estado === 'pronto' && <>
      {!paginas.length && <p className="py-8 text-center text-sm text-slate-500">Nenhuma permissão encontrada. <Button variant="ghost" onClick={() => { setBusca(''); setModulo('todos') }}>Limpar busca e módulo</Button></p>}
      <div className="space-y-3">
        <p className="text-xs text-slate-500">Selecione por página ou use o cabeçalho para alterar uma coluna do grupo. A seleção coletiva inclui somente permissões visíveis.</p>
        {grupos.map(grupo => {
          const doGrupo = paginas.filter(p => p.grupo === grupo)
          const fechado = recolhidos.has(grupo)
          return <Card key={grupo} className="shadow-none" aria-label={grupo}>
            <div className={`${GRADE} border-b border-slate-200 bg-primary/10 px-3 py-2`}>
              <button type="button" className="flex min-h-8 min-w-0 cursor-pointer items-center gap-2 text-left text-base font-bold text-slate-900" aria-expanded={!fechado} aria-controls={`grupo-${doGrupo[0].entradas[0].entrada.id}`} onClick={() => setRecolhidos(atual => { const n = new Set(atual); if (n.has(grupo)) n.delete(grupo); else n.add(grupo); return n })}>{fechado ? <ChevronRight className="size-4 shrink-0 text-primary" /> : <ChevronDown className="size-4 shrink-0 text-primary" />}<span className="break-words">{grupo}</span><span className="text-xs font-normal text-slate-500">{doGrupo.length}</span></button>
              {COLUNAS_MATRIZ.map(coluna => <div key={coluna.id} className="hidden flex-col items-center gap-1 lg:flex"><span className="text-xs font-medium text-slate-600">{coluna.nome}</span>{!fechado && <ControleColetivo itens={doGrupo.flatMap(p => itensDaColuna(p, p.visiveis, coluna.id))} label={`${grupo}: ${coluna.nome} de todas as páginas visíveis`} concessoes={estado.rascunho} disabled={bloqueado} onChange={alterar} />}</div>)}
            </div>
            {!fechado && <div id={`grupo-${doGrupo[0].entradas[0].entrada.id}`} className="divide-y divide-slate-100">
              {doGrupo.map(pagina => <LinhaPermissoes key={pagina.id} pagina={pagina} concessoes={estado.rascunho} base={estado.base} aberta={expandidas.has(pagina.id)} disabled={bloqueado} onToggle={() => setExpandidas(atual => { const n = new Set(atual); if (n.has(pagina.id)) n.delete(pagina.id); else n.add(pagina.id); return n })} onChange={alterar} />)}
            </div>}
          </Card>
        })}
      </div>
      <details className="text-xs text-slate-500"><summary className="min-h-8 cursor-pointer py-2">Histórico e informações do perfil</summary><div className="space-y-2 py-2"><p>Versão {estado.versao}. Permissões compartilhadas valem nas páginas relacionadas. Restrições de unidade, autoria, horário e operação continuam válidas.</p><Button size="sm" variant="ghost" disabled={estado.salvando || alterado} onClick={() => void store.selecionar(estado.perfilId, true)}>Atualizar histórico</Button>{estado.auditoria.length ? <ul className="space-y-1">{estado.auditoria.map(a => <li key={a.versao}>Versão {a.versao} · {new Date(a.criadoEm).toLocaleString('pt-BR')} · +{a.adicionadas.length} / −{a.removidas.length}</li>)}</ul> : <p>Nenhuma alteração registrada.</p>}</div></details>
      <div className="sticky bottom-0 z-20 -mx-1 border-t border-primary/15 bg-sky-50 px-3 py-3 shadow-sm sm:rounded-xl" aria-label="Ações de edição">
        <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-900"><Pencil className="size-4 shrink-0 text-primary" /><span>{quantidade ? `${quantidade} ${quantidade === 1 ? 'alteração não salva' : 'alterações não salvas'}` : 'Nenhuma alteração pendente'}</span></div><div className="flex w-full gap-2 sm:w-auto"><Button className="flex-1 sm:flex-none" variant="secondary" disabled={!alterado || estado.salvando} onClick={() => { store.descartar(); setPendencia(null); setAviso('') }}>Descartar<span className="hidden sm:inline"> alterações</span></Button><Button className="flex-1 sm:flex-none" loading={salvar.loading || estado.salvando} disabled={!podeSalvar} onClick={() => void salvar.run()}><Check />{estado.salvando ? 'Salvando…' : 'Salvar alterações'}</Button></div></div>
        {estado.salvo && <p role="status" className="mt-2 text-xs text-emerald-700">{demonstracao ? 'Configuração de demonstração salva nesta sessão.' : 'Permissões salvas.'}</p>}
      </div>
    </>}
  </div>
}

function ControleColetivo({ itens, label, concessoes, disabled, onChange }: { itens: ItemMatriz[]; label: string; concessoes: Parameters<typeof concedida>[0]; disabled: boolean; onChange: (itens: ItemMatriz[], habilitar: boolean) => void }) {
  const unicos = itens.filter((item, i, todos) => todos.findIndex(e => e.chave === item.chave) === i)
  const coletiva = estadoColetivo(concessoes, unicos.map(i => i.chave))
  return unicos.length ? <label className="flex min-h-7 min-w-8 cursor-pointer items-center justify-center" title={label}><Checkbox aria-label={label} checked={coletiva} disabled={disabled} onCheckedChange={() => onChange(unicos, coletiva !== true)} /></label> : <span className="flex min-h-7 items-center text-slate-300" aria-label="Operação inexistente">—</span>
}
