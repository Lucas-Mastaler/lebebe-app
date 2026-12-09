'use client'

import { usePermissoes } from '@/lib/hooks/usePermissoes'
import { ProdutosAtendimento, AvisoProdutosVendidos } from '@/components/atendimento-presencial/ProdutosAtendimento'
import { ProdutosEssenciais } from '@/components/atendimento-presencial/ProdutosEssenciais'
import { DetalhesAtendimentoDialog } from '@/components/atendimento-presencial/DetalhesAtendimentoDialog'
import { ComemoracaoPv } from '@/components/atendimento-presencial/ComemoracaoPv'
import { useComemoracaoPv } from '@/components/atendimento-presencial/useComemoracaoPv'
import { ListaEnxovalDialog } from '@/components/atendimento-presencial/ListaEnxovalDialog'
import { PRODUTOS_V2_HABILITADOS } from '@/lib/atendimento-presencial/produtos-config'
import { descricaoProduto } from '@/lib/atendimento-presencial/produtos'
import { ESSENCIAIS_HABILITADOS, incluirEssencialNoInteresse, PRODUTOS_ESSENCIAIS, type ProdutoEssencial } from '@/lib/atendimento-presencial/essenciais'
import { mapearSnapshotEssenciaisParaEdicao, type ConfirmacoesEssenciaisEdicao } from '@/lib/atendimento-presencial/essenciais-edicao'
import { getSectionToneAt, SECTION_TONE_CLASSES } from '@/lib/design-system/section-tones'
import { countActiveFilters } from '@/lib/design-system/filters'


import { calcularReferenciaNascimento, criancaJaNasceu, dataAtendimentoLocal } from '@/lib/atendimento-presencial/idade-aproximada'

import { FiltrosAdicionaisAtendimento } from '@/components/atendimento-presencial/FiltrosAdicionaisAtendimento'
import { FILTROS_ADICIONAIS, type FiltrosAdicionais } from '@/lib/atendimento-presencial/filtros-listagem'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { CalendarDays, ClipboardList, CreditCard, Eye, Heart, Loader2, PackageCheck, Pencil, Phone, Plus, RefreshCw, Save, UserRound, X } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  DateField,
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  EmptyState,
  FilterField,
  FilterFieldGroup,
  FilterPanel,
  FormField,
  Input,
  PageContainer,
  PageHeader,
  Section,
  SegmentedTabsList,
  SegmentedTabsTrigger,
  Spinner,
  Tabs,
  TabsContent,
  Textarea,
  useFilterState,
} from '@/components/design-system'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { MultiSelect } from '@/components/ui/multi-select'
import { HistoricoClienteModal, type HistoricoClienteModalCliente } from '@/components/atendimento-presencial/HistoricoClienteModal'
import { NegociacoesPanel } from '@/components/atendimento-presencial/NegociacoesPanel'
import { SituacaoAtualNegociacao, useSituacoesNegociacoes } from '@/components/atendimento-presencial/SituacaoNegociacao'
import { ViradaCartaoField } from '@/components/atendimento-presencial/ViradaCartaoField'
import { validarViradaCartaoInput } from '@/lib/atendimento-presencial/virada-cartao-input'
import {
  DEPARTAMENTOS_INTERESSE,
  FICHA_CONSULTORA_NOME_MAX_CHARS,
  FICHA_OBSERVACOES_MAX_CHARS,
  FICHA_PRODUTO_MAX_CHARS,
  FICHA_PRODUTOS_MAX_ITENS,
  motivosParaEdicao,
  MOTIVOS_LOJA,
  filtrarTextoMotivoVisitaOutro,
  MENSAGEM_MOTIVO_VISITA_OUTRO,
  MOTIVO_VISITA_OUTRO_MAX_CHARS,
  MOTIVOS_VISITA,
  normalizarMotivoVisitaOutro,
  SEXOS_CRIANCA,
  SITUACOES_CRIANCA,
  converterDataInputParaISO,
  converterViradaCartaoInput,
  formatarViradaCartao,
  formatarDataISOParaInput,
  formatarDataPrevistaInput,
  formatarViradaCartaoInput,
  getDepartamentoLabel,
  getMotivoLabel,
  limparNomeCriancaDigitacao,
  normalizarNomeConsultora,
  validarFichaParaConclusao,
  type DepartamentoInteresse,
  type FichaCriancaRascunho,
  type FichaDadosRascunho,
  type MotivoResultado,
  type ResultadoAtendimento,
  type SexoCrianca,
  type SituacaoCrianca,
  type UnidadeIdadeCrianca,
} from '@/lib/atendimento-presencial/ficha-schema'
import {
  SITUACOES_VENDA,
  situacaoVendaRegistro,

  getMotivoVisitaLabel,
  registroNaoCliente,
  registroSemTelefone,
  montarPayloadEdicaoAtendimento,
  normalizarDetalheParaFichaEdicao,

  type RegistroAtendimentoDetalheDTO,
  type RegistroAtendimentoResumoDTO,
} from '@/lib/atendimento-presencial/registros'
import {
  nomeClienteRascunho,
  nomeConsultoraRascunho,
} from '@/lib/atendimento-presencial/rascunho-display'
import {
  type AtendimentoPresencialDTO,
  type ContextoAtendimento,
} from '@/lib/atendimento-presencial/rascunhos-shared'
import { TABLE_PAGE_SIZE } from '@/lib/design-system/pagination'

type RegistroResumo = RegistroAtendimentoResumoDTO
type RegistroDetalhe = RegistroAtendimentoDetalheDTO

const TONS_CARD_INFORMACOES = {
  consultora: SECTION_TONE_CLASSES[getSectionToneAt(0)],
  lancamento: SECTION_TONE_CLASSES[getSectionToneAt(1)],
  telefone: SECTION_TONE_CLASSES[getSectionToneAt(2)],
  departamento: SECTION_TONE_CLASSES[getSectionToneAt(0)],
  observacoes: SECTION_TONE_CLASSES[getSectionToneAt(1)],
  data: SECTION_TONE_CLASSES[getSectionToneAt(2)],
}

type ApiListaRascunhosResponse = {
  ok: boolean
  message?: string
  rascunhos?: AtendimentoPresencialDTO[]
  contexto?: ContextoAtendimento
  total?: number
  page?: number
  consultorasDisponiveis?: Array<{ nome: string }>
}

type ApiListaResponse = {
  ok: boolean
  message?: string
  clientesUnicos?: number
  visitasNaoClientes?: number
  registros?: RegistroResumo[]
  consultoras?: Array<{ nome: string }>
  unidades?: Array<{ id: string; nome: string }>
  page?: number
  total?: number
}

type ApiDetalheResponse = {
  ok: boolean
  message?: string
} & Partial<RegistroDetalhe>

type ApiEdicaoResponse = {
  ok: boolean
  message?: string
  field?: string
  version?: number | null
  semAlteracoes?: boolean
}

