'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { ChevronDown, ChevronRight, Search, ShieldCheck, SlidersHorizontal } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Alert, Badge, Button, Card, CardContent, CardHeader, Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, FilterFieldGroup, FilterPanel, FormField, Input, MobileActionBar, UnsavedChangesNotice, useAsyncAction, useFilterState } from '@/components/design-system'
import { CATALOGO_PERMISSOES, obterPermissao } from '@/lib/auth/permissoes-app'
import { consultaDaPagina, concedida, diferenca, estadoColetivo, filtrarEntradas, paginasDoCatalogo, proporAlteracao, temAlteracoes, type FiltroPermissoes } from '@/lib/auth/permissoes/editor-modelo'
import { criarEditorStore, type PerfilEditor, type TransporteEditor } from '@/lib/auth/permissoes/editor-store'

const PAGINAS = paginasDoCatalogo()
const FILTROS = { busca: '', estado: 'todas' as string }
type Proposta = ReturnType<typeof proporAlteracao>
const nome = (chave: string) => obterPermissao(chave)?.nome ?? chave

export default function EditorCapacidades({ transporte, demonstracao = false }: { transporte: TransporteEditor; demonstracao?: boolean }) {
  const store = useMemo(() => criarEditorStore(transporte), [transporte])
  const estado = useSyncExternalStore(store.assinar, store.obter, store.obter)
  const [lista, setLista] = useState<{ perfis: PerfilEditor[]; carregando: boolean; erro: boolean }>({ perfis: [], carregando: true, erro: false })
  const [tentativa, setTentativa] = useState(0)
  const [expandidas, setExpandidas] = useState<Set<string>>(new Set())
  const [proposta, setProposta] = useState<Proposta | null>(null)
  const [revisao, setRevisao] = useState(false)
  const [destino, setDestino] = useState<{ tipo: 'perfil'; id: string } | { tipo: 'url'; href: string } | { tipo: 'recarregar' } | null>(null)
  const filtros = useFilterState(FILTROS)
  const alterado = temAlteracoes(estado.base, estado.rascunho)
  const perfil = lista.perfis.find(p => p.id === estado.perfilId)
  const diff = diferenca(estado.base, estado.rascunho)
  const paginas = PAGINAS.map(pagina => ({ ...pagina, visiveis: filtrarEntradas(pagina, estado.rascunho, estado.base, filtros.applied.busca, filtros.applied.estado as FiltroPermissoes) })).filter(p => p.visiveis.length)
  const grupos = [...new Set(paginas.map(p => p.grupo))]
  const totalPaginas = PAGINAS.filter(p => { const consulta = consultaDaPagina(p); return consulta && concedida(estado.rascunho, consulta.chave) }).length
  const totalCapacidades = CATALOGO_PERMISSOES.filter(p => concedida(estado.rascunho, p.chave)).length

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
    // Tabs do shell consultam este evento antes de desmontar o editor.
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
    else { setExpandidas(new Set()); void store.selecionar(id) }
  }
  function confirmarDescarte() {
    if (!destino || estado.salvando) return
    store.descartar()
    if (destino.tipo === 'url') window.location.assign(destino.href)
    else { setExpandidas(new Set()); void store.selecionar(destino.tipo === 'perfil' ? destino.id : estado.perfilId, true) }
    setDestino(null)
  }
  const salvar = useAsyncAction(async () => {
    if (await store.salvar()) {
      setRevisao(false)
      window.dispatchEvent(new Event('permissoes-administrativas-alteradas'))
    }
  })
  function revisar() { setRevisao(true) }
  const podeSalvar = alterado && estado.estado === 'pronto' && !estado.salvando && !estado.conflito && !estado.somenteLeitura
  const acaoSalvar = <Button type="button" disabled={!podeSalvar} onClick={revisar}>Revisar alterações ({diff.adicionadas.length + diff.removidas.length})</Button>

  return <div className="space-y-5 pb-24 md:pb-0" aria-busy={estado.salvando}>
    <Card>
      <CardHeader className="[&_p]:whitespace-normal [&_p]:break-words" icon={<ShieldCheck />} title="Permissões por perfil" description="Escolha um perfil e revise as capacidades de cada página." action={<Badge tone="info">{demonstracao ? 'Demonstração' : 'DEV · leitura'}</Badge>} />
      <CardContent className="space-y-4">
        {demonstracao ? <Alert tone="info" title="Ambiente de demonstração">Perfis e alterações são sintéticos, mantidos somente nesta sessão. Nenhuma permissão operacional é alterada. Recarregar a página reinicia os dados.</Alert> : <Alert tone="warning" title="Preparação em DEV">As capacidades ainda não controlam o aplicativo. Perfis existentes são somente leitura nesta rodada; acessos por módulo e horários continuam na seção atual.</Alert>}
        <FormField id="perfil-capacidades" label="Perfil" required>
          {props => (
            <Select
              value={estado.perfilId}
              onValueChange={selecionar}
              disabled={lista.carregando || lista.erro || estado.salvando}
            >
              <SelectTrigger {...props} className="w-full">
                <SelectValue placeholder="Escolha um perfil" />
              </SelectTrigger>
              <SelectContent position="popper" align="start">
                {lista.perfis.map(p => (
                  <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
        {lista.carregando && <p role="status" className="text-sm text-slate-500">Carregando perfis…</p>}
        {lista.erro && <Alert tone="danger" title="Não foi possível carregar os perfis"><Button variant="secondary" onClick={() => { setLista({ perfis: [], carregando: true, erro: false }); setTentativa(t => t + 1) }}>Tentar novamente</Button></Alert>}
        {perfil && <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-semibold text-slate-900">{perfil.nome}</h2><p className="text-sm text-slate-500">{perfil.descricao}</p></div>
          {estado.estado === 'pronto' && <div className="flex flex-wrap gap-2"><Badge tone="brand">{totalPaginas} páginas</Badge><Badge tone="neutral">{totalCapacidades} de {CATALOGO_PERMISSOES.length} permissões</Badge><Badge tone="neutral">Versão {estado.versao}</Badge></div>}
        </div>}
        {alterado && <UnsavedChangesNotice onDiscard={() => setDestino({ tipo: 'recarregar' })} />}
        {destino && <Alert tone="warning" title="Descartar alterações antes de continuar?">
          <p>Sua edição ainda não foi salva. Você pode continuar editando ou descartá-la explicitamente.</p>
          <div className="mt-3 flex flex-wrap gap-2"><Button variant="secondary" onClick={() => setDestino(null)}>Continuar editando</Button><Button variant="destructive" onClick={confirmarDescarte}>Descartar e continuar</Button></div>
        </Alert>}
      </CardContent>
    </Card>
    {estado.estado === 'carregando' && <p role="status">Carregando permissões do perfil selecionado…</p>}
    {estado.erro && !revisao && <Alert tone="danger" title="Operação não confirmada">{estado.erro}{estado.estado === 'erro' && <Button onClick={() => void store.selecionar(estado.perfilId, true)} variant="secondary">Tentar novamente</Button>}</Alert>}
    {estado.estado === 'pronto' && <>
      <FilterPanel dirty={filtros.dirty} onApply={filtros.apply} onClear={filtros.clear} activeCount={Number(!!filtros.applied.busca) + Number(filtros.applied.estado !== 'todas')}>
        <FilterFieldGroup label="Localizar permissões" icon={<Search />} description="Busca local por página, módulo, funcionalidade ou descrição.">
          <FormField id="busca-capacidades" label="Buscar">{props => <Input {...props} value={filtros.draft.busca} onChange={e => filtros.setField('busca', e.target.value)} placeholder="Ex.: cadastrar cliente" />}</FormField>
        </FilterFieldGroup>
        <FilterFieldGroup label="Situação" icon={<SlidersHorizontal />} description="Filtra a exibição sem alterar as permissões.">
          <FormField id="situacao-capacidades" label="Exibir">{props => <Select value={filtros.draft.estado} onValueChange={v => filtros.setField('estado', v)}><SelectTrigger {...props} className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todas">Todas</SelectItem><SelectItem value="habilitadas">Habilitadas</SelectItem><SelectItem value="bloqueadas">Bloqueadas</SelectItem><SelectItem value="alteradas">Alteradas</SelectItem></SelectContent></Select>}</FormField>
        </FilterFieldGroup>
      </FilterPanel>
      <p className="text-sm text-slate-500">Permissões compartilhadas são configuradas uma vez. O acesso geral corresponde à consulta da página; unidade, autoria, horário, prazo, estado, whitelist e sigilo continuam válidos.</p>
      {!paginas.length && <Card><CardContent>Nenhuma permissão encontrada. Limpe os filtros para ver o catálogo completo.</CardContent></Card>}
      {grupos.map(grupo => <section key={grupo} className="space-y-3" aria-label={grupo}>
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">{grupo}</h2>
        {paginas.filter(p => p.grupo === grupo).map(pagina => {
          const aberta = expandidas.has(pagina.id)
          const consulta = consultaDaPagina(pagina)
          const habilitadas = pagina.entradas.filter(e => concedida(estado.rascunho, e.chave)).length
          const coletiva = estadoColetivo(estado.rascunho, pagina.visiveis.map(e => e.chave))
          return <Card key={pagina.id}>
            <CardHeader className="[&_p]:whitespace-normal [&_p]:break-words" title={pagina.nome} description={pagina.rota} action={<Button variant="ghost" aria-label={`${aberta ? 'Recolher' : 'Expandir'} ${pagina.nome} ${pagina.rota}`} aria-expanded={aberta} aria-controls={`pagina-${pagina.entradas[0].entrada.id}`} onClick={() => setExpandidas(atual => { const n = new Set(atual); if (n.has(pagina.id)) n.delete(pagina.id); else n.add(pagina.id); return n })}>{aberta ? <ChevronDown /> : <ChevronRight />}<span className="hidden sm:inline">{aberta ? 'Recolher' : 'Expandir'}</span></Button>} />
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {consulta ? <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium"><Checkbox aria-label={`${pagina.nome}: acesso geral (${pagina.rota})`} checked={concedida(estado.rascunho, consulta.chave)} disabled={estado.salvando || estado.somenteLeitura || (consulta.chave === 'hub_vendas_recuperacao.visualizar' && !estado.rascunho[consulta.chave] && concedida(estado.rascunho, consulta.chave))} onCheckedChange={v => setProposta(proporAlteracao(estado.rascunho, [consulta], v === true))} />Acesso geral {consulta.chave === 'hub_vendas_recuperacao.visualizar' && concedida(estado.rascunho, consulta.chave) && !estado.rascunho[consulta.chave] ? '(incluído pela gestão)' : ''}</label> : <span className="text-sm text-slate-500">Ações específicas · acesso depende da entrada operacional</span>}
                <Badge tone={habilitadas ? 'brand' : 'neutral'}>{habilitadas} de {pagina.entradas.length} habilitadas</Badge>
              </div>
              {aberta && <div id={`pagina-${pagina.entradas[0].entrada.id}`} className="space-y-3">
                <label className="flex min-h-11 cursor-pointer items-start gap-3 border-b border-slate-100 pb-3 text-sm font-semibold"><Checkbox className="mt-1" checked={coletiva} disabled={estado.salvando || estado.somenteLeitura} onCheckedChange={() => setProposta(proporAlteracao(estado.rascunho, pagina.visiveis, coletiva !== true))} /><span>{coletiva === true ? 'Desabilitar' : 'Habilitar'} as {pagina.visiveis.length} permissões visíveis desta página<span className="block text-xs font-normal text-slate-500">{coletiva === 'indeterminate' ? 'Seleção parcial. ' : ''}Itens ocultos por filtros ficam fora da seleção. Dependências relacionadas aparecem para revisão.</span></span></label>
                {pagina.visiveis.filter(e => e.chave !== consulta?.chave).map(({ chave, entrada }) => {
                  const p = obterPermissao(chave)!
                  return <div key={chave} className="border-b border-slate-100 py-2 last:border-0">
                    <label className="flex min-h-11 cursor-pointer items-start gap-3"><Checkbox className="mt-1" checked={concedida(estado.rascunho, chave)} disabled={estado.salvando || estado.somenteLeitura} onCheckedChange={v => setProposta(proporAlteracao(estado.rascunho, [{ chave, entrada }], v === true))} /><span className="min-w-0"><span className="text-sm font-semibold text-slate-900">{p.nome}</span><span className="block text-xs leading-relaxed text-slate-500">{p.descricao}</span></span></label>
                    <div className="ml-7 space-y-1 text-xs leading-relaxed text-slate-500">
                      {!!entrada.dependencias.length && <p>Requer nesta entrada: {entrada.dependencias.map(nome).join('; ')}.</p>}
                      {p.entradas.length > 1 && <p>Compartilhada com outras entradas; basta uma alternativa válida. Alterá-la repercute onde a mesma capacidade é usada.</p>}
                      {p.chave.startsWith('hub_vendas_gestao.') && <p>Requer também o módulo legado de gerenciamento do Hub; a capacidade não o concede.</p>}<p>{entrada.regrasPreservadas}</p>
                      {!!p.pendencias.length && <p>Regra pendente de decisão: {p.pendencias.join('; ')}.</p>}
                      {p.sensibilidade === 'custo_interno' && <p>O sigilo fixo de consultora e supervisora permanece mesmo com esta capacidade.</p>}
                    </div>
                  </div>
                })}
              </div>}
            </CardContent>
          </Card>
        })}
      </section>)}
      <Card><CardHeader title="Revisão e histórico" description="As alterações se aplicam somente ao perfil selecionado." /><CardContent className="space-y-3">
        <p className="text-sm">{diff.adicionadas.length} adicionadas · {diff.removidas.length} removidas</p>
        {estado.conflito && <Button variant="secondary" onClick={() => setDestino({ tipo: 'recarregar' })}>Recarregar versão atual para revisar</Button>}
        {estado.salvo && <p role="status" className="text-sm text-emerald-700">{demonstracao ? 'Configuração de demonstração salva nesta sessão.' : 'Permissões salvas.'} Versão {estado.versao}.</p>}
        <div className="hidden md:block">{acaoSalvar}</div>
        <Button variant="ghost" disabled={estado.salvando || alterado} onClick={() => void store.selecionar(estado.perfilId, true)}>Atualizar histórico</Button>
        {estado.auditoria.length ? <ul className="space-y-2 text-xs text-slate-500">{estado.auditoria.map(a => <li key={a.versao}>Versão {a.versao} · {new Date(a.criadoEm).toLocaleString('pt-BR')} · +{a.adicionadas.length} / −{a.removidas.length}{demonstracao ? ' · administrador sintético' : ''}</li>)}</ul> : <p className="text-xs text-slate-500">Nenhuma alteração funcional registrada para este perfil.</p>}
      </CardContent></Card>
      <MobileActionBar>{acaoSalvar}</MobileActionBar>
    </>}
    <Dialog open={!!proposta} onOpenChange={aberto => { if (!aberto) setProposta(null) }}>
      <DialogContent><DialogHeader title="Revisar alteração relacionada" description="Confira as consequências antes de atualizar o rascunho." /><DialogBody className="space-y-3">
        <p className="text-sm">Perfil: <strong>{perfil?.nome}</strong>. Nenhuma alteração será salva agora.</p>
        <ListaMudancas titulo="Habilitar" chaves={proposta?.adicionadas ?? []} /><ListaMudancas titulo="Desabilitar" chaves={proposta?.removidas ?? []} />
        <p className="text-xs text-slate-500">Esta lista inclui todas as dependências afetadas, inclusive em outras páginas ou ocultas pelos filtros.</p>
      </DialogBody><DialogFooter className="border-t p-4"><Button variant="ghost" onClick={() => setProposta(null)}>Cancelar</Button><Button onClick={() => { if (proposta) store.editar(proposta.proxima); setProposta(null) }}>Aplicar ao rascunho</Button></DialogFooter></DialogContent>
    </Dialog>
    <Dialog open={revisao} onOpenChange={aberto => { if (!estado.salvando) setRevisao(aberto) }}>
      <DialogContent onEscapeKeyDown={e => { if (estado.salvando) e.preventDefault() }} onPointerDownOutside={e => { if (estado.salvando) e.preventDefault() }}>
        <DialogHeader title="Confirmar configuração do perfil" description={perfil?.nome} />
        <DialogBody className="space-y-4"><ListaMudancas titulo="Permissões adicionadas" chaves={diff.adicionadas} /><ListaMudancas titulo="Permissões removidas" chaves={diff.removidas} />
          <Alert tone="info" title="Restrições preservadas">Dependências relacionadas estão incluídas na revisão. Horários, unidades, autoria, estado, prazo, whitelist Matic e sigilo de custos continuam válidos. Exceções individuais não são alteradas. O sistema operacional permanece no modo legado.</Alert>
          {estado.erro && <Alert tone="danger" title="Salvamento não confirmado">{estado.erro}</Alert>}
          {estado.conflito && <Button variant="secondary" onClick={() => { setRevisao(false); setDestino({ tipo: 'recarregar' }) }}>Recarregar para revisar</Button>}
        </DialogBody>
        <DialogFooter className="border-t p-4"><Button variant="ghost" disabled={estado.salvando} onClick={() => setRevisao(false)}>Voltar à edição</Button><Button loading={salvar.loading || estado.salvando} disabled={!podeSalvar} onClick={() => void salvar.run()}>Confirmar salvamento</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
}

function ListaMudancas({ titulo, chaves }: { titulo: string; chaves: string[] }) {
  return <div><h3 className="text-sm font-semibold">{titulo} ({chaves.length})</h3>{chaves.length ? <ul className="mt-1 list-inside list-disc space-y-1 text-sm text-slate-600">{chaves.map(chave => <li key={chave}>{nome(chave)}</li>)}</ul> : <p className="text-xs text-slate-500">Nenhuma.</p>}</div>
}
