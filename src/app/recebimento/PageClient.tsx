'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import {
  Package, Plus, Calendar, Truck, ChevronRight, FileText, Weight, X,
  Search, TrendingUp, BarChart3, Clock, Users, Eye, CheckCircle2, Edit,
  AlertCircle,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { isMaticEmail } from '@/lib/auth/matic-emails'
import { usePermissoes } from '@/lib/hooks/usePermissoes'
import { toast } from 'sonner'
import VincularXmlModal from './VincularXmlModal'
import { buscarNotasNoPeriodo, conciliarSelecao, type NotaPreview } from '@/lib/recebimento/novo-recebimento'
import type { ResultadoXml } from '@/lib/recebimento/xml-upload-contract'
import { dateToIso, parseBrDate } from '@/lib/design-system/dates'
import { TABLE_PAGE_SIZE } from '@/lib/design-system/pagination'
import { HistoricoCategorias } from '@/components/recebimento/ResumoCategorias'
import { calcularMetricasDeTempo } from '@/lib/recebimento/metricas-tempo'
import {
  PageContainer, PageHeader, Button, IconButton, Card, CardHeader, CardContent, CardFooter,
  Badge, Alert, EmptyState, Spinner, SkeletonRows, Progress,
  FilterPanel, FilterFieldGroup, useFilterState, FormField, Input, DateField, Textarea,
  Dialog, DialogContent, DialogHeader, DialogBody, ConfirmDialog,
  Tabs, TabsContent, SegmentedTabsList, SegmentedTabsTrigger,
  KpiCard,
  useAsyncAction,
} from '@/components/design-system'

interface Recebimento {
  id: string
  periodo_inicio: string
  periodo_fim: string
  data_inicio: string
  data_fim: string | null
  timer_segundos_totais: number | null
  tempo_correcao_manual: boolean | null
  motorista: string | null
  quantos_chapas: number | null
  obs: string | null
  status: string
  tem_divergencias: boolean
  total_previsto: number
  total_recebido: number
  total_itens: number
  peso_total: number
  qtd_os: number
  numeros_os: string[]
  numero_recebimento?: number
  recebimento_nfes: Array<{
    nfe_id: string
    nfe: { numero_nf: string; data_emissao: string; peso_total: number; volumes_total: number; is_os: boolean } | null
  }>
}

type TabType = 'recebimentos' | 'notas' | 'divergencias' | 'dashboard'

const HASH_POR_ABA: Record<TabType, string> = {
  recebimentos: '',
  notas: '#nfs',
  divergencias: '#divergencias',
  dashboard: '#metricas',
}

const ABA_POR_HASH: Record<string, TabType> = {
  '#nfs': 'notas',
  '#divergencias': 'divergencias',
  '#metricas': 'dashboard',
}

function abaDoHash(hash: string): TabType | null {
  if (!hash) return 'recebimentos'
  return ABA_POR_HASH[hash] ?? null
}

function urlDaAba(aba: TabType): string {
  return `${window.location.pathname}${window.location.search}${HASH_POR_ABA[aba]}`
}

type FiltrosRecebimento = {
  dataInicio: string
  dataFim: string
  numeroNf: string
}

const FILTROS_VAZIOS: FiltrosRecebimento = { dataInicio: '', dataFim: '', numeroNf: '' }

type FiltrosNotasVinculadas = {
  dataInicio: string
  dataFim: string
  numeroNf: string
}

const FILTROS_NOTAS_VAZIOS: FiltrosNotasVinculadas = { dataInicio: '', dataFim: '', numeroNf: '' }

