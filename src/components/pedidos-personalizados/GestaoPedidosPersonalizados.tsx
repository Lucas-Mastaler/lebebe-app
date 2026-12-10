'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import Link from 'next/link'
import { ArrowRight, Ban, CalendarRange, CheckCircle2, ChevronLeft, ChevronRight, ClipboardList, Clock, Eye, Loader2, PackageCheck, Pencil, RefreshCw, ShoppingBag, SlidersHorizontal, UserSearch } from 'lucide-react'
import { toast } from 'sonner'
import {
  Alert,
  Badge,
  Button,
  Card,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  EmptyState,
  FilterFieldGroup,
  FilterPanel,
  FormField,
  Input,
  ResponsiveTable,
  Section,
  Spinner,
  Textarea,
} from '@/components/design-system'
import type { BadgeProps } from '@/components/design-system'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { CardTapete } from './CardTapete'
import { AnexosTapete } from './AnexosTapete'
import { AnexosGestaoDecorisi } from './AnexosGestaoDecorisi'
import { PreviaMensagem } from './PreviaMensagem'
import { FormularioLebebeExclusive, paginasVisiveisLebebeExclusive } from './FormularioLebebeExclusive'
import { aplicarMascaraTelefoneBR, formatarTelefone } from '@/lib/atendimento-presencial/telefone'
import {
  destinosPermitidosStatus,
  decorisiDispensaLayout,
  operacoesAnexoGestao,
  permiteEdicaoAdministrativa,
  permiteEdicaoComercial,
  permiteEdicaoProdutos,
  permiteVerAvancoStatus,
  podeCancelarPedido,
} from '@/lib/pedidos-personalizados/status-fluxo'
import { deveExibirCustoInterno } from '@/lib/auth/custo-interno'
import type { ChavePermissao } from '@/lib/auth/permissoes-app'
import { usePermissoes } from '@/lib/hooks/usePermissoes'
import { TIPO_TAPETE_PARA_EXIBICAO } from '@/lib/pedidos-personalizados'
import type { StatusPedidoPersonalizado } from '@/lib/pedidos-personalizados'
import {
  adicionarTapete,
  avaliarFormulario,
  carregarOpcoesNovoPedido,
  enviarAnexoGestao,
  moverItem,
  problemasPorCampo,
  removerAnexoGestaoApi,
  removerTapete,
  solicitarUrlAnexo,
  substituirAnexoGestao,
  validarArquivoAnexo,
} from './novo-pedido-modelo'
import type { AnexoFormulario, EstadoNovoPedido, OpcoesNovoPedido, TapeteFormulario } from './novo-pedido-modelo'
import {
  FILTROS_VAZIOS,
  adicionarObservacaoGestao,
  atualizarAdministrativoGestao,
  atualizarComercialGestao,
  atualizarProdutosGestao,
  carregarDetalheGestao,
  contarPedidosGestaoPorStatus,
  detalheParaAdministrativo,
  detalheParaFormulario,
  deveExibirAcaoProdutoSgi,
  gerarResumoFornecedorDetalhe,
  gerarResumoRascunhoDetalhe,
  listarPedidosGestao,
  mensagemErroGestao,
  payloadAtualizacaoAdministrativa,
  payloadAtualizacaoComercial,
  payloadAtualizacaoProdutos,
  camposComerciaisPendentesTransicao,
  errosCamposTransicao,
  renomeacaoProdutoSgiEstaPendente,
  renomeacaoProdutoSgiFoiConcluida,
  solicitarProdutoSgiGestao,
  transicionarStatusGestao,
  validarAdministrativo,
} from './gestao-modelo'
import type { ContagensStatusGestao, ErrosAdministrativos, EstadoAdministrativo, EstadoTransicaoGestao, FiltrosGestao, PaginaPedidos, PedidoDetalhe, ProdutoExclusiveDetalhe, TapeteDetalhe } from './gestao-modelo'
import { dataOperacionalBrasil } from '@/lib/pedidos-personalizados/prazo'
import { iniciarPollingPedidos, reconciliarProdutoSgi } from './polling-pedidos'

function formatarData(valor: string) {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(valor))
}

function dataIsoParaExibicao(valor: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor)
  return match ? `${match[3]}/${match[2]}/${match[1]}` : valor
}

function formatarArea(valor: number) {
  return `${(valor / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`
}