function formatarData(valor: string | null) {
  if (!valor) return 'Nao informado'
  return new Date(valor).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function diasRestantes(expiraEm: string) {
  const diff = new Date(expiraEm).getTime() - Date.now()
  return Math.max(Math.ceil(diff / 86_400_000), 0)
}

function normalizarProduto(valor: string) {
  return valor.trim().replace(/\s+/g, ' ').slice(0, FICHA_PRODUTO_MAX_CHARS)
}

function gerarIdLocal(prefixo = 'local') {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `${prefixo}-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function OpcaoButton(props: {
  selected: boolean
  children: React.ReactNode
  onClick: () => void
  className?: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      aria-pressed={props.selected}
      onClick={props.onClick}
      disabled={props.disabled}
      className={[
        'min-h-11 rounded-md border px-4 py-2 text-left text-sm font-semibold outline-none transition focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring',
        props.selected ? 'border-primary bg-primary/10 text-primary' : 'border-input bg-input-background text-slate-700',
        props.className ?? '',
      ].join(' ')}
    >
      {props.children}
    </button>
  )
}

const FILTROS_FINALIZADOS_INICIAL = {
  ...FILTROS_ADICIONAIS,
  clienteNome: '',
  consultora: '',
  unidadeId: '',
  situacaoVenda: '',
  produtosEssenciais: [] as string[],
  situacaoEssencial: '',
  viradaCartaoDe: '',
  viradaCartaoAte: '',
}


function resumoFiltros(valores: Record<string, string | string[]>, unidades: Array<{id: string; nome: string}>) {
  const rotulos: Record<string, string> = { clienteNome: 'Cliente', consultora: 'Consultora do atendimento', unidadeId: 'Filial', situacaoVenda: 'Situação', produtosEssenciais: 'Produtos essenciais', situacaoEssencial: 'Resposta essencial', viradaCartaoDe: 'Virada de', viradaCartaoAte: 'Virada até', atendimentoDe: 'Período de', atendimentoAte: 'Período até', tipoAtendimento: 'Tipo', telefoneCliente: 'Telefone', numeroLancamento: 'Lançamento', contato: 'Telefone disponível', departamentos: 'Departamentos', motivos: 'Motivos', motivoVisita: 'Visita', vinculoCliente: 'Cliente vinculado', expiracao: 'Expiração' }
  const texto = Object.entries(valores).filter(([,valor]) => Array.isArray(valor) ? valor.length : Boolean(valor)).map(([chave, valor]) => {
    let label = Array.isArray(valor) ? valor.map(v => chave === 'departamentos' ? getDepartamentoLabel(v as DepartamentoInteresse) : getMotivoLabel(v as MotivoResultado)).join(', ') : valor
    if (chave === 'unidadeId') label = unidades.find(u => u.id === valor)?.nome ?? 'Filial selecionada'
    if (chave === 'situacaoVenda') label = situacaoVendaRegistro(String(valor)).label
    if (chave === 'produtosEssenciais') label = (valor as string[]).map((produto) => PRODUTOS_ESSENCIAIS[produto as keyof typeof PRODUTOS_ESSENCIAIS] ?? produto).join(', ')
    if (chave === 'situacaoEssencial') label = valor === 'sim' ? 'Sim' : valor === 'nao' ? 'Não' : 'Não informado'
    if (chave === 'motivoVisita') label = getMotivoVisitaLabel(String(valor))
    if (chave === 'tipoAtendimento') label = valor === 'cliente' ? 'Cliente' : valor === 'nao_cliente' ? 'Não cliente' : 'Tipo não informado'
    if (chave === 'contato') label = valor === 'com' ? 'Com telefone' : 'Sem telefone'
    if (chave === 'vinculoCliente') label = valor === 'com' ? 'Com cliente vinculado' : 'Sem cliente vinculado'
    if (chave === 'expiracao') label = 'Próximas 24 horas'
    return (rotulos[chave] ?? chave) + ': ' + label
  }).join(' · ')
  return texto || 'Todos os registros autorizados, sem filtros adicionais.'
}

function guardarEstadoLista(chave: string, estado: object) {
  try { sessionStorage.setItem('prancheta-lista-' + chave, JSON.stringify(estado)) }
  catch { console.warn('[PRANCHETA LISTA] Estado de navegação indisponível nesta sessão.') }
}
function lerEstadoLista(chave: string): { filtros?: object; adicionais?: object; page?: number } | null {
  try {
    const estado = JSON.parse(sessionStorage.getItem('prancheta-lista-' + chave) ?? 'null')
    if (!estado || typeof estado !== 'object') return null
    return { ...estado, page: Number.isInteger(estado.page) && estado.page > 0 ? estado.page : 1 }
  } catch { console.warn('[PRANCHETA LISTA] Não foi possível recuperar os filtros.'); return null }
}
function restaurarFiltros<T extends object>(base: T, valor: object | undefined): T {
  const novo = { ...base }
  if (!valor || typeof valor !== 'object') return novo
  for (const chave of Object.keys(base) as Array<keyof T>) {
    const campo = (valor as T)[chave]
    if (typeof campo === 'string' && typeof base[chave] === 'string' || Array.isArray(campo) && Array.isArray(base[chave]) && campo.every(v => typeof v === 'string')) novo[chave] = campo
  }
  return novo
}
function guardarPosicaoLista() {
  try { sessionStorage.setItem('prancheta-lista-posicao', String(window.scrollY)) }
  catch { console.warn('[PRANCHETA LISTA] Posição não pôde ser preservada.') }
}
function restaurarPosicaoLista() {
  try {
    const valor = sessionStorage.getItem('prancheta-lista-posicao')
    if (valor !== null) {
      sessionStorage.removeItem('prancheta-lista-posicao')
      requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, Number(valor) || 0)))
    }
  } catch { console.warn('[PRANCHETA LISTA] Posição não pôde ser restaurada.') }
}

type Props = {
  podeVerRegistros: boolean
  podeVerRascunhos: boolean
}

export default function RegistrosPageClient({ podeVerRegistros: registrosServidor, podeVerRascunhos: rascunhosServidor }: Props) {
  const { capacidades, loading: permissoesCarregando, error: permissoesErro } = usePermissoes({ modulo: 'atendimento_presencial_registros', rota: '/atendimento-presencial/registros' })
  const permissaoFicha = usePermissoes({ modulo: 'atendimento_presencial_ficha', rota: '/atendimento-presencial/prancheta' })
  const podeVerRegistros = registrosServidor && !permissoesCarregando && !permissoesErro && capacidades['atendimento_presencial_registros.visualizar'] !== false
  const podeVerRascunhos = rascunhosServidor && !permissaoFicha.loading && !permissaoFicha.error && permissaoFicha.capacidades['atendimento_presencial.rascunhos_operar'] !== false
  const podeEditarRegistro = podeVerRegistros && capacidades['atendimento_presencial.registros_editar'] !== false
  const router = useRouter()
  const restauracaoLida = useRef(false)
  const registrosRequest = useRef(0)
  const rascunhosRequest = useRef(0)
  const novosFiltros = useFilterState(FILTROS_ADICIONAIS)
  const filtrosRascunhos = useFilterState({ ...FILTROS_ADICIONAIS, clienteNome: '', consultora: '', unidadeId: '' })
  const [paginaRascunhos, setPaginaRascunhos] = useState(1)
  const [totalRascunhos, setTotalRascunhos] = useState(0)
  const [consultorasRascunhos, setConsultorasRascunhos] = useState<Array<{ nome: string }>>([])
  const [contagens, setContagens] = useState({ clientesUnicos: 0, visitasNaoClientes: 0 })
  const searchParams = useSearchParams()
  const [registros, setRegistros] = useState<RegistroResumo[]>([])
  const estadosNegociacoes = useSituacoesNegociacoes(registros.filter(r => r.resultadoAtendimento === 'negociacao').map(r => r.id))
  const [paginaRegistros, setPaginaRegistros] = useState(1)
  const [totalRegistros, setTotalRegistros] = useState(0)
  const [selecionado, setSelecionado] = useState<RegistroDetalhe | null>(null)
  const [detalheAberto, setDetalheAberto] = useState(false)
  const [resumoCarregamento, setResumoCarregamento] = useState<RegistroResumo | null>(null)
  const [erroDetalhe, setErroDetalhe] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [carregandoDetalhe, setCarregandoDetalhe] = useState(false)
  const [carregandoEdicaoId, setCarregandoEdicaoId] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const filtrosFinalizados = useFilterState(FILTROS_FINALIZADOS_INICIAL)
  const [consultorasFinalizados, setConsultorasFinalizados] = useState<Array<{ nome: string }>>([])
  const [unidadesFinalizados, setUnidadesFinalizados] = useState<Array<{ id: string; nome: string }>>([])
  const [edicaoAberta, setEdicaoAberta] = useState(false)
  const [corrigirResultado, setCorrigirResultado] = useState(false)
  const [fichaEdicao, setFichaEdicao] = useState<FichaDadosRascunho | null>(null)
  const [numeroLancamentoEdicao, setNumeroLancamentoEdicao] = useState('')
  const [viradaCartaoEdicaoInput, setViradaCartaoEdicaoInput] = useState('')
  const [mostrarErroViradaCartaoEdicao, setMostrarErroViradaCartaoEdicao] = useState(false)
  const [produtoEdicaoDigitado, setProdutoEdicaoDigitado] = useState('')
  const [confirmacoesEssenciaisEdicao, setConfirmacoesEssenciaisEdicao] = useState<ConfirmacoesEssenciaisEdicao>({})
  const [coletasEssenciaisEdicao, setColetasEssenciaisEdicao] = useState<Record<string, boolean>>({})
  const [fasesEssenciaisEdicao, setFasesEssenciaisEdicao] = useState<Record<string, number | null>>({})
  const [dataPrevistaEdicaoInputs, setDataPrevistaEdicaoInputs] = useState<Record<string, string>>({})
  const [salvandoEdicao, setSalvandoEdicao] = useState(false)
  const salvandoEdicaoRef = useRef(false)
  const { comemoracao, prepararSom, confirmarVenda, fecharComemoracao } = useComemoracaoPv()
  const [mensagemEdicao, setMensagemEdicao] = useState<string | null>(null)
  const [erroEdicao, setErroEdicao] = useState<string | null>(null)
  const [historicoAberto, setHistoricoAberto] = useState(false)
  const [historicoCliente, setHistoricoCliente] = useState<HistoricoClienteModalCliente | null>(null)
  const [rascunhos, setRascunhos] = useState<AtendimentoPresencialDTO[]>([])
  const [contextoRascunhos, setContextoRascunhos] = useState<ContextoAtendimento | null>(null)
  const [carregandoRascunhos, setCarregandoRascunhos] = useState(false)
  const [erroRascunhos, setErroRascunhos] = useState<string | null>(null)

  async function carregarRegistros(filtrosOverride?: {
    adicionais?: FiltrosAdicionais
    de?: string
    ate?: string
    clienteNome?: string
    consultora?: string
    situacaoVenda?: string
    produtosEssenciais?: string[]
    situacaoEssencial?: string
    unidadeId?: string
    page?: number
  }) {
    const requestId = ++registrosRequest.current
    setCarregando(true)
    setErro(null)
    try {
      const params = new URLSearchParams()
      const filtroDe = filtrosOverride?.de ?? filtrosFinalizados.applied.viradaCartaoDe
      const filtroAte = filtrosOverride?.ate ?? filtrosFinalizados.applied.viradaCartaoAte
      const filtroCliente = filtrosOverride?.clienteNome ?? filtrosFinalizados.applied.clienteNome
      const filtroConsultora = filtrosOverride?.consultora ?? filtrosFinalizados.applied.consultora
      const filtroUnidade = filtrosOverride?.unidadeId ?? filtrosFinalizados.applied.unidadeId
      const filtroSituacao = filtrosOverride?.situacaoVenda ?? filtrosFinalizados.applied.situacaoVenda
      const filtroProdutosEssenciais = filtrosOverride?.produtosEssenciais ?? filtrosFinalizados.applied.produtosEssenciais
      const filtroSituacaoEssencial = filtrosOverride?.situacaoEssencial ?? filtrosFinalizados.applied.situacaoEssencial
      const pagina = filtrosOverride?.page ?? paginaRegistros
      if (filtroDe.trim()) params.set('viradaCartaoDe', filtroDe.trim())
      if (filtroAte.trim()) params.set('viradaCartaoAte', filtroAte.trim())
      if (filtroCliente.trim()) params.set('clienteNome', filtroCliente.trim())
      if (filtroConsultora.trim()) params.set('consultora', filtroConsultora.trim())
      if (filtroUnidade) params.set('unidadeId', filtroUnidade)
      if (filtroSituacao) params.set('situacaoVenda', filtroSituacao)
      if (filtroProdutosEssenciais.length) params.set('produtosEssenciais', filtroProdutosEssenciais.join(','))
      if (filtroSituacaoEssencial) params.set('situacaoEssencial', filtroSituacaoEssencial)
      const adicionais = filtrosOverride?.adicionais ?? novosFiltros.applied
      for (const [key, value] of Object.entries(adicionais)) {
        if (Array.isArray(value)) value.forEach(item => params.append(key, item))
        else if (value) params.set(key, value)
      }
      params.set('page', String(pagina))
      const query = params.toString()
      const response = await fetch(`/api/atendimento-presencial/atendimentos${query ? `?${query}` : ''}`, { cache: 'no-store' })
      const data = (await response.json()) as ApiListaResponse
      if (!response.ok || !data.ok) throw new Error(data.message ?? 'Erro ao carregar registros')
      if (requestId !== registrosRequest.current) return
      setContagens({ clientesUnicos: data.clientesUnicos ?? 0, visitasNaoClientes: data.visitasNaoClientes ?? 0 })
      setRegistros(data.registros ?? [])
      setConsultorasFinalizados(data.consultoras ?? [])
      setUnidadesFinalizados(data.unidades ?? [])
      setPaginaRegistros(data.page ?? pagina)
      setTotalRegistros(data.total ?? 0)
      restaurarPosicaoLista()
      guardarEstadoLista('salvos', { filtros: { ...filtrosFinalizados.applied, clienteNome: filtroCliente, consultora: filtroConsultora, unidadeId: filtroUnidade, situacaoVenda: filtroSituacao, produtosEssenciais: filtroProdutosEssenciais, situacaoEssencial: filtroSituacaoEssencial, viradaCartaoDe: filtroDe, viradaCartaoAte: filtroAte }, adicionais, page: data.page ?? pagina })
    } catch (error) {
      if (requestId === registrosRequest.current) setErro(error instanceof Error ? error.message : 'Erro ao carregar registros')
    } finally {
      if (requestId === registrosRequest.current) setCarregando(false)
    }
  }

  async function atualizarConsultorasFinalizados() {
    try {
      const response = await fetch('/api/atendimento-presencial/atendimentos?opcoes=consultoras', { cache: 'no-store' })
      const data = await response.json() as { ok?: boolean; consultoras?: Array<{ nome: string }>; message?: string }
      if (!response.ok || !data.ok) throw new Error(data.message ?? 'Erro ao atualizar consultoras')
      setConsultorasFinalizados(data.consultoras ?? [])
    } catch (error) {
      console.error('[PRANCHETA REGISTROS] Erro ao atualizar opções de consultora:', error)
    }
  }

  function aplicarFiltrosFinalizados() {
    novosFiltros.apply()
    filtrosFinalizados.apply()
    void carregarRegistros({
      adicionais: novosFiltros.draft,
      de: filtrosFinalizados.draft.viradaCartaoDe,
      ate: filtrosFinalizados.draft.viradaCartaoAte,
      clienteNome: filtrosFinalizados.draft.clienteNome.trim().replace(/\s+/g, ' '),
      consultora: filtrosFinalizados.draft.consultora,
      unidadeId: filtrosFinalizados.draft.unidadeId,
      situacaoVenda: filtrosFinalizados.draft.situacaoVenda,
      produtosEssenciais: filtrosFinalizados.draft.produtosEssenciais,
      situacaoEssencial: filtrosFinalizados.draft.situacaoEssencial,
      page: 1,
    })
  }

  function limparFiltrosFinalizados() {
    novosFiltros.clear()
    filtrosFinalizados.clear()
    void carregarRegistros({ adicionais: FILTROS_ADICIONAIS, de: '', ate: '', clienteNome: '', consultora: '', unidadeId: '', situacaoVenda: '', produtosEssenciais: [], situacaoEssencial: '', page: 1 })
  }

  async function buscarDetalhe(id: string): Promise<RegistroDetalhe> {
    const response = await fetch(`/api/atendimento-presencial/atendimentos/${id}`, { cache: 'no-store' })
    const data = (await response.json()) as ApiDetalheResponse
    if (!response.ok || !data.ok || !data.atendimento) throw new Error(data.message ?? 'Erro ao carregar atendimento')
    return {
      atendimento: data.atendimento,
      cliente: data.cliente ?? null,
      criancas: data.criancas ?? [],
      departamentos: data.departamentos ?? [],
      produtosInteresse: data.produtosInteresse ?? [],
      motivos: data.motivos ?? [],
      historico: data.historico ?? [],
      essenciais: data.essenciais ?? [],
      vendaSgi: data.vendaSgi ?? null,
      diagnosticosSgi: data.diagnosticosSgi ?? {},
      podeEditar: podeEditarRegistro && (data.podeEditar ?? false),
      motivoBloqueio: data.motivoBloqueio ?? null,
      limiteEdicaoEm: data.limiteEdicaoEm ?? null,
    }
  }

  async function carregarDetalhe(id: string, options?: { preservarMensagemEdicao?: boolean }) {
    setCarregandoDetalhe(true)
    setErroDetalhe(null)
    setErro(null)
    try {
      const detalhe = await buscarDetalhe(id)
      setSelecionado(detalhe)
      setResumoCarregamento(null)
      setEdicaoAberta(false)
      setFichaEdicao(null)
      if (!options?.preservarMensagemEdicao) setMensagemEdicao(null)
      setErroEdicao(null)
      return detalhe
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : 'Erro ao carregar atendimento'
      setErroDetalhe(mensagem)
      setErro(mensagem)
    } finally {
      setCarregandoDetalhe(false)
    }
  }

  async function editarAtendimentoCard(id: string) {
    if (!podeEditarRegistro) return
    setCarregandoEdicaoId(id)
    setErro(null)
    try {
      const detalhe = await buscarDetalhe(id)
      setSelecionado(detalhe)
      abrirEdicao(detalhe)
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Erro ao carregar atendimento')
    } finally {
      setCarregandoEdicaoId(null)
    }
  }

  async function verAtendimento(id: string) {
    setResumoCarregamento(registros.find((registro) => registro.id === id) ?? null)
    setDetalheAberto(true)
    setSelecionado(null)
    await carregarDetalhe(id)
  }

  const [motivoDigital, setMotivoDigital] = useState('')
  const [metaDigital, setMetaDigital] = useState({canal:'whatsapp',outro:'',data:''})
  const edicaoDireta = searchParams.get('editar')
  const edicaoDiretaAberta = useRef<string | null>(null)
  useEffect(() => {
    if (!edicaoDireta || edicaoDiretaAberta.current === edicaoDireta || !/^[0-9a-f-]{36}$/i.test(edicaoDireta)) return
    edicaoDiretaAberta.current = edicaoDireta
    void editarAtendimentoCard(edicaoDireta)
    // A ação usa o ID da URL uma vez; o servidor revalida a permissão de edição.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edicaoDireta])

  const selecionadoNaoCliente = selecionado ? registroNaoCliente(selecionado.atendimento) : false

  const resumoSelecionado = selecionado ? registros.find((registro) => registro.id === selecionado.atendimento.id) : null

  function abrirEdicao(detalhe: RegistroDetalhe) {
    if (!podeEditarRegistro) return
    setMotivoDigital('')
    const dataVenda = detalhe.atendimento.dataComercial ? new Date(detalhe.atendimento.dataComercial) : null
    setMetaDigital({canal:detalhe.atendimento.canalDigital || 'whatsapp',outro:detalhe.atendimento.canalDigitalOutro || '',data:dataVenda ? new Date(dataVenda.getTime()-dataVenda.getTimezoneOffset()*60000).toISOString().slice(0,19) : ''})
    setCorrigirResultado(false)
    const ficha = normalizarDetalheParaFichaEdicao(detalhe)
    const estadoEssenciais = mapearSnapshotEssenciaisParaEdicao(detalhe.criancas, detalhe.essenciais ?? [])
    setFichaEdicao(ficha)
    setConfirmacoesEssenciaisEdicao(estadoEssenciais.confirmacoes)
    setColetasEssenciaisEdicao(Object.fromEntries(ficha.criancas.map((crianca) => [crianca.id, detalhe.atendimento.versaoEssenciais !== 1 || estadoEssenciais.coletadas[crianca.id] !== true])))
    setFasesEssenciaisEdicao(estadoEssenciais.fases)
    setNumeroLancamentoEdicao(detalhe.atendimento.numeroLancamento ? String(detalhe.atendimento.numeroLancamento) : '')
    setViradaCartaoEdicaoInput(formatarViradaCartao(ficha.viradaCartaoDia, ficha.viradaCartaoMes))
    setMostrarErroViradaCartaoEdicao(false)
    setDataPrevistaEdicaoInputs(Object.fromEntries(
      ficha.criancas.map((crianca) => [crianca.id, formatarDataISOParaInput(crianca.dataPrevistaNascimento)])
    ))
    setProdutoEdicaoDigitado('')
    setMensagemEdicao(null)
    setErroEdicao(null)
    setEdicaoAberta(true)
  }

  function abrirHistoricoClienteSelecionada() {
    if (!selecionado?.cliente) return
    setHistoricoCliente({
      id: selecionado.cliente.id,
      nome: selecionado.cliente.nome,
      telefoneFormatado: selecionado.cliente.telefone,
    })
    setHistoricoAberto(true)
  }

  function atualizarFichaEdicao(mutator: (atual: FichaDadosRascunho) => FichaDadosRascunho) {
    setFichaEdicao((atual) => atual ? mutator(atual) : atual)
  }

  function responderEssencialEdicao(criancaId: string, produto: ProdutoEssencial, resposta: 'sim' | 'nao') {
    atualizarFichaEdicao((atual) => ({ ...atual, essenciais: { ...atual.essenciais, [criancaId]: { ...atual.essenciais?.[criancaId], [produto]: resposta } } }))
    setConfirmacoesEssenciaisEdicao((atual) => ({ ...atual, [criancaId]: { ...atual[criancaId], [produto]: true } }))
  }

  function adicionarEssencialAoInteresseEdicao(nome: string) {
    if (!fichaEdicao) return 'Este produto já está nos interesses.'
    const inclusaoEsperada = incluirEssencialNoInteresse(fichaEdicao.produtosInteresse, nome)
    atualizarFichaEdicao((atual) => {
      const inclusao = incluirEssencialNoInteresse(atual.produtosInteresse, nome)
      return inclusao.produtos === atual.produtosInteresse ? atual : { ...atual, produtosInteresse: inclusao.produtos }
    })
    if (inclusaoEsperada.resultado === 'adicionado') return 'Produto adicionado aos interesses com quantidade 1.'
    if (inclusaoEsperada.resultado === 'limite') return 'O limite de produtos de interesse foi atingido.'
    return 'Este produto já está nos interesses.'
  }

  function atualizarCriancaEdicao(id: string, patch: Partial<FichaCriancaRascunho>) {
    if (patch.idadeValor !== undefined) {
      const anterior=fichaEdicao?.criancas.find((c)=>c.id===id)
      const unidade=patch.idadeUnidade ?? anterior?.idadeUnidade
      if (unidade && patch.idadeValor>0) patch={...patch,dataReferenciaNascimento:calcularReferenciaNascimento(dataAtendimentoLocal(selecionado?.atendimento.iniciadoEm),unidade,patch.idadeValor)}
    } else if (Object.hasOwn(patch,'situacao') || Object.hasOwn(patch,'idadeUnidade') || Object.hasOwn(patch,'presenteJaNasceu')) patch={...patch,dataReferenciaNascimento:undefined}
    atualizarFichaEdicao((atual) => ({
      ...atual,
      criancas: atual.criancas.map((crianca) => crianca.id === id ? { ...crianca, ...patch } : crianca),
    }))
  }

  function adicionarCriancaEdicao() {
    const id = gerarIdLocal('crianca')
    atualizarFichaEdicao((atual) => ({
      ...atual,
      criancas: [...atual.criancas, { id, situacao: 'gestacao' }],
    }))
    setDataPrevistaEdicaoInputs((atual) => ({ ...atual, [id]: '' }))
  }

  function removerCriancaEdicao(id: string) {
    atualizarFichaEdicao((atual) => ({
      ...atual,
      criancas: atual.criancas.filter((crianca) => crianca.id !== id),
      essenciais: Object.fromEntries(Object.entries(atual.essenciais ?? {}).filter(([criancaId]) => criancaId !== id)),
    }))
    setConfirmacoesEssenciaisEdicao((atual) => Object.fromEntries(Object.entries(atual).filter(([criancaId]) => criancaId !== id)))
    setColetasEssenciaisEdicao((atual) => Object.fromEntries(Object.entries(atual).filter(([criancaId]) => criancaId !== id)))
    setFasesEssenciaisEdicao((atual) => Object.fromEntries(Object.entries(atual).filter(([criancaId]) => criancaId !== id)))
    setDataPrevistaEdicaoInputs((atual) => {
      const proximo = { ...atual }
      delete proximo[id]
      return proximo
    })
  }

  function atualizarDataPrevistaEdicao(id: string, valor: string) {
    const formatada = formatarDataPrevistaInput(valor)
    const dataISO = converterDataInputParaISO(formatada)
    setDataPrevistaEdicaoInputs((atual) => ({ ...atual, [id]: formatada }))
    atualizarCriancaEdicao(id, { dataPrevistaNascimento: dataISO || undefined })
  }

  function alternarDepartamentoEdicao(chave: DepartamentoInteresse) {
    atualizarFichaEdicao((atual) => {
      const selecionado = atual.departamentos.includes(chave)
      return {
        ...atual,
        departamentos: selecionado
          ? atual.departamentos.filter((item) => item !== chave)
          : [...atual.departamentos, chave],
      }
    })
  }

  function adicionarProdutoEdicao() {
    const produto = normalizarProduto(produtoEdicaoDigitado)
    if (!produto) return
    atualizarFichaEdicao((atual) => {
      const jaExiste = atual.produtosInteresse.some((item) => descricaoProduto(item).toLocaleLowerCase('pt-BR') === produto.toLocaleLowerCase('pt-BR'))
      if (jaExiste || atual.produtosInteresse.length >= FICHA_PRODUTOS_MAX_ITENS) return atual
      return { ...atual, produtosInteresse: [...atual.produtosInteresse, produto] }
    })
    setProdutoEdicaoDigitado('')
  }

  function atualizarViradaCartaoEdicao(valor: string) {
    const formatada = formatarViradaCartaoInput(valor)
    const convertida = converterViradaCartaoInput(formatada)
    setViradaCartaoEdicaoInput(formatada)
    atualizarFichaEdicao((atual) => ({
      ...atual,
      viradaCartaoDia: convertida?.dia,
      viradaCartaoMes: convertida?.mes,
    }))
  }

  function alternarMotivoEdicao(chave: MotivoResultado) {
    if (chave === 'virada_cartao') setMostrarErroViradaCartaoEdicao(false)
    atualizarFichaEdicao((atual) => {
      const selecionado = atual.motivosResultado.includes(chave)
      const motivosResultado = selecionado
        ? atual.motivosResultado.filter((item) => item !== chave)
        : [...atual.motivosResultado, chave]
      if (selecionado && chave === 'virada_cartao') setViradaCartaoEdicaoInput('')
      return {
        ...atual,
        motivosResultado,
        lojasMotivos: Object.fromEntries(Object.entries(atual.lojasMotivos ?? {}).filter(([key]) => motivosResultado.includes(key as MotivoResultado))),
        motivoOutro: selecionado && chave === 'outro' ? undefined : atual.motivoOutro,
        viradaCartaoDia: selecionado && chave === 'virada_cartao' ? undefined : atual.viradaCartaoDia,
        viradaCartaoMes: selecionado && chave === 'virada_cartao' ? undefined : atual.viradaCartaoMes,
      }
    })
  }

  async function salvarEdicao() {
    if (!podeEditarRegistro) { setErroEdicao('Acesso à edição não confirmado.'); return }
    if (!selecionado || !fichaEdicao || salvandoEdicaoRef.current) return
    setErroEdicao(null)
    setMensagemEdicao(null)

    const validacao = validarFichaParaConclusao({
      ficha: fichaEdicao,
      clienteId: selecionado.atendimento.clienteId,
      numeroLancamento: numeroLancamentoEdicao,
    })
    if (!validacao.ok) {
      if (validacao.field === 'viradaCartao') {
        setMostrarErroViradaCartaoEdicao(true)
        return
      }
      setErroEdicao(validacao.message)
      return
    }

    const atendimentoAnterior = selecionado.atendimento
    if (atendimentoAnterior.resultadoAtendimento !== 'sim' && fichaEdicao.resultadoAtendimento === 'sim' && fichaEdicao.versaoProdutos === 2) void prepararSom()
    salvandoEdicaoRef.current = true
    setSalvandoEdicao(true)
    try {
      const payload = montarPayloadEdicaoAtendimento({
        detalhe: selecionado,
        ficha: fichaEdicao,
        numeroLancamento: validacao.numeroLancamento,
        confirmacoesEssenciais: confirmacoesEssenciaisEdicao,
      })
      const response = await fetch(`/api/atendimento-presencial/atendimentos/${selecionado.atendimento.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({...payload, ...(selecionado.atendimento.natureza === 'digital' ? {motivoDigital,metadadosDigitais:{canal:metaDigital.canal,outro:metaDigital.outro,data:new Date(metaDigital.data).toISOString()}} : {})}),
      })
      const data = (await response.json()) as ApiEdicaoResponse
      if (!response.ok || !data.ok) throw new Error(data.message ?? 'Erro ao salvar edicao')
      if (data.semAlteracoes) {
        setMensagemEdicao(data.message ?? 'Nao houve mudancas para salvar.')
        return
      }
      setEdicaoAberta(false)
      const detalheSalvo = await carregarDetalhe(atendimentoAnterior.id, { preservarMensagemEdicao: true })
      if (detalheSalvo?.atendimento.id === atendimentoAnterior.id && detalheSalvo.atendimento.version === data.version) {
        confirmarVenda(detalheSalvo.atendimento, normalizarDetalheParaFichaEdicao(detalheSalvo), { resultadoAnterior: atendimentoAnterior.resultadoAtendimento })
      }
      await carregarRegistros()
      setMensagemEdicao('Atendimento atualizado.')
      if (atendimentoAnterior.natureza === 'digital') setDetalheAberto(true)
    } catch (error) {
      setErroEdicao(error instanceof Error ? error.message : 'Erro ao salvar edicao')
    } finally {
      salvandoEdicaoRef.current = false
      setSalvandoEdicao(false)
    }
  }

  async function carregarRascunhos(page = paginaRascunhos, filtros = filtrosRascunhos.applied) {
    const requestId = ++rascunhosRequest.current
    if (!podeVerRascunhos) return
    setCarregandoRascunhos(true)
    setErroRascunhos(null)
    try {
      const params = new URLSearchParams({ page: String(page) })
      for (const [key, value] of Object.entries(filtros)) {
        if (Array.isArray(value)) value.forEach(item => params.append(key, item))
        else if (value) params.set(key, value)
      }
      const response = await fetch('/api/atendimento-presencial/atendimentos/rascunhos?' + params, { cache: 'no-store' })
      const data = (await response.json()) as ApiListaRascunhosResponse
      if (!response.ok || !data.ok) throw new Error(data.message ?? 'Erro ao carregar rascunhos')
      if (requestId !== rascunhosRequest.current) return
      setTotalRascunhos(data.total ?? 0)
      setPaginaRascunhos(data.page ?? page)
      setConsultorasRascunhos(data.consultorasDisponiveis ?? [])
      setRascunhos(data.rascunhos ?? [])
      guardarEstadoLista('rascunhos', { filtros, page: data.page ?? page })
      setContextoRascunhos(data.contexto ?? null)
      restaurarPosicaoLista()
    } catch (error) {
      if (requestId === rascunhosRequest.current) setErroRascunhos(error instanceof Error ? error.message : 'Erro ao carregar rascunhos')
    } finally {
      if (requestId === rascunhosRequest.current) setCarregandoRascunhos(false)
    }
  }

  const abasPermitidas = useMemo(() => {
    const abas: string[] = []
    if (podeVerRegistros) abas.push('finalizados')
    if (podeVerRascunhos) abas.push('rascunhos')
    return abas
  }, [podeVerRegistros, podeVerRascunhos])

  const tabPadrao = abasPermitidas[0] ?? ''

  const tabAtual = useMemo(() => {
    const param = searchParams?.get('tab') ?? ''
    if (abasPermitidas.includes(param)) return param
    return tabPadrao
  }, [searchParams, abasPermitidas, tabPadrao])

  function navegarParaTab(valor: string) {
    if (!abasPermitidas.includes(valor)) return
    router.push(`/atendimento-presencial/registros?tab=${valor}`, { scroll: false })
  }

  useEffect(() => {
    const param = searchParams?.get('tab') ?? ''
    if (param && abasPermitidas.includes(param)) return
    if (tabPadrao && param !== tabPadrao) {
      router.replace(`/atendimento-presencial/registros?tab=${tabPadrao}`, { scroll: false })
    }
  }, [searchParams, abasPermitidas, tabPadrao, router])

  useEffect(() => {
    if (!restauracaoLida.current) {
      restauracaoLida.current = true
      const salvo = lerEstadoLista('salvos')
      const rascunho = lerEstadoLista('rascunhos')
      const baseSalvos = restaurarFiltros(FILTROS_FINALIZADOS_INICIAL, salvo?.filtros)
      const adicionaisSalvos = restaurarFiltros(FILTROS_ADICIONAIS, salvo?.adicionais)
      const baseRascunhos = restaurarFiltros({ ...FILTROS_ADICIONAIS, clienteNome: '', consultora: '', unidadeId: '' }, rascunho?.filtros)
      for (const chave of Object.keys(baseSalvos) as Array<keyof typeof baseSalvos>) filtrosFinalizados.setField(chave, baseSalvos[chave])
      for (const chave of Object.keys(adicionaisSalvos) as Array<keyof typeof adicionaisSalvos>) novosFiltros.setField(chave, adicionaisSalvos[chave])
      for (const chave of Object.keys(baseRascunhos) as Array<keyof typeof baseRascunhos>) filtrosRascunhos.setField(chave, baseRascunhos[chave])
      filtrosFinalizados.apply(); novosFiltros.apply(); filtrosRascunhos.apply()
      setPaginaRegistros(salvo?.page ?? 1); setPaginaRascunhos(rascunho?.page ?? 1)
      if (tabAtual === 'finalizados' && podeVerRegistros) void carregarRegistros({ ...baseSalvos, de: baseSalvos.viradaCartaoDe, ate: baseSalvos.viradaCartaoAte, adicionais: adicionaisSalvos, page: salvo?.page ?? 1 })
      if (tabAtual === 'rascunhos' && podeVerRascunhos) void carregarRascunhos(rascunho?.page ?? 1, baseRascunhos)
      return
    }
    if (tabAtual === 'finalizados' && podeVerRegistros) void carregarRegistros()
    if (tabAtual === 'rascunhos' && podeVerRascunhos) void carregarRascunhos()
    // Apenas navegação carrega a lista; digitar filtros nunca dispara consulta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabAtual, podeVerRegistros, podeVerRascunhos])

  return (
    <PageContainer className="space-y-6">
      {comemoracao && <ComemoracaoPv dados={comemoracao} onFechar={fecharComemoracao} />}
      <PageHeader
        icon={<ClipboardList className="size-6" aria-hidden="true" />}
        eyebrow="Atendimento presencial"
        title="Registros de atendimentos"
        action={podeVerRegistros ? (
          <Button type="button" variant="secondary" onClick={() => void carregarRegistros()} disabled={carregando}>
            <RefreshCw className="size-4" aria-hidden="true" />
            Atualizar
          </Button>
        ) : undefined}
      />

      <NegociacoesPanel />
      {erro && <Alert tone="danger">{erro}</Alert>}

      <Tabs value={tabAtual} onValueChange={navegarParaTab} className="gap-4">
        <SegmentedTabsList className="w-fit">
          {podeVerRegistros && <SegmentedTabsTrigger value="finalizados">Atendimentos Salvos</SegmentedTabsTrigger>}
          {podeVerRascunhos && <SegmentedTabsTrigger value="rascunhos">Rascunhos</SegmentedTabsTrigger>}
        </SegmentedTabsList>

        <TabsContent value="finalizados">
          <div className="grid gap-5">
            <Card>
              <CardHeader icon={<ClipboardList className="size-4" aria-hidden="true" />} title="Concluídos" />
              <CardContent className="space-y-4">
                <FilterPanel
                  variant="v2"
                  activeCount={countActiveFilters({ ...filtrosFinalizados.applied, ...novosFiltros.applied }, FILTROS_FINALIZADOS_INICIAL)}
                  dirty={filtrosFinalizados.dirty || novosFiltros.dirty}
                  onApply={aplicarFiltrosFinalizados}
                  onClear={limparFiltrosFinalizados}
                  applyDisabled={carregando}
                >
                  <FilterFieldGroup
                    label="Cliente, consultora e filial"
                    icon={<UserRound />}
                    description="Quem foi atendida, quem atendeu, onde e como terminou a venda."
                  >
                    <FilterField id="filtro-cliente-nome" label="Cliente" active={Boolean(filtrosFinalizados.draft.clienteNome.trim())}>
                      {(field) => (
                        <Input
                          {...field}
                          value={filtrosFinalizados.draft.clienteNome}
                          onChange={(event) => filtrosFinalizados.setField('clienteNome', event.target.value)}
                          inputMode="search"
                          placeholder="Pesquisar por nome"
                        />
                      )}
                    </FilterField>
                    <FilterField id="filtro-cliente-telefone" label="Telefone da cliente" active={Boolean(novosFiltros.draft.telefoneCliente.trim())}>
                      {(field) => (
                        <Input
                          {...field}
                          inputMode="tel"
                          value={novosFiltros.draft.telefoneCliente}
                          onChange={(event) => novosFiltros.setField('telefoneCliente', event.target.value)}
                          placeholder="Número ou trecho (ex.: 8707)"
                        />
                      )}
                    </FilterField>
                    <FilterField id="filtro-consultora" label="Consultora do atendimento" active={Boolean(filtrosFinalizados.draft.consultora)}>
                      {(field) => (
                        <Select
                          value={filtrosFinalizados.draft.consultora || 'all'}
                          onOpenChange={(open) => { if (open) void atualizarConsultorasFinalizados() }}
                          onValueChange={(value) => filtrosFinalizados.setField('consultora', value === 'all' ? '' : value)}
                        >
                          <SelectTrigger id={field.id} className="w-full"><SelectValue placeholder="Todas" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">Todas</SelectItem>
                            {consultorasFinalizados.map((consultora) => (
                              <SelectItem key={consultora.nome} value={consultora.nome}>{consultora.nome}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </FilterField>
                    <FilterField id="filtro-situacao-venda" label="Situação da Venda" active={Boolean(filtrosFinalizados.draft.situacaoVenda)}>
                      {(field) => (
                        <Select value={filtrosFinalizados.draft.situacaoVenda || 'all'} onValueChange={(value) => filtrosFinalizados.setField('situacaoVenda', value === 'all' ? '' : value)}>
                          <SelectTrigger id={field.id} className="w-full"><SelectValue placeholder="Todas" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">Todas</SelectItem>
                            {SITUACOES_VENDA.map((item) => <SelectItem key={item.chave} value={item.chave}>{item.label}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      )}
                    </FilterField>
                    <FilterField id="filtro-filial" label="Filial" active={Boolean(filtrosFinalizados.draft.unidadeId)}>
                      {(field) => (
                        <Select
                          value={filtrosFinalizados.draft.unidadeId || 'all'}
                          onValueChange={(value) => filtrosFinalizados.setField('unidadeId', value === 'all' ? '' : value)}
                        >
                          <SelectTrigger id={field.id} className="w-full"><SelectValue placeholder="Todas" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">Todas</SelectItem>
                            {unidadesFinalizados.map((unidade) => (
                              <SelectItem key={unidade.id} value={unidade.id}>{unidade.nome}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </FilterField>
                  </FilterFieldGroup>

                  <FiltrosAdicionaisAtendimento ocultarTelefone value={novosFiltros.draft} onChange={(campo, valor) => novosFiltros.setField(campo, valor)} />
                  <FilterFieldGroup
                    label="Produtos essenciais no atendimento"
                    icon={<PackageCheck />}
                    description="Filtra pelas respostas registradas naquele atendimento, sem consultar o estado atual da criança."
                  >
                    <FilterField id="filtro-produto-essencial-registro" label="Produtos" active={filtrosFinalizados.draft.produtosEssenciais.length > 0}>
                      {(field) => (
                        <MultiSelect
                          id={field.id}
                          aria-describedby={field['aria-describedby']}
                          options={Object.keys(PRODUTOS_ESSENCIAIS)}
                          selected={filtrosFinalizados.draft.produtosEssenciais}
                          onChange={(produtos) => {
                            filtrosFinalizados.setField('produtosEssenciais', produtos)
                            if (!produtos.length) filtrosFinalizados.setField('situacaoEssencial', '')
                          }}
                          placeholder="Todos os produtos"
                          ariaLabel="Produtos essenciais"
                          getOptionLabel={(value) => PRODUTOS_ESSENCIAIS[value as keyof typeof PRODUTOS_ESSENCIAIS]}
                          compactSummary
                        />
                      )}
                    </FilterField>
                    <FilterField id="filtro-resposta-essencial-registro" label="Resposta naquele atendimento" active={Boolean(filtrosFinalizados.draft.situacaoEssencial)}>
                      {(field) => <Select disabled={!filtrosFinalizados.draft.produtosEssenciais.length} value={filtrosFinalizados.draft.situacaoEssencial || 'all'} onValueChange={(value) => filtrosFinalizados.setField('situacaoEssencial', value === 'all' ? '' : value)}>
                        <SelectTrigger id={field.id} className="w-full"><SelectValue placeholder="Todas" /></SelectTrigger>
                        <SelectContent><SelectItem value="all">Todas</SelectItem><SelectItem value="sim">Sim confirmado</SelectItem><SelectItem value="nao">Não confirmado</SelectItem><SelectItem value="nao_informado">Não informado nesta visita</SelectItem></SelectContent>
                      </Select>}
                    </FilterField>
                  </FilterFieldGroup>
                  <FilterFieldGroup
                    label="Virada do cartão"
                    icon={<CreditCard />}
                    description="Dia e mês da virada do cartão, no formato DD/MM."
                  >
                    <FilterField id="filtro-virada-cartao-de" label="De" active={Boolean(filtrosFinalizados.draft.viradaCartaoDe)}>
                      {(field) => (
                        <Input
                          {...field}
                          value={filtrosFinalizados.draft.viradaCartaoDe}
                          onChange={(event) => filtrosFinalizados.setField('viradaCartaoDe', formatarViradaCartaoInput(event.target.value))}
                          inputMode="numeric"
                          placeholder="DD/MM"
                          maxLength={5}
                        />
                      )}
                    </FilterField>
                    <FilterField id="filtro-virada-cartao-ate" label="Até" active={Boolean(filtrosFinalizados.draft.viradaCartaoAte)}>
                      {(field) => (
                        <Input
                          {...field}
                          value={filtrosFinalizados.draft.viradaCartaoAte}
                          onChange={(event) => filtrosFinalizados.setField('viradaCartaoAte', formatarViradaCartaoInput(event.target.value))}
                          inputMode="numeric"
                          placeholder="DD/MM"
                          maxLength={5}
                        />
                      )}
                    </FilterField>
                  </FilterFieldGroup>
                </FilterPanel>
                <p className="text-sm text-muted-foreground">{resumoFiltros({ ...filtrosFinalizados.applied, ...novosFiltros.applied }, unidadesFinalizados)}</p>
                <p role="status" className="text-sm font-semibold">{totalRegistros} atendimentos · {contagens.clientesUnicos} clientes únicos · {contagens.visitasNaoClientes} visitas de Não clientes</p>

                <div className="grid gap-3">
                  {carregando && (
                    <div role="status" className="rounded-md border border-dashed border-slate-200 p-8 text-center">
                      <Spinner label="Carregando registros" />
                    </div>
                  )}
                  {!carregando && registros.length === 0 && (
                    <EmptyState
                      icon={<ClipboardList className="size-5" aria-hidden="true" />}
                      title="Nenhum atendimento concluído encontrado"
                      description="Ajuste os filtros ou aguarde novos atendimentos serem concluídos."
                    />
                  )}
                  {registros.map((registro) => (
                    <Card key={registro.id} className="overflow-hidden border-sky-200 shadow-sm transition-shadow hover:shadow-md">
                      <button
                        type="button"
                        onClick={() => void verAtendimento(registro.id)}
                        className="block w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                      >
                        <CardHeader
                          title={registro.clienteNome}
                          description={registro.criancasResumo?.length
                            ? `Criança: ${registro.criancasResumo.map((crianca) => crianca.parentesco ? `${crianca.nome} · ${crianca.parentesco}` : crianca.nome).join(', ')}`
                            : registro.criancasNomes?.length
                            ? `Criança: ${registro.criancasNomes.join(', ')}`
                            : registroNaoCliente(registro) ? 'Não se aplica' : 'Sem criança informada'}
                          action={<span className="shrink-0 rounded-md border border-sky-100 bg-white/70 px-3 py-2 text-right">
                            <span className="block text-[10px] font-bold uppercase tracking-wide text-sky-700">{registroNaoCliente(registro) ? 'Tipo' : 'Situação da Venda'}</span>
                            {registro.resultadoAtendimento === 'negociacao' && <p className="text-xs font-semibold text-slate-600">Resultado da visita original</p>}
                            <Badge tone={registroNaoCliente(registro) ? 'neutral' : situacaoVendaRegistro(registro.resultadoAtendimento).tone}>{registroNaoCliente(registro) ? 'Não cliente' : situacaoVendaRegistro(registro.resultadoAtendimento).label}</Badge>
                            {registro.resultadoAtendimento === 'negociacao' && <SituacaoAtualNegociacao resumo={estadosNegociacoes.resumos[registro.id]} erro={estadosNegociacoes.erro} />}
                          </span>}
                        />
                        <CardContent className="space-y-3 pt-3">
                          {!!registro.essenciaisCorrespondencias?.length && <div className="rounded-xl border border-pink-200 bg-pink-50/60 p-3">
                            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-pink-800"><PackageCheck className="size-3.5" aria-hidden="true" />Produtos essenciais neste atendimento</p>
                            <div className="mt-2 flex flex-wrap gap-2">{registro.essenciaisCorrespondencias.map((item) => <span key={`${item.criancaId}:${item.produto}`} className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-white bg-white/80 px-2.5 py-1.5 text-sm text-slate-700"><strong>{item.criancaNome}</strong><span>· {item.produtoNome}</span><Badge tone={item.resposta === 'sim' ? 'success' : item.resposta === 'nao' ? 'danger' : 'neutral'}>{item.resposta === 'sim' ? 'Sim' : item.resposta === 'nao' ? 'Não' : 'Não informado'}</Badge></span>)}</div>
                          </div>}
                          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                            <div className={`rounded-xl border p-3 ${TONS_CARD_INFORMACOES.consultora.surface} ${TONS_CARD_INFORMACOES.consultora.border}`}>
                              <p className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide ${TONS_CARD_INFORMACOES.consultora.title}`}><UserRound className={`size-3.5 ${TONS_CARD_INFORMACOES.consultora.icon}`} aria-hidden="true" />Consultora do atendimento</p>
                              <p className="mt-1 font-semibold text-slate-900">{registro.consultoraNomeManual || 'Não informada'}</p>
                            </div>
                            {registro.resultadoAtendimento === 'sim' && registro.numeroLancamento !== null && (
                              <div className={`rounded-xl border p-3 ${TONS_CARD_INFORMACOES.lancamento.surface} ${TONS_CARD_INFORMACOES.lancamento.border}`}>
                                <p className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide ${TONS_CARD_INFORMACOES.lancamento.title}`}><ClipboardList className={`size-3.5 ${TONS_CARD_INFORMACOES.lancamento.icon}`} aria-hidden="true" />Lançamento</p>
                                <p className="mt-1 font-semibold text-slate-900">{registro.numeroLancamento}</p>
                              </div>
                            )}
                            <div className={`rounded-xl border p-3 ${registroSemTelefone(registro) ? 'border-destructive/30 bg-red-50/80' : `${TONS_CARD_INFORMACOES.telefone.surface} ${TONS_CARD_INFORMACOES.telefone.border}`}`}>
                              <p className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide ${registroSemTelefone(registro) ? 'text-destructive' : TONS_CARD_INFORMACOES.telefone.title}`}><Phone className={`size-3.5 ${registroSemTelefone(registro) ? '' : TONS_CARD_INFORMACOES.telefone.icon}`} aria-hidden="true" />Telefone da cliente</p>
                              <p className={`mt-1 font-semibold ${registroSemTelefone(registro) ? 'text-destructive' : 'text-slate-900'}`}>{registroNaoCliente(registro) ? 'Não se aplica' : registro.clienteTelefone || 'Sem telefone cadastrado'}</p>
                            </div>
                            <div className={`rounded-xl border p-3 ${TONS_CARD_INFORMACOES.departamento.surface} ${TONS_CARD_INFORMACOES.departamento.border}`}>
                              <p className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide ${TONS_CARD_INFORMACOES.departamento.title}`}><Heart className={`size-3.5 ${TONS_CARD_INFORMACOES.departamento.icon}`} aria-hidden="true" />Departamento de interesse</p>
                              <p className="mt-1 font-semibold text-slate-900">{registro.departamentos?.length ? registro.departamentos.map((item) => getDepartamentoLabel(item as DepartamentoInteresse)).join(', ') : 'Não informado'}</p>
                            </div>
                            <div className={`rounded-xl border p-3 ${TONS_CARD_INFORMACOES.observacoes.surface} ${TONS_CARD_INFORMACOES.observacoes.border}`}>
                              <p className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide ${TONS_CARD_INFORMACOES.observacoes.title}`}><ClipboardList className={`size-3.5 ${TONS_CARD_INFORMACOES.observacoes.icon}`} aria-hidden="true" />Observações</p>
                              <p className="mt-1 whitespace-pre-line font-semibold text-slate-900">{registro.observacoes || 'Sem observações'}</p>
                            </div>
                            <div className={`rounded-xl border p-3 ${TONS_CARD_INFORMACOES.data.surface} ${TONS_CARD_INFORMACOES.data.border}`}>
                              <p className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide ${TONS_CARD_INFORMACOES.data.title}`}><CalendarDays className={`size-3.5 ${TONS_CARD_INFORMACOES.data.icon}`} aria-hidden="true" />Data do atendimento</p>
                              <p className="mt-1 font-semibold text-slate-900">{formatarData(registro.iniciadoEm ?? null)}</p>
                            </div>
                          </div>
                        </CardContent>
                      </button>
                      <div className={`grid gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-3 ${registro.resultadoAtendimento === 'negociacao' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => void verAtendimento(registro.id)}
                          disabled={carregandoDetalhe}
                          size="lg"
                          className="w-full"
                        >
                          <Eye className="size-4" aria-hidden="true" />
                          Ver atendimento
                        </Button>
                        {registro.resultadoAtendimento === 'negociacao' && <NegociacoesPanel situacaoAtual={estadosNegociacoes.resumos[registro.id]?.situacao} origemId={registro.id} clienteId={registro.clienteId ?? undefined} triggerClassName="w-full min-w-0 whitespace-normal border border-blue-400 bg-blue-50 text-blue-700 hover:bg-blue-100" />}
                        <Button
                          type="button"
                          onClick={() => void editarAtendimentoCard(registro.id)}
                          disabled={!podeEditarRegistro || carregandoEdicaoId === registro.id}
                          size="lg"
                          className="w-full"
                        >
                          {carregandoEdicaoId === registro.id ? (
                            <>
                              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                              Carregando...
                            </>
                          ) : (
                            <>
                              <Pencil className="size-4" aria-hidden="true" />
                              Editar atendimento
                            </>
                          )}
                        </Button>
                      </div>
                    </Card>
                  ))}
                  {totalRegistros > TABLE_PAGE_SIZE && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-sm text-slate-600">
                      <span>Página {paginaRegistros} de {Math.ceil(totalRegistros / TABLE_PAGE_SIZE)}</span>
                      <div className="flex gap-2">
                        <Button type="button" variant="secondary" size="sm" disabled={carregando || paginaRegistros === 1} onClick={() => void carregarRegistros({ page: paginaRegistros - 1 })}>Anterior</Button>
                        <Button type="button" variant="secondary" size="sm" disabled={carregando || paginaRegistros >= Math.ceil(totalRegistros / TABLE_PAGE_SIZE)} onClick={() => void carregarRegistros({ page: paginaRegistros + 1 })}>Próxima</Button>
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            <DetalhesAtendimentoDialog
                          open={detalheAberto}
                          onOpenChange={setDetalheAberto}
                          detalhe={selecionado}
                          carregando={carregandoDetalhe}
                          erro={erroDetalhe}
                          resumoCarregamento={resumoCarregamento}
                          unidadeNome={resumoSelecionado?.unidadeNome}
                          onEditar={abrirEdicao}
                          onHistoricoCliente={() => abrirHistoricoClienteSelecionada()}
                          mensagemEdicao={mensagemEdicao}
                          edicaoAberta={edicaoAberta}
                        />
          </div>
        </TabsContent>

        <TabsContent value="rascunhos"><FilterPanel dirty={filtrosRascunhos.dirty} applyDisabled={carregandoRascunhos} onApply={() => { filtrosRascunhos.apply(); void carregarRascunhos(1, filtrosRascunhos.draft) }} onClear={() => { filtrosRascunhos.clear(); void carregarRascunhos(1, { ...FILTROS_ADICIONAIS, clienteNome: '', consultora: '', unidadeId: '' }) }}>
                <FilterFieldGroup label="Cliente, consultora e filial" icon={<UserRound />} description="Quem foi atendida, quem atendeu e em qual filial.">
                  <FormField id="rascunho-cliente" label="Cliente ou cadastro pendente">{props => <Input {...props} value={filtrosRascunhos.draft.clienteNome} onChange={e => filtrosRascunhos.setField('clienteNome', e.target.value)} />}</FormField>
                  <FormField id="rascunho-consultora" label="Consultora do atendimento">{props => <Select value={filtrosRascunhos.draft.consultora || 'all'} onValueChange={v => filtrosRascunhos.setField('consultora', v === 'all' ? '' : v)}><SelectTrigger {...props} className="w-full min-w-0"><SelectValue placeholder="Todas" /></SelectTrigger><SelectContent><SelectItem value="all">Todas</SelectItem>{consultorasRascunhos.map(o => <SelectItem key={o.nome} value={o.nome}>{o.nome}</SelectItem>)}</SelectContent></Select>}</FormField>
                  <FormField id="rascunho-filial" label="Filial">{props => <Select value={filtrosRascunhos.draft.unidadeId || 'all'} onValueChange={v => filtrosRascunhos.setField('unidadeId', v === 'all' ? '' : v)}><SelectTrigger {...props} className="w-full min-w-0"><SelectValue placeholder="Todas" /></SelectTrigger><SelectContent><SelectItem value="all">Todas</SelectItem>{contextoRascunhos?.unidadesPermitidas.map(o => <SelectItem key={o.id} value={o.id}>{o.nome}</SelectItem>)}</SelectContent></Select>}</FormField>
                </FilterFieldGroup>
                <FiltrosAdicionaisAtendimento rascunhos value={filtrosRascunhos.draft} onChange={(campo, valor) => filtrosRascunhos.setField(campo, valor)} />
              </FilterPanel>
          <Card>
            <CardHeader icon={<ClipboardList className="size-4" aria-hidden="true" />} title="Rascunhos em andamento" />
            <CardContent className="space-y-3">
              {carregandoRascunhos && (
                <div role="status" className="p-4 text-center">
                  <Spinner label="Carregando rascunhos" />
                </div>
              )}
              {erroRascunhos && <Alert tone="danger">{erroRascunhos}</Alert>}
              {!carregandoRascunhos && !erroRascunhos && rascunhos.length === 0 && (
                <EmptyState
                  icon={<ClipboardList className="size-5" aria-hidden="true" />}
                  title="Nenhum rascunho ativo"
                />
              )}
              <p className="text-sm text-muted-foreground">{resumoFiltros(filtrosRascunhos.applied, contextoRascunhos?.unidadesPermitidas ?? [])}</p>
              <p role="status" className="text-sm font-semibold">{totalRascunhos} rascunhos encontrados · Página {paginaRascunhos} de {Math.max(1, Math.ceil(totalRascunhos / TABLE_PAGE_SIZE))}</p>
              {!carregandoRascunhos && !erroRascunhos && rascunhos.map((rascunho) => {
                const unidade = contextoRascunhos?.unidadesPermitidas.find((item) => item.id === rascunho.unidadeId)
                return (
                  <Card key={rascunho.id} className="min-w-0 border-amber-300 p-4">
                    <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                      <p className="min-w-0 break-words text-base font-semibold text-slate-950">{nomeClienteRascunho(rascunho.clienteNome)}</p>{rascunho.clienteCadastroPendente && <Badge tone="neutral">Cadastro pendente</Badge>}
                      <Badge tone="warning">Rascunho</Badge>
                    </div>
                    <div className="mt-2 grid gap-1 text-sm text-slate-600">
                      <p><strong>Tipo:</strong> {rascunho.tipoAtendimento === 'nao_cliente' ? 'Não cliente' : rascunho.tipoAtendimento === 'cliente' ? 'Cliente' : 'Tipo não informado'}</p>
                      {rascunho.tipoAtendimento !== 'nao_cliente' && <p><strong>Telefone:</strong> {rascunho.clienteTelefone || 'Sem telefone'}</p>}
                      <p className="break-words">
                        <strong>Consultora do atendimento:</strong> <span className="font-medium text-slate-800">{nomeConsultoraRascunho(rascunho.consultoraNome)}</span>
                      </p>
                      <p className="break-words">
                        <strong>Filial:</strong> <span className="font-medium text-slate-800">{unidade?.nome ?? rascunho.unidadeId}</span>
                      </p>
                      <p><strong>Última atividade:</strong> {formatarData(rascunho.ultimaAtividadeEm)}</p>
                      <p><strong>Expira em:</strong> {diasRestantes(rascunho.expiraEm)} dias</p>
                    </div>
                    <Button
                      type="button"
                      onClick={() => { guardarPosicaoLista(); router.push(`/atendimento-presencial/prancheta?rascunho=${rascunho.id}`) }}
                      size="lg"
                      className="mt-3 w-full"
                    >
                      Continuar atendimento
                    </Button>
                  </Card>
                )
              })}
              <div className="flex justify-end gap-2"><Button variant="secondary" disabled={carregandoRascunhos || paginaRascunhos <= 1} onClick={() => void carregarRascunhos(paginaRascunhos - 1)}>Anterior</Button><Button variant="secondary" disabled={carregandoRascunhos || paginaRascunhos * TABLE_PAGE_SIZE >= totalRascunhos} onClick={() => void carregarRascunhos(paginaRascunhos + 1)}>Próxima</Button></div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <HistoricoClienteModal
        open={historicoAberto}
        onOpenChange={setHistoricoAberto}
        cliente={historicoCliente}
      />

      <Dialog open={edicaoAberta && podeEditarRegistro} onOpenChange={(open) => { if (!open) setEdicaoAberta(false) }}>
        <DialogContent className="w-[96vw] max-w-[96vw] max-h-[90dvh] sm:max-w-[80rem]">
          <DialogHeader
            title={
              <>
                Editar atendimento
                {selecionado?.cliente?.nome && <span className="ml-2 font-normal text-slate-500">- {selecionado.cliente.nome}</span>}
              </>
            }
            description={selecionado ? `Versao ${selecionado.atendimento.version}` : undefined}
          />

          <DialogBody className="space-y-4">
            {(carregandoDetalhe || !selecionado) && (
              <div role="status" className="p-4 text-center">
                <Spinner label="Carregando atendimento" />
              </div>
            )}

            {!carregandoDetalhe && selecionado && !selecionado.podeEditar && (
              <Alert tone="info">
                {selecionado.motivoBloqueio ?? 'Voce nao possui permissao para editar este atendimento.'}
              </Alert>
            )}

            {!carregandoDetalhe && selecionado && selecionado.podeEditar && fichaEdicao && (
              <>
                {mensagemEdicao && <Alert tone="success">{mensagemEdicao}</Alert>}
                {erroEdicao && <Alert tone="danger">{erroEdicao}</Alert>}
                {selecionado.atendimento.natureza === 'digital' && <Section title="Venda digital"><FormField id="digital-edicao-data" label="Data/hora da venda" required>{field => <Input {...field} type="datetime-local" step={1} value={metaDigital.data} onChange={e=>setMetaDigital({...metaDigital,data:e.target.value})} />}</FormField><FormField id="digital-edicao-canal" label="Canal" required>{field => <select {...field} value={metaDigital.canal} onChange={e=>setMetaDigital({...metaDigital,canal:e.target.value})}><option value="whatsapp">WhatsApp</option><option value="telefone">Telefone</option><option value="outro">Outro contato remoto</option></select>}</FormField>{metaDigital.canal === 'outro' && <FormField id="digital-edicao-outro" label="Qual canal?" required>{field => <Input {...field} value={metaDigital.outro} onChange={e=>setMetaDigital({...metaDigital,outro:e.target.value})} />}</FormField>}<FormField id="digital-edicao-motivo" label="Motivo da correção" required>{field => <Textarea {...field} value={motivoDigital} onChange={e=>setMotivoDigital(e.target.value)} />}</FormField></Section>}

                <div className="grid gap-1 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm">
                  <p className="text-xs font-bold uppercase text-slate-500">Somente leitura</p>
                  <p>{selecionadoNaoCliente ? 'Não cliente' : `Cliente: ${selecionado.cliente?.nome ?? 'Cliente nao localizada'}`}</p>
                  <p>Unidade: {resumoSelecionado?.unidadeNome ?? selecionado.atendimento.unidadeId}</p>
                  <p>Consultora do atendimento: {selecionado.atendimento.consultoraNomeManual ?? 'Não informada'}</p>

                </div>

                <Section title="Dados da ficha" tone="section-1" collapsible>
                <Section title="Identificação e crianças" variant="subsection" collapsible>
                <FormField id="edicao-consultora-nome" label="Consultora do atendimento">
                  {(field) => (
                    <Input
                      {...field}
                      value={fichaEdicao.consultoraNome ?? ''}
                      onChange={(event) => atualizarFichaEdicao((atual) => ({ ...atual, consultoraNome: event.target.value.toLocaleUpperCase('pt-BR') }))}
                      onBlur={(event) => atualizarFichaEdicao((atual) => ({ ...atual, consultoraNome: normalizarNomeConsultora(event.target.value) }))}
                      maxLength={FICHA_CONSULTORA_NOME_MAX_CHARS}
                      placeholder="Digite o nome da consultora"
                    />
                  )}
                </FormField>

                {!selecionadoNaoCliente && <div className="grid gap-3">
                  <p className="text-sm font-semibold text-slate-800">Criancas</p>
                  {fichaEdicao.criancas.map((crianca) => (
                    <Card key={crianca.id} className="p-3">
                      <div className="grid gap-3">
                        <FormField id={`edicao-situacao-${crianca.id}`} label="Situacao">
                          {(field) => (
                            <Select
                              value={crianca.situacao}
                              onValueChange={(value) => atualizarCriancaEdicao(crianca.id, {
                                situacao: value as SituacaoCrianca,
                                presenteJaNasceu: undefined,
                                dataPrevistaNascimento: undefined,
                                idadeUnidade: undefined,
                                idadeValor: undefined,
                              })}
                            >
                              <SelectTrigger id={field.id}><SelectValue placeholder="Selecione a situacao" /></SelectTrigger>
                              <SelectContent position="popper" className="max-h-60">
                                {SITUACOES_CRIANCA.map((item) => <SelectItem key={item.chave} value={item.chave}>{item.label}</SelectItem>)}
                              </SelectContent>
                            </Select>
                          )}
                        </FormField>
                        {crianca.situacao === 'presente_outra_pessoa' && <FormField id={`edicao-presente-nasceu-${crianca.id}`} label="Já nasceu?" required>{(field)=><div {...field} className="flex gap-2">{[true,false].map((nasceu)=><OpcaoButton key={String(nasceu)} selected={crianca.presenteJaNasceu===nasceu} onClick={()=>atualizarCriancaEdicao(crianca.id,{presenteJaNasceu:nasceu,idadeUnidade:undefined,idadeValor:undefined,dataPrevistaNascimento:undefined})}>{nasceu?'Sim':'Não'}</OpcaoButton>)}</div>}</FormField>}
                        {(crianca.situacao === 'gestacao' || (crianca.situacao === 'presente_outra_pessoa' && crianca.presenteJaNasceu === false)) && (
                          <FormField id={`edicao-data-prevista-${crianca.id}`} label="Data prevista de nascimento">
                            {(field) => (
                              <DateField
                                {...field}
                                value={dataPrevistaEdicaoInputs[crianca.id] ?? formatarDataISOParaInput(crianca.dataPrevistaNascimento)}
                                onChange={(display) => atualizarDataPrevistaEdicao(crianca.id, display)}
                              />
                            )}
                          </FormField>
                        )}
                        {criancaJaNasceu(crianca) && (
                          <div className="grid gap-2">
                            <div className="grid grid-cols-2 gap-2">
                              {(['meses', 'anos'] as UnidadeIdadeCrianca[]).map((unidade) => (
                                <OpcaoButton key={unidade} selected={crianca.idadeUnidade === unidade} onClick={() => atualizarCriancaEdicao(crianca.id, { idadeUnidade: unidade, idadeValor: undefined })}>
                                  {unidade === 'meses' ? 'Meses' : 'Anos'}
                                </OpcaoButton>
                              ))}
                            </div>
                            {crianca.idadeUnidade && (
                              <div className="grid grid-cols-4 gap-2">
                                {Array.from({ length: crianca.idadeUnidade === 'meses' ? 11 : 6 }, (_, i) => i + 1).map((valor) => (
                                  <OpcaoButton key={valor} selected={crianca.idadeValor === valor} onClick={() => atualizarCriancaEdicao(crianca.id, { idadeValor: valor })} className="text-center">
                                    {valor}
                                  </OpcaoButton>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                        <FormField id={`edicao-nome-crianca-${crianca.id}`} label="Nome da crianca" helper="Opcional">
                          {(field) => (
                            <Input
                              {...field}
                              value={crianca.nome ?? ''}
                              disabled={crianca.nomeNaoInformado}
                              onChange={(event) => atualizarCriancaEdicao(crianca.id, { nome: limparNomeCriancaDigitacao(event.target.value), nomeNaoInformado: false })}
                              placeholder="Nome da crianca"
                            />
                          )}
                        </FormField>
                        <label className="flex min-h-10 items-center gap-3 rounded-md border border-input bg-input-background px-3 text-sm font-semibold text-slate-700">
                          <input
                            type="checkbox"
                            checked={crianca.nomeNaoInformado === true}
                            onChange={(event) => atualizarCriancaEdicao(crianca.id, event.target.checked ? { nome: undefined, nomeNaoInformado: true } : { nomeNaoInformado: false })}
                            className="h-4 w-4"
                          />
                          Nao sabe o nome ainda
                        </label>
                        <FormField id={`edicao-sexo-${crianca.id}`} label="Sexo" helper="Opcional">
                          {(field) => (
                            <Select
                              value={crianca.sexo ?? 'nao_informado'}
                              onValueChange={(value) => atualizarCriancaEdicao(crianca.id, { sexo: value === 'nao_informado' ? undefined : value as SexoCrianca })}
                            >
                              <SelectTrigger id={field.id}><SelectValue placeholder="Sexo nao informado" /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="nao_informado">Sexo nao informado</SelectItem>
                                {SEXOS_CRIANCA.map((item) => <SelectItem key={item.chave} value={item.chave}>{item.label}</SelectItem>)}
                              </SelectContent>
                            </Select>
                          )}
                        </FormField>
                        {fichaEdicao.criancas.length > 1 && (
                          <Button type="button" variant="secondary" onClick={() => removerCriancaEdicao(crianca.id)}>
                            Remover crianca
                          </Button>
                        )}
                      </div>
                    </Card>
                  ))}
                  <Button type="button" variant="secondary" onClick={adicionarCriancaEdicao}>
                    <Plus className="size-4" aria-hidden="true" />
                    Adicionar crianca
                  </Button>
                </div>}
                </Section>

                {!selecionadoNaoCliente && <>
                <Section title="Necessidades" variant="subsection" collapsible>
                <div>
                  <p className="text-sm font-semibold text-slate-800">Departamentos</p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {DEPARTAMENTOS_INTERESSE.map((item) => (
                      <OpcaoButton key={item.chave} selected={fichaEdicao.departamentos.includes(item.chave)} onClick={() => alternarDepartamentoEdicao(item.chave)}>
                        {item.label}
                      </OpcaoButton>
                    ))}
                  </div>
                </div>

                </Section>

                {(ESSENCIAIS_HABILITADOS || fichaEdicao.versaoEssenciais === 1) && <ProdutosEssenciais
                  criancas={fichaEdicao.criancas}
                  respostas={fichaEdicao.essenciais ?? {}}
                  anteriores={{}}
                  hoje={dataAtendimentoLocal(selecionado?.atendimento.iniciadoEm)}
                  carregando={false}
                  erro={null}
                  tentar={() => {}}
                  responder={responderEssencialEdicao}
                  interesses={fichaEdicao.produtosInteresse}
                  adicionar={adicionarEssencialAoInteresseEdicao}
                  confirmarFase={() => {}}
                  historico={abrirHistoricoClienteSelecionada}
                  confirmacoes={confirmacoesEssenciaisEdicao}
                  fasesRegistradas={fasesEssenciaisEdicao}
                  semColetaPorCrianca={coletasEssenciaisEdicao}
                  edicaoHistorica
                  descricaoExpandida={fichaEdicao.versaoEssenciais === 1 ? 'Respostas registradas neste atendimento.' : 'Produtos essenciais não foram coletados nesta ocasião.'}
                />}

                <ListaEnxovalDialog />

                <Section title="Produtos" variant="subsection" collapsible>
                  {(PRODUTOS_V2_HABILITADOS || fichaEdicao.versaoProdutos === 2) ? <ProdutosAtendimento ficha={fichaEdicao} atualizar={atualizarFichaEdicao} digitado={produtoEdicaoDigitado} setDigitado={setProdutoEdicaoDigitado} /> : <>
                  <p className="text-sm font-semibold text-slate-800">Produtos de interesse</p>
                  <div className="mt-2 flex gap-2">
                    <Input
                      value={produtoEdicaoDigitado}
                      onChange={(event) => setProdutoEdicaoDigitado(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault()
                          adicionarProdutoEdicao()
                        }
                      }}
                      className="flex-1"
                      maxLength={FICHA_PRODUTO_MAX_CHARS}
                    />
                    <Button type="button" onClick={adicionarProdutoEdicao}>
                      <Plus className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {fichaEdicao.produtosInteresse.map((produto) => (
                      <button key={descricaoProduto(produto)} type="button" onClick={() => atualizarFichaEdicao((atual) => ({ ...atual, produtosInteresse: atual.produtosInteresse.filter((item) => item !== produto) }))} className="inline-flex min-h-10 items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-700">
                        {descricaoProduto(produto)}
                        <X className="size-4" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                  </>}
                </Section>

                <Section title="Resultado e condições" variant="subsection" collapsible>
                <Alert tone="info">Este é o resultado da visita original. Para registrar uma compra posterior ou encerrar uma negociação, use a atualização comercial.</Alert>
                {selecionado && <NegociacoesPanel situacaoAtual={estadosNegociacoes.resumos[selecionado.atendimento.id]?.situacao} clienteId={selecionado.atendimento.clienteId ?? undefined} origemId={selecionado.atendimento.resultadoAtendimento === 'negociacao' ? selecionado.atendimento.id : undefined} vendaId={selecionado.atendimento.resultadoAtendimento === 'sim' ? selecionado.atendimento.id : undefined} />}
                {!corrigirResultado && <div className="my-3 rounded-xl border border-sky-200 bg-sky-50 p-4"><p className="text-lg font-bold">{situacaoVendaRegistro(fichaEdicao.resultadoAtendimento).label}</p><Button variant="secondary" onClick={() => setCorrigirResultado(true)}>Corrigir resultado registrado</Button></div>}
                <div>
                  <AvisoProdutosVendidos ficha={fichaEdicao} />
                  <p className="text-sm font-semibold text-slate-800">Resultado</p>
                  <div className={corrigirResultado ? 'mt-2 grid gap-2' : 'hidden'}>
                    {SITUACOES_VENDA.map((item) => (
                      <OpcaoButton key={item.chave} selected={fichaEdicao.resultadoAtendimento === item.chave} onClick={() => {
                        if (item.chave !== 'sim') setNumeroLancamentoEdicao('')
                        atualizarFichaEdicao((atual) => ({ ...atual, resultadoAtendimento: item.chave as ResultadoAtendimento,
                          ...(atual.resultadoAtendimento !== item.chave ? { motivosResultado: [], lojasMotivos: undefined, motivoOutro: undefined, viradaCartaoDia: undefined, viradaCartaoMes: undefined } : {}) }))
                      }}>
                        {item.label}
                      </OpcaoButton>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-sm font-semibold text-slate-800">Motivos</p>
                  <div className="mt-3 grid gap-4">
                    {motivosParaEdicao(fichaEdicao).map(motivo => <OpcaoButton key={motivo.chave} selected={fichaEdicao.motivosResultado.includes(motivo.chave)} onClick={() => alternarMotivoEdicao(motivo.chave)}>{motivo.label}</OpcaoButton>)}
                  </div>
                </div>

                {MOTIVOS_LOJA.filter(motivo => fichaEdicao.motivosResultado.includes(motivo)).map(motivo => <FormField key={motivo} id={'edicao-loja-' + motivo} label={motivo === 'outra_loja_fisica' ? 'Nome da loja física' : 'Nome da loja na internet'} helper="Opcional">{field => <Input {...field} maxLength={120} value={fichaEdicao.lojasMotivos?.[motivo] ?? ''} onChange={event => atualizarFichaEdicao(atual => ({ ...atual, lojasMotivos: { ...atual.lojasMotivos, [motivo]: event.target.value } }))} />}</FormField>)}
                {fichaEdicao.motivosResultado.includes('virada_cartao') && (
                  <ViradaCartaoField
                    id="edicao-virada-cartao"
                    value={viradaCartaoEdicaoInput}
                    onChange={atualizarViradaCartaoEdicao}
                    error={mostrarErroViradaCartaoEdicao ? validarViradaCartaoInput(viradaCartaoEdicaoInput) : undefined}
                  />
                )}

                {fichaEdicao.motivosResultado.includes('outro') && (
                  <FormField id="edicao-motivo-outro" label="Complemento de Outro">
                    {(field) => (
                      <Input
                        {...field}
                        value={fichaEdicao.motivoOutro ?? ''}
                        onChange={(event) => atualizarFichaEdicao((atual) => ({ ...atual, motivoOutro: event.target.value }))}
                        maxLength={120}
                      />
                    )}
                  </FormField>
                )}
                </Section>

                </>}
                {selecionadoNaoCliente && (
                  <>
                  <FormField id="edicao-motivo-visita" label="Motivo da visita">
                    {(field) => (
                      <Select value={fichaEdicao.motivoVisita} onValueChange={(value) => atualizarFichaEdicao((atual) => ({ ...atual, motivoVisita: value as FichaDadosRascunho['motivoVisita'], motivoVisitaOutro: value === 'outros' ? atual.motivoVisitaOutro : undefined }))}>
                        <SelectTrigger id={field.id} className="w-full"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {MOTIVOS_VISITA.map((item) => <SelectItem key={item.chave} value={item.chave}>{item.label}</SelectItem>)}
                          {fichaEdicao.motivoVisita && !MOTIVOS_VISITA.some(item => item.chave === fichaEdicao.motivoVisita) && <SelectItem value={fichaEdicao.motivoVisita}>{getMotivoVisitaLabel(fichaEdicao.motivoVisita)} (histórico)</SelectItem>}
                        </SelectContent>
                      </Select>
                    )}
                  </FormField>
                  {fichaEdicao.motivoVisita === 'outros' && (
                    <FormField id="edicao-motivo-visita-outro" label="Descreva o motivo" required helper="Apenas letras e espaços, até 30 caracteres." error={erroEdicao === MENSAGEM_MOTIVO_VISITA_OUTRO ? erroEdicao : undefined}>
                      {(field) => (
                        <Input
                          {...field}
                          value={fichaEdicao.motivoVisitaOutro ?? ''}
                          maxLength={MOTIVO_VISITA_OUTRO_MAX_CHARS}
                          placeholder="Exemplo: entrega de amostra"
                          onChange={(event) => {
                            const texto = filtrarTextoMotivoVisitaOutro(event.target.value)
                            atualizarFichaEdicao((atual) => ({ ...atual, motivoVisitaOutro: texto }))
                          }}
                          onBlur={(event) => atualizarFichaEdicao((atual) => ({ ...atual, motivoVisitaOutro: normalizarMotivoVisitaOutro(event.target.value) }))}
                        />
                      )}
                    </FormField>
                  )}
                  </>
                )}
                <Section title="Observações" variant="subsection" collapsible>
                {fichaEdicao.versaoFluxo === 2 && !selecionadoNaoCliente && (
                  <FormField id="edicao-observacao-nao-fechamento" label="Observação de não fechamento" helper="Opcional, até 300 caracteres">
                    {(field) => <Textarea {...field} value={fichaEdicao.observacaoNaoFechamento ?? ''} onChange={(event) => atualizarFichaEdicao((atual) => ({ ...atual, observacaoNaoFechamento: event.target.value }))} />}
                  </FormField>
                )}
                <FormField id="edicao-observacoes" label="Observacoes">
                  {(field) => (
                    <Textarea
                      {...field}
                      value={fichaEdicao.observacoes ?? ''}
                      onChange={(event) => atualizarFichaEdicao((atual) => ({ ...atual, observacoes: event.target.value }))}
                      className="min-h-32"
                      maxLength={FICHA_OBSERVACOES_MAX_CHARS}
                    />
                  )}
                </FormField>

                {fichaEdicao.resultadoAtendimento === 'sim' && (
                  <FormField id="edicao-numero-lancamento" label="Numero do lancamento">
                    {(field) => (
                      <Input
                        {...field}
                        value={numeroLancamentoEdicao}
                        onChange={(event) => setNumeroLancamentoEdicao(event.target.value.replace(/\D/g, '').slice(0, 6))}
                        inputMode="numeric"
                      />
                    )}
                  </FormField>
                )}
                </Section>

                </Section>
                <Button type="button" onClick={salvarEdicao} loading={salvandoEdicao} className="w-full">
                  <Save className="size-4" aria-hidden="true" />
                  {salvandoEdicao ? 'Salvando...' : 'Salvar edicao'}
                </Button>
              </>
            )}
          </DialogBody>
        </DialogContent>
      </Dialog>
    </PageContainer>
  )
}