export default function RecebimentoPage() {
  const permissoes = usePermissoes({modulo:'recebimento',rota:'/recebimento'})
  const podeVisualizar = !permissoes.loading && !permissoes.error && permissoes.capacidades['recebimento.visualizar'] !== false
  const podeCriar = permissoes.capacidades['recebimento.criar'] !== false
  const podeImportar = permissoes.capacidades['recebimento.nfe_importar'] !== false
  const podeNotas = permissoes.capacidades['recebimento.notas_visualizar'] !== false
  const podeMetricas = permissoes.capacidades['recebimento.metricas_visualizar'] !== false
  const podeDivergencias = permissoes.capacidades['recebimento.divergencias_gerenciar'] !== false
  const podeCancelar = permissoes.capacidades['recebimento.cancelar'] !== false
  const podeCategorias = permissoes.capacidades['recebimento.categorias_editar'] !== false
  const router = useRouter()
  const [recebimentos, setRecebimentos] = useState<Recebimento[]>([])
  const [loading, setLoading] = useState(false)
  const [authorized, setAuthorized] = useState(false)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [xmlRevision, setXmlRevision] = useState(0)
  const [activeTab, setActiveTab] = useState<TabType>('recebimentos')
  const filtros = useFilterState<FiltrosRecebimento>(FILTROS_VAZIOS)

  // Pagination
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalItems, setTotalItems] = useState(0)
  const itemsPerPage = 20

  const sincronizarAbaComHash = useCallback(() => {
    const aba = abaDoHash(window.location.hash)

    if (aba) {
      setActiveTab(aba)

      if (!window.location.hash && window.location.href.includes('#')) {
        window.history.replaceState(null, '', urlDaAba(aba))
      }
      return
    }

    setActiveTab('recebimentos')
    window.history.replaceState(null, '', urlDaAba('recebimentos'))
  }, [])

  const alterarAba = useCallback((value: string) => {
    const aba = value as TabType
    if (!(aba in HASH_POR_ABA)) return

    setActiveTab(aba)

    const proximaUrl = urlDaAba(aba)
    const urlAtual = `${window.location.pathname}${window.location.search}${window.location.hash}`
    if (urlAtual !== proximaUrl) {
      window.history.pushState(null, '', proximaUrl)
    }
  }, [])

  useEffect(() => {
    sincronizarAbaComHash()
    window.addEventListener('hashchange', sincronizarAbaComHash)
    window.addEventListener('popstate', sincronizarAbaComHash)

    return () => {
      window.removeEventListener('hashchange', sincronizarAbaComHash)
      window.removeEventListener('popstate', sincronizarAbaComHash)
    }
  }, [sincronizarAbaComHash])

  useEffect(() => {
    async function checkAuth() {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (user?.email && isMaticEmail(user.email)) {
        setAuthorized(true)
      } else {
        router.push('/dashboard')
      }
    }
    checkAuth()
  }, [router])

  const loadRecebimentos = useCallback(async (page: number, valores: FiltrosRecebimento) => {
    if (!podeVisualizar) return
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: itemsPerPage.toString(),
      })

      const dataInicioDate = parseBrDate(valores.dataInicio)
      const dataFimDate = parseBrDate(valores.dataFim)
      if (dataInicioDate) params.append('data_inicio', dateToIso(dataInicioDate))
      if (dataFimDate) params.append('data_fim', dateToIso(dataFimDate))
      if (valores.numeroNf) params.append('numero_nf', valores.numeroNf)

      const res = await fetch(`/api/recebimento?${params.toString()}`)
      if (res.ok) {
        const response = await res.json()
        setRecebimentos(response.data || [])
        setTotalPages(response.pagination?.totalPages || 1)
        setTotalItems(response.pagination?.total || 0)
        setCurrentPage(page)
      } else {
        toast.error('Erro ao carregar recebimentos')
      }
    } catch (err) {
      console.error('Erro ao carregar recebimentos:', err)
      toast.error('Erro de conexão ao carregar recebimentos')
    } finally {
      setLoading(false)
    }
  }, [podeVisualizar])

  useEffect(() => {
    if (authorized && podeVisualizar) loadRecebimentos(1, FILTROS_VAZIOS)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authorized, podeVisualizar])

  function aplicarFiltros() {
    filtros.apply()
    void loadRecebimentos(1, filtros.draft)
  }

  function limparFiltros() {
    filtros.clear()
    void loadRecebimentos(1, FILTROS_VAZIOS)
  }

  if (!authorized || permissoes.loading) return null
  if (!podeVisualizar) return <Alert tone="danger">Acesso ao recebimento não confirmado.</Alert>

  return (
    <PageContainer>
      <PageHeader
        icon={<Package className="size-6" />}
        title="Recebimento Matic"
        action={
          <>
            <Button variant="secondary" onClick={() => router.push('/recebimento/produtos')}>
              <Edit className="size-4" />
              <span className="hidden sm:inline">Produtos</span>
            </Button>
            <Button disabled={!podeCriar} onClick={() => { if (podeCriar) setShowCreateModal(true) }}>
              <Plus className="size-4" />
              <span className="hidden sm:inline">Novo Recebimento</span>
            </Button>
          </>
        }
      />

      <Tabs value={activeTab} onValueChange={alterarAba} className="mt-6">
        <SegmentedTabsList>
          <SegmentedTabsTrigger value="recebimentos" title="Lista de todos os recebimentos (abertos, fechados e cancelados)">
            <Package className="size-4" />
            <span className="hidden xs:inline">Recebimentos</span>
          </SegmentedTabsTrigger>
          <SegmentedTabsTrigger disabled={!podeNotas} value="notas" title="Notas fiscais importadas no sistema">
            <FileText className="size-4" />
            <span className="hidden xs:inline">Notas Vinculadas</span>
          </SegmentedTabsTrigger>
          <SegmentedTabsTrigger value="divergencias" title="Problemas anotados em recebimentos anteriores para resolver nos próximos carregamentos">
            <AlertCircle className="size-4" />
            <span className="hidden xs:inline">Divergências</span>
          </SegmentedTabsTrigger>
          <SegmentedTabsTrigger disabled={!podeMetricas} value="dashboard" title="Métricas e estatísticas dos recebimentos">
            <BarChart3 className="size-4" />
            <span className="hidden xs:inline">Dashboard</span>
          </SegmentedTabsTrigger>
        </SegmentedTabsList>

        <TabsContent value="recebimentos" className="mt-6 space-y-4">
          <FilterPanel dirty={filtros.dirty} onApply={aplicarFiltros} onClear={limparFiltros}>
            <FilterFieldGroup label="Filtros" icon={<Search />} description="Datas e número da NF dos recebimentos.">
              <FormField id="filtro-data-inicio" label="Data Início">
                {(f) => (
                  <DateField
                    id={f.id}
                    value={filtros.draft.dataInicio}
                    onChange={(v) => filtros.setField('dataInicio', v)}
                    aria-invalid={f['aria-invalid']}
                  />
                )}
              </FormField>
              <FormField id="filtro-data-fim" label="Data Fim">
                {(f) => (
                  <DateField
                    id={f.id}
                    value={filtros.draft.dataFim}
                    onChange={(v) => filtros.setField('dataFim', v)}
                    aria-invalid={f['aria-invalid']}
                  />
                )}
              </FormField>
              <FormField id="filtro-numero-nf" label="Número NF (busca dinâmica)">
                {(f) => (
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      id={f.id}
                      aria-invalid={f['aria-invalid']}
                      value={filtros.draft.numeroNf}
                      onChange={(e) => filtros.setField('numeroNf', e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') aplicarFiltros() }}
                      placeholder="Ex: 12345"
                      className="pl-9"
                    />
                  </div>
                )}
              </FormField>
            </FilterFieldGroup>
          </FilterPanel>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map(i => (
                <Card key={i} className="p-4">
                  <SkeletonRows rows={3} />
                </Card>
              ))}
            </div>
          ) : recebimentos.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Package className="size-5" />}
                title="Nenhum recebimento encontrado"
                description="Ajuste os filtros ou crie um novo recebimento"
              />
            </Card>
          ) : (
            <>
              <div className="space-y-3">
                {recebimentos.map((rec) => (
                  <RecebimentoCard podeCancelar={podeCancelar} key={rec.id} rec={rec} onReload={() => loadRecebimentos(currentPage, filtros.applied)} />
                ))}
              </div>

              {totalPages > 1 && (
                <Card className="flex items-center justify-between p-4">
                  <p className="text-sm text-slate-600">
                    Mostrando {((currentPage - 1) * itemsPerPage) + 1}-{Math.min(currentPage * itemsPerPage, totalItems)} de {totalItems}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => loadRecebimentos(currentPage - 1, filtros.applied)}
                      disabled={currentPage === 1}
                    >
                      Anterior
                    </Button>
                    <div className="flex items-center gap-2 px-3">
                      <span className="text-sm font-medium text-slate-700">
                        Página {currentPage} de {totalPages}
                      </span>
                    </div>
                    <Button
                      variant="secondary"
                      onClick={() => loadRecebimentos(currentPage + 1, filtros.applied)}
                      disabled={currentPage >= totalPages}
                    >
                      Próxima
                    </Button>
                  </div>
                </Card>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="notas" className="mt-6">
          {podeNotas && <NotasVinculadasTab refreshVersion={xmlRevision} />}
        </TabsContent>

        <TabsContent value="divergencias" className="mt-6">
          <DivergenciasListagemTab podeGerenciar={podeDivergencias} />
        </TabsContent>

        <TabsContent value="dashboard" className="mt-6">
          {podeMetricas && <div className="space-y-6"><HistoricoCategorias podeEditar={podeCategorias} /><DashboardTab recebimentos={recebimentos} /></div>}
        </TabsContent>
      </Tabs>

      {showCreateModal && podeCriar && (
        <CreateRecebimentoModal
          podeImportar={podeImportar}
          onClose={() => setShowCreateModal(false)}
          onNotasChanged={() => setXmlRevision(value => value + 1)}
          onSuccess={(id) => {
            setShowCreateModal(false)
            router.push(`/recebimento/${id}`)
          }}
        />
      )}
    </PageContainer>
  )
}

// =========================================================
// Recebimento Card
// =========================================================