function moedaCentavos(centavos: string) {
  return (Number(centavos) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function centavosTexto(valor: unknown) {
  if (typeof valor !== 'string' || !/^\d+(\.\d+)?$/.test(valor)) return null
  const numero = Number(valor)
  return Number.isFinite(numero) ? String(Math.round(numero)) : null
}

function linhaCotacaoDecorisi(cotacao: PedidoDetalhe['cotacaoDecorisi'], itemId: string) {
  for (const entrada of cotacao?.itens ?? []) {
    if (!entrada || typeof entrada !== 'object') continue
    const linha = entrada as { itemId?: unknown; subtotalCentavos?: unknown; quantidade?: unknown }
    if (linha.itemId === itemId) return linha
  }
  return null
}

function subtotalGestaoDecorisi(item: { id: string; snapshotComercial: Record<string, unknown> | null }, cotacao: PedidoDetalhe['cotacaoDecorisi']) {
  const congelado = centavosTexto(item.snapshotComercial?.subtotalCentavos)
  const centavos = congelado ?? centavosTexto(linhaCotacaoDecorisi(cotacao, item.id)?.subtotalCentavos)
  if (!centavos) return { valor: 'Cotação atual não congelada', aviso: null as string | null }
  return { valor: moedaCentavos(centavos), aviso: congelado ? null : 'Estimativa da cotação atual, ainda não congelada.' }
}

function quantidadeGestaoDecorisi(item: { id: string; snapshotComercial: Record<string, unknown> | null }, cotacao: PedidoDetalhe['cotacaoDecorisi']) {
  const congelada = typeof item.snapshotComercial?.quantidade === 'string' ? item.snapshotComercial.quantidade : null
  const viva = linhaCotacaoDecorisi(cotacao, item.id)?.quantidade
  const quantidade = congelada ?? (typeof viva === 'string' ? viva : null)
  return quantidade ? quantidade.replace('.', ',') : '—'
}

function erroStatus(error: unknown) {
  return typeof error === 'object' && error !== null && 'status' in error ? Number((error as { status: unknown }).status) : null
}

type TomStatus = NonNullable<BadgeProps['tone']>

/** Vocabulário semântico oficial (STA=A) — cada status de negócio escolhe o tom mais compatível com seu significado real; o Design System não conhece a regra, só resolve a cor final. */
function tomStatus(status: string): TomStatus {
  if (status === 'CANCELADO') return 'danger'
  if (status === 'RECEBIDO') return 'success'
  if (status === 'EM PRODUÇÃO') return 'brand'
  if (status === 'AGUARDANDO APROVAÇÃO DO CLIENTE' || status === 'AGUARDANDO LAYOUT') return 'warning'
  if (status === 'VENDA FECHADA') return 'info'
  return 'neutral'
}

const CLASSES_CARTAO_POR_TOM: Record<TomStatus, string> = {
  neutral: 'border-slate-300 bg-slate-100 text-slate-700',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
  danger: 'border-red-200 bg-red-50 text-red-700',
  info: 'border-sky-200 bg-sky-50 text-sky-700',
  brand: 'border-primary/30 bg-primary/10 text-primary',
}

/** Reaproveita as classes de borda/fundo do tom do status para tingir o cabeçalho do card, sem duplicar o mapeamento. */
function tonsStatusCartao(status: string) {
  return CLASSES_CARTAO_POR_TOM[tomStatus(status)]
}

function formatarDataRecebimento(valor: string) {
  return dataIsoParaExibicao(valor)
}

/** SCROLL-BOUNDED-LIST (docs/design-system/components-e-patterns.md) — coleção potencialmente ilimitada dentro de um Dialog: altura própria (conteúdo + viewport) e scroll interno isolado, sem herdar o crescimento do Dialog. */
const CLASSE_LISTA_LIMITADA_ROLAVEL = 'max-h-[min(18rem,40dvh)] overflow-y-auto overscroll-contain pr-2'

function hojeIsoBrasil() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
}

function tomPrazo(situacao: string): TomStatus {
  if (situacao === 'ATRASADO') return 'danger'
  if (situacao === 'PRESTES A VENCER') return 'warning'
  return 'success'
}

function classePrazoBorda(situacao: string) {
  if (situacao === 'ATRASADO') return 'border-l-4 border-l-red-400'
  if (situacao === 'PRESTES A VENCER') return 'border-l-4 border-l-amber-400'
  return ''
}

/** Campos que "Editar dados comerciais" realmente envia — usado só para filtrar quais erros de
 * `avaliacaoEdicao` bloqueiam aquele botão (o payload dos dois fornecedores tem os mesmos campos). */
const CAMPOS_IDENTIFICACAO_COMERCIAL: readonly string[] = ['unidade', 'consultora', 'cliente', 'telefone', 'numeroLancamento']

function filtrosVazios(filtros: FiltrosGestao) {
  return Object.values(filtros).every((valor) => !valor)
}

function ChipStatus({
  rotulo,
  contagem,
  ativo,
  carregando,
  tom,
  onClick,
}: {
  rotulo: string
  contagem: number
  ativo: boolean
  carregando: boolean
  tom: TomStatus
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${CLASSES_CARTAO_POR_TOM[tom]} ${ativo ? 'ring-2 ring-primary ring-offset-1 ring-offset-white' : 'opacity-70 hover:opacity-100'}`}
    >
      {rotulo}
      <span className="font-mono text-[11px] font-bold tabular-nums">{carregando ? '···' : contagem}</span>
    </button>
  )
}

/** Degradê compartilhado por todo botão de avanço de status (card, gatilho dentro do pedido e confirmação no modal). */
const CLASSE_DEGRADE_AVANCO_STATUS = 'h-auto min-h-11 min-w-0 max-w-full whitespace-normal break-words border-0 bg-gradient-to-r from-primary to-emerald-500 bg-[length:135%_100%] bg-left py-2 text-center leading-snug text-white transition-[background-position] duration-300 hover:bg-right'

/**
 * Rótulo contextual reaproveitado tanto no atalho do card quanto no botão que abre o modal dentro do
 * pedido: `destinosPermitidosStatus` sempre lista o caminho "para frente" antes de Cancelado (ver
 * `status-fluxo.ts`), então o primeiro item da lista é sempre a próxima fase — usado como sugestão
 * padrão também dentro do modal (`montarEstadoTransicao`). O rótulo mostra sempre essa fase, nunca um
 * texto genérico; se o usuário quiser outra transição (ex. Cancelado), troca pelo campo Destino já
 * dentro do modal.
 */
function BotaoAvancoStatus({
  status,
  fornecedor,
  onClick,
  disabled,
  className,
  variant,
  podeVer = true,
  dispensaLayout = false,
}: {
  status: StatusPedidoPersonalizado
  fornecedor: { chave: string } | null | undefined
  onClick: () => void
  disabled?: boolean
  className?: string
  variant?: 'primary' | 'secondary'
  /** Regra de etapa compartilhada com a API; não substitui os demais gates de acesso. */
  dispensaLayout?: boolean
  podeVer?: boolean
}) {
  const destinos = destinosPermitidosStatus(status, fornecedor?.chave as 'decorisi' | 'lebebe_exclusive' | 'moriah_tapetes', dispensaLayout)
    .filter((destino) => destino !== 'CANCELADO')
  if (destinos.length === 0 || !podeVer) return null
  const proximaFase = destinos[0]
  const classeDegrade = variant === 'secondary' ? '' : CLASSE_DEGRADE_AVANCO_STATUS
  return (
    <Button type="button" variant={variant ?? 'primary'} disabled={disabled} onClick={onClick} className={`${classeDegrade} ${className ?? ''}`}>
      Avançar para {proximaFase}
      <ArrowRight aria-hidden="true" />
    </Button>
  )
}

/** Ação de encerramento, separada do avanço normal — mesma regra/RPC/histórico de `CANCELADO` (ver `podeCancelarPedido`). */
function BotaoCancelarPedido({
  status,
  fornecedor,
  onClick,
  disabled,
  className,
}: {
  status: StatusPedidoPersonalizado
  fornecedor: { chave: string } | null | undefined
  onClick: () => void
  disabled?: boolean
  className?: string
}) {
  if (!podeCancelarPedido(status, fornecedor?.chave === 'lebebe_exclusive' ? 'lebebe_exclusive' : 'moriah_tapetes')) return null
  return (
    <Button type="button" variant="destructive" disabled={disabled} onClick={onClick} className={className}>
      <Ban aria-hidden="true" />Cancelar pedido
    </Button>
  )
}

function CampoAdministrativo({
  id,
  label,
  erro,
  className,
  children,
}: {
  id: string
  label: string
  erro?: string
  className?: string
  children: ReactNode
}) {
  return (
    <FormField id={id} label={label} error={erro} className={className}>
      {() => children}
    </FormField>
  )
}

export function GestaoPedidosPersonalizados() {
  const { acessoTotal: acessoTotalPermissoes, perfilChave, capacidades, loading: carregandoPermissoes, error: erroPermissoes } = usePermissoes({ modulo: 'pedidos_personalizados_gestao', rota: '/pedidos-personalizados' })
  const podeConsultar = !carregandoPermissoes && !erroPermissoes && capacidades['pedidos_personalizados_gestao.visualizar'] !== false
  const podeCapacidade = (chave: ChavePermissao) => podeConsultar && capacidades[chave] !== false
  const exibirCusto = podeCapacidade('financeiro.custos_visualizar') && deveExibirCustoInterno({
    loading: carregandoPermissoes,
    error: erroPermissoes,
    acessoTotal: acessoTotalPermissoes,
    perfilChave,
  })
  const podeAlterarStatus = podeCapacidade('pedidos_personalizados.status_alterar')
  const podeFecharDecorisi = podeCapacidade('pedidos_personalizados.decorisi_fechar')
  const podeVerAvancoStatus = useCallback(
    (status: StatusPedidoPersonalizado, fornecedor?: string) =>
      (status === 'RASCUNHO' && fornecedor === 'decorisi' ? podeFecharDecorisi : podeAlterarStatus)
      && permiteVerAvancoStatus(status, perfilChave, acessoTotalPermissoes),
    [perfilChave, acessoTotalPermissoes, podeAlterarStatus, podeFecharDecorisi]
  )
  const [opcoes, setOpcoes] = useState<OpcoesNovoPedido | null>(null)
  const [filtros, setFiltros] = useState<FiltrosGestao>(FILTROS_VAZIOS)
  const [filtrosAplicados, setFiltrosAplicados] = useState<FiltrosGestao>(FILTROS_VAZIOS)
  const [pagina, setPagina] = useState(1)
  const [resultado, setResultado] = useState<PaginaPedidos | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [contagens, setContagens] = useState<ContagensStatusGestao | null>(null)
  const [carregandoContagens, setCarregandoContagens] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [detalhe, setDetalhe] = useState<PedidoDetalhe | null>(null)
  const [carregandoDetalhe, setCarregandoDetalhe] = useState(false)
  const [editando, setEditando] = useState(false)
  const [editandoProdutos, setEditandoProdutos] = useState(false)
  const [editandoAdministrativo, setEditandoAdministrativo] = useState(false)
  const [administrativo, setAdministrativo] = useState<EstadoAdministrativo | null>(null)
  const [errosAdministrativos, setErrosAdministrativos] = useState<ErrosAdministrativos>({})
  const [conflitoAdministrativo, setConflitoAdministrativo] = useState(false)
  const [alterandoStatus, setAlterandoStatus] = useState(false)
  const [transicao, setTransicao] = useState<EstadoTransicaoGestao>({
    destino: '', numeroPedidoCompra: '', dataPedidoFornecedor: '', comprador: '', dataEntrega: '', dataRecebimento: '', justificativa: '',
  })
  const [numeroLancamentoTransicao, setNumeroLancamentoTransicao] = useState('')
  const [fechandoDecorisi, setFechandoDecorisi] = useState(false)
  const [numeroLancamentoDecorisi, setNumeroLancamentoDecorisi] = useState('')
  const [cotacaoDecorisiFechamento, setCotacaoDecorisiFechamento] = useState<(Record<string, unknown> & { completa: boolean; totalCentavos: string }) | null>(null)
  const [transicaoOrigemCard, setTransicaoOrigemCard] = useState(false)
  const [modoCancelamento, setModoCancelamento] = useState(false)
  const [produtoSgiOrigemCard, setProdutoSgiOrigemCard] = useState(false)
  const [formulario, setFormulario] = useState<EstadoNovoPedido | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [confirmandoProdutoSgi, setConfirmandoProdutoSgi] = useState(false)
  const [solicitandoProdutoSgi, setSolicitandoProdutoSgi] = useState(false)
  const [resumoCopiado, setResumoCopiado] = useState(false)
  const [operacaoAnexo, setOperacaoAnexo] = useState<{ chaveLocal: string; slot: 1 | 2; tipo: 'upload' | 'substituicao' | 'remocao' | 'abertura' } | null>(null)
  const [textoObservacao, setTextoObservacao] = useState('')
  const [enviandoObservacao, setEnviandoObservacao] = useState(false)
  const [erroObservacao, setErroObservacao] = useState<string | null>(null)
  const mutacaoRef = useRef(false)
  const detalheInicialRef = useRef(false)
  const renomeacoesPendentesRef = useRef(new Set<string>())
  const [produtosSgiAtualizadosNaSessao, setProdutosSgiAtualizadosNaSessao] = useState<Set<string>>(() => new Set())

  const registrarEstadoRenomeacao = useCallback((pedido: Pick<PedidoDetalhe, 'id' | 'fornecedor' | 'produtoSgi'>) => {
    if (pedido.fornecedor?.chave !== 'lebebe_exclusive') return

    if (renomeacaoProdutoSgiEstaPendente(pedido.produtoSgi)) {
      renomeacoesPendentesRef.current.add(pedido.id)
      return
    }

    if (pedido.produtoSgi?.statusRenomeacao === 'ERRO') {
      renomeacoesPendentesRef.current.delete(pedido.id)
      return
    }

    if (renomeacoesPendentesRef.current.delete(pedido.id) && renomeacaoProdutoSgiFoiConcluida(pedido.produtoSgi)) {
      setProdutosSgiAtualizadosNaSessao((atual) => {
        if (atual.has(pedido.id)) return atual
        return new Set(atual).add(pedido.id)
      })
    }
  }, [])

  const carregarLista = useCallback(async (signal?: AbortSignal) => {
    if (!podeConsultar) return
    setCarregando(true)
    setErro(null)
    try {
      const proximoResultado = await listarPedidosGestao(filtrosAplicados, pagina, signal)
      proximoResultado.itens.forEach(registrarEstadoRenomeacao)
      setResultado(proximoResultado)
    } catch (error) {
      if (signal?.aborted) return
      setErro(mensagemErroGestao(error))
    } finally {
      if (!signal?.aborted) setCarregando(false)
    }
  }, [filtrosAplicados, pagina, registrarEstadoRenomeacao, podeConsultar])

  useEffect(() => {
    if (!podeConsultar) return
    void carregarOpcoesNovoPedido().then(setOpcoes).catch((error) => setErro(mensagemErroGestao(error)))
  }, [podeConsultar])

  useEffect(() => {
    if (!podeConsultar || detalheInicialRef.current) return
    detalheInicialRef.current = true
    const pedidoId = new URLSearchParams(window.location.search).get('pedidoId')
    if (pedidoId) void abrirDetalhe(pedidoId)
  }, [podeConsultar])

  useEffect(() => {
    const controller = new AbortController()
    void carregarLista(controller.signal)
    return () => controller.abort()
  }, [carregarLista])

  useEffect(() => {
    if (!podeConsultar) return
    const listaPendente = resultado?.itens.some((item) => (
      item.produtoSgi?.status === 'PENDENTE'
      || item.produtoSgi?.status === 'PROCESSANDO'
      || renomeacaoProdutoSgiEstaPendente(item.produtoSgi)
    ))
    const detalhePendente = detalhe && (detalhe.produtoSgi?.status === 'PENDENTE'
      || detalhe.produtoSgi?.status === 'PROCESSANDO' || renomeacaoProdutoSgiEstaPendente(detalhe.produtoSgi))
    if (!listaPendente && !detalhePendente) return

    return iniciarPollingPedidos(async signal => {
      const listaAtualizada = listaPendente ? await listarPedidosGestao(filtrosAplicados, pagina, signal) : null
      if (signal.aborted) return
      const item = listaAtualizada?.itens.find(item => item.id === detalhe?.id)
      const emEdicao = editando || editandoProdutos || editandoAdministrativo || salvando || alterandoStatus
      // Concluir as leituras antes de publicar estado: setResultado reinicia o
      // efeito e abortaria um detalhe lento que ainda pertence a este ciclo.
      let pedido: PedidoDetalhe | null = null
      let falhaDetalhe = false
      if (detalhePendente && detalhe && !emEdicao && (!item || item.version !== detalhe.version)) {
        try { pedido = await carregarDetalheGestao(detalhe.id) }
        catch (error) {
          falhaDetalhe = true
          if (!signal.aborted) setErro(mensagemErroGestao(error))
        }
      }
      if (signal.aborted) return
      if (!falhaDetalhe) setErro(null)
      if (listaAtualizada) {
        listaAtualizada.itens.forEach(registrarEstadoRenomeacao)
        setResultado(listaAtualizada)
      }
      if (!detalhePendente || !detalhe) return
      if (item && (emEdicao || item.version === detalhe.version)) {
        registrarEstadoRenomeacao(item)
        setDetalhe(atual => reconciliarProdutoSgi(atual, item))
        if (detalhe.produtoSgi?.status !== 'CONCLUIDO' && item.produtoSgi?.status === 'CONCLUIDO') toast.success('Produto criado no SGI.')
        return
      }
      // Versão nova exige um retrato consistente antes da próxima operação.
      // Edição aberta conserva campos e versão para que o conflito seja explícito.
      if (!pedido) return
      registrarEstadoRenomeacao(pedido)
      setDetalhe(pedido)
      setFormulario(detalheParaFormulario(pedido))
      if (detalhe.produtoSgi?.status !== 'CONCLUIDO' && pedido.produtoSgi?.status === 'CONCLUIDO') toast.success('Produto criado no SGI.')
    }, error => setErro(mensagemErroGestao(error)))
  }, [podeConsultar, resultado, detalhe, filtrosAplicados, pagina, editando, editandoProdutos, editandoAdministrativo, salvando, alterandoStatus, registrarEstadoRenomeacao])

  const carregarContagens = useCallback(async (signal?: AbortSignal) => {
    if (!podeConsultar) return
    setCarregandoContagens(true)
    try {
      const dados = await contarPedidosGestaoPorStatus(filtrosAplicados, signal)
      setContagens(dados.contagens)
    } catch {
      if (signal?.aborted) return
    } finally {
      if (!signal?.aborted) setCarregandoContagens(false)
    }
    // Os contadores não dependem do status ativo (eles mostram todos os
    // status ao mesmo tempo); a lista de dependências ignora
    // filtrosAplicados.status de propósito, para não refazer a contagem só
    // porque o usuário trocou de chip.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    podeConsultar, filtrosAplicados.cliente, filtrosAplicados.consultora, filtrosAplicados.numeroLancamento,
    filtrosAplicados.unidade, filtrosAplicados.dataInicial, filtrosAplicados.dataFinal,
    filtrosAplicados.dataPedidoFornecedorInicial, filtrosAplicados.dataPedidoFornecedorFinal,
    filtrosAplicados.dataEntregaInicial, filtrosAplicados.dataEntregaFinal,
    filtrosAplicados.situacaoPrazo, filtrosAplicados.tipoTapete,
  ])

  useEffect(() => {
    const controller = new AbortController()
    void carregarContagens(controller.signal)
    return () => controller.abort()
  }, [carregarContagens])

  const telefoneLegadoNulo = detalhe?.telefone === null || detalhe?.telefone === undefined
  const avaliacaoEdicao = useMemo(() => {
    if (!formulario || !opcoes) return null
    const avaliacao = avaliarFormulario(formulario, opcoes)
    if (!telefoneLegadoNulo || formulario.telefone.trim()) return avaliacao
    const errosFiltrados = avaliacao.validacao.erros.filter(
      (item) => !(item.campo === 'telefone' && (item.codigo === 'TELEFONE_OBRIGATORIO' || item.codigo === 'TELEFONE_INVALIDO'))
    )
    return {
      validacao: { ...avaliacao.validacao, erros: errosFiltrados, valido: errosFiltrados.length === 0 },
      mensagem: avaliacao.mensagem,
    }
  }, [formulario, opcoes, telefoneLegadoNulo])
  // "Editar dados comerciais" e "Editar produtos" ficaram como ações independentes (cada uma com
  // sua rota/RPC própria); aqui só se decide se cada botão pode salvar, filtrando os erros do
  // mesmo `avaliacaoEdicao` pelo grupo de campos que a ação realmente envia.
  const errosComerciaisEdicao = useMemo(
    () => (avaliacaoEdicao?.validacao.erros ?? []).filter((item) => CAMPOS_IDENTIFICACAO_COMERCIAL.includes(item.campo)),
    [avaliacaoEdicao]
  )
  const errosProdutosEdicao = useMemo(
    () => (avaliacaoEdicao?.validacao.erros ?? []).filter((item) => item.campo.startsWith('tapetes')),
    [avaliacaoEdicao]
  )
  const resumoEmRascunho = detalhe?.status === 'RASCUNHO'
  const resumoFornecedor = useMemo(() => detalhe
    ? (resumoEmRascunho ? gerarResumoRascunhoDetalhe(detalhe) : gerarResumoFornecedorDetalhe(detalhe))
    : null, [detalhe, resumoEmRascunho])
  const exigeLancamentoNaTransicao = detalhe
    ? camposComerciaisPendentesTransicao(detalhe, transicao.destino).includes('numeroLancamento')
    : false
  const errosTransicao = useMemo(
    () => detalhe
      ? errosCamposTransicao(
          exigeLancamentoNaTransicao ? { ...detalhe, numeroLancamento: numeroLancamentoTransicao || null } : detalhe,
          transicao
        )
      : { destino: 'Pedido não carregado.' },
    [detalhe, transicao, exigeLancamentoNaTransicao, numeroLancamentoTransicao]
  )
  const pendenciasTransicao = Object.values(errosTransicao)
  const filtrosAlterados = useMemo(() => JSON.stringify(filtros) !== JSON.stringify(filtrosAplicados), [filtros, filtrosAplicados])

  async function copiarResumoFornecedor() {
    if (!resumoFornecedor) return
    try {
      await navigator.clipboard.writeText(resumoFornecedor)
      setResumoCopiado(true)
      toast.success('Resumo copiado para a área de transferência.')
      window.setTimeout(() => setResumoCopiado(false), 2000)
    } catch {
      toast.error('Não foi possível copiar o resumo.')
    }
  }

  function aplicarFiltros() {
    setPagina(1)
    setFiltrosAplicados({ ...filtros })
  }

  function limparFiltros() {
    setFiltros(FILTROS_VAZIOS)
    setFiltrosAplicados(FILTROS_VAZIOS)
    setPagina(1)
  }

  function aplicarFiltroStatusChip(status: '' | StatusPedidoPersonalizado) {
    setFiltros((atual) => ({ ...atual, status }))
    setFiltrosAplicados((atual) => ({ ...atual, status }))
    setPagina(1)
  }

  async function abrirDetalhe(id: string) {
    setCarregandoDetalhe(true)
    setErro(null)
    try {
      const pedido = await carregarDetalheGestao(id)
      registrarEstadoRenomeacao(pedido)
      setDetalhe(pedido)
      setFormulario(detalheParaFormulario(pedido))
      setAdministrativo(detalheParaAdministrativo(pedido))
      setEditando(false)
      setEditandoProdutos(false)
      setEditandoAdministrativo(false)
      setConflitoAdministrativo(false)
      setTransicaoOrigemCard(false)
    } catch (error) {
      toast.error(mensagemErroGestao(error))
    } finally {
      setCarregandoDetalhe(false)
    }
  }

  async function recarregarDetalhe() {
    if (!detalhe) return
    const pedido = await carregarDetalheGestao(detalhe.id)
    registrarEstadoRenomeacao(pedido)
    setDetalhe(pedido)
    setFormulario(detalheParaFormulario(pedido))
    setAdministrativo(detalheParaAdministrativo(pedido))
    setErrosAdministrativos({})
    setConflitoAdministrativo(false)
    return pedido
  }

  async function salvarComercial() {
    if (!podeCapacidade('pedidos_personalizados.comercial_editar')) { setErro('Acesso à operação não confirmado.'); return }
    if (!detalhe || !formulario || salvando) return
    if (errosComerciaisEdicao.length > 0) {
      toast.error('Revise os dados comerciais indicados.')
      return
    }
    setSalvando(true)
    try {
      await atualizarComercialGestao(detalhe.id, payloadAtualizacaoComercial(formulario, detalhe.version))
      await recarregarDetalhe()
      setEditando(false)
      await carregarLista()
      toast.success('Dados comerciais atualizados.')
    } catch (error) {
      toast.error(mensagemErroGestao(error))
      if (erroStatus(error) === 409) await recarregarDetalhe().catch(() => undefined)
    } finally {
      setSalvando(false)
    }
  }

  async function salvarProdutos() {
    if (!podeCapacidade('pedidos_personalizados.produtos_editar')) { setErro('Acesso à operação não confirmado.'); return }
    if (!detalhe || !formulario || salvando) return
    if (errosProdutosEdicao.length > 0) {
      toast.error('Revise os produtos indicados.')
      return
    }
    setSalvando(true)
    try {
      await atualizarProdutosGestao(detalhe.id, payloadAtualizacaoProdutos(formulario, detalhe.version))
      await recarregarDetalhe()
      setEditandoProdutos(false)
      await carregarLista()
      toast.success('Produtos atualizados.')
    } catch (error) {
      toast.error(mensagemErroGestao(error))
      if (erroStatus(error) === 409) await recarregarDetalhe().catch(() => undefined)
    } finally {
      setSalvando(false)
    }
  }

  async function salvarAdministrativo() {
    if (!podeCapacidade('pedidos_personalizados.administrativo_editar')) { setErro('Acesso à operação não confirmado.'); return }
    if (!detalhe || !administrativo || salvando) return
    const erros = validarAdministrativo(administrativo)
    setErrosAdministrativos(erros)
    if (Object.keys(erros).length > 0) {
      toast.error('Revise os dados administrativos indicados.')
      return
    }
    setSalvando(true)
    setConflitoAdministrativo(false)
    try {
      await atualizarAdministrativoGestao(
        detalhe.id,
        payloadAtualizacaoAdministrativa(detalhe, administrativo)
      )
      await recarregarDetalhe()
      setEditandoAdministrativo(false)
      await carregarLista()
      toast.success('Dados administrativos atualizados.')
    } catch (error) {
      if (erroStatus(error) === 409) setConflitoAdministrativo(true)
      toast.error(mensagemErroGestao(error))
    } finally {
      setSalvando(false)
    }
  }

  function montarEstadoTransicao(pedido: PedidoDetalhe): EstadoTransicaoGestao {
    const destino = destinosPermitidosStatus(
      pedido.status,
      pedido.fornecedor?.chave as 'decorisi' | 'lebebe_exclusive' | 'moriah_tapetes',
      decorisiDispensaLayout(pedido.decorisiItens ?? [])
    )[0] ?? ''
    return {
      destino,
      numeroPedidoCompra: pedido.numeroPedidoCompra ?? '',
      dataPedidoFornecedor: pedido.dataPedidoFornecedor ?? '',
      comprador: pedido.comprador ?? '',
      dataEntrega: pedido.dataEntrega ?? '',
      dataRecebimento: hojeIsoBrasil(),
      justificativa: '',
    }
  }

  /**
   * `destinoForcado` sustenta o botão dedicado "Cancelar pedido" (ver `BotaoCancelarPedido`): reaproveita
   * 100% do fluxo/estado/RPC de `transicionarStatusGestao` já usado pelo seletor genérico, só pré-seleciona
   * CANCELADO e liga `modoCancelamento` para o modal renderizar a confirmação enxuta (sem o seletor Destino).
   */
  function abrirTransicao(destinoForcado?: 'CANCELADO') {
    if (destinoForcado === 'CANCELADO' && !podeCapacidade('pedidos_personalizados.cancelar')) return
    if (!detalhe) return
    if (!destinoForcado && detalhe.fornecedor?.chave === 'decorisi' && detalhe.status === 'RASCUNHO') {
      void abrirFechamentoDecorisi(detalhe)
      return
    }
    const estado = montarEstadoTransicao(detalhe)
    setTransicao(destinoForcado ? { ...estado, destino: destinoForcado, justificativa: '' } : estado)
    setNumeroLancamentoTransicao(detalhe.numeroLancamento ?? '')
    setModoCancelamento(Boolean(destinoForcado))
    setAlterandoStatus(true)
  }

  async function abrirTransicaoPeloCard(id: string, destinoForcado?: 'CANCELADO') {
    if (destinoForcado === 'CANCELADO' && !podeCapacidade('pedidos_personalizados.cancelar')) return
    if (carregandoDetalhe) return
    setTransicaoOrigemCard(true)
    setModoCancelamento(Boolean(destinoForcado))
    setCarregandoDetalhe(true)
    setErro(null)
    try {
      const pedido = await carregarDetalheGestao(id)
      setDetalhe(pedido)
      setFormulario(detalheParaFormulario(pedido))
      setAdministrativo(detalheParaAdministrativo(pedido))
      setEditando(false)
      setEditandoProdutos(false)
      setEditandoAdministrativo(false)
      setConflitoAdministrativo(false)
      if (!destinoForcado && pedido.fornecedor?.chave === 'decorisi' && pedido.status === 'RASCUNHO') {
        setTransicaoOrigemCard(false)
        await abrirFechamentoDecorisi(pedido)
        return
      }
      const estado = montarEstadoTransicao(pedido)
      setTransicao(destinoForcado ? { ...estado, destino: destinoForcado, justificativa: '' } : estado)
      setNumeroLancamentoTransicao(pedido.numeroLancamento ?? '')
      setAlterandoStatus(true)
    } catch (error) {
      toast.error(mensagemErroGestao(error))
      setTransicaoOrigemCard(false)
      setModoCancelamento(false)
    } finally {
      setCarregandoDetalhe(false)
    }
  }

  async function abrirFechamentoDecorisi(pedido: PedidoDetalhe) {
    try {
      const response = await fetch(`/api/pedidos-personalizados/pedidos/${pedido.id}/cotacao`, { cache: 'no-store' })
      const body = await response.json() as { ok?: boolean; cotacao?: Record<string, unknown> & { completa?: boolean; totalCentavos?: string | null } }
      if (!response.ok || body.ok !== true || !body.cotacao || body.cotacao.completa !== true || typeof body.cotacao.totalCentavos !== 'string') {
        throw new Error('COTACAO_DECORISI_INCOMPLETA')
      }
      setCotacaoDecorisiFechamento(body.cotacao as Record<string, unknown> & { completa: boolean; totalCentavos: string })
      setNumeroLancamentoDecorisi(pedido.numeroLancamento ?? '')
      setFechandoDecorisi(true)
    } catch {
      toast.error('A cotação Decorisi está incompleta. Revise referências, medidas, anexos e preços antes de fechar a venda.')
    }
  }

  async function confirmarFechamentoDecorisi() {
    if (!podeCapacidade('pedidos_personalizados.decorisi_fechar')) { setErro('Acesso à operação não confirmado.'); return }
    if (!detalhe || !cotacaoDecorisiFechamento || !/^\d{1,6}$/.test(numeroLancamentoDecorisi) || salvando) return
    setSalvando(true)
    try {
      const response = await fetch(`/api/pedidos-personalizados/decorisi/pedidos/${detalhe.id}/fechar`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expectedVersion: detalhe.version, numeroLancamento: numeroLancamentoDecorisi, cotacaoConfirmada: cotacaoDecorisiFechamento }),
      })
      if (!response.ok) throw Object.assign(new Error('FECHAMENTO_DECORISI_FALHOU'), { status: response.status })
      await recarregarDetalhe()
      await carregarLista()
      setFechandoDecorisi(false)
      toast.success('Venda Decorisi fechada e preços congelados.')
    } catch (error) {
      toast.error(erroStatus(error) === 409 ? 'A cotação ou a versão mudou. Recarregue o pedido antes de fechar.' : 'Não foi possível fechar a venda Decorisi.')
    } finally {
      setSalvando(false)
    }
  }

  function fecharTransicao() {
    setAlterandoStatus(false)
    setModoCancelamento(false)
    if (transicaoOrigemCard) {
      setDetalhe(null)
      setFormulario(null)
      setAdministrativo(null)
      setTransicaoOrigemCard(false)
    }
  }

  async function confirmarTransicao() {
    if (transicao.destino === 'CANCELADO' && !podeCapacidade('pedidos_personalizados.cancelar')) { setErro('Acesso ao cancelamento não confirmado.'); return }
    if (!detalhe || !transicao.destino || salvando || pendenciasTransicao.length > 0) return
    if (transicao.destino !== 'CANCELADO' && !podeVerAvancoStatus(detalhe.status, detalhe.fornecedor?.chave)) { setErro('Acesso ao avanço de status não confirmado.'); return }
    setSalvando(true)
    try {
      await transicionarStatusGestao(detalhe.id, detalhe.version, {
        statusDestino: transicao.destino,
        numeroLancamento: exigeLancamentoNaTransicao ? numeroLancamentoTransicao : null,
        numeroPedidoCompra: detalhe.status === 'VENDA FECHADA' && ['AGUARDANDO LAYOUT', 'EM PRODUÇÃO'].includes(transicao.destino) ? transicao.numeroPedidoCompra : null,
        dataPedidoFornecedor: detalhe.status === 'VENDA FECHADA' && ['AGUARDANDO LAYOUT', 'EM PRODUÇÃO'].includes(transicao.destino) ? transicao.dataPedidoFornecedor : null,
        comprador: detalhe.status === 'VENDA FECHADA' && ['AGUARDANDO LAYOUT', 'EM PRODUÇÃO'].includes(transicao.destino) ? transicao.comprador : null,
        dataEntrega: transicao.destino === 'EM PRODUÇÃO' ? transicao.dataEntrega : null,
        dataRecebimento: transicao.destino === 'RECEBIDO' ? transicao.dataRecebimento : null,
        justificativa: transicao.destino === 'CANCELADO' ? transicao.justificativa : null,
      })
      await recarregarDetalhe()
      await carregarLista()
      fecharTransicao()
      toast.success('Status atualizado.')
    } catch (error) {
      toast.error(mensagemErroGestao(error))
      if (erroStatus(error) === 409) await recarregarDetalhe().catch(() => undefined)
    } finally {
      setSalvando(false)
    }
  }

  async function abrirProdutoSgiPeloCard(id: string) {
    if (carregandoDetalhe) return
    setProdutoSgiOrigemCard(true)
    setCarregandoDetalhe(true)
    try {
      const pedido = await carregarDetalheGestao(id)
      setDetalhe(pedido)
      setFormulario(detalheParaFormulario(pedido))
      setAdministrativo(detalheParaAdministrativo(pedido))
      setConfirmandoProdutoSgi(true)
    } catch (error) {
      setProdutoSgiOrigemCard(false)
      toast.error(mensagemErroGestao(error))
    } finally {
      setCarregandoDetalhe(false)
    }
  }

  async function confirmarCriacaoProdutoSgi() {
    if (!podeCapacidade('pedidos_personalizados.produto_sgi_solicitar')) { setErro('Acesso à operação não confirmado.'); return }
    if (!detalhe || solicitandoProdutoSgi) return
    setSolicitandoProdutoSgi(true)
    try {
      const produtoSgi = await solicitarProdutoSgiGestao(detalhe.id)
      setDetalhe((atual) => atual ? { ...atual, produtoSgi } : atual)
      setConfirmandoProdutoSgi(false)
      await carregarLista()
      if (produtoSgiOrigemCard) {
        setDetalhe(null)
        setFormulario(null)
        setAdministrativo(null)
        setProdutoSgiOrigemCard(false)
      }
      toast.success(produtoSgi.status === 'CONCLUIDO'
        ? 'Produto já estava criado no SGI.'
        : produtoSgi.tentativas > 0 ? 'Retomada enviada para a fila.' : 'Criação enviada para a fila.')
    } catch (error) {
      toast.error(mensagemErroGestao(error))
    } finally {
      setSolicitandoProdutoSgi(false)
    }
  }

  async function adicionarObservacao() {
    if (!podeCapacidade('pedidos_personalizados.observacoes_criar')) { setErro('Acesso à operação não confirmado.'); return }
    if (!detalhe || enviandoObservacao || !textoObservacao.trim()) return
    setEnviandoObservacao(true)
    setErroObservacao(null)
    try {
      const observacao = await adicionarObservacaoGestao(detalhe.id, textoObservacao)
      setDetalhe((atual) => atual ? { ...atual, observacoes: [observacao, ...atual.observacoes] } : atual)
      setTextoObservacao('')
    } catch (error) {
      setErroObservacao(mensagemErroGestao(error))
    } finally {
      setEnviandoObservacao(false)
    }
  }

  function atualizarCampoAdministrativo(
    campo: keyof EstadoAdministrativo,
    valor: string
  ) {
    setAdministrativo((atual) => atual ? { ...atual, [campo]: valor } : atual)
    setErrosAdministrativos((atual) => ({ ...atual, [campo]: undefined }))
  }

  function atualizarTapete(indice: number, tapete: TapeteFormulario) {
    setFormulario((atual) => atual ? { ...atual, tapetes: atual.tapetes.map((item, i) => i === indice ? tapete : item) } : atual)
  }

  function atualizarAnexoNoDetalhe(tapeteId: string, anexo: AnexoFormulario | null, slot: 1 | 2, version: number, layout?: { teve?: boolean; quantidade?: number | null }) {
    setDetalhe((atual) => atual ? {
      ...atual,
      version,
      tapetes: atual.tapetes.map((tapete) => tapete.id === tapeteId ? {
        ...tapete,
        teveAlteracaoLayout: layout?.teve ?? tapete.teveAlteracaoLayout,
        quantidadeAlteracoesLayout: layout?.quantidade === undefined ? tapete.quantidadeAlteracoesLayout : layout.quantidade,
        anexos: anexo
          ? [...tapete.anexos.filter((item) => item.slot !== slot), anexo].sort((a, b) => a.slot - b.slot)
          : tapete.anexos.filter((item) => item.slot !== slot),
      } : tapete),
    } : atual)
  }

  async function executarAnexo(tapete: TapeteDetalhe, slot: 1 | 2, tipo: 'upload' | 'substituicao' | 'remocao' | 'abertura', acao: () => Promise<void>) {
    if (!podeCapacidade(tipo === 'abertura' ? 'pedidos_personalizados.anexos_visualizar' : 'pedidos_personalizados.anexos_gerenciar')) { setErro('Acesso aos anexos não confirmado.'); return }
    if (mutacaoRef.current) return
    mutacaoRef.current = true
    setOperacaoAnexo({ chaveLocal: tapete.id, slot, tipo })
    try { await acao() } catch (error) {
      toast.error(mensagemErroGestao(error))
      if (erroStatus(error) === 409) await recarregarDetalhe().catch(() => undefined)
    } finally {
      mutacaoRef.current = false
      setOperacaoAnexo(null)
    }
  }

  async function uploadGestao(tapete: TapeteDetalhe, slot: 1 | 2, arquivo: File) {
    if (!detalhe) return
    const erroArquivo = validarArquivoAnexo(arquivo)
    if (erroArquivo) {
      toast.error(erroArquivo)
      return
    }
    await executarAnexo(tapete, slot, 'upload', async () => {
      const resposta = await enviarAnexoGestao({ pedidoId: detalhe.id, tapeteId: tapete.id, slot, arquivo, expectedVersion: detalhe.version })
      atualizarAnexoNoDetalhe(tapete.id, { anexoId: resposta.anexoId, slot, nomeOriginal: resposta.nomeOriginal, mime: resposta.mime, tamanho: resposta.tamanho, createdAt: resposta.createdAt ?? null }, slot, resposta.version, { teve: resposta.teveAlteracaoLayout, quantidade: resposta.quantidadeAlteracoesLayout })
      toast.success('Anexo incluído e alteração de layout contabilizada.')
    })
  }

  async function substituirGestao(tapete: TapeteDetalhe, anexo: AnexoFormulario, arquivo: File) {
    if (!detalhe) return
    const erroArquivo = validarArquivoAnexo(arquivo)
    if (erroArquivo) {
      toast.error(erroArquivo)
      return
    }
    await executarAnexo(tapete, anexo.slot, 'substituicao', async () => {
      const resposta = await substituirAnexoGestao({ anexoId: anexo.anexoId, arquivo, expectedVersion: detalhe.version })
      atualizarAnexoNoDetalhe(tapete.id, { anexoId: resposta.anexoId, slot: resposta.slot, nomeOriginal: resposta.nomeOriginal, mime: resposta.mime, tamanho: resposta.tamanho, createdAt: resposta.createdAt ?? anexo.createdAt }, anexo.slot, resposta.version, { teve: resposta.teveAlteracaoLayout, quantidade: resposta.quantidadeAlteracoesLayout })
      toast.success('Anexo substituído e alteração de layout contabilizada.')
    })
  }

  async function removerGestao(tapete: TapeteDetalhe, anexo: AnexoFormulario) {
    if (!detalhe) return
    await executarAnexo(tapete, anexo.slot, 'remocao', async () => {
      const resposta = await removerAnexoGestaoApi({ anexoId: anexo.anexoId, expectedVersion: detalhe.version })
      atualizarAnexoNoDetalhe(tapete.id, null, anexo.slot, resposta.version, { teve: resposta.teveAlteracaoLayout, quantidade: resposta.quantidadeAlteracoesLayout })
      toast.success('Anexo removido e alteração de layout contabilizada.')
    })
  }

  const totalContagens = contagens ? Object.values(contagens).reduce((soma, valor) => soma + valor, 0) : 0

  if (erroPermissoes || capacidades['pedidos_personalizados_gestao.visualizar'] === false) return <Alert tone="danger">Acesso aos pedidos não confirmado.</Alert>

  return (
    <div className="space-y-5">
      <FilterPanel title="Filtros" dirty={filtrosAlterados} onApply={aplicarFiltros} onClear={limparFiltros}>
        <FilterFieldGroup label="Busca" icon={<UserSearch />} description="Cliente, consultora e número do lançamento.">
          <Input aria-label="Filtrar por cliente" placeholder="Cliente" value={filtros.cliente} onChange={(e) => setFiltros({ ...filtros, cliente: e.target.value })} />
          <Input aria-label="Filtrar por consultora" placeholder="Consultora" value={filtros.consultora} onChange={(e) => setFiltros({ ...filtros, consultora: e.target.value })} />
          <Input aria-label="Filtrar por lançamento" placeholder="Nº lançamento" inputMode="numeric" value={filtros.numeroLancamento} onChange={(e) => setFiltros({ ...filtros, numeroLancamento: e.target.value.replace(/\D/g, '').slice(0, 6) })} />
        </FilterFieldGroup>

        <FilterFieldGroup label="Datas" icon={<CalendarRange />} description="Cadastro, pedido ao fornecedor e demais datas.">
          <FormField id="data-inicial" label="Cadastro inicial">{(f) => <Input {...f} type="date" value={filtros.dataInicial} onChange={(e) => setFiltros({ ...filtros, dataInicial: e.target.value })} />}</FormField>
          <FormField id="data-final" label="Cadastro final">{(f) => <Input {...f} type="date" value={filtros.dataFinal} onChange={(e) => setFiltros({ ...filtros, dataFinal: e.target.value })} />}</FormField>
          <FormField id="pedido-fornecedor-inicial" label="Data do pedido ao fornecedor — início">{(f) => <Input {...f} type="date" value={filtros.dataPedidoFornecedorInicial} onChange={(e) => setFiltros({ ...filtros, dataPedidoFornecedorInicial: e.target.value })} />}</FormField>
          <FormField id="pedido-fornecedor-final" label="Data do pedido ao fornecedor — fim">{(f) => <Input {...f} type="date" value={filtros.dataPedidoFornecedorFinal} onChange={(e) => setFiltros({ ...filtros, dataPedidoFornecedorFinal: e.target.value })} />}</FormField>
          <FormField id="entrega-inicial" label="Previsão de entrega — início">{(f) => <Input {...f} type="date" value={filtros.dataEntregaInicial} onChange={(e) => setFiltros({ ...filtros, dataEntregaInicial: e.target.value })} />}</FormField>
          <FormField id="entrega-final" label="Previsão de entrega — fim">{(f) => <Input {...f} type="date" value={filtros.dataEntregaFinal} onChange={(e) => setFiltros({ ...filtros, dataEntregaFinal: e.target.value })} />}</FormField>
        </FilterFieldGroup>

        <FilterFieldGroup label="Classificação" icon={<SlidersHorizontal />} description="Fornecedor, unidade e status.">
          <Select value={filtros.fornecedor || 'TODOS'} onValueChange={(v) => setFiltros({ ...filtros, fornecedor: v === 'TODOS' ? '' : v as FiltrosGestao['fornecedor'] })}><SelectTrigger className="w-full" aria-label="Filtrar por fornecedor"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="TODOS">Todos os fornecedores</SelectItem><SelectItem value="moriah_tapetes">Moriah Tapetes</SelectItem><SelectItem value="decorisi">Decorisi</SelectItem><SelectItem value="lebebe_exclusive">Le Bébé Exclusive</SelectItem></SelectContent></Select>
          <Select value={filtros.unidade || 'TODAS'} onValueChange={(v) => setFiltros({ ...filtros, unidade: v === 'TODAS' ? '' : v as FiltrosGestao['unidade'] })}><SelectTrigger className="w-full" aria-label="Filtrar por unidade"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="TODAS">Todas as unidades</SelectItem>{opcoes?.unidades.map((u) => <SelectItem key={u.chave} value={u.chave}>{u.nome}</SelectItem>)}</SelectContent></Select>
          <Select value={filtros.status || 'TODOS'} onValueChange={(v) => setFiltros({ ...filtros, status: v === 'TODOS' ? '' : v as FiltrosGestao['status'] })}><SelectTrigger className="w-full" aria-label="Filtrar por status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="TODOS">Todos os status</SelectItem>{opcoes?.status?.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>
          <Select value={filtros.situacaoPrazo || 'TODOS'} onValueChange={(v) => setFiltros({ ...filtros, situacaoPrazo: v === 'TODOS' ? '' : v as FiltrosGestao['situacaoPrazo'] })}><SelectTrigger className="w-full" aria-label="Filtrar por situação do prazo"><SelectValue placeholder="Situação do prazo" /></SelectTrigger><SelectContent><SelectItem value="TODOS">Todos os prazos</SelectItem><SelectItem value="NO PRAZO">No prazo</SelectItem><SelectItem value="PRESTES A VENCER">Prestes a vencer</SelectItem><SelectItem value="ATRASADO">Atrasado</SelectItem></SelectContent></Select>
          <Select value={filtros.tipoTapete || 'TODOS'} onValueChange={(v) => setFiltros({ ...filtros, tipoTapete: v === 'TODOS' ? '' : v as FiltrosGestao['tipoTapete'] })}><SelectTrigger className="w-full" aria-label="Filtrar por tipo de tapete"><SelectValue placeholder="Tipo" /></SelectTrigger><SelectContent><SelectItem value="TODOS">Todos os tipos</SelectItem><SelectItem value="CATALOGO">{TIPO_TAPETE_PARA_EXIBICAO.CATALOGO}</SelectItem><SelectItem value="PERSONALIZADO">{TIPO_TAPETE_PARA_EXIBICAO.PERSONALIZADO}</SelectItem></SelectContent></Select>
        </FilterFieldGroup>
      </FilterPanel>

      <section aria-label="Pedidos por status" className="flex flex-wrap gap-2">
        <ChipStatus
          rotulo="Todos"
          contagem={totalContagens}
          ativo={!filtrosAplicados.status}
          carregando={carregandoContagens}
          tom="neutral"
          onClick={() => aplicarFiltroStatusChip('')}
        />
        {(opcoes?.status ?? []).map((status) => (
          <ChipStatus
            key={status}
            rotulo={status}
            contagem={contagens?.[status] ?? 0}
            ativo={filtrosAplicados.status === status}
            carregando={carregandoContagens}
            tom={tomStatus(status)}
            onClick={() => aplicarFiltroStatusChip(status)}
          />
        ))}
      </section>

      {erro && <Alert tone="danger" title="Não foi possível carregar os pedidos.">{erro}</Alert>}

      {carregando && !resultado && <div role="status" className="rounded-2xl border bg-white p-10 text-center"><Spinner label="Carregando pedidos" /></div>}

      {resultado && (resultado.itens.length > 0 ? (
        <section className="space-y-3">
          {carregando && <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500"><Loader2 className="size-3.5 animate-spin" aria-hidden="true" />Atualizando...</p>}
          <div className={`grid gap-4 transition-opacity md:grid-cols-2 xl:grid-cols-3 ${carregando ? 'pointer-events-none opacity-60' : ''}`} aria-label="Pedidos encontrados">
            {resultado.itens.map((item) => (
              <Card key={item.id} className={`flex flex-col ${classePrazoBorda(item.situacaoPrazo ?? '')}`}>
                <div className={`border-b p-5 ${tonsStatusCartao(item.status)}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold uppercase tracking-wide text-sky-700">{item.fornecedor?.nome ?? 'MORIAH TAPETES'}</p>
                      <h2 className="mt-1 truncate text-lg font-bold text-slate-900">{item.cliente}</h2>
                      <p className="text-sm text-slate-600">{item.unidade.nome} · {item.consultora}</p>
                    </div>
                    <Badge tone={tomStatus(item.status)} className="shrink-0 whitespace-normal text-center">{item.status}</Badge>
                  </div>
                </div>
                <div className="flex flex-1 flex-col p-5">
                  {item.dataEntrega && (
                    <div className="mb-4 flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                      <Clock className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
                      <span className="text-slate-600">Previsão: <span className="font-semibold text-slate-900">{dataIsoParaExibicao(item.dataEntrega)}</span></span>
                      {item.situacaoPrazo && <Badge tone={tomPrazo(item.situacaoPrazo)} className="ml-auto shrink-0">{item.situacaoPrazo}</Badge>}
                    </div>
                  )}
                  <dl className="mb-5 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                    <div><dt className="text-slate-500">Nº de lançamento</dt><dd className="font-semibold text-slate-900">{item.numeroLancamento ?? '—'}</dd></div>
                    <div><dt className="text-slate-500">Telefone</dt><dd className="font-semibold text-slate-900">{item.telefone ? formatarTelefone(item.telefone) : 'Não informado'}</dd></div>
                    <div><dt className="text-slate-500">Nº do pedido de compra</dt><dd className="font-semibold text-slate-900">{item.numeroPedidoCompra ?? '—'}</dd></div>
                    <div><dt className="text-slate-500">Pedido ao fornecedor</dt><dd className="font-medium">{item.dataPedidoFornecedor ? dataIsoParaExibicao(item.dataPedidoFornecedor) : '—'}</dd></div>
                    {item.status === 'RECEBIDO' && item.recebidoEm && <div><dt className="text-slate-500">Recebido em</dt><dd className="font-medium">{formatarDataRecebimento(item.recebidoEm)}</dd></div>}
                    <div><dt className="text-slate-500">Comprador</dt><dd className="font-medium">{item.comprador ?? '—'}</dd></div>
                    <div><dt className="text-slate-500">{item.fornecedor?.chave === 'lebebe_exclusive' ? 'Itens' : item.fornecedor?.chave === 'decorisi' ? 'Produtos' : 'Tapetes'}</dt><dd className="font-medium">{item.fornecedor?.chave === 'lebebe_exclusive' ? item.quantidadeItens : item.fornecedor?.chave === 'decorisi' ? item.quantidadeDecorisiItens : item.quantidadeTapetes}</dd></div>
                    {item.fornecedor?.chave !== 'lebebe_exclusive' && item.fornecedor?.chave !== 'decorisi' && <div><dt className="text-slate-500">Tipo</dt><dd className="font-medium">{item.tiposTapetes.map((tipo) => TIPO_TAPETE_PARA_EXIBICAO[tipo]).join(' + ') || '—'}</dd></div>}
                    <div><dt className="text-slate-500">Produtos</dt><dd className="font-medium">{item.fornecedor?.chave === 'lebebe_exclusive' ? item.referenciasProdutos.join(', ') || '—' : item.fornecedor?.chave === 'decorisi' ? item.referenciasDecorisi.join(', ') || '—' : item.codigosProdutos.join(', ') || '—'}</dd></div>
                    {item.fornecedor?.chave === 'decorisi' && typeof item.valorTotalCentavos === 'number' && <div><dt className="text-slate-500">Total cotado</dt><dd className="font-semibold">{(item.valorTotalCentavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</dd></div>}
                    <div><dt className="text-slate-500">Cadastro</dt><dd className="font-medium">{formatarData(item.createdAt)}</dd></div>
                  </dl>
                  {item.fornecedor?.chave === 'lebebe_exclusive' && item.produtoSgi && (
                    <div className={`mb-4 rounded-lg border px-3 py-2 text-sm ${
                      item.produtoSgi.status === 'CONCLUIDO'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : item.produtoSgi.status === 'ERRO'
                          ? 'border-red-200 bg-red-50 text-red-900'
                          : 'border-sky-200 bg-sky-50 text-sky-900'
                    }`}>
                      <p className="font-bold">{renomeacaoProdutoSgiEstaPendente(item.produtoSgi) ? 'Atualizando produto SGI...' : item.produtoSgi.statusRenomeacao === 'ERRO' ? 'Não foi possível atualizar o produto SGI.' : item.produtoSgi.status === 'CONCLUIDO' ? produtosSgiAtualizadosNaSessao.has(item.id) ? 'Produto SGI atualizado' : 'Produto SGI criado' : item.produtoSgi.status === 'ERRO' ? 'Erro ao criar produto SGI' : 'Criando produto SGI...'}</p>
                      <p className="mt-1 break-words">{item.produtoSgi.codigoSgi ? `${item.produtoSgi.codigoSgi} - ` : ''}{item.produtoSgi.nomeProduto}</p>
                    </div>
                  )}
                  <div className="mt-auto flex flex-col gap-2">
                    {podeCapacidade('pedidos_personalizados.produto_sgi_solicitar') && deveExibirAcaoProdutoSgi(item) && (
                        <Button
                          type="button"
                          className="min-h-11"
                          loading={item.produtoSgi?.status === 'PENDENTE' || item.produtoSgi?.status === 'PROCESSANDO'}
                          disabled={carregandoDetalhe}
                          onClick={() => void abrirProdutoSgiPeloCard(item.id)}
                        >
                          {item.produtoSgi?.status === 'PENDENTE' || item.produtoSgi?.status === 'PROCESSANDO'
                            ? 'Criando produto SGI...'
                            : item.produtoSgi?.status === 'ERRO' || item.produtoSgi?.statusRenomeacao === 'ERRO'
                              ? <><RefreshCw />Tentar novamente</>
                              : <><ShoppingBag />Criar produto SGI</>}
                        </Button>
                      )}
                    <BotaoAvancoStatus dispensaLayout={item.decorisiDispensaLayout}
                      status={item.status}
                      fornecedor={item.fornecedor}
                      disabled={carregandoDetalhe}
                      className="min-h-11 font-semibold shadow-sm"
                      onClick={() => void abrirTransicaoPeloCard(item.id)}
                      podeVer={podeVerAvancoStatus(item.status, item.fornecedor?.chave)}
                    />
                    <BotaoCancelarPedido
                      status={item.status}
                      fornecedor={item.fornecedor}
                      disabled={!podeCapacidade('pedidos_personalizados.cancelar') || carregandoDetalhe}
                      className="min-h-11"
                      onClick={() => void abrirTransicaoPeloCard(item.id, 'CANCELADO')}
                    />
                    <Button type="button" className="min-h-11" variant="secondary" onClick={() => void abrirDetalhe(item.id)}><Eye />Ver pedido</Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </section>
      ) : carregando ? (
        <div role="status" className="rounded-2xl border bg-white p-10 text-center text-slate-500"><Spinner label="Atualizando pedidos" /></div>
      ) : (
        <EmptyState
          title="Nenhum pedido encontrado"
          description={filtrosVazios(filtrosAplicados)
            ? 'Nenhum pedido personalizado foi cadastrado ainda para o seu escopo de unidades.'
            : 'Nenhum pedido encontrado com os filtros atuais. Tente ajustar ou limpar os filtros.'}
        />
      ))}

      {resultado && resultado.totalPaginas > 1 && (
        <nav className="flex flex-wrap items-center justify-center gap-2" aria-label="Paginação">
          <Button type="button" variant="secondary" size="sm" disabled={pagina === 1 || carregando} onClick={() => setPagina((p) => p - 1)}><ChevronLeft />Anterior</Button>
          {paginasVisiveisLebebeExclusive(pagina, resultado.totalPaginas).map((p, indice) => typeof p === 'string'
            ? <span key={`reticencias-${indice}`} className="px-1 text-sm text-slate-500">…</span>
            : <Button key={p} type="button" size="sm" variant={p === pagina ? 'primary' : 'secondary'} disabled={carregando} aria-current={p === pagina ? 'page' : undefined} onClick={() => setPagina(p)}>{p}</Button>)}
          <Button type="button" variant="secondary" size="sm" disabled={pagina === resultado.totalPaginas || carregando} onClick={() => setPagina((p) => p + 1)}>Próxima<ChevronRight /></Button>
          <p className="basis-full text-center text-sm text-slate-500">Página {resultado.pagina} de {resultado.totalPaginas} · {resultado.totalRegistros} registro(s)</p>
        </nav>
      )}

      <Dialog
        open={(carregandoDetalhe || detalhe !== null) && !editandoAdministrativo && !transicaoOrigemCard && !produtoSgiOrigemCard}
        onOpenChange={(aberto) => {
          if (!aberto && !salvando && !operacaoAnexo) {
            setDetalhe(null)
            setFormulario(null)
            setAdministrativo(null)
            setEditando(false)
            setEditandoProdutos(false)
            setTextoObservacao('')
            setErroObservacao(null)
          }
        }}
      >
        <DialogContent className="h-[calc(100dvh-1rem)] max-h-[calc(100dvh-1rem)] !w-[calc(100vw-1rem)] !max-w-[1400px] sm:h-[90vh] sm:max-h-[90vh] sm:!w-[90vw] lg:!w-[80vw]">
          <DialogHeader
            title={editando ? 'Editar dados comerciais' : editandoProdutos ? 'Editar produtos' : 'Pedido personalizado'}
            description={
              editando ? 'Revise unidade, consultora, cliente, telefone e lançamento antes de salvar.'
                : editandoProdutos ? 'Revise tapetes, cores, produtos e personalizações antes de salvar.'
                  : 'Detalhes comerciais, administrativos, produtos e anexos.'
            }
            className="bg-gradient-to-r from-sky-50 to-indigo-50"
          />
          {carregandoDetalhe || !detalhe || !formulario || !opcoes ? (
            <DialogBody className="text-center"><Spinner label="Carregando detalhe" /></DialogBody>
          ) : (
            <DialogBody className="space-y-5 overflow-x-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-100 bg-gradient-to-r from-sky-50 to-indigo-50 p-4">
                <div><p className="font-bold text-slate-900">{detalhe.cliente}</p><p className="text-sm text-slate-600">{detalhe.fornecedor?.nome} · {detalhe.unidade.nome} · versão {detalhe.version}</p></div>
                <div className="flex flex-col items-end gap-1">
                  <Badge tone={tomStatus(detalhe.status)} className="text-sm">{detalhe.status}</Badge>
                  {!editando && !editandoProdutos && !permiteEdicaoProdutos(detalhe.status) && (
                    <p className="text-xs text-slate-500">Produtos bloqueados após fechamento da venda</p>
                  )}
                </div>
              </div>

              {!editando && !editandoProdutos && (
                <div className="grid gap-4 xl:grid-cols-3">
                  <Section tone="section-1" icon={<ShoppingBag className="size-4" />} title="Dados comerciais">
                    <dl className="grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                      <div><dt className="text-slate-500">Unidade</dt><dd className="font-medium">{detalhe.unidade.nome}</dd></div>
                      <div><dt className="text-slate-500">Consultora</dt><dd className="font-medium">{detalhe.consultora}</dd></div>
                      <div><dt className="text-slate-500">Cliente</dt><dd className="font-medium">{detalhe.cliente}</dd></div>
                      <div><dt className="text-slate-500">Telefone</dt><dd className="font-medium">{detalhe.telefone ? formatarTelefone(detalhe.telefone) : 'Não informado'}</dd></div>
                      <div><dt className="text-slate-500">Lançamento</dt><dd className="font-medium">{detalhe.numeroLancamento ?? '—'}</dd></div>
                      <div className="sm:col-span-2 xl:col-span-1 2xl:col-span-2"><dt className="text-slate-500">Fornecedor</dt><dd className="font-medium">{detalhe.fornecedor?.nome ?? '—'}</dd></div>
                    </dl>
                  </Section>

                  <Section tone="section-3" icon={<ClipboardList className="size-4" />} title="Dados administrativos">
                    <dl className="grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                      <div><dt className="text-slate-500">Status</dt><dd className="font-medium">{detalhe.status}</dd></div>
                      <div><dt className="text-slate-500">Nº do pedido de compra</dt><dd className="font-medium">{detalhe.numeroPedidoCompra ?? '—'}</dd></div>
                      <div><dt className="text-slate-500">Data do pedido ao fornecedor</dt><dd className="font-medium">{detalhe.dataPedidoFornecedor ? dataIsoParaExibicao(detalhe.dataPedidoFornecedor) : '—'}</dd></div>
                      <div><dt className="text-slate-500">Previsão de Data de entrega do fornecedor</dt><dd className="font-medium">{detalhe.dataEntrega ? dataIsoParaExibicao(detalhe.dataEntrega) : '—'}</dd></div>
                      <div><dt className="text-slate-500">Comprador</dt><dd className="font-medium">{detalhe.comprador ?? '—'}</dd></div>
                    </dl>
                  </Section>

                  <Section tone="section-2" icon={<PackageCheck className="size-4" />} title="Dados técnicos">
                    <dl className="grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                      <div><dt className="text-slate-500">Criação</dt><dd className="font-medium">{formatarData(detalhe.createdAt)}</dd></div>
                      <div><dt className="text-slate-500">Última atualização</dt><dd className="font-medium">{formatarData(detalhe.updatedAt)}</dd></div>
                      <div><dt className="text-slate-500">Versão</dt><dd className="font-medium">{detalhe.version}</dd></div>
                      <div><dt className="text-slate-500">Identificador interno</dt><dd className="break-all font-mono text-xs">{detalhe.id}</dd></div>
                    </dl>
                  </Section>
                </div>
              )}

              {!editando && !editandoProdutos && (
                <section className="rounded-xl border border-slate-200 bg-white p-4" aria-labelledby="historico-status-titulo">
                  <h3 id="historico-status-titulo" className="font-semibold text-slate-900">Histórico de status</h3>
                  {detalhe.historico.length === 0 ? (
                    <p className="mt-2 text-sm text-slate-500">A trilha começa nas transições realizadas a partir desta funcionalidade.</p>
                  ) : (
                    <ol className={`mt-4 space-y-3 border-l-2 border-slate-200 pl-4 ${CLASSE_LISTA_LIMITADA_ROLAVEL}`}>
                      {detalhe.historico.map((evento) => (
                        <li key={evento.id} className="text-sm">
                          <p className="font-semibold text-slate-900">{evento.statusAnterior} para {evento.statusNovo}</p>
                          <p className="text-slate-500">{formatarData(evento.createdAt)} · {evento.usuario?.email ?? 'Usuário do sistema'}</p>
                          {evento.justificativa && <p className="mt-1 whitespace-pre-wrap text-slate-700">{evento.justificativa}</p>}
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              )}

              <section className="rounded-xl border border-slate-200 bg-white p-4" aria-labelledby="observacoes-titulo">
                <h3 id="observacoes-titulo" className="font-semibold text-slate-900">Observações</h3>
                {detalhe.observacoes.length === 0 ? (
                  <p className="mt-2 text-sm text-slate-500">Nenhuma observação registrada ainda.</p>
                ) : (
                  <ol className={`mt-4 divide-y divide-slate-100 border-l-2 border-slate-200 pl-4 ${CLASSE_LISTA_LIMITADA_ROLAVEL}`}>
                    {detalhe.observacoes.map((observacao) => (
                      <li key={observacao.id} className="py-3 text-sm first:pt-0">
                        <p className="text-slate-500">{formatarData(observacao.createdAt)} · {observacao.usuario?.email ?? 'Usuário do sistema'}</p>
                        <p className="mt-1 whitespace-pre-wrap text-slate-700">{observacao.texto}</p>
                      </li>
                    ))}
                  </ol>
                )}
                {podeCapacidade('pedidos_personalizados.observacoes_criar') && <div className="mt-4 space-y-2">
                  <Textarea
                    value={textoObservacao}
                    onChange={(evento) => setTextoObservacao(evento.target.value)}
                    placeholder="Adicione uma observação sobre este pedido..."
                    maxLength={2000}
                    disabled={enviandoObservacao}
                  />
                  {erroObservacao && <Alert tone="danger">{erroObservacao}</Alert>}
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={enviandoObservacao || !textoObservacao.trim()}
                      onClick={() => void adicionarObservacao()}
                    >
                      {enviandoObservacao && <Loader2 className="animate-spin" />}
                      Adicionar observação
                    </Button>
                  </div>
                </div>}
              </section>

              {editando ? (
                <div className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <FormField id="gestao-unidade" label="Unidade" required error={problemasPorCampo(errosComerciaisEdicao, 'unidade')[0]}>
                      {(f) => <Select value={formulario.unidade} onValueChange={(v) => setFormulario({ ...formulario, unidade: v as EstadoNovoPedido['unidade'] })}><SelectTrigger id={f.id} aria-invalid={f['aria-invalid']}><SelectValue /></SelectTrigger><SelectContent>{opcoes.unidades.map((u) => <SelectItem key={u.chave} value={u.chave}>{u.nome}</SelectItem>)}</SelectContent></Select>}
                    </FormField>
                    <FormField id="gestao-consultora" label="Consultora" required error={problemasPorCampo(errosComerciaisEdicao, 'consultora')[0]}>
                      {(f) => <Input {...f} maxLength={20} value={formulario.consultora} onChange={(e) => setFormulario({ ...formulario, consultora: e.target.value })} />}
                    </FormField>
                    <FormField id="gestao-cliente" label="Cliente" required error={problemasPorCampo(errosComerciaisEdicao, 'cliente')[0]}>
                      {(f) => <Input {...f} maxLength={40} value={formulario.cliente} onChange={(e) => setFormulario({ ...formulario, cliente: e.target.value })} />}
                    </FormField>
                    <FormField id="gestao-telefone" label="Telefone do cliente" required error={problemasPorCampo(errosComerciaisEdicao, 'telefone')[0]} helper={telefoneLegadoNulo && !formulario.telefone.trim() ? 'Telefone não cadastrado neste pedido legado. Preencha se quiser atualizar.' : undefined}>
                      {(f) => <Input {...f} inputMode="tel" autoComplete="tel" placeholder="(41) 99999-9999" value={formulario.telefone} onChange={(e) => setFormulario({ ...formulario, telefone: aplicarMascaraTelefoneBR(e.target.value) })} />}
                    </FormField>
                    <FormField id="gestao-lancamento" label="Lançamento" error={problemasPorCampo(errosComerciaisEdicao, 'numeroLancamento')[0]}>
                      {(f) => <Input {...f} inputMode="numeric" maxLength={6} value={formulario.numeroLancamento} onChange={(e) => setFormulario({ ...formulario, numeroLancamento: e.target.value.replace(/\D/g, '').slice(0, 6) })} />}
                    </FormField>
                  </div>
                  {errosComerciaisEdicao.length > 0 && <Alert tone="danger" title="Revise os campos indicados"><ul className="list-disc space-y-1 pl-5">{errosComerciaisEdicao.map((erro, indice) => <li key={`${erro.campo}-${erro.codigo}-${indice}`}>{erro.mensagem}</li>)}</ul></Alert>}
                </div>
              ) : editandoProdutos ? detalhe.fornecedor?.chave === 'lebebe_exclusive' ? (
                <FormularioLebebeExclusive
                  opcoes={opcoes}
                  pedidoInicial={detalhe}
                  ocultarIdentificacao
                  onAtualizado={async () => {
                    await recarregarDetalhe()
                    await carregarLista()
                    setEditandoProdutos(false)
                  }}
                />
              ) : (
                <div className="space-y-4">
                  {formulario.tapetes.map((tapete, indice) => <CardTapete key={tapete.chaveLocal} tapete={tapete} indice={indice} total={formulario.tapetes.length} produtos={opcoes.produtos} cores={opcoes.cores} erros={errosProdutosEdicao} camposTocados={new Set()} tentouSalvar disabled={salvando} onChange={(v) => atualizarTapete(indice, v)} onMover={(d) => setFormulario({ ...formulario, tapetes: moverItem(formulario.tapetes, indice, d) })} onRemover={() => setFormulario(removerTapete(formulario, tapete.chaveLocal))} onLimiteCores={() => toast.error('Máximo de 6 cores por tapete.')} onTocar={() => undefined} />)}
                  <Button type="button" variant="secondary" disabled={formulario.tapetes.length >= 10} onClick={() => setFormulario(adicionarTapete(formulario, crypto.randomUUID()))}>Adicionar tapete</Button>
                  {errosProdutosEdicao.length > 0 && <Alert tone="danger" title="Revise os campos indicados"><ul className="list-disc space-y-1 pl-5">{errosProdutosEdicao.map((erro, indice) => <li key={`${erro.campo}-${erro.codigo}-${indice}`}>{erro.mensagem}</li>)}</ul></Alert>}
                </div>
              ) : detalhe.fornecedor?.chave === 'decorisi' ? (
                <section className="space-y-4" aria-labelledby="decorisi-itens-titulo">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 id="decorisi-itens-titulo" className="flex items-center gap-2 font-semibold text-slate-900"><PackageCheck className="size-5 text-violet-700" />Produtos Decorisi</h3>
                    {detalhe.cotacaoDecorisi?.totalCentavos && centavosTexto(detalhe.cotacaoDecorisi.totalCentavos) && <p className="text-sm font-semibold">Total: {moedaCentavos(centavosTexto(detalhe.cotacaoDecorisi.totalCentavos)!)}</p>}
                  </div>
                  {(detalhe.decorisiItens ?? []).map((item) => (
                    <Card key={item.id} className="p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                        <div><h4 className="font-bold text-slate-950">Produto {item.ordem} · {item.tipo === 'PAPEL' ? 'Papel' : 'Painel'}</h4><p className="mt-1 text-xs font-bold uppercase tracking-wide text-sky-700">{item.classificacao === 'CATALOGO' ? 'Catálogo' : 'Personalizado'} · {item.referencia ?? 'Sem referência'}</p><p className="mt-1 text-sm text-slate-600">{item.descricao || 'Sem descrição adicional'}</p></div>
                        <Badge tone="neutral">{item.layoutAlteracoes} alteração(ões) de layout</Badge>
                      </div>
                      <div className="mt-4 overflow-x-auto">
                        <table className="w-full min-w-[620px] text-left text-sm"><thead><tr className="border-b text-xs uppercase tracking-wide text-slate-500"><th className="px-2 py-2">Ambiente</th><th className="px-2 py-2">Largura</th><th className="px-2 py-2">Altura</th><th className="px-2 py-2">Quantidade</th></tr></thead><tbody>{item.medidas.map((medida) => <tr key={medida.id} className="border-b border-slate-100"><td className="px-2 py-2">{medida.ambiente || '—'}</td><td className="px-2 py-2">{medida.larguraCm !== null ? `${(medida.larguraCm / 100).toFixed(2)} m` : '—'}</td><td className="px-2 py-2">{medida.alturaCm !== null ? `${(medida.alturaCm / 100).toFixed(2)} m` : '—'}</td><td className="px-2 py-2">{quantidadeGestaoDecorisi(item, detalhe.cotacaoDecorisi)}</td></tr>)}</tbody></table>
                      </div>
                      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-slate-500">Observações</dt><dd className="whitespace-pre-wrap break-words">{item.observacoes || '—'}</dd></div><div><dt className="text-slate-500">Subtotal</dt><dd>{(() => { const subtotal = subtotalGestaoDecorisi(item, detalhe.cotacaoDecorisi); return <><p className="font-semibold">{subtotal.valor}</p>{subtotal.aviso && <p className="text-xs font-normal text-slate-500">{subtotal.aviso}</p>}</> })()}</dd></div></dl>
                      <div className="mt-5 border-t border-slate-200 pt-4"><AnexosGestaoDecorisi pedido={detalhe} item={item} onAtualizado={async () => { await recarregarDetalhe(); await carregarLista() }} /></div>
                    </Card>
                  ))}
                  {(detalhe.decorisiItens ?? []).length === 0 && <EmptyState title="Nenhum produto encontrado" description="Este pedido Decorisi ainda não possui itens persistidos." />}
                </section>
              ) : detalhe.fornecedor?.chave === 'lebebe_exclusive' ? (
                <section className="space-y-4" aria-labelledby="produtos-exclusive-titulo">
                  <div className="flex flex-wrap items-center justify-between gap-3"><h3 id="produtos-exclusive-titulo" className="flex items-center gap-2 font-semibold text-slate-900"><PackageCheck className="size-5 text-violet-700" />Produtos do pedido</h3><p className="text-sm font-semibold">Venda: {detalhe.itens.reduce((soma, item) => soma + item.totalVenda, 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}{exibirCusto ? ` · Custo: ${detalhe.itens.reduce((soma, item) => soma + (item.totalCusto ?? 0), 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}` : ''}</p></div>
                  <ResponsiveTable
                    columns={[
                      { key: 'colecao', header: 'Coleção', width: 'content', render: (r) => r.colecao },
                      { key: 'descricao', header: 'Descrição', width: 'wide', render: (r) => r.descricao },
                      { key: 'referencia', header: 'Referência', width: 'content', className: 'font-mono', render: (r) => r.referencia },
                      { key: 'quantidade', header: 'Qtd.', width: 'compact', render: (r) => r.quantidade },
                      { key: 'nomeOuLetra', header: 'Nome ou letra', width: 'standard', render: (r) => r.nomeOuLetra || '—' },
                      { key: 'precoUnitario', header: 'Preço unit.', width: 'compact', className: 'text-right', render: (r) => r.precoUnitario.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) },
                      ...(exibirCusto ? [{ key: 'custoUnitario', header: 'Custo unit.', width: 'compact' as const, className: 'text-right', render: (r: ProdutoExclusiveDetalhe) => (r.custoUnitario ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) }] : []),
                      { key: 'totalVenda', header: 'Total', width: 'compact', className: 'text-right font-bold', render: (r) => r.totalVenda.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) },
                    ]}
                    rows={detalhe.itens}
                    rowKey={(r) => r.id}
                    firstColumnSticky
                    renderMobileCard={(r) => (
                      <div className="space-y-1 text-sm">
                        <p className="font-semibold text-slate-900">{r.descricao}</p>
                        <p className="text-slate-500">{r.colecao} · {r.referencia}</p>
                        <p>Qtd.: {r.quantidade} {r.nomeOuLetra ? `· ${r.nomeOuLetra}` : ''}</p>
                        <p className="font-bold">{r.totalVenda.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</p>
                      </div>
                    )}
                  />
                  <section className={`rounded-xl border p-4 ${
                    detalhe.produtoSgi?.status === 'CONCLUIDO'
                      ? 'border-emerald-200 bg-emerald-50'
                      : detalhe.produtoSgi?.status === 'ERRO'
                        ? 'border-red-200 bg-red-50'
                        : 'border-sky-200 bg-sky-50'
                  }`} aria-labelledby="produto-sgi-titulo">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 id="produto-sgi-titulo" className="flex items-center gap-2 font-semibold text-slate-900">
                          <ShoppingBag className="size-5" />Produto no SGI
                        </h3>
                        <p className="mt-1 break-words text-sm font-medium text-slate-800">
                          {detalhe.produtoSgi?.nomeProduto ?? `LEBEBE EXCLUSIVE (${detalhe.unidade.nome} ${detalhe.cliente})`}
                        </p>
                      </div>
                      <Badge tone="neutral" className="border border-current/20 bg-white/70">
                        {detalhe.produtoSgi?.status ?? 'NÃO INICIADO'}
                      </Badge>
                    </div>
                    <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
                      {exibirCusto ? <div><dt className="text-slate-500">Custo</dt><dd className="font-semibold">{(detalhe.produtoSgi?.custo ?? detalhe.itens.reduce((soma, item) => soma + (item.totalCusto ?? 0), 0)).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</dd></div> : null}
                      <div><dt className="text-slate-500">Preço</dt><dd className="font-semibold">{(detalhe.produtoSgi?.preco ?? detalhe.itens.reduce((soma, item) => soma + item.totalVenda, 0)).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</dd></div>
                      <div><dt className="text-slate-500">Etapa</dt><dd className="font-semibold">{(detalhe.produtoSgi?.etapa ?? 'NAO_INICIADO').replaceAll('_', ' ')}</dd></div>
                      <div><dt className="text-slate-500">Código SGI</dt><dd className="font-semibold">{detalhe.produtoSgi?.codigoSgi ?? '—'}</dd></div>
                    </dl>
                    {detalhe.produtoSgi?.statusRenomeacao === 'PROCESSANDO' || detalhe.produtoSgi?.statusRenomeacao === 'PENDENTE' ? (
                      <p className="mt-3 text-sm font-medium text-sky-800">Atualizando produto SGI...</p>
                    ) : detalhe.produtoSgi?.statusRenomeacao === 'ERRO' ? (
                      <p role="alert" className="mt-3 text-sm font-medium text-red-800">Não foi possível atualizar o produto SGI.</p>
                    ) : detalhe.produtoSgi?.status === 'ERRO' && (
                      <p role="alert" className="mt-3 text-sm font-medium text-red-800">{detalhe.produtoSgi.erroMensagem ?? 'A criação não foi concluída. Tente retomar.'}</p>
                    )}
                    {detalhe.produtoSgi?.status === 'CONCLUIDO' && (
                      <p className="mt-3 text-sm font-medium text-emerald-800">
                        {detalhe.produtoSgi.codigoSgi} - {detalhe.produtoSgi.nomeProduto} · Produto {detalhe.produtoSgi.produtoIdSgi} criado e validado no SGI.
                      </p>
                    )}
                  </section>
                </section>
              ) : (
                <section className="space-y-4" aria-labelledby="tapetes-titulo">
                  <h3 id="tapetes-titulo" className="flex items-center gap-2 font-semibold text-slate-900"><PackageCheck className="size-5 text-violet-700" />Tapetes, cores, anexos e alterações de layout</h3>
                  {detalhe.tapetes.map((tapete) => (
                    <Card key={tapete.id} className="p-4 sm:p-5">
                      <div className="border-b border-slate-100 pb-4">
                        <h4 className="font-bold text-slate-950">Tapete {tapete.ordem} · {tapete.formato}</h4>
                        <p className="mt-1 text-xs font-bold uppercase tracking-wide text-sky-700">{TIPO_TAPETE_PARA_EXIBICAO[tapete.tipo]}</p>
                        <p className="mt-1 break-words text-sm text-slate-600">{tapete.produto.codigo} — {tapete.produto.descricao}</p>
                      </div>

                      <div className={`mt-4 grid gap-4 ${tapete.tipo === 'PERSONALIZADO' ? 'lg:grid-cols-2' : ''}`}>
                        <Section tone="section-1" title="Medidas">
                          <dl className="grid gap-2 text-sm sm:grid-cols-2">
                            <div>
                              <dt className="text-slate-500">{tapete.formato === 'REDONDO' ? 'Diâmetro' : tapete.formato === 'ORGANICO' ? 'Maior largura' : 'Largura'}</dt>
                              <dd className="font-semibold text-slate-900">{(tapete.dimensao1Cm / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m</dd>
                            </div>
                            {tapete.dimensao2Cm !== null && (
                              <div>
                                <dt className="text-slate-500">{tapete.formato === 'ORGANICO' ? 'Maior comprimento' : 'Comprimento'}</dt>
                                <dd className="font-semibold text-slate-900">{(tapete.dimensao2Cm / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m</dd>
                              </div>
                            )}
                            <div className="rounded-lg bg-white px-3 py-2 sm:col-span-2">
                              <dt className="text-xs font-bold uppercase tracking-wide text-sky-700">Área cobrada</dt>
                              <dd className="mt-1 text-lg font-bold text-slate-950">{formatarArea(tapete.areaCobradaCentesimosM2)}</dd>
                            </div>
                          </dl>
                        </Section>

                        {tapete.tipo === 'PERSONALIZADO' && (
                          <Section tone="section-2" title="Cores">
                            {tapete.cores.length ? (
                              <ul className="space-y-2">
                                {tapete.cores.map((cor) => (
                                  <li key={cor.id} className="flex min-w-0 items-start gap-2 text-sm text-slate-800">
                                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-violet-600" aria-hidden="true" />
                                    <span className="break-words">{cor.numero} — {cor.codigo} — {cor.nome}</span>
                                  </li>
                                ))}
                              </ul>
                            ) : <p className="text-sm text-slate-500">Nenhuma cor selecionada.</p>}
                          </Section>
                        )}
                      </div>

                      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                        <div><dt className="text-slate-500">Coleção</dt><dd className="break-words font-medium">{tapete.nomeColecaoCatalogo || '—'}</dd></div>
                        <div><dt className="text-slate-500">Cor/Referência</dt><dd className="break-words font-medium">{tapete.referenciaCatalogo || '—'}</dd></div>
                        <div className="sm:col-span-2"><dt className="text-slate-500">Observações</dt><dd className="whitespace-pre-wrap break-words">{tapete.observacoes || '—'}</dd></div>
                      </dl>

                      <section className="mt-5 border-t border-slate-200 pt-4" aria-label={`Alterações de layout do tapete ${tapete.ordem}`}>
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Alterações de layout</p>
                        <p className="mt-1 text-sm font-medium">{tapete.teveAlteracaoLayout ? `Sim (${tapete.quantidadeAlteracoesLayout ?? 0})` : 'Não'}</p>
                      </section>

                      <div className="mt-6 border-t border-slate-200 pt-5">
                        <AnexosTapete tapete={{ ...detalheParaFormulario(detalhe).tapetes.find((item) => item.tapeteId === tapete.id)!, anexos: tapete.anexos }} ordem={tapete.ordem} bloqueado={operacaoAnexo !== null} operacao={operacaoAnexo} errosPorSlot={{}} podeAdicionar={podeCapacidade('pedidos_personalizados.anexos_gerenciar') && operacoesAnexoGestao(detalhe.status).adicionar} podeSubstituir={podeCapacidade('pedidos_personalizados.anexos_gerenciar') && operacoesAnexoGestao(detalhe.status).substituir} podeRemover={podeCapacidade('pedidos_personalizados.anexos_gerenciar') && operacoesAnexoGestao(detalhe.status).remover} onUpload={(slot, arquivo) => uploadGestao(tapete, slot, arquivo)} onAbrir={(anexo) => executarAnexo(tapete, anexo.slot, 'abertura', async () => { const { url } = await solicitarUrlAnexo(anexo.anexoId); window.open(url, '_blank', 'noopener,noreferrer') })} onSubstituir={(anexo, arquivo) => substituirGestao(tapete, anexo, arquivo)} onRemover={(anexo) => removerGestao(tapete, anexo)} />
                      </div>
                    </Card>
                  ))}
                </section>
              )}

              {!editando && !editandoProdutos && resumoFornecedor && (
                <PreviaMensagem
                  mensagem={resumoFornecedor}
                  copiada={resumoCopiado}
                  onCopiar={() => void copiarResumoFornecedor()}
                  titulo={resumoEmRascunho ? 'Resumo pra por na venda' : 'Resumo para o fornecedor'}
                  subtitulo="Gerado a partir dos dados atuais deste pedido."
                  rotuloBotao="COPIAR RESUMO"
                />
              )}
            </DialogBody>
          )}
          {detalhe && formulario && opcoes && (
            <DialogFooter className="shrink-0 border-t bg-white px-4 py-3 sm:px-6">
              <Button type="button" variant="secondary" disabled={salvando || operacaoAnexo !== null} onClick={() => { setDetalhe(null); setFormulario(null); setAdministrativo(null) }}>Fechar</Button>
              {editando ? (
                <>
                  <Button type="button" variant="ghost" disabled={salvando} onClick={() => { setFormulario(detalheParaFormulario(detalhe)); setEditando(false) }}>Cancelar edição</Button>
                  <Button type="button" loading={salvando} onClick={() => void salvarComercial()}><Pencil />Salvar dados comerciais</Button>
                </>
              ) : editandoProdutos ? detalhe.fornecedor?.chave === 'lebebe_exclusive' ? null : (
                <>
                  <Button type="button" variant="ghost" disabled={salvando} onClick={() => { setFormulario(detalheParaFormulario(detalhe)); setEditandoProdutos(false) }}>Cancelar edição</Button>
                  <Button type="button" loading={salvando} onClick={() => void salvarProdutos()}><Pencil />Salvar produtos</Button>
                </>
              ) : (
                <>
                  {podeCapacidade('pedidos_personalizados.produto_sgi_solicitar') && deveExibirAcaoProdutoSgi(detalhe) && (
                      <Button
                        type="button"
                        variant={detalhe.produtoSgi?.status === 'ERRO' || detalhe.produtoSgi?.statusRenomeacao === 'ERRO' ? 'destructive' : 'primary'}
                        loading={solicitandoProdutoSgi}
                        disabled={detalhe.produtoSgi?.status === 'PENDENTE' || detalhe.produtoSgi?.status === 'PROCESSANDO'}
                        onClick={() => setConfirmandoProdutoSgi(true)}
                      >
                        {detalhe.produtoSgi?.status === 'PENDENTE' || detalhe.produtoSgi?.status === 'PROCESSANDO'
                          ? 'Criando no SGI'
                          : detalhe.produtoSgi?.status === 'ERRO' || detalhe.produtoSgi?.statusRenomeacao === 'ERRO'
                            ? <><RefreshCw />Tentar novamente</>
                            : <><ShoppingBag />Criar produto no SGI</>}
                      </Button>
                    )}
                  {podeCapacidade('pedidos_personalizados.produtos_editar') && detalhe.fornecedor?.chave !== 'decorisi' && permiteEdicaoProdutos(detalhe.status) && (
                    <Button type="button" variant="secondary" onClick={() => setEditandoProdutos(true)}><Pencil />Editar produtos</Button>
                  )}
                  {detalhe.fornecedor?.chave === 'decorisi' ? (
                    detalhe.status === 'RASCUNHO' && <Button asChild variant="secondary"><Link href={`/pedidos-personalizados/novo?decorisiPedido=${detalhe.id}`}><Pencil />Retomar rascunho</Link></Button>
                  ) : (
                    <>
                      <Button type="button" disabled={!podeCapacidade('pedidos_personalizados.comercial_editar') || !permiteEdicaoComercial(detalhe.status, detalhe.fornecedor?.chave === 'lebebe_exclusive' ? 'lebebe_exclusive' : 'moriah_tapetes')} onClick={() => setEditando(true)}><Pencil />Editar dados comerciais</Button>
                      <Button type="button" variant="secondary" disabled={!podeCapacidade('pedidos_personalizados.administrativo_editar') || !permiteEdicaoAdministrativa(detalhe.status)} onClick={() => { setAdministrativo(detalheParaAdministrativo(detalhe)); setErrosAdministrativos({}); setConflitoAdministrativo(false); setEditandoAdministrativo(true) }}><Pencil />Editar dados administrativos</Button>
                    </>
                  )}
                  <BotaoCancelarPedido disabled={!podeCapacidade('pedidos_personalizados.cancelar')} status={detalhe.status} fornecedor={detalhe.fornecedor} onClick={() => abrirTransicao('CANCELADO')} />
                  <BotaoAvancoStatus dispensaLayout={decorisiDispensaLayout(detalhe.decorisiItens ?? [])} status={detalhe.status} fornecedor={detalhe.fornecedor} onClick={() => abrirTransicao()} className="font-semibold shadow-sm" podeVer={podeVerAvancoStatus(detalhe.status, detalhe.fornecedor?.chave)} />
                </>
              )}
              <Button type="button" variant="ghost" disabled={salvando} onClick={() => void recarregarDetalhe()}><RefreshCw />Recarregar</Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={fechandoDecorisi && podeCapacidade('pedidos_personalizados.decorisi_fechar')} onOpenChange={(aberto) => { if (!salvando) setFechandoDecorisi(aberto) }}>
        <DialogContent className="max-w-lg">
          <DialogHeader title="Fechar venda Decorisi" description="A confirmação congela os preços, quantidades, referências e versão do cálculo." />
          <DialogBody className="space-y-4">
            <Alert tone="warning" title="Confirme antes de fechar">Depois do fechamento, a composição e os preços comerciais não poderão ser alterados.</Alert>
            <div className="rounded-lg border bg-slate-50 p-4 text-sm"><p className="text-slate-500">Total autoritativo</p><p className="mt-1 text-2xl font-bold">{cotacaoDecorisiFechamento ? (Number(cotacaoDecorisiFechamento.totalCentavos) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—'}</p></div>
            <FormField id="decorisi-numero-lancamento" label="Número de lançamento" required error={!/^\d{1,6}$/.test(numeroLancamentoDecorisi) ? 'Informe um número de lançamento válido antes de fechar a venda.' : undefined}>{(f) => <Input {...f} inputMode="numeric" maxLength={6} value={numeroLancamentoDecorisi} onChange={(e) => setNumeroLancamentoDecorisi(e.target.value.replace(/\D/g, '').slice(0, 6))} />}</FormField>
          </DialogBody>
          <DialogFooter><Button type="button" variant="secondary" disabled={salvando} onClick={() => setFechandoDecorisi(false)}>Cancelar</Button><Button type="button" loading={salvando} disabled={!/^\d{1,6}$/.test(numeroLancamentoDecorisi)} onClick={() => void confirmarFechamentoDecorisi()}><CheckCircle2 />Confirmar fechamento</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmandoProdutoSgi && podeCapacidade('pedidos_personalizados.produto_sgi_solicitar')} onOpenChange={(aberto) => {
        if (solicitandoProdutoSgi) return
        setConfirmandoProdutoSgi(aberto)
        if (!aberto && produtoSgiOrigemCard) {
          setDetalhe(null)
          setFormulario(null)
          setAdministrativo(null)
          setProdutoSgiOrigemCard(false)
        }
      }}>
        <DialogContent className="max-w-lg">
          <DialogHeader
            title="Criar produto no sistema?"
            description="Será criado um novo produto no SGI para este pedido. Depois da criação, use o código gerado para lançar a venda no sistema."
          />
          <DialogBody>
            {detalhe && (
              <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm">
                <p className="text-xs font-bold uppercase tracking-wide text-sky-800">Produto que será criado</p>
                <p className="mt-1 break-words font-semibold text-slate-950">
                  {detalhe.produtoSgi?.nomeProduto ?? `LEBEBE EXCLUSIVE (${detalhe.unidade.nome} ${detalhe.cliente})`}
                </p>
                <p className="mt-4 text-xs font-bold uppercase tracking-wide text-sky-800">Preço de venda</p>
                <p className="mt-1 font-bold text-slate-950">
                  {(detalhe.produtoSgi?.preco ?? detalhe.itens.reduce((soma, item) => soma + item.totalVenda, 0)).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                </p>
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="secondary" disabled={solicitandoProdutoSgi} onClick={() => setConfirmandoProdutoSgi(false)}>Cancelar</Button>
            <Button type="button" disabled={!detalhe} loading={solicitandoProdutoSgi} onClick={() => void confirmarCriacaoProdutoSgi()}>
              {detalhe?.produtoSgi?.status === 'ERRO' ? 'Tentar novamente' : 'Criar produto SGI'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editandoAdministrativo && podeCapacidade('pedidos_personalizados.administrativo_editar')} onOpenChange={(aberto) => { if (!aberto && !salvando) setEditandoAdministrativo(false) }}>
        <DialogContent className="max-h-[calc(100dvh-1rem)] !w-[calc(100vw-1rem)] max-w-3xl sm:max-h-[90vh] sm:!w-[90vw]">
          <DialogHeader
            title="Editar dados administrativos"
            description={`Campos administrativos disponíveis no contrato atual. Versão ${detalhe?.version ?? '—'}.`}
            className="bg-gradient-to-r from-amber-50 to-orange-50"
          />
          {detalhe && administrativo && (
            <DialogBody className="space-y-5 overflow-x-hidden">
              <div className="grid gap-4 sm:grid-cols-2">
                <CampoAdministrativo id="admin-pedido-compra" label="Número do pedido de compra" erro={errosAdministrativos.numeroPedidoCompra}>
                  <Input id="admin-pedido-compra" disabled={detalhe?.status === 'EM PRODUÇÃO'} inputMode="numeric" maxLength={5} value={administrativo.numeroPedidoCompra} aria-invalid={Boolean(errosAdministrativos.numeroPedidoCompra)} aria-describedby={errosAdministrativos.numeroPedidoCompra ? 'admin-pedido-compra-erro' : undefined} onChange={(e) => atualizarCampoAdministrativo('numeroPedidoCompra', e.target.value.replace(/\D/g, '').slice(0, 5))} />
                </CampoAdministrativo>
                <CampoAdministrativo id="admin-data-fornecedor" label="Data do pedido ao fornecedor" erro={errosAdministrativos.dataPedidoFornecedor}>
                  <Input id="admin-data-fornecedor" disabled={detalhe?.status === 'EM PRODUÇÃO'} type="date" max={dataOperacionalBrasil()} value={administrativo.dataPedidoFornecedor} aria-invalid={Boolean(errosAdministrativos.dataPedidoFornecedor)} aria-describedby={errosAdministrativos.dataPedidoFornecedor ? 'admin-data-fornecedor-erro' : undefined} onChange={(e) => atualizarCampoAdministrativo('dataPedidoFornecedor', e.target.value)} />
                </CampoAdministrativo>
                <CampoAdministrativo id="admin-data-entrega" label="Previsão de Data de entrega do fornecedor" erro={errosAdministrativos.dataEntrega}>
                  <Input id="admin-data-entrega" type="date" value={administrativo.dataEntrega} aria-invalid={Boolean(errosAdministrativos.dataEntrega)} aria-describedby={errosAdministrativos.dataEntrega ? 'admin-data-entrega-erro' : undefined} onChange={(e) => atualizarCampoAdministrativo('dataEntrega', e.target.value)} />
                </CampoAdministrativo>
                <CampoAdministrativo id="admin-comprador" label="Comprador" erro={errosAdministrativos.comprador} className="sm:col-span-2">
                  <Input id="admin-comprador" disabled={detalhe?.status === 'EM PRODUÇÃO'} maxLength={40} value={administrativo.comprador} aria-invalid={Boolean(errosAdministrativos.comprador)} aria-describedby={errosAdministrativos.comprador ? 'admin-comprador-erro' : undefined} onChange={(e) => atualizarCampoAdministrativo('comprador', e.target.value)} />
                </CampoAdministrativo>
              </div>
              <div className="grid gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
                <div><p className="text-slate-500">Status atual</p><p className="font-semibold">{detalhe.status}</p><p className="mt-1 text-xs text-slate-500">Use a ação Alterar status para seguir o fluxo aprovado.</p></div>
                <div><p className="text-slate-500">Controle de versão</p><p className="font-semibold">Versão esperada: {detalhe.version}</p><p className="mt-1 text-xs text-slate-500">A atualização é atômica pela RPC administrativa.</p></div>
              </div>
              {conflitoAdministrativo && (
                <Alert tone="warning" title="Este pedido foi alterado por outra pessoa.">
                  <p>Recarregue os dados antes de continuar.</p>
                  <Button type="button" className="mt-3" variant="secondary" disabled={salvando} onClick={() => void recarregarDetalhe()}><RefreshCw />Recarregar pedido</Button>
                </Alert>
              )}
            </DialogBody>
          )}
          <DialogFooter className="shrink-0 border-t bg-white px-4 py-3 sm:px-6">
            <Button type="button" variant="secondary" disabled={salvando} onClick={() => setEditandoAdministrativo(false)}>Cancelar</Button>
            <Button type="button" disabled={conflitoAdministrativo || !detalhe || !administrativo} loading={salvando} onClick={() => void salvarAdministrativo()}><Pencil />Salvar dados administrativos</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={alterandoStatus && (!modoCancelamento || podeCapacidade('pedidos_personalizados.cancelar'))} onOpenChange={(aberto) => { if (!aberto && !salvando) fecharTransicao() }}>
        <DialogContent className="max-h-[calc(100dvh-1rem)] max-w-xl sm:max-h-[90vh]">
          {modoCancelamento ? (
            <>
              <DialogHeader
                title="Cancelar pedido?"
                description="Este pedido será marcado como cancelado. Confirme somente se realmente deseja encerrar este pedido."
              />
              {detalhe && <DialogBody className="space-y-4">
                <FormField id="transicao-justificativa" label="Justificativa" required error={errosTransicao.justificativa}>
                  {(f) => <div><textarea {...f} required maxLength={500} rows={4} className="w-full rounded-md border border-slate-300 bg-input-background px-3 py-2 text-sm aria-invalid:border-destructive aria-invalid:ring-destructive/20" value={transicao.justificativa} onChange={(e) => setTransicao({ ...transicao, justificativa: e.target.value })} /><p className="text-right text-xs text-slate-500">{transicao.justificativa.length}/500</p></div>}
                </FormField>
                {pendenciasTransicao.length > 0 && <Alert tone="warning" title="Para confirmar, falta:"><ul className="list-disc space-y-1 pl-5">{pendenciasTransicao.map((pendencia) => <li key={pendencia}>{pendencia}</li>)}</ul></Alert>}
              </DialogBody>}
              <DialogFooter className="shrink-0 flex-col-reverse gap-2 border-t bg-white px-6 py-4 sm:flex-col sm:items-stretch">
                <Button type="button" variant="secondary" className="w-full" disabled={salvando} onClick={fecharTransicao}>Voltar</Button>
                <Button type="button" variant="destructive" className="w-full" disabled={pendenciasTransicao.length > 0} loading={salvando} onClick={() => void confirmarTransicao()}>
                  <Ban />Cancelar pedido
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader
                title="Alterar status"
                description={detalhe?.status === 'RASCUNHO' && transicao.destino === 'VENDA FECHADA' ? 'Confirma que esta venda foi fechada?' : 'Confirme a transição. A versão e o histórico serão atualizados de forma atômica.'}
              />
              {detalhe && <DialogBody className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-3 text-sm">
                  <Badge tone="neutral" className="border border-slate-300 bg-white">{detalhe.status}</Badge>
                  <ArrowRight className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
                  <Badge tone="info">{transicao.destino || 'Selecione o destino'}</Badge>
                </div>
                <FormField id="status-destino" label="Destino" required error={errosTransicao.destino}>
                  {/* CANCELADO some daqui de propósito: o botão dedicado "Cancelar pedido" (mesma regra `podeCancelarPedido`) cobre esse caso com uma confirmação mais direta — ver §6 do pedido. */}
                  {(f) => <Select value={transicao.destino} onValueChange={(destino) => setTransicao((atual) => ({ ...atual, destino: destino as StatusPedidoPersonalizado }))}><SelectTrigger {...f}><SelectValue /></SelectTrigger><SelectContent>{destinosPermitidosStatus(detalhe.status, detalhe.fornecedor?.chave as 'decorisi' | 'lebebe_exclusive' | 'moriah_tapetes', decorisiDispensaLayout(detalhe.decorisiItens ?? [])).filter((status) => status !== 'CANCELADO').map((status) => <SelectItem key={status} value={status}>{status}</SelectItem>)}</SelectContent></Select>}
                </FormField>
                {detalhe.status === 'RASCUNHO' && transicao.destino === 'VENDA FECHADA' && (
                  <Alert tone="warning" title="Fechar venda?">
                    <p>Ao avançar este pedido para Venda Fechada, os produtos e personalizações do pedido não poderão mais ser editados.</p>
                    <p className="mt-2">Confira produtos, quantidades, medidas, cores, letras e demais personalizações antes de continuar. Depois desta etapa, apenas os campos permitidos nas etapas seguintes poderão ser alterados.</p>
                  </Alert>
                )}
                {exigeLancamentoNaTransicao && (
                  <FormField id="transicao-numero-lancamento" label="Número de lançamento" required helper="Necessário para fechar a venda. Fica salvo junto aos dados comerciais do pedido." error={errosTransicao.numeroLancamento}>
                    {(f) => <Input {...f} inputMode="numeric" maxLength={6} value={numeroLancamentoTransicao} onChange={(e) => setNumeroLancamentoTransicao(e.target.value.replace(/\D/g, '').slice(0, 6))} />}
                  </FormField>
                )}
                {detalhe.status === 'VENDA FECHADA' && ['AGUARDANDO LAYOUT', 'EM PRODUÇÃO'].includes(transicao.destino) && <div className="grid gap-3 sm:grid-cols-2">
                  <FormField id="transicao-pedido" label="Nº do pedido de compra" required error={errosTransicao.numeroPedidoCompra}>{(f) => <Input {...f} inputMode="numeric" maxLength={5} value={transicao.numeroPedidoCompra} onChange={(e) => setTransicao({ ...transicao, numeroPedidoCompra: e.target.value.replace(/\D/g, '').slice(0, 5) })} />}</FormField>
                  <FormField id="transicao-data-fornecedor" label="Data do pedido ao fornecedor" required error={errosTransicao.dataPedidoFornecedor}>{(f) => <Input {...f} type="date" max={dataOperacionalBrasil()} value={transicao.dataPedidoFornecedor} onChange={(e) => setTransicao({ ...transicao, dataPedidoFornecedor: e.target.value })} />}</FormField>
                  <FormField id="transicao-comprador" label="Comprador" className="sm:col-span-2" required error={errosTransicao.comprador}>{(f) => <Input {...f} maxLength={40} value={transicao.comprador} onChange={(e) => setTransicao({ ...transicao, comprador: e.target.value })} />}</FormField>
                </div>}
                {transicao.destino === 'EM PRODUÇÃO' && <div className="space-y-3">
                  <FormField id="transicao-data-entrega" label="Previsão de Data de entrega do fornecedor" required error={errosTransicao.dataEntrega}>{(f) => <Input {...f} type="date" value={transicao.dataEntrega} onChange={(e) => setTransicao({ ...transicao, dataEntrega: e.target.value })} />}</FormField>
                  <Alert tone="warning">Ao entrar em produção, os dados comerciais ficam bloqueados.</Alert>
                </div>}
                {transicao.destino === 'RECEBIDO' && <FormField id="transicao-data-recebimento" label="Data de recebimento" helper="A data de hoje é sugerida, mas pode ser alterada." required error={errosTransicao.dataRecebimento}>{(f) => <Input {...f} type="date" value={transicao.dataRecebimento} onChange={(e) => setTransicao({ ...transicao, dataRecebimento: e.target.value })} />}</FormField>}
                {pendenciasTransicao.length > 0 && <Alert tone="warning" title="Para confirmar, falta:"><ul className="list-disc space-y-1 pl-5">{pendenciasTransicao.map((pendencia) => <li key={pendencia}>{pendencia}</li>)}</ul></Alert>}
              </DialogBody>}
              <DialogFooter className="shrink-0 flex-col-reverse gap-2 border-t bg-white px-6 py-4 sm:flex-col sm:items-stretch">
                <Button type="button" variant="secondary" className="w-full" disabled={salvando} onClick={fecharTransicao}>Cancelar</Button>
                <Button
                  type="button"
                  disabled={pendenciasTransicao.length > 0}
                  loading={salvando}
                  onClick={() => void confirmarTransicao()}
                  className={`w-full ${!salvando && detalhe && transicao.destino && transicao.destino === (destinosPermitidosStatus(detalhe.status, detalhe.fornecedor?.chave as 'decorisi' | 'lebebe_exclusive' | 'moriah_tapetes', decorisiDispensaLayout(detalhe.decorisiItens ?? []))[0] ?? '') ? CLASSE_DEGRADE_AVANCO_STATUS : ''}`}
                >
                  {detalhe?.status === 'RASCUNHO' && transicao.destino === 'VENDA FECHADA'
                    ? <>Confirmar e fechar venda<ArrowRight /></>
                    : !salvando && detalhe && transicao.destino && transicao.destino === (destinosPermitidosStatus(detalhe.status, detalhe.fornecedor?.chave as 'decorisi' | 'lebebe_exclusive' | 'moriah_tapetes', decorisiDispensaLayout(detalhe.decorisiItens ?? []))[0] ?? '')
                      ? <>Avançar para {transicao.destino}<ArrowRight /></>
                      : 'Confirmar transição'}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