export function RecebimentoCard({ rec, onReload, podeCancelar = true }: { rec: Recebimento; onReload: () => void; podeCancelar?: boolean }) {
  const router = useRouter()
  const [showCancelarModal, setShowCancelarModal] = useState(false)
  const [showDetailsModal, setShowDetailsModal] = useState(false)
  const [canceling, setCanceling] = useState(false)
  const hasDivergencias = rec.status === 'fechado' && rec.tem_divergencias
  const [loadingDivergencias, setLoadingDivergencias] = useState(false)
  const [erroDivergencias, setErroDivergencias] = useState(false)
  const [tentativaDivergencias, setTentativaDivergencias] = useState(0)
  const [divergenciasPorNF, setDivergenciasPorNF] = useState<Map<string, number>>(new Map())
  const [divergenciasDetalhes, setDivergenciasDetalhes] = useState<Map<string, Array<{
    codigo_produto: string
    descricao: string
    tipo: string
    obs: string
  }>>>(new Map())
  const pct = rec.total_previsto > 0 ? Math.round((rec.total_recebido / rec.total_previsto) * 100) : 0
  const isFechado = rec.status === 'fechado'
  const isCancelado = rec.status === 'cancelado'
  const nfes = rec.recebimento_nfes || []
  const pesoTotal = rec.peso_total || 0
  const qtdOS = rec.qtd_os || 0

  useEffect(() => {
    if (!showDetailsModal || !isFechado) return
    let ativo = true
    async function checkDivergencias() {
      setLoadingDivergencias(true)
      setErroDivergencias(false)
      try {
        const res = await fetch(`/api/recebimento/${rec.id}`)
        if (res.ok) {
          const data = await res.json()
          if (!ativo) return
          const itensComDivergencia = data.itens?.filter((item: { divergencia_tipo?: unknown }) => item.divergencia_tipo) || []

          // Contar divergências por NF e armazenar detalhes
          const countMap = new Map<string, number>()
          type DivergenciaDetalhe = {
            codigo_produto: string
            descricao: string
            tipo: string
            obs: string
          }
          const detalhesMap = new Map<string, DivergenciaDetalhe[]>()

          for (const item of itensComDivergencia) {
            const nf = item.numero_nf
            if (nf) {
              countMap.set(nf, (countMap.get(nf) || 0) + 1)

              const detalhes = detalhesMap.get(nf) || []
              detalhes.push({
                codigo_produto: item.nfe_item?.codigo_produto || '?',
                descricao: item.sku_descricao || item.nfe_item?.descricao || 'Sem descrição',
                tipo: String(item.divergencia_tipo || ''),
                obs: item.divergencia_obs || ''
              })
              detalhesMap.set(nf, detalhes)
            }
          }

          setDivergenciasPorNF(countMap)
          setDivergenciasDetalhes(detalhesMap)
        } else {
          if (ativo) setErroDivergencias(true)
        }
      } catch (err) {
        console.error('Erro ao verificar divergências:', err)
        if (ativo) setErroDivergencias(true)
      } finally {
        if (ativo) setLoadingDivergencias(false)
      }
    }
    void checkDivergencias()
    return () => { ativo = false }
  }, [rec.id, isFechado, showDetailsModal, tentativaDivergencias])

  async function handleCancelar() {
    setCanceling(true)
    try {
      const res = await fetch(`/api/recebimento/${rec.id}/cancelar`, { method: 'POST' })
      if (res.ok) {
        setShowCancelarModal(false)
        onReload()
      } else {
        const data = await res.json()
        toast.error(data.error || 'Erro ao cancelar')
      }
    } catch (err) {
      console.error('Erro ao cancelar:', err)
      toast.error('Erro de conexão')
    } finally {
      setCanceling(false)
    }
  }

  return (
    <Card className="p-4 transition-all hover:border-primary/40 hover:shadow-md">
      <div className="mb-3 flex items-start justify-between">
        <div className="flex items-center gap-2">
          <Badge tone={isFechado ? 'success' : isCancelado ? 'danger' : 'warning'}>
            {isFechado ? 'FECHADO' : isCancelado ? 'CANCELADO' : 'ABERTO'}
          </Badge>
          {rec.numero_recebimento && (
            <span className="font-mono text-xs text-slate-400">#{rec.numero_recebimento}</span>
          )}
          {qtdOS > 0 && (
            <Badge tone="info" title={rec.numeros_os?.join(', ')}>
              OS: {rec.numeros_os?.slice(0, 2).join(', ')}{rec.numeros_os && rec.numeros_os.length > 2 ? '...' : ''}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-1">
          {!isFechado && !isCancelado && podeCancelar && (
            <IconButton
              variant="ghost"
              aria-label="Cancelar recebimento"
              title="Cancelar recebimento"
              className="text-red-500 hover:bg-red-50 hover:text-red-600"
              onClick={(e) => { e.stopPropagation(); setShowCancelarModal(true) }}
            >
              <X className="size-4" />
            </IconButton>
          )}
          <IconButton
            variant="ghost"
            aria-label="Ver recebimento"
            onClick={() => router.push(`/recebimento/${rec.id}`)}
          >
            <ChevronRight className="size-4" />
          </IconButton>
        </div>
      </div>

      <div className="mb-2 flex items-center gap-2 text-sm text-slate-600">
        <Calendar className="size-4 text-slate-400" />
        <span>{formatDate(rec.periodo_inicio)} — {formatDate(rec.periodo_fim)}</span>
      </div>

      {rec.motorista && (
        <div className="mb-2 flex items-center gap-2 text-sm text-slate-600">
          <Truck className="size-4 text-slate-400" />
          <span>{rec.motorista}</span>
        </div>
      )}

      {/* NFs e Peso */}
      <div className="mb-3 flex items-start gap-3 text-xs">
        <div className="flex-1">
          <div className="mb-1 flex items-center gap-1 text-slate-500">
            <FileText className="size-3.5" />
            <span className="font-medium">NFs ({nfes.length})</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {nfes.slice(0, 5).map((nfeLink, i) => (
              <span key={i} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px]">
                {nfeLink.nfe?.numero_nf || '?'}
              </span>
            ))}
            {nfes.length > 5 && (
              <span className="px-1 text-[10px] text-slate-400">+{nfes.length - 5}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 text-slate-500">
            <Weight className="size-3.5" />
            <span className="font-mono text-xs">{pesoTotal.toFixed(0)}kg</span>
          </div>
          {nfes.length > 0 && (
            <div className="flex items-center gap-1">
              {hasDivergencias && (
                <div className="relative" title="Há divergências neste recebimento">
                  <AlertCircle className="size-4 text-amber-500" />
                </div>
              )}
              <IconButton
                variant="ghost"
                aria-label="Ver detalhes das NFs"
                title="Ver detalhes das NFs"
                onClick={(e) => { e.stopPropagation(); setShowDetailsModal(true) }}
              >
                <Eye className="size-4" />
              </IconButton>
            </div>
          )}
        </div>
      </div>

      {/* Progress */}
      <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
        <span>{rec.total_itens} itens</span>
        <span>{rec.total_recebido}/{rec.total_previsto} volumes ({pct}%)</span>
      </div>
      <Progress
        value={pct}
        tone={pct >= 100 ? 'success' : pct > 0 ? 'warning' : 'neutral'}
        label={`Progresso do recebimento: ${rec.total_recebido} de ${rec.total_previsto} volumes`}
      />

      {/* Modal Detalhes NFes */}
      <Dialog open={showDetailsModal} onOpenChange={setShowDetailsModal}>
        <DialogContent className="max-w-2xl">
          <DialogHeader title="Notas Fiscais do Recebimento" />
          <DialogBody>
            {loadingDivergencias && <p role="status" className="mb-3 text-sm text-slate-500">Consultando divergências…</p>}
            {erroDivergencias && <Alert tone="danger" className="mb-3">
              Não foi possível consultar as divergências deste recebimento.
              <Button variant="secondary" size="sm" onClick={() => setTentativaDivergencias(value => value + 1)}>Consultar novamente</Button>
            </Alert>}
            <div className="space-y-3">
              {nfes.map((nfeLink, i) => {
                const nfNumero = nfeLink.nfe?.numero_nf || '?'
                const qtdDivergencias = divergenciasPorNF.get(nfNumero) || 0
                return (
                  <div key={i} className={`rounded-lg border p-4 ${
                    qtdDivergencias > 0 ? 'border-amber-300 bg-amber-50' : 'border-slate-200'
                  }`}>
                    <div className="mb-2 flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-lg font-bold text-slate-800">NF {nfNumero}</span>
                        {nfeLink.nfe?.is_os && <Badge tone="info">OS</Badge>}
                        {qtdDivergencias > 0 && (
                          <Badge tone="warning">
                            {qtdDivergencias} diverg{qtdDivergencias > 1 ? 'ências' : 'ência'}
                          </Badge>
                        )}
                      </div>
                      <span className="text-sm text-slate-500">{formatDate(nfeLink.nfe?.data_emissao || '')}</span>
                    </div>
                    <div className="mb-3 flex gap-4 text-sm text-slate-600">
                      <span className="flex items-center gap-1">
                        <Weight className="size-4 text-slate-400" />
                        {nfeLink.nfe?.peso_total ? `${nfeLink.nfe.peso_total.toFixed(0)} kg` : '-'}
                      </span>
                      <span className="flex items-center gap-1">
                        <Package className="size-4 text-slate-400" />
                        {nfeLink.nfe?.volumes_total || 0} volumes
                      </span>
                    </div>

                    {qtdDivergencias > 0 && divergenciasDetalhes.get(nfNumero) && (
                      <div className="mt-3 border-t border-amber-300 pt-3">
                        <h4 className="mb-2 text-sm font-semibold text-amber-900">Itens com divergência:</h4>
                        <div className="space-y-2">
                          {divergenciasDetalhes.get(nfNumero)!.map((div, idx) => (
                            <div key={idx} className="rounded border border-amber-200 bg-white p-2 text-xs">
                              <div className="mb-1 font-medium text-slate-800">
                                {div.codigo_produto} - {div.descricao}
                              </div>
                              <div className="flex items-center gap-2">
                                <Badge tone="warning">{div.tipo}</Badge>
                                {div.obs && <span className="text-slate-600">{div.obs}</span>}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </DialogBody>
        </DialogContent>
      </Dialog>

      {/* Modal Cancelar */}
      <ConfirmDialog
        open={showCancelarModal}
        onOpenChange={setShowCancelarModal}
        title="Cancelar Recebimento"
        description="Esta ação não pode ser desfeita"
        confirmLabel={canceling ? 'Cancelando...' : 'Confirmar'}
        cancelLabel="Voltar"
        destructive
        loading={canceling}
        onConfirm={handleCancelar}
      />
    </Card>
  )
}

// =========================================================
// Create Modal
// =========================================================

interface ImportarNfePeriodoResponse {
  ok: boolean
  total_mensagens?: number
  total_salvas?: number
  erros?: Array<{ message_id: string; erro: string }>
  erro?: string
}

function CreateRecebimentoModal({
  onClose,
  onSuccess,
  onNotasChanged,
  podeImportar,
}: {
  onClose: () => void
  onSuccess: (id: string) => void
  onNotasChanged: () => void
  podeImportar: boolean
}) {
  const [periodoInicio, setPeriodoInicio] = useState('')
  const [periodoFim, setPeriodoFim] = useState('')
  const [obs, setObs] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [nfesPreview, setNfesPreview] = useState<NotaPreview[]>([])
  const [aviso, setAviso] = useState('')
  const [showVincularXml, setShowVincularXml] = useState(false)
  const notasAtuais = useRef<NotaPreview[]>([])
  const notasImportadas = useRef(new Set<string>())
  const buscando = useRef(false)
  const [selectedNfes, setSelectedNfes] = useState<Set<string>>(new Set())
  const buscaPeriodo = useAsyncAction(handleBuscarNfes)
  const operacaoCriacao = useRef<string | null>(null)
  const criando = useRef(false)

  function mostrarNotas(notas: NotaPreview[]) {
    const anteriores = notasAtuais.current
    notasAtuais.current = notas
    setNfesPreview(notas)
    setSelectedNfes(selecionadas => conciliarSelecao(anteriores, notas, selecionadas))
  }

  function alterarPeriodo(valor: string, setter: (value: string) => void) {
    setter(valor)
    notasAtuais.current = []
    setNfesPreview([])
    setSelectedNfes(new Set())
    setAviso('')
    setError('')
  }

  function obterPeriodo() {
    const inicio = parseBrDate(periodoInicio), fim = parseBrDate(periodoFim)
    if (!inicio || !fim || fim < inicio || (fim.getTime() - inicio.getTime()) / 86400000 > 90) {
      setError('Informe um período válido de até 90 dias, com a data final igual ou posterior à inicial.')
      return null
    }
    return { inicio: dateToIso(inicio), fim: dateToIso(fim) }
  }

  async function lerNotas(periodo: { inicio: string; fim: string }): Promise<NotaPreview[]> {
    const supabase = createClient()
    const notas: NotaPreview[] = []
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabase.from('nfe').select('id, numero_nf, data_emissao, volumes_total')
        .gte('data_emissao', periodo.inicio).lte('data_emissao', periodo.fim)
        .order('numero_nf', { ascending: false }).range(offset, offset + 999)
      if (error) throw new Error('leitura_notas')
      notas.push(...(data ?? []))
      if (!data || data.length < 1000) return notas
    }
  }

  async function handleBuscarNfes() {
    if (buscando.current || saving) return
    const periodo = obterPeriodo()
    if (!periodo) return
    buscando.current = true
    setLoadingPreview(true)
    setError('')
    setAviso('')
    try {
      const avisoBusca = await buscarNotasNoPeriodo({
        lerCadastradas: () => lerNotas(periodo),
        mostrar: mostrarNotas,
        buscarEmail: async () => {
          if (!podeImportar) return {ok:true}
          const response = await fetch('/api/nfe/importar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(periodo) })
          const body = await response.json() as ImportarNfePeriodoResponse
          return { ok: response.ok && body.ok, erros: body.erros }
        },
      })
      setAviso(avisoBusca || (notasAtuais.current.length ? '' : 'Nenhuma nota encontrada no período escolhido. Você também pode vincular um XML manualmente.'))
    } catch { setError('Não foi possível carregar as notas cadastradas. Tente novamente mais tarde.') }
    finally { buscando.current = false; setLoadingPreview(false) }
  }

  function registrarImportadas(results: ResultadoXml[]) {
    for (const result of results) if (result.banco !== 'erro' && result.nfe_id) notasImportadas.current.add(result.nfe_id)
    onNotasChanged()
  }

  async function voltarDoXml() {
    setShowVincularXml(false)
    if (!notasImportadas.current.size) return
    const importadas = new Set(notasImportadas.current)
    notasImportadas.current.clear()
    if (!periodoInicio || !periodoFim) {
      setAviso('Nota vinculada. Informe o período de emissão para encontrá-la na lista e criar o recebimento.')
      return
    }
    const periodo = obterPeriodo()
    if (!periodo) return
    buscando.current = true
    setLoadingPreview(true)
    setError('')
    try {
      const notas = await lerNotas(periodo)
      mostrarNotas(notas)
      const presentes = new Set(notas.map(nota => nota.id))
      setAviso([...importadas].some(id => !presentes.has(id))
        ? 'Uma ou mais notas vinculadas estão fora do período escolhido. Ajuste as datas para incluí-las no recebimento.' : '')
    } catch { setError('A nota foi vinculada, mas não foi possível atualizar esta lista. Use Buscar NFs no período para atualizar.') }
    finally { buscando.current = false; setLoadingPreview(false) }
  }

  function toggleNfe(nfeId: string) {
    setSelectedNfes(prev => {
      const newSet = new Set(prev)
      if (newSet.has(nfeId)) {
        newSet.delete(nfeId)
      } else {
        newSet.add(nfeId)
      }
      return newSet
    })
  }

  async function handleCreate() {
    if (criando.current || saving || buscando.current || showVincularXml) return

    const inicioDate = parseBrDate(periodoInicio)
    const fimDate = parseBrDate(periodoFim)
    if (!inicioDate || !fimDate) {
      setError('Informe o período')
      return
    }

    if (nfesPreview.length > 0 && selectedNfes.size === 0) {
      setError('Selecione pelo menos uma NF')
      return
    }

    criando.current = true
    operacaoCriacao.current ??= crypto.randomUUID()
    setSaving(true)
    setError('')

    try {
      const res = await fetch('/api/recebimento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          operacao_id: operacaoCriacao.current,
          periodo_inicio: dateToIso(inicioDate),
          periodo_fim: dateToIso(fimDate),
          obs: obs || null,
          nfe_ids: nfesPreview.length > 0 ? Array.from(selectedNfes) : undefined,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Erro ao criar recebimento')
        toast.error(data.error || 'Erro ao criar recebimento')
        setSaving(false)
        return
      }

      toast.success('Recebimento criado com sucesso!')
      onSuccess(data.id)
    } catch {
      setError('Erro de conexão')
      toast.error('Erro de conexão ao criar recebimento')
      setSaving(false)
    } finally {
      criando.current = false
    }
  }

  return (
    <>
    <Dialog open={!showVincularXml || !podeImportar} onOpenChange={(open) => { if (!open && !showVincularXml && !saving && !loadingPreview) onClose() }}>
      <DialogContent className="max-w-md">
        <DialogHeader title="Novo Recebimento" />
        <DialogBody>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <FormField id="periodo-inicio" label="Período Início" required>
                {(f) => (
                  <DateField id={f.id} value={periodoInicio} onChange={value => alterarPeriodo(value, setPeriodoInicio)} aria-invalid={f['aria-invalid']} disabled={saving || loadingPreview} />
                )}
              </FormField>
              <FormField id="periodo-fim" label="Período Fim" required>
                {(f) => (
                  <DateField id={f.id} value={periodoFim} onChange={value => alterarPeriodo(value, setPeriodoFim)} aria-invalid={f['aria-invalid']} disabled={saving || loadingPreview} />
                )}
              </FormField>
            </div>

            <Button
              variant="secondary"
              onClick={() => { void buscaPeriodo.run() }}
              className="w-full"
              disabled={loadingPreview || saving}
              loading={loadingPreview}
            >
              Buscar NFs no Período
            </Button>

            <Button variant="secondary" className="w-full" onClick={() => setShowVincularXml(true)} disabled={!podeImportar || loadingPreview || saving}>
              Vincular XML manual
            </Button>

            {loadingPreview && <p role="status" className="text-sm text-muted-foreground">Buscando notas. Se houver uma falha temporária no e-mail, tentaremos novamente até duas vezes.</p>}
            {aviso && <Alert tone="warning">{aviso}</Alert>}
            {/* Preview de NFs */}
            {nfesPreview.length > 0 && (
              <div className="max-h-60 overflow-y-auto rounded-lg border border-slate-200 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-700">
                    {nfesPreview.length} NF(s) encontrada(s)
                  </p>
                  <button
                    disabled={loadingPreview || saving}
                    onClick={() => {
                      if (selectedNfes.size === nfesPreview.length) {
                        setSelectedNfes(new Set())
                      } else {
                        setSelectedNfes(new Set(nfesPreview.map(nf => nf.id)))
                      }
                    }}
                    className="text-xs text-primary hover:underline"
                  >
                    {selectedNfes.size === nfesPreview.length ? 'Desmarcar Todas' : 'Marcar Todas'}
                  </button>
                </div>
                <div className="space-y-1">
                  {nfesPreview.map(nf => (
                    <label key={nf.id} className="flex cursor-pointer items-center gap-2 rounded p-2 hover:bg-slate-50">
                      <input
                        type="checkbox"
                        disabled={loadingPreview || saving}
                        checked={selectedNfes.has(nf.id)}
                        onChange={() => toggleNfe(nf.id)}
                        className="size-4 rounded border-slate-300 text-primary focus:ring-primary"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-800">
                          NF {nf.numero_nf}
                        </p>
                        <p className="text-xs text-slate-500">
                          {nf.data_emissao.split('-').reverse().join('/')} • {nf.volumes_total} vol
                        </p>
                      </div>
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  {selectedNfes.size} de {nfesPreview.length} selecionada(s)
                </p>
              </div>
            )}

            {nfesPreview.length > 0 && (
              <FormField id="obs" label="Observações">
                {(f) => (
                  <Textarea
                    id={f.id}
                    value={obs}
                    onChange={e => setObs(e.target.value)}
                    rows={2}
                    placeholder="Observações opcionais..."
                    aria-invalid={f['aria-invalid']}
                  />
                )}
              </FormField>
            )}

            {error && <Alert tone="danger">{error}</Alert>}
          </div>
        </DialogBody>
        <div className="flex shrink-0 gap-3 border-t border-slate-100 px-6 py-4">
          <Button variant="secondary" onClick={onClose} className="flex-1" disabled={saving || loadingPreview}>
            Cancelar
          </Button>
          {nfesPreview.length > 0 && (
            <Button onClick={handleCreate} className="flex-1" disabled={saving || loadingPreview} loading={saving}>
              Criar Recebimento
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
    {showVincularXml && podeImportar && <VincularXmlModal onClose={() => { void voltarDoXml() }} onImported={registrarImportadas} />}
    </>
  )
}

// =========================================================
// Notas Vinculadas Tab
// =========================================================

function NotasVinculadasTab({ refreshVersion }: { refreshVersion: number }) {
  const [nfes, setNfes] = useState<Array<{
    id: string
    numero_nf: string
    data_emissao: string
    peso_total: number
    volumes_total: number
    is_os: boolean
    created_at: string
    is_vinculada: boolean
  }>>([])
  const [loading, setLoading] = useState(true)
  const [selectedNfe, setSelectedNfe] = useState<string | null>(null)
  const [nfeItens, setNfeItens] = useState<Array<{
    codigo_produto: string
    descricao: string
    quantidade: number
  }>>([])
  const [loadingItens, setLoadingItens] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalItems, setTotalItems] = useState(0)
  const filtros = useFilterState<FiltrosNotasVinculadas>(FILTROS_NOTAS_VAZIOS)

  const loadNfes = useCallback(async (page: number, valores: FiltrosNotasVinculadas) => {
    setLoading(true)
    setNfes([])
    try {
      const params = new URLSearchParams({ page: page.toString() })
      const dataInicio = parseBrDate(valores.dataInicio)
      const dataFim = parseBrDate(valores.dataFim)

      if (dataInicio) params.set('data_inicio', dateToIso(dataInicio))
      if (dataFim) params.set('data_fim', dateToIso(dataFim))
      if (valores.numeroNf) params.set('numero_nf', valores.numeroNf)

      const response = await fetch(`/api/recebimento/notas-vinculadas?${params.toString()}`)
      if (!response.ok) {
        toast.error('Erro ao carregar notas fiscais')
        setTotalItems(0)
        setTotalPages(1)
        return
      }

      const result = await response.json()
      setNfes(result.data || [])
      setCurrentPage(result.pagination?.page || page)
      setTotalItems(result.pagination?.total || 0)
      setTotalPages(result.pagination?.totalPages || 1)
    } catch (err) {
      console.error('Erro ao carregar NFes:', err)
      toast.error('Erro de conexão ao carregar notas fiscais')
      setTotalItems(0)
      setTotalPages(1)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadNfes(1, FILTROS_NOTAS_VAZIOS)
  }, [loadNfes])

  useEffect(() => {
    if (refreshVersion > 0) void loadNfes(currentPage, filtros.applied)
    // O upload atualiza a consulta aplicada sem limpar os filtros do operador.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshVersion])

  function aplicarFiltros() {
    filtros.apply()
    void loadNfes(1, filtros.draft)
  }

  function limparFiltros() {
    filtros.clear()
    void loadNfes(1, FILTROS_NOTAS_VAZIOS)
  }

  async function loadNfeItens(nfeId: string) {
    setLoadingItens(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('nfe_itens')
        .select('codigo_produto, descricao, quantidade')
        .eq('nfe_id', nfeId)
        .order('n_item', { ascending: true })

      if (!error && data) {
        setNfeItens(data)
      }
    } catch (err) {
      console.error('Erro ao carregar itens da NFe:', err)
    } finally {
      setLoadingItens(false)
    }
  }

  const selectedNfeData = nfes.find(n => n.id === selectedNfe)

  return (
    <div className="space-y-4">
      <FilterPanel dirty={filtros.dirty} onApply={aplicarFiltros} onClear={limparFiltros}>
        <FilterFieldGroup label="Filtros" icon={<Search />} description="Datas e número da NF.">
          <FormField id="filtro-notas-data-inicio" label="Data de">
            {(f) => (
              <DateField
                id={f.id}
                value={filtros.draft.dataInicio}
                onChange={(value) => filtros.setField('dataInicio', value)}
                aria-invalid={f['aria-invalid']}
              />
            )}
          </FormField>
          <FormField id="filtro-notas-data-fim" label="Data até">
            {(f) => (
              <DateField
                id={f.id}
                value={filtros.draft.dataFim}
                onChange={(value) => filtros.setField('dataFim', value)}
                aria-invalid={f['aria-invalid']}
              />
            )}
          </FormField>
          <FormField id="filtro-notas-numero-nf" label="Número da NF">
            {(f) => (
              <Input
                id={f.id}
                value={filtros.draft.numeroNf}
                onChange={(event) => filtros.setField('numeroNf', event.target.value.replace(/\D/g, ''))}
                onKeyDown={(event) => { if (event.key === 'Enter') aplicarFiltros() }}
                aria-invalid={f['aria-invalid']}
                placeholder="Ex: 12345"
              />
            )}
          </FormField>
        </FilterFieldGroup>
      </FilterPanel>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Spinner size={32} />
        </div>
      ) : nfes.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FileText className="size-5" />}
            title="Nenhuma NF-e importada"
            description="Importe NFs para começar"
          />
        </Card>
      ) : (
        <>
          <Card className="mb-4 p-4">
            <p className="text-sm text-slate-600">
              Total: <span className="font-bold text-slate-800">{totalItems}</span> NF-e(s) importadas
            </p>
          </Card>
          {nfes.map((nfe) => (
            <Card
              key={nfe.id}
              className="cursor-pointer p-4 transition-all hover:border-primary/40 hover:shadow-md"
              onClick={() => {
                setSelectedNfe(nfe.id)
                loadNfeItens(nfe.id)
              }}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="mb-2 flex items-center gap-2">
                    <span className="text-lg font-bold text-slate-800">NF {nfe.numero_nf}</span>
                    {nfe.is_os && <Badge tone="info">OS</Badge>}
                    {nfe.is_vinculada ? (
                      <Badge tone="success" title="Vinculada a um recebimento">✓ Vinculada</Badge>
                    ) : (
                      <Badge tone="neutral" title="Não vinculada a nenhum recebimento">Não Vinculada</Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-4 text-sm text-slate-600">
                    <span className="flex items-center gap-1">
                      <Calendar className="size-4 text-slate-400" />
                      {formatDate(nfe.data_emissao)}
                    </span>
                    <span className="flex items-center gap-1">
                      <Package className="size-4 text-slate-400" />
                      {nfe.volumes_total} volumes
                    </span>
                    <span className="flex items-center gap-1">
                      <Weight className="size-4 text-slate-400" />
                      {nfe.peso_total.toFixed(0)} kg
                    </span>
                  </div>
                </div>
                <ChevronRight className="size-5 text-slate-400" />
              </div>
            </Card>
          ))}
          {totalPages > 1 && (
            <Card className="flex items-center justify-between p-4">
              <p className="text-sm text-slate-600">
                Mostrando {((currentPage - 1) * TABLE_PAGE_SIZE) + 1}-{Math.min(currentPage * TABLE_PAGE_SIZE, totalItems)} de {totalItems}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  onClick={() => loadNfes(currentPage - 1, filtros.applied)}
                  disabled={currentPage === 1}
                >
                  Anterior
                </Button>
                <div className="flex items-center gap-2 px-3">
                  <span className="text-sm font-medium text-slate-700">Página {currentPage} de {totalPages}</span>
                </div>
                <Button
                  variant="secondary"
                  onClick={() => loadNfes(currentPage + 1, filtros.applied)}
                  disabled={currentPage >= totalPages}
                >
                  Próxima
                </Button>
              </div>
            </Card>
          )}
        </>
      )}

      {/* Modal Itens da NFe */}
      <Dialog open={Boolean(selectedNfe && selectedNfeData)} onOpenChange={(open) => { if (!open) setSelectedNfe(null) }}>
        <DialogContent className="max-w-3xl">
          <DialogHeader
            title={<span className="flex items-center gap-2"><FileText className="size-5 text-primary" />Itens da NF {selectedNfeData?.numero_nf}</span>}
            description={selectedNfeData ? `${formatDate(selectedNfeData.data_emissao)} • ${nfeItens.length} itens` : undefined}
          />
          <DialogBody>
            {loadingItens ? (
              <div className="flex items-center justify-center py-12">
                <Spinner size={32} />
              </div>
            ) : nfeItens.length === 0 ? (
              <EmptyState icon={<Package className="size-5" />} title="Nenhum item encontrado" />
            ) : (
              <div className="space-y-2">
                {nfeItens.map((item, idx) => (
                  <div key={idx} className="rounded-lg border border-slate-200 p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <div className="mb-1 flex items-center gap-2">
                          <span className="font-mono text-sm font-bold text-slate-800">{item.codigo_produto}</span>
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">#{idx + 1}</span>
                        </div>
                        <p className="text-sm text-slate-600">{item.descricao}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm text-slate-500">Quantidade</p>
                        <p className="text-lg font-bold text-slate-800">{item.quantidade}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </DialogBody>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// =========================================================
// Dashboard Tab
// =========================================================

function DashboardTab({ recebimentos }: { recebimentos: Recebimento[] }) {
  const recebimentosFechados = recebimentos.filter(r => r.status === 'fechado')

  const totalRecebimentos = recebimentosFechados.length
  const kgTotais = recebimentosFechados.reduce((sum, r) => sum + (r.peso_total || 0), 0)
  const volumesTotais = recebimentosFechados.reduce((sum, r) => sum + r.total_recebido, 0)

  // A duração de cada recebimento vem de obterDuracaoFinalDoRecebimento (fonte
  // única, ver src/lib/recebimento/metricas-tempo.ts): histórico usa
  // data_fim - data_inicio; recebimentos CRIADOS após o timer corrigido
  // (data_inicio >= corte — não data_fim, para não classificar errado um
  // recebimento aberto antes do deploy e fechado depois) usam o tempo
  // efetivo já consolidado (timer_segundos_totais) — a mesma definição
  // usada em tempo_total_formatado na planilha. Em qualquer caso,
  // duração > 12h é ignorada por completo (não recortada). Não afeta as
  // demais métricas (quantidade, peso, volumes, chapas) desta tela.
  const { tempoMedio, tempoTotal } = calcularMetricasDeTempo(recebimentosFechados)

  const kgMedio = totalRecebimentos > 0 ? kgTotais / totalRecebimentos : 0
  const volumesMedio = totalRecebimentos > 0 ? volumesTotais / totalRecebimentos : 0

  const chapasTotais = recebimentosFechados
    .filter(r => r.quantos_chapas)
    .reduce((sum, r) => sum + (r.quantos_chapas || 0), 0)
  const chapasMedia = recebimentosFechados.filter(r => r.quantos_chapas).length > 0
    ? chapasTotais / recebimentosFechados.filter(r => r.quantos_chapas).length
    : 0

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader icon={<TrendingUp className="size-4" />} title="Métricas Gerais" />
        <CardContent>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <KpiCard tone="info" icon={<Package className="size-4" />} label="Recebimentos" value={totalRecebimentos} detail="Fechados" />
            <KpiCard tone="success" icon={<Weight className="size-4" />} label="Peso Total" value={`${kgTotais.toFixed(0)} kg`} />
            <KpiCard tone="brand" icon={<Clock className="size-4" />} label="Tempo Médio" value={`${tempoMedio.toFixed(1)} h`} />
            <KpiCard tone="warning" icon={<Users className="size-4" />} label="Chapas Média" value={chapasMedia.toFixed(1)} detail="Por recebimento" />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader icon={<BarChart3 className="size-4" />} title="Médias por Recebimento" />
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
              <span className="text-sm text-slate-600">Peso Médio</span>
              <span className="text-lg font-bold text-slate-800">{kgMedio.toFixed(0)} kg</span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
              <span className="text-sm text-slate-600">Volumes Médios</span>
              <span className="text-lg font-bold text-slate-800">{volumesMedio.toFixed(0)}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
              <span className="text-sm text-slate-600">Tempo Total</span>
              <span className="text-lg font-bold text-slate-800">{tempoTotal.toFixed(1)} h</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader icon={<TrendingUp className="size-4" />} title="Status dos Recebimentos" />
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between rounded-lg bg-emerald-50 p-3">
              <span className="text-sm font-medium text-emerald-700">Fechados</span>
              <Badge tone="success">{recebimentos.filter(r => r.status === 'fechado').length}</Badge>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-amber-50 p-3">
              <span className="text-sm font-medium text-amber-700">Abertos</span>
              <Badge tone="warning">{recebimentos.filter(r => r.status === 'aberto').length}</Badge>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-red-50 p-3">
              <span className="text-sm font-medium text-red-700">Cancelados</span>
              <Badge tone="danger">{recebimentos.filter(r => r.status === 'cancelado').length}</Badge>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

// =========================================================
// Divergências Listagem Tab
// =========================================================

function DivergenciasListagemTab({ podeGerenciar }: { podeGerenciar: boolean }) {
  type Problema = {
    id: string
    descricao: string
    recebimento_id: string | null
    created_at: string
    resolvido: boolean
    resolvido_em: string | null
    recebimento: {
      periodo_inicio: string
      periodo_fim: string
      recebimento_nfes: Array<{
        nfe: { numero_nf: string } | null
      }>
    } | null
  }
  type Paginacao = { page: number; limit: number; total: number; totalPages: number }
  type RespostaPaginada = { data: Problema[]; pagination: Paginacao }

  const [problemasPendentes, setProblemasPendentes] = useState<Problema[]>([])
  const [problemasResolvidos, setProblemasResolvidos] = useState<Problema[]>([])
  const [paginacaoPendentes, setPaginacaoPendentes] = useState<Paginacao>({ page: 1, limit: TABLE_PAGE_SIZE, total: 0, totalPages: 0 })
  const [paginacaoResolvidos, setPaginacaoResolvidos] = useState<Paginacao>({ page: 1, limit: TABLE_PAGE_SIZE, total: 0, totalPages: 0 })
  const [loadingPendentes, setLoadingPendentes] = useState(true)
  const [loadingResolvidos, setLoadingResolvidos] = useState(true)
  const [resolvendo, setResolvendo] = useState<Set<string>>(new Set())
  const [showCreateDialog, setShowCreateDialog] = useState(false)
  const [descricao, setDescricao] = useState('')
  const [createError, setCreateError] = useState('')
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    void loadPendentes(1)
    void loadResolvidos(1)
    // As buscas iniciais devem ocorrer uma vez ao montar a aba; as funções
    // também são usadas pelos controles independentes de paginação.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function carregarPagina(resolvido: boolean, pagina: number): Promise<RespostaPaginada | null> {
    try {
      const params = new URLSearchParams({ resolvido: String(resolvido), page: String(pagina) })
      const res = await fetch(`/api/recebimento/problemas-pendentes?${params.toString()}`)
      if (!res.ok) {
        toast.error('Não foi possível carregar os problemas')
        return null
      }
      return await res.json()
    } catch (err) {
      console.error('Erro ao carregar problemas:', err)
      toast.error('Erro de conexão ao carregar problemas')
      return null
    }
  }

  async function loadPendentes(pagina: number) {
    setLoadingPendentes(true)
    try {
      const result = await carregarPagina(false, pagina)
      if (!result) return

      const paginaValida = result.pagination.totalPages > 0
        ? Math.min(pagina, result.pagination.totalPages)
        : 1
      if (paginaValida !== pagina) {
        await loadPendentes(paginaValida)
        return
      }

      setProblemasPendentes(result.data)
      setPaginacaoPendentes(result.pagination)
    } finally {
      setLoadingPendentes(false)
    }
  }

  async function loadResolvidos(pagina: number) {
    setLoadingResolvidos(true)
    try {
      const result = await carregarPagina(true, pagina)
      if (!result) return

      const paginaValida = result.pagination.totalPages > 0
        ? Math.min(pagina, result.pagination.totalPages)
        : 1
      if (paginaValida !== pagina) {
        await loadResolvidos(paginaValida)
        return
      }

      setProblemasResolvidos(result.data)
      setPaginacaoResolvidos(result.pagination)
    } finally {
      setLoadingResolvidos(false)
    }
  }

  async function marcarComoResolvido(problemaId: string) {
    if (!podeGerenciar) return
    setResolvendo(prev => new Set(prev).add(problemaId))
    try {
      const res = await fetch('/api/recebimento/problemas-pendentes/resolver', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ problema_ids: [problemaId] }),
      })
      if (res.ok) {
        await Promise.all([
          loadPendentes(paginacaoPendentes.page),
          loadResolvidos(paginacaoResolvidos.page),
        ])
      } else {
        toast.error('Não foi possível marcar o problema como resolvido')
      }
    } catch (err) {
      console.error('Erro ao resolver problema:', err)
      toast.error('Erro de conexão ao marcar problema como resolvido')
    } finally {
      setResolvendo(prev => {
        const newSet = new Set(prev)
        newSet.delete(problemaId)
        return newSet
      })
    }
  }

  async function criarDivergencia() {
    if (!podeGerenciar) return
    const descricaoNormalizada = descricao.trim()
    if (!descricaoNormalizada) {
      setCreateError('Descrição é obrigatória')
      return
    }

    setCreating(true)
    setCreateError('')
    try {
      const res = await fetch('/api/recebimento/problemas-pendentes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ descricao: descricaoNormalizada }),
      })
      const data = await res.json()
      if (!res.ok) {
        setCreateError(data.error || 'Não foi possível cadastrar a divergência')
        return
      }

      setDescricao('')
      setShowCreateDialog(false)
      toast.success('Divergência cadastrada com sucesso')
      await loadPendentes(1)
    } catch (err) {
      console.error('Erro ao criar divergência:', err)
      setCreateError('Erro de conexão ao cadastrar a divergência')
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Divergências</h2>
          <p className="text-sm text-slate-600">Pendências operacionais registradas para acompanhamento.</p>
        </div>
        <Button disabled={!podeGerenciar} onClick={() => { if (podeGerenciar) { setCreateError(''); setShowCreateDialog(true) } }}>
          <Plus className="size-4" />
          Adicionar divergência
        </Button>
      </div>

      {(loadingPendentes || loadingResolvidos) && (
        <div className="flex items-center justify-center py-12">
          <Spinner size={32} />
        </div>
      )}

      {!loadingPendentes && !loadingResolvidos && paginacaoPendentes.total + paginacaoResolvidos.total === 0 && (
        <Card>
          <EmptyState
            icon={<CheckCircle2 className="size-5" />}
            title="Nenhum problema registrado"
            description="Nenhum problema foi reportado ainda."
          />
        </Card>
      )}

      {/* Problemas Pendentes */}
      {!loadingPendentes && paginacaoPendentes.total > 0 && (
        <Card>
          <CardHeader
            icon={<AlertCircle className="size-4" />}
            title="Problemas Pendentes"
            description={`${problemasPendentes.length} problema${problemasPendentes.length !== 1 ? 's' : ''} aguardando resolução`}
          />
          <CardContent className="space-y-3">
            {problemasPendentes.map(problema => {
              const nfs = problema.recebimento?.recebimento_nfes?.map(rn => rn.nfe?.numero_nf).filter(Boolean) || []
              return (
                <div key={problema.id} className="rounded-lg border border-amber-200 bg-white p-4">
                  <p className="mb-2 text-sm font-medium text-slate-800">{problema.descricao}</p>

                  {problema.recebimento && (
                    <div className="mb-3 rounded bg-slate-50 p-2 text-xs">
                      <div className="mb-1 flex items-center gap-2 text-slate-600">
                        <Calendar className="size-3" />
                        <span>
                          Recebimento: {formatDate(problema.recebimento.periodo_inicio)} — {formatDate(problema.recebimento.periodo_fim)}
                        </span>
                      </div>
                      {nfs.length > 0 && (
                        <div className="flex items-center gap-2 text-slate-600">
                          <FileText className="size-3" />
                          <span>NFs: {nfs.join(', ')}</span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500">
                      {new Date(problema.created_at).toLocaleDateString('pt-BR')} às{' '}
                      {new Date(problema.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <Button
                      size="sm"
                      onClick={() => marcarComoResolvido(problema.id)}
                      disabled={!podeGerenciar || resolvendo.has(problema.id)}
                      loading={resolvendo.has(problema.id)}
                      className="bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      Marcar como resolvido
                    </Button>
                  </div>
                </div>
              )
            })}
          </CardContent>
          {paginacaoPendentes.totalPages > 1 && (
            <CardFooter className="items-center justify-between">
              <p className="text-sm text-slate-600">
                Mostrando {((paginacaoPendentes.page - 1) * TABLE_PAGE_SIZE) + 1}-{Math.min(paginacaoPendentes.page * TABLE_PAGE_SIZE, paginacaoPendentes.total)} de {paginacaoPendentes.total}
              </p>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="secondary" onClick={() => void loadPendentes(paginacaoPendentes.page - 1)} disabled={paginacaoPendentes.page === 1}>Anterior</Button>
                <span className="text-sm font-medium text-slate-700">Página {paginacaoPendentes.page} de {paginacaoPendentes.totalPages}</span>
                <Button size="sm" variant="secondary" onClick={() => void loadPendentes(paginacaoPendentes.page + 1)} disabled={paginacaoPendentes.page >= paginacaoPendentes.totalPages}>Próxima</Button>
              </div>
            </CardFooter>
          )}
        </Card>
      )}

      {/* Problemas Resolvidos */}
      {!loadingResolvidos && paginacaoResolvidos.total > 0 && (
        <Card>
          <CardHeader
            icon={<CheckCircle2 className="size-4" />}
            title="Problemas Resolvidos"
            description={`${problemasResolvidos.length} problema${problemasResolvidos.length !== 1 ? 's' : ''} já resolvido${problemasResolvidos.length !== 1 ? 's' : ''}`}
          />
          <CardContent className="space-y-3">
            {problemasResolvidos.map(problema => {
              const nfs = problema.recebimento?.recebimento_nfes?.map(rn => rn.nfe?.numero_nf).filter(Boolean) || []
              return (
                <div key={problema.id} className="rounded-lg border border-emerald-200 bg-white p-4 opacity-75">
                  <p className="mb-2 text-sm font-medium text-slate-800">{problema.descricao}</p>

                  {problema.recebimento && (
                    <div className="mb-3 rounded bg-slate-50 p-2 text-xs">
                      <div className="mb-1 flex items-center gap-2 text-slate-600">
                        <Calendar className="size-3" />
                        <span>
                          Recebimento: {formatDate(problema.recebimento.periodo_inicio)} — {formatDate(problema.recebimento.periodo_fim)}
                        </span>
                      </div>
                      {nfs.length > 0 && (
                        <div className="flex items-center gap-2 text-slate-600">
                          <FileText className="size-3" />
                          <span>NFs: {nfs.join(', ')}</span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      Criado: {new Date(problema.created_at).toLocaleDateString('pt-BR')}
                    </span>
                    {problema.resolvido_em && (
                      <span className="font-medium text-emerald-700">
                        Resolvido: {new Date(problema.resolvido_em).toLocaleDateString('pt-BR')}
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </CardContent>
          {paginacaoResolvidos.totalPages > 1 && (
            <CardFooter className="items-center justify-between">
              <p className="text-sm text-slate-600">
                Mostrando {((paginacaoResolvidos.page - 1) * TABLE_PAGE_SIZE) + 1}-{Math.min(paginacaoResolvidos.page * TABLE_PAGE_SIZE, paginacaoResolvidos.total)} de {paginacaoResolvidos.total}
              </p>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="secondary" onClick={() => void loadResolvidos(paginacaoResolvidos.page - 1)} disabled={paginacaoResolvidos.page === 1}>Anterior</Button>
                <span className="text-sm font-medium text-slate-700">Página {paginacaoResolvidos.page} de {paginacaoResolvidos.totalPages}</span>
                <Button size="sm" variant="secondary" onClick={() => void loadResolvidos(paginacaoResolvidos.page + 1)} disabled={paginacaoResolvidos.page >= paginacaoResolvidos.totalPages}>Próxima</Button>
              </div>
            </CardFooter>
          )}
        </Card>
      )}

      <Dialog open={showCreateDialog && podeGerenciar} onOpenChange={(open) => { if (!open && !creating) setShowCreateDialog(false) }}>
        <DialogContent className="max-w-md">
          <DialogHeader title="Adicionar divergência" description="Registre uma pendência operacional para acompanhar nos próximos recebimentos." />
          <DialogBody className="space-y-4">
            <FormField id="descricao-divergencia" label="Descrição" required error={createError || undefined}>
              {(field) => (
                <Textarea
                  id={field.id}
                  value={descricao}
                  onChange={(event) => setDescricao(event.target.value)}
                  placeholder="Descreva a pendência operacional"
                  rows={4}
                  disabled={creating}
                  aria-invalid={field['aria-invalid']}
                  aria-describedby={field['aria-describedby']}
                />
              )}
            </FormField>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setShowCreateDialog(false)} disabled={creating}>Cancelar</Button>
              <Button onClick={() => void criarDivergencia()} loading={creating}>Salvar</Button>
            </div>
          </DialogBody>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// =========================================================
// Helpers
// =========================================================

function formatDate(dateStr: string): string {
  if (!dateStr) return ''
  const [y, m, d] = dateStr.split('-')
  return `${d}/${m}/${y}`
}
