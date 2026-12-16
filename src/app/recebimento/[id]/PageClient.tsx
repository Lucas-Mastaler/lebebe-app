'use client'
import { consultarCancelamentoCliente } from '@/lib/recebimento/consultar-cancelamento-cliente'

import { criarControladorDelta, consultarContextoParaNovoDelta, classificarRecusaDelta, reciboConfirmaComando, type ComandoClienteDelta } from '@/lib/recebimento/comando-delta-cliente'
import { consultarFatoFinalizacao } from '@/lib/recebimento/finalizacao-cliente'

import { useEffect, useState, useCallback, useRef } from 'react'
import { useRouter, useParams } from 'next/navigation'
import {
  ArrowLeft,
  Search,
  CheckCircle2,
  Plus,
  Minus,
  MapPin,
  AlertTriangle,
  AlertCircle,
  X,
  Play,
  Pause,
  Filter,
  Info,
  Boxes,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { ResumoCategorias } from '@/components/recebimento/ResumoCategorias'
import { NotasDoRecebimento, type NotaDoRecebimento } from '@/components/recebimento/NotasDoRecebimento'
import { quantidadeAgrupada } from '@/lib/recebimento/categorias'
import { Button as ActionButton } from '@/components/design-system/Button'
import { Alert } from '@/components/design-system/Alert'
import { useAsyncAction } from '@/components/design-system/useAsyncAction'
import type { ResultadoConferencia } from '@/lib/recebimento/conferencia-volumes'
import { createClient } from '@/lib/supabase/client'
import { isMaticEmail } from '@/lib/auth/matic-emails'
import { usePermissoes } from '@/lib/hooks/usePermissoes'
import { OSItemCard } from './OSItemCard'
import { toast } from 'sonner'
import { registroPodeFinalizar } from '@/lib/recebimento/finalizacao'
import { validarCorrecaoManual, validarDuracaoManual } from '@/lib/recebimento/correcao-manual-tempo'
import {
  calcularSegundosReintegrados,
  calcularTempoExibido,
  validarPeriodoTrabalhadoEditado,
  type DecisaoPausa,
  type PausaRevisavel,
} from '@/lib/recebimento/pausas-revisao'

// =========================================================
// Types
// =========================================================

interface Volume {
  id: string
  volume_numero: number
  qtd_prevista: number
  qtd_recebida: number
}

interface NfeItem {
  codigo_produto: string
  descricao: string
  quantidade: number
  volumes_por_item: number
}

interface RecebimentoItem {
  id: string
  recebimento_id: string
  nfe_item_id: string
  volumes_previstos_total: number
  volumes_recebidos_total: number
  volumes_por_item: number
  corredor_final: string | null
  nivel_final: string | null
  prateleira_final: string | null
  divergencia_tipo: string | null
  divergencia_obs: string | null
  avaria_foto_url: string | null
  is_os: boolean
  os_numero: string | null
  os_atualizado_em?: string | null
  numero_nf: string | null
  pedido_numero?: string | null
  nf_sources?: string[]
  nfe_item: NfeItem | null
  recebimento_item_volumes: Volume[]
  status_calculado: string
  sku_descricao: string
  sku_corredor_sugerido: string | null
  sku_nivel_sugerido: string | null
  sku_prateleira_sugerida: string | null
  sku_codigo_produto: string | null
  sku_ref_meia: string | null
  sku_ref_inteira: string | null
  sku_existe: boolean
}

interface RecebimentoDetail {
  id: string
  periodo_inicio: string
  periodo_fim: string
  data_inicio: string
  data_fim: string | null
  motorista: string | null
  status: string
  total_previsto: number
  total_recebido: number
  timer_segundos_totais: number
  timer_rodando: boolean
  timer_ultima_acao: string | null
  ultima_atividade_conferencia: string | null
  numero_recebimento?: number
  itens: RecebimentoItem[]
  nfes: NotaDoRecebimento[]
  pausas: PausaRevisavel[]
}

// =========================================================
// Main Page
// =========================================================

export default function ConferenciaPage({ sessaoPiloto = null }: { sessaoPiloto?: { authUserId: string; sessionId: string } | null }) {
  const permissoes = usePermissoes({modulo:'recebimento',rota:'/recebimento/[id]'})
  const podeVisualizar = !permissoes.loading && !permissoes.error && permissoes.capacidades['recebimento.visualizar'] !== false
  const podeConferir = permissoes.capacidades['recebimento.conferir'] !== false
  const podeFinalizar = permissoes.capacidades['recebimento.finalizar'] !== false
  const podeCancelar = permissoes.capacidades['recebimento.cancelar'] !== false
  const podeLocal = permissoes.capacidades['recebimento.sku_editar'] !== false
  const podeDivergencia = permissoes.capacidades['recebimento.divergencias_gerenciar'] !== false
  const podeTempo = permissoes.capacidades['recebimento.tempo_revisar'] !== false
  const podeCategorias = permissoes.capacidades['recebimento.categorias_editar'] !== false
  const router = useRouter()
  const params = useParams()
  const recebimentoId = params.id as string

  const [recebimento, setRecebimento] = useState<RecebimentoDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [authorized, setAuthorized] = useState(false)
  const [search, setSearch] = useState('')
  const [activeTab, setActiveTab] = useState<'itens' | 'os' | 'divergencias'>('itens')
  const [statusFilter, setStatusFilter] = useState<'tudo' | 'incompleto' | 'conferido'>('tudo')
  const [corredorFilter, setCorredorFilter] = useState<'todos' | 'A' | 'B' | 'sem_local'>('todos')
  const [timerRunning, setTimerRunning] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [showFinalizar, setShowFinalizar] = useState(false)
  const [showCategorias, setShowCategorias] = useState(false)
  const pendentesRef = useRef(new Set<string>())
  const revisaoConferencia = useRef(0)
  const recebimentoCarregadoRef = useRef<string | null>(null)
  const consultasRef = useRef(new Set<string>())
  const [itensPendentes, setItensPendentes] = useState(new Set<string>())
  const [conferindoTudo, setConferindoTudo] = useState(new Set<string>())
  const [errosConferencia, setErrosConferencia] = useState<Record<string, string>>({})
  const [reconciliarItens, setReconciliarItens] = useState(new Set<string>())
  const preparandoDelta = useRef(false)
  const controladorDelta = useRef<ReturnType<typeof criarControladorDelta> | null>(null)
  const authPiloto = sessaoPiloto?.authUserId, sessaoIdPiloto = sessaoPiloto?.sessionId
  useEffect(() => {
    controladorDelta.current = null
    if (!authPiloto || !sessaoIdPiloto) return
    let storage: Pick<Storage, 'getItem' | 'setItem'>
    try { storage = window.sessionStorage } catch { storage = { getItem: () => { throw Error('storage_indisponivel') }, setItem: () => { throw Error('storage_indisponivel') } } }
    const c = criarControladorDelta(storage, { recebimentoId, authUserId: authPiloto, sessionId: sessaoIdPiloto })
    controladorDelta.current = c
    if (c.pendente) {
      pendentesRef.current.add(c.pendente.itemId)
      setItensPendentes(new Set(pendentesRef.current))
      setReconciliarItens(prev => new Set(prev).add(c.pendente!.itemId))
      setErrosConferencia(prev => ({ ...prev, [c.pendente!.itemId]: 'Comando pendente de confirmação. Consulte o estado antes de continuar.' }))
    }
  }, [recebimentoId, authPiloto, sessaoIdPiloto])
  const [showCancelar, setShowCancelar] = useState(false)
  const [localModal, setLocalModal] = useState<RecebimentoItem | null>(null)
  const [divModal, setDivModal] = useState<RecebimentoItem | null>(null)

  // Pausas revisáveis (>15min sem interação). O modal mostra sempre a mais
  // antiga entre as pendentes; fechar sem responder (X/Esc) só esconde
  // nesta sessão — a pausa continua "pendente" no banco e reaparece no
  // próximo carregamento e na revisão da finalização (ver §13 da tarefa).
  const [pausaEmRevisao, setPausaEmRevisao] = useState<PausaRevisavel | null>(null)
  const [pausasIgnoradasNaSessao, setPausasIgnoradasNaSessao] = useState<Set<string>>(new Set())

  const notificarPausaCriada = useCallback((pausa: PausaRevisavel | null | undefined) => {
    if (!pausa) return
    setPausaEmRevisao(atual => atual ?? pausa)
  }, [])

  // Sempre que a lista de pausas mudar (reload, nova pausa criada, etc.),
  // se não houver modal aberto, mostra a pendente mais antiga que ainda não
  // foi ignorada nesta sessão. Uma por vez — nunca várias simultâneas.
  useEffect(() => {
    if (!recebimento || pausaEmRevisao) return

    const pendentes = (recebimento.pausas || [])
      .filter(p => p.status === 'pendente' && !pausasIgnoradasNaSessao.has(p.id))
      .sort((a, b) => new Date(a.inicio_pausa).getTime() - new Date(b.inicio_pausa).getTime())

    if (pendentes.length > 0) setPausaEmRevisao(pendentes[0])
  }, [recebimento, pausaEmRevisao, pausasIgnoradasNaSessao])

  function fecharPausaSemResponder() {
    if (pausaEmRevisao) {
      setPausasIgnoradasNaSessao(prev => new Set(prev).add(pausaEmRevisao.id))
    }
    setPausaEmRevisao(null)
  }

  async function responderPausa(
    pausaId: string,
    decisao: DecisaoPausa,
    periodoTrabalhadoInicio?: string,
    periodoTrabalhadoFim?: string
  ): Promise<boolean> {
    try {
      const res = await fetch(`/api/recebimento/${recebimentoId}/pausas/${pausaId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decisao,
          periodo_trabalhado_inicio: periodoTrabalhadoInicio,
          periodo_trabalhado_fim: periodoTrabalhadoFim,
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        toast.error(data.error || 'Não foi possível salvar a decisão')
        return false
      }
      // Recarrega ANTES de fechar o modal: se fechássemos primeiro, o
      // efeito que auto-seleciona a pausa pendente mais antiga rodaria com
      // o `recebimento` ainda desatualizado (a pausa recém-respondida ainda
      // apareceria como "pendente") e reabriria o mesmo modal na hora.
      await loadRecebimento()
      if (pausaEmRevisao?.id === pausaId) setPausaEmRevisao(null)
      return true
    } catch (err) {
      console.error('Erro ao responder pausa:', err)
      toast.error('Erro de conexão ao salvar a decisão')
      return false
    }
  }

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

  const loadRecebimento = useCallback(async () => {
    // Restaurar pendência não pode esconder o botão de reconciliação. Esta
    // primeira consulta só monta a página: não confirma comando nem limpa IDs.
    const consultaInicialPendente = recebimentoCarregadoRef.current !== recebimentoId
      && controladorDelta.current?.pendente?.recebimentoId === recebimentoId
    if (!podeVisualizar || (pendentesRef.current.size > 0 && !consultaInicialPendente)) return
    const revisao = revisaoConferencia.current
    try {
      const res = await fetch(`/api/recebimento/${recebimentoId}`)
      if (res.ok) {
        const data = await res.json()
        if ((pendentesRef.current.size > 0 && !consultaInicialPendente) || revisao !== revisaoConferencia.current) return
        recebimentoCarregadoRef.current = recebimentoId
        setRecebimento(data)
        // Load timer state from database
        setTimerRunning(data.timer_rodando || false)
      }
    } catch (err) {
      console.error('Erro ao carregar recebimento:', err)
    } finally {
      setLoading(false)
    }
  }, [recebimentoId, podeVisualizar])

  useEffect(() => {
    if (authorized && podeVisualizar) loadRecebimento()
  }, [authorized, podeVisualizar, loadRecebimento])

  // Polling for real-time updates (every 30 seconds) - only if recebimento is open and not editing
  useEffect(() => {
    if (!podeVisualizar || !recebimento || recebimento.status !== 'aberto') return
    // Pause polling if user is editing (modal open)
    if (localModal || divModal) return
    
    const interval = setInterval(() => {
      loadRecebimento()
    }, 30000)
    
    return () => clearInterval(interval)
  }, [recebimento, loadRecebimento, localModal, divModal, podeVisualizar])

  // Calcula o tempo mostrado na tela. Fonte única: calcularTempoExibido em
  // pausas-revisao.ts — aberto soma automático + pausas revisadas + trecho
  // ativo; fechado usa timer_segundos_totais direto (já é o bake-in final
  // da finalização, nunca soma pausas de novo por cima dele).
  useEffect(() => {
    if (!recebimento) return

    const calculateElapsed = () => calcularTempoExibido(recebimento)
    
    // Initial calculation
    setElapsedSeconds(calculateElapsed())
    
    // Update every second if timer is running
    if (recebimento.timer_rodando) {
      const interval = setInterval(() => {
        setElapsedSeconds(calculateElapsed())
      }, 1000)
      return () => clearInterval(interval)
    }
  }, [recebimento])
  
  // Toggle timer and save to database
  const podeTimer = permissoes.capacidades['recebimento.timer_operar'] !== false
  const toggleTimer = useCallback(async () => {
    if (!podeTimer || !podeVisualizar) return
    const newState = !timerRunning
    setTimerRunning(newState)
    
    try {
      await fetch(`/api/recebimento/${recebimentoId}/timer`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timer_rodando: newState })
      })
      // Reload to get updated timer state
      loadRecebimento()
    } catch (err) {
      console.error('Erro ao atualizar timer:', err)
      setTimerRunning(!newState) // Revert on error
    }
  }, [timerRunning, recebimentoId, loadRecebimento, podeTimer, podeVisualizar])
  
  // Check for inactivity and auto-pause timer (every minute).
  // IMPORTANTE: a dependência é `recebimento?.status` (valor estável), não o
  // objeto `recebimento` inteiro — este muda de referência a cada poll de
  // 30s e a cada ação otimista de quantidade, o que recriava este efeito
  // (e o setInterval de 60s) antes de completar um ciclo, impedindo a
  // verificação de inatividade de rodar de fato. Ver auditoria do timer.
  const recebimentoStatus = recebimento?.status
  useEffect(() => {
    if (!podeVisualizar || recebimentoStatus !== 'aberto') return

    let cancelado = false

    const checkInactivity = async () => {
      try {
        const res = await fetch(`/api/recebimento/${recebimentoId}/check-inactivity`, {
          method: 'POST'
        })
        if (res.ok && !cancelado) {
          const data = await res.json()
          // If timer was auto-paused, reload to update UI
          if (data.auto_paused) {
            console.log('[LOG] Timer pausado automaticamente por inatividade')
            loadRecebimento()
          }
        }
      } catch (err) {
        console.error('Erro ao verificar inatividade:', err)
      }
    }

    // Primeira verificação imediata ao entrar/recarregar a tela, depois a
    // cada minuto — não depende de esperar 60s após montar para reconciliar
    // um recebimento que já estava abandonado.
    checkInactivity()
    const interval = setInterval(checkInactivity, 60000)

    return () => {
      cancelado = true
      clearInterval(interval)
    }
  }, [recebimentoStatus, recebimentoId, loadRecebimento, podeVisualizar])

  if (permissoes.error || (!permissoes.loading && !podeVisualizar)) return <Alert tone="danger">Acesso à conferência não confirmado.</Alert>
  if (!authorized || loading || permissoes.loading) {
    return (
      <div className="max-w-7xl mx-auto p-4 space-y-4 animate-pulse">
        {/* Header skeleton */}
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-4">
            <div className="h-6 bg-slate-200 rounded w-48"></div>
            <div className="h-10 w-32 bg-slate-200 rounded"></div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-16 bg-slate-100 rounded"></div>
            ))}
          </div>
        </div>
        
        {/* Filters skeleton */}
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex gap-2 mb-3">
            <div className="h-8 w-24 bg-slate-200 rounded"></div>
            <div className="h-8 w-24 bg-slate-200 rounded"></div>
          </div>
          <div className="h-10 bg-slate-100 rounded"></div>
        </div>
        
        {/* Items skeleton */}
        <div className="space-y-3">
          {[1, 2, 3].map(i => (
            <div key={i} className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="h-5 bg-slate-200 rounded w-40 mb-3"></div>
              <div className="grid grid-cols-4 gap-2">
                {[1, 2, 3, 4].map(j => (
                  <div key={j} className="h-12 bg-slate-100 rounded"></div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (!recebimento) {
    return (
      <div className="text-center py-20 text-slate-500">
        <p>Recebimento não encontrado</p>
        <Button variant="outline" onClick={() => router.push('/recebimento')} className="mt-4">
          Voltar
        </Button>
      </div>
    )
  }

  const isFechado = recebimento.status === 'fechado'
  const isCancelado = recebimento.status === 'cancelado'
  const pctGeral = recebimento.total_previsto > 0
    ? Math.round((recebimento.total_recebido / recebimento.total_previsto) * 100)
    : 0

  // Separate normal items from OS items
  const itensNormais = recebimento.itens.filter(item => !item.is_os)
  const itensOS = recebimento.itens.filter(item => item.is_os)

  // Calculate counters for filters
  const baseItems = activeTab === 'itens' ? itensNormais : itensOS
  const totalCount = baseItems.length
  const incompletoCount = baseItems.filter(item => item.volumes_recebidos_total < item.volumes_previstos_total).length
  const conferidoCount = baseItems.filter(item => item.volumes_recebidos_total >= item.volumes_previstos_total).length
  
  // Filter items by search - dynamic multi-word search
  const filtered = baseItems
    .filter(item => {
      if (!search) return true
      const searchTerms = search.toLowerCase().trim().split(/\s+/)
      const codigo = item.nfe_item?.codigo_produto?.toLowerCase() || ''
      const itemWithRefs = item as { refs_display?: string };
      const refs = (itemWithRefs.refs_display?.toLowerCase()) || ''
      const desc = item.sku_descricao?.toLowerCase() || ''
      const osNum = item.os_numero?.toLowerCase() || ''
      const fullText = `${codigo} ${refs} ${desc} ${osNum}`

      return searchTerms.every(term => fullText.includes(term))
    })
    .filter(item => {
      if (statusFilter === 'tudo') return true
      const isComplete = item.volumes_recebidos_total >= item.volumes_previstos_total
      if (statusFilter === 'conferido') return isComplete
      if (statusFilter === 'incompleto') return !isComplete
      return true
    })
    .filter(item => {
      if (corredorFilter === 'todos') return true
      if (corredorFilter === 'sem_local') {
        const corredor = item.corredor_final || item.sku_corredor_sugerido
        const nivel = item.nivel_final || item.sku_nivel_sugerido
        const prateleira = item.prateleira_final || item.sku_prateleira_sugerida
        return !corredor || !nivel || !prateleira
      }
      const corredor = item.corredor_final || item.sku_corredor_sugerido
      return corredor === corredorFilter
    })
    .sort((a, b) => {
      // 1. Ordenar por corredor (A, B, OS)
      const corredorA = a.corredor_final || a.sku_corredor_sugerido || ''
      const corredorB = b.corredor_final || b.sku_corredor_sugerido || ''
      
      if (corredorA !== corredorB) {
        return corredorA.localeCompare(corredorB)
      }
      
      // 2. Ordenar por prateleira (numérica)
      const prateleiraA = a.prateleira_final || a.sku_prateleira_sugerida || ''
      const prateleiraB = b.prateleira_final || b.sku_prateleira_sugerida || ''
      
      if (prateleiraA !== prateleiraB) {
        const numA = parseInt(prateleiraA) || 0
        const numB = parseInt(prateleiraB) || 0
        if (numA !== numB) {
          return numA - numB
        }
        return prateleiraA.localeCompare(prateleiraB)
      }
      
      // 3. Ordenar por nome alfabético
      const nomeA = a.sku_descricao?.toLowerCase() || ''
      const nomeB = b.sku_descricao?.toLowerCase() || ''
      return nomeA.localeCompare(nomeB)
    })

  function liberarItem(itemId: string) {
    pendentesRef.current.delete(itemId)
    setItensPendentes(new Set(pendentesRef.current))
    setReconciliarItens(prev => { const next = new Set(prev); next.delete(itemId); return next })
    setConferindoTudo(prev => { const next = new Set(prev); next.delete(itemId); return next })
  }

  function aplicarConferencia(itemId: string, resultado: ResultadoConferencia) {
    setRecebimento(prev => {
      if (!prev) return prev
      const itens = prev.itens.map(it => it.id !== itemId ? it : {
        ...it,
        recebimento_item_volumes: resultado.volumes,
        volumes_recebidos_total: resultado.item_total_recebido,
        volumes_previstos_total: resultado.item_total_previsto,
        status_calculado: resultado.item_status,
      })
      return { ...prev, itens, total_recebido: itens.reduce((total, it) => total + it.volumes_recebidos_total, 0) }
    })
  }

  async function reconciliarItem(itemId: string) {
    if (consultasRef.current.has(itemId)) return
    consultasRef.current.add(itemId)
    try {
      const pendente = controladorDelta.current?.pendente
      if (sessaoPiloto && pendente?.itemId === itemId) {
        const q = new URLSearchParams({ commandId: pendente.commandId, operationContextId: pendente.operationContextId, delta: String(pendente.delta) })
        const r = await fetch(`/api/recebimento/${recebimentoId}/item/${itemId}/volume/${pendente.volumeNumero}?${q}`, { cache: 'no-store' })
        const recibo = await r.json()
        if (!r.ok || !reciboConfirmaComando(recibo, pendente)) throw Error('comando_nao_confirmado')
      }
      const res = await fetch(`/api/recebimento/${recebimentoId}`, { cache: 'no-store' })
      if (!res.ok) throw new Error('Falha na consulta de reconciliação')
      const atual: RecebimentoDetail = await res.json()
      const itemAtual = atual.itens.find(it => it.id === itemId)
      if (!itemAtual) throw new Error('Produto não encontrado na reconciliação')
      // Substitui somente o produto/OS consultado: outras operações podem estar em voo.
      const relacionados = itemAtual.is_os
        ? atual.itens.filter(it => it.is_os && it.os_numero === itemAtual.os_numero) : [itemAtual]
      const porId = new Map(relacionados.map(it => [it.id,it]))
      setRecebimento(prev => {
        if (!prev) return prev
        const itens = prev.itens.map(it => porId.get(it.id) ?? it)
        return { ...prev, status: atual.status, itens, total_recebido: itens.reduce((total, it) => total + it.volumes_recebidos_total, 0) }
      })
      if (sessaoPiloto && pendente?.itemId === itemId) controladorDelta.current!.confirmar(pendente)
      relacionados.forEach(it => liberarItem(it.id))
    } catch (error) {
      console.error('[RECEBIMENTO] Falha ao consultar conferência', { itemId, error })
      setReconciliarItens(prev => new Set(prev).add(itemId))
      setErrosConferencia(prev => ({ ...prev, [itemId]: 'Não foi possível confirmar o estado do produto. Consulte novamente para liberar a conferência.' }))
    } finally {
      consultasRef.current.delete(itemId)
    }
  }

  async function alterarQuantidade(itemId: string, alteracao?: { volumeNumero: number; delta: number }) {
    // Synchronous guard survives a card disappearing under active filters.
    if (preparandoDelta.current || !podeConferir || !podeVisualizar || pendentesRef.current.has(itemId) || showFinalizar || localModal || recebimento?.status !== 'aberto') return
    let comando: ComandoClienteDelta | undefined
    if (sessaoPiloto && alteracao) {
      const c = controladorDelta.current
      if (!c || c.bloqueado) {
        setErrosConferencia(prev => ({ ...prev, [itemId]: 'Não foi possível preparar esta alteração. Recarregue a página antes de continuar.' })); return
      }
      if (c.pendente) {
        setErrosConferencia(prev => ({ ...prev, [itemId]: 'Há uma conferência pendente de confirmação. Consulte o estado antes de continuar.' })); return
      }
      preparandoDelta.current = true
      try {
        await consultarContextoParaNovoDelta(c, recebimentoId)
        // Navegação, troca de sessão ou outra tentativa enquanto o GET estava
        // em voo não pode reutilizar seu resultado no novo controlador.
        if (controladorDelta.current !== c || c.pendente) throw Error('contexto_delta_alterado')
        comando = c.iniciar(itemId, alteracao.volumeNumero, alteracao.delta as -1 | 1)
      }
      catch { setErrosConferencia(prev => ({ ...prev, [itemId]: 'Não foi possível preparar esta alteração. Nenhum envio foi iniciado.' })); return }
      finally { preparandoDelta.current = false }
    }
    revisaoConferencia.current++
    pendentesRef.current.add(itemId)
    if (!alteracao) setConferindoTudo(prev => new Set(prev).add(itemId))
    setItensPendentes(new Set(pendentesRef.current))
    setErrosConferencia(prev => ({ ...prev, [itemId]: '' }))
    let consultarEstado = false
    try {
      const url = alteracao
        ? `/api/recebimento/${recebimentoId}/item/${itemId}/volume/${alteracao.volumeNumero}`
        : `/api/recebimento/${recebimentoId}/item/${itemId}/conferir-todos`
      // A lost response may already be committed. Never retry a delta automatically.
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        ...(alteracao ? { body: JSON.stringify(comando ? { delta: comando.delta, commandId: comando.commandId, operationContextId: comando.operationContextId } : { delta: alteracao.delta }) } : {}),
      })
      const data = await res.json()
      if (!res.ok) {
        if (comando) {
          const decisao = classificarRecusaDelta(res.status, data)
          if (decisao === 'encerrar') controladorDelta.current!.encerrar(comando)
          else if (decisao === 'recusar') controladorDelta.current!.recusar(comando)
          consultarEstado = decisao === 'reconciliar'
        } else consultarEstado = res.status >= 500
        setErrosConferencia(prev => ({ ...prev, [itemId]: typeof data?.error === 'string' ? data.error : 'Não foi possível salvar a conferência.' }))
      } else {
        if (comando) {
          if (!reciboConfirmaComando(data, comando)) throw Error('comando_nao_confirmado')
          controladorDelta.current!.confirmar(comando)
        }
        aplicarConferencia(itemId, comando ? data.resultado : data)
        notificarPausaCriada(data.pausa_criada)
      }
    } catch (error) {
      consultarEstado = true
      console.error('[RECEBIMENTO] Resposta de conferência não confirmada', { itemId, error })
      setErrosConferencia(prev => ({ ...prev, [itemId]: 'A resposta não foi confirmada. O estado do produto será consultado antes de liberar novas alterações.' }))
    } finally {
      if (consultarEstado) await reconciliarItem(itemId)
      else liberarItem(itemId)
    }
  }

  async function alterarQuantidadeOS(item: RecebimentoItem, delta: number) {
    const relacionados = recebimento?.itens.filter(it => it.is_os && it.os_numero === item.os_numero) || []
    if (!podeConferir || !podeVisualizar || !item.os_numero || relacionados.some(it => pendentesRef.current.has(it.id)) || showFinalizar
      || divModal || localModal || recebimento?.status !== 'aberto') return
    const quantidade = item.volumes_recebidos_total + delta
    if (quantidade < 0 || quantidade > item.volumes_previstos_total) return
    revisaoConferencia.current++
    relacionados.forEach(it => pendentesRef.current.add(it.id))
    setItensPendentes(new Set(pendentesRef.current))
    setErrosConferencia(prev => ({ ...prev, [item.id]:'' }))
    // Otimismo pertence à página, não ao cartão que o filtro pode desmontar.
    setRecebimento(prev => {
      if (!prev) return prev
      const itens = prev.itens.map(it => it.is_os && it.os_numero === item.os_numero ? {...it,volumes_recebidos_total:quantidade} : it)
      return {...prev,itens,total_recebido:itens.reduce((s,it) => s + it.volumes_recebidos_total,0)}
    })
    let consultar = false
    try {
      const res = await fetch(`/api/recebimento/${recebimentoId}/os/${encodeURIComponent(item.os_numero)}`,{
        method:'PATCH',headers:{'Content-Type':'application/json'},keepalive:true,
        body:JSON.stringify({volumes_recebidos:quantidade,volumes_previstos:item.volumes_previstos_total,
          volumes_recebidos_esperado:item.volumes_recebidos_total,atualizado_em_esperado:item.os_atualizado_em ?? null}),
      })
      const data = await res.json()
      if (!res.ok) {
        consultar = true
        setErrosConferencia(prev => ({...prev,[item.id]:data.error || 'Não foi possível salvar a OS.'}))
      } else if (!Number.isInteger(data.volumes_recebidos) || typeof data.updated_at !== 'string') {
        throw new Error('Resposta de OS sem quantidade/versão confirmadas')
      } else {
        setRecebimento(prev => {
          if (!prev) return prev
          const itens = prev.itens.map(it => it.is_os && it.os_numero === item.os_numero
            ? {...it,volumes_recebidos_total:data.volumes_recebidos,os_atualizado_em:data.updated_at} : it)
          return {...prev,itens,total_recebido:itens.reduce((s,it) => s + it.volumes_recebidos_total,0)}
        })
        notificarPausaCriada(data.pausa_criada)
      }
    } catch (error) {
      consultar = true
      console.error('[RECEBIMENTO OS] Resposta não confirmada',{recebimentoId,osNumero:item.os_numero,error})
      setErrosConferencia(prev => ({...prev,[item.id]:'A resposta da OS não foi confirmada. Consulte o estado salvo antes de continuar.'}))
    } finally {
      if (consultar) await reconciliarItem(item.id)
      else relacionados.forEach(it => liberarItem(it.id))
    }
  }

  // Check if can finalize
  const canFinalize = recebimento.itens.every(item =>
    registroPodeFinalizar(item.volumes_recebidos_total, item.volumes_previstos_total, item.divergencia_tipo)
  )

  // Format timer display
  const formatTime = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600)
    const mins = Math.floor((seconds % 3600) / 60)
    const secs = seconds % 60
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }

  return (
    <div className="max-w-2xl mx-auto pb-24">
      <Dialog open={showCategorias} onOpenChange={setShowCategorias}>
        <DialogContent className="max-h-[90dvh] max-w-[calc(100%-1.5rem)] gap-0 overflow-y-auto p-0 sm:max-w-2xl">
          <div className="flex items-center gap-3 border-b border-slate-100 bg-primary/5 px-5 pb-4 pt-5 pr-12 sm:gap-4 sm:px-6 sm:pr-14">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700 sm:size-12"><Boxes className="size-6" aria-hidden="true" /></span>
            <div><DialogTitle className="text-lg font-bold text-slate-900 sm:text-xl">Resumo do recebimento</DialogTitle>
            <DialogDescription className="mt-1 text-sm text-slate-600">Confira as notas e acompanhe os móveis e volumes.</DialogDescription></div>
          </div>
          <div className="space-y-5 p-4 sm:p-6">
          <NotasDoRecebimento notas={recebimento.nfes || []} />
          <ResumoCategorias podeEditar={podeCategorias} itens={recebimento.itens.filter(item => !item.is_os).map(item => ({ descricao: item.nfe_item?.descricao || '', quantidade: quantidadeAgrupada(item.volumes_previstos_total, item.volumes_por_item), previstos: item.volumes_previstos_total, conferidos: item.volumes_recebidos_total }))} />
          </div>
        </DialogContent>
      </Dialog>
      {/* Header */}
      <div className="flex items-center gap-2 sm:gap-3 mb-4">
        <button onClick={() => router.push('/recebimento')} className="p-1.5 sm:p-2 -ml-2 rounded-xl hover:bg-slate-100 flex-shrink-0">
          <ArrowLeft className="w-5 h-5 text-slate-600" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <h1 className="text-base sm:text-lg font-bold text-slate-800 truncate">Conferência</h1>
            {recebimento.numero_recebimento && (
              <span className="text-xs text-slate-400 font-mono">#{recebimento.numero_recebimento}</span>
            )}
            <button type="button" aria-label="Ver resumo por categoria" onClick={() => setShowCategorias(true)} className="rounded-lg p-2 hover:bg-slate-100"><Info className="h-4 w-4 text-slate-600" /></button>
            {!isFechado && !isCancelado && (
              <div className="flex items-center gap-1 sm:gap-1.5 bg-slate-100 rounded-lg px-1.5 sm:px-2 py-1">
                <button
                  onClick={toggleTimer}
                  disabled={!podeTimer}
                  className="p-0.5 sm:p-1 hover:bg-slate-200 rounded transition-colors"
                  aria-label={timerRunning ? 'Pausar' : 'Iniciar'}
                >
                  {timerRunning ? (
                    <Pause className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-600" />
                  ) : (
                    <Play className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-600" />
                  )}
                </button>
                <span className="text-[10px] sm:text-xs font-mono font-semibold text-slate-700">
                  {formatTime(elapsedSeconds)}
                </span>
              </div>
            )}
          </div>
          <p className="text-xs text-slate-500">
            {recebimento.nfes?.length || 0} NF(s) • {recebimento.itens.length} itens
            {recebimento.motorista && ` • ${recebimento.motorista}`}
          </p>
        </div>
        {isFechado ? (
          <span className="text-[10px] sm:text-xs font-semibold px-2 sm:px-3 py-1 rounded-full bg-green-100 text-green-700 flex-shrink-0">
            FECHADO
          </span>
        ) : isCancelado ? (
          <span className="text-[10px] sm:text-xs font-semibold px-2 sm:px-3 py-1 rounded-full bg-red-100 text-red-700 flex-shrink-0">
            CANCELADO
          </span>
        ) : (
          <div className="flex gap-1.5 sm:gap-2 flex-shrink-0">
            <Button
              size="sm"
              variant="outline"
              disabled={!podeCancelar}
              onClick={() => { if (podeCancelar) setShowCancelar(true) }}
              className="text-[10px] sm:text-xs px-2 sm:px-3"
            >
              Cancelar
            </Button>
            <Button
              size="sm"
              onClick={() => { if (podeFinalizar && pendentesRef.current.size === 0) setShowFinalizar(true) }}
              disabled={!podeFinalizar || !canFinalize || itensPendentes.size > 0}
              className="text-[10px] sm:text-xs px-2 sm:px-3"
            >
              Finalizar
            </Button>
          </div>
        )}
      </div>
      {/* Sticky Filters Container (Mobile Optimized) */}
      <div className="sticky top-0 md:top-16 z-30 bg-white/95 backdrop-blur-md pt-2 pb-2 border-b border-slate-200 shadow-sm mb-4 -mx-4 px-4 sm:-mx-6 sm:px-6">
        {/* Row 1: Search & Progress Badge */}
        <div className="flex items-center gap-2 mb-2">
          {/* Progress Badge */}
          <div className="flex-shrink-0 flex flex-col items-center justify-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2.5 sm:px-3 h-[calc(2.5rem+3svh)] relative overflow-hidden">
            <div 
              className={`absolute inset-0 transition-all duration-300 ${
                pctGeral >= 100 ? 'bg-green-500/35' : pctGeral > 0 ? 'bg-amber-400/35' : ''
              }`}
              style={{ width: `${Math.min(pctGeral, 100)}%` }}
            />
            <span className="relative z-10 text-[11px] sm:text-xs font-bold text-slate-800 tabular-nums">
              {recebimento.total_recebido}/{recebimento.total_previsto}
            </span>
            <span className="relative z-10 text-[11px] sm:text-xs font-medium text-slate-600 tabular-nums">
              {pctGeral}%
            </span>
          </div>

          {/* Search */}
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder={activeTab === 'itens' ? 'Buscar produto... (use espaços para múltiplos termos)' : 'Buscar OS...'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-8 h-[calc(2.5rem+3svh)] rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#00A5E6]/20 focus:border-[#00A5E6] text-base bg-slate-50"
            />
            {search && (
              <button onClick={() => setSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 hover:bg-slate-100 rounded p-1 transition-colors">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Scrollable Filters */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 sm:-mx-6 sm:px-6 pb-0.5">
          {/* Group 1: Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-100/70 rounded-xl shrink-0">
            <button
              onClick={() => setActiveTab('itens')}
              className={`px-3 py-1.5 rounded-lg font-medium text-[11px] transition-all ${
                activeTab === 'itens' ? 'bg-[#00A5E6] text-white shadow-sm' : 'text-slate-600'
              }`}
            >
              Itens ({itensNormais.length})
            </button>
            <button
              onClick={() => setActiveTab('os')}
              className={`px-3 py-1.5 rounded-lg font-medium text-[11px] transition-all ${
                activeTab === 'os' ? 'bg-[#00A5E6] text-white shadow-sm' : 'text-slate-600'
              }`}
            >
              OS ({itensOS.length})
            </button>
            <button
              onClick={() => setActiveTab('divergencias')}
              className={`px-3 py-1.5 rounded-lg font-medium text-[11px] transition-all ${
                activeTab === 'divergencias' ? 'bg-amber-600 text-white shadow-sm' : 'text-slate-600'
              }`}
              title="Itens com problemas neste recebimento (faltou, sobrou, avaria)"
            >
              Divergências
            </button>
          </div>

          {/* Group 2: Status */}
          <div className="flex items-center gap-1 p-1 bg-slate-100/70 rounded-xl shrink-0">
            <button
              onClick={() => setStatusFilter('tudo')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all ${
                statusFilter === 'tudo' ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-600'
              }`}
            >
              Tudo <span className="opacity-75">({totalCount})</span>
            </button>
            <button
              onClick={() => setStatusFilter('incompleto')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all ${
                statusFilter === 'incompleto' ? 'bg-amber-500 text-white shadow-sm' : 'text-slate-600'
              }`}
            >
              Incompleto <span className="opacity-75">({incompletoCount})</span>
            </button>
            <button
              onClick={() => setStatusFilter('conferido')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all ${
                statusFilter === 'conferido' ? 'bg-green-500 text-white shadow-sm' : 'text-slate-600'
              }`}
            >
              Conferido <span className="opacity-75">({conferidoCount})</span>
            </button>
          </div>

          {/* Group 3: Corredor */}
          {activeTab === 'itens' && (
            <div className="flex items-center gap-1 p-1 bg-slate-100/70 rounded-xl shrink-0">
              <span className="text-[10px] uppercase font-bold text-slate-400 px-1">Corredor</span>
              <button
                onClick={() => setCorredorFilter('todos')}
                className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition-all ${
                  corredorFilter === 'todos' ? 'bg-slate-700 text-white shadow-sm' : 'text-slate-600'
                }`}
              >
                Todos
              </button>
              <button
                onClick={() => setCorredorFilter('A')}
                className={`px-2 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                  corredorFilter === 'A' ? 'bg-orange-600 text-white shadow-sm' : 'text-orange-600'
                }`}
              >
                A
              </button>
              <button
                onClick={() => setCorredorFilter('B')}
                className={`px-2 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                  corredorFilter === 'B' ? 'bg-blue-700 text-white shadow-sm' : 'text-blue-700'
                }`}
              >
                B
              </button>
              <button
                onClick={() => setCorredorFilter('sem_local')}
                className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition-all whitespace-nowrap ${
                  corredorFilter === 'sem_local' ? 'bg-slate-700 text-white shadow-sm' : 'text-slate-600'
                }`}
              >
                Sem local
              </button>
            </div>
          )}
        </div>
      </div>

      {reconciliarItens.size > 0 && (
        <Alert tone="danger" className="mb-3">
          Há conferência sem confirmação. Consulte o estado salvo antes de continuar.
          {[...reconciliarItens].map(itemId => (
            <ActionButton key={itemId} variant="secondary" size="sm" onClick={() => reconciliarItem(itemId)}>
              Consultar novamente
            </ActionButton>
          ))}
        </Alert>
      )}
      {/* Items list */}
      <div className="space-y-3">
        {activeTab === 'itens' ? (
          <>
            {filtered.map(item => (
              <ItemCard
                key={item.id}
                item={item}
                isFechado={isFechado || isCancelado}
                pendente={itensPendentes.has(item.id)}
                conferindoTudo={conferindoTudo.has(item.id)}
                erro={errosConferencia[item.id]}
                onAlterarQuantidade={alteracao => alterarQuantidade(item.id, alteracao)}
                onLocalClick={() => { if (podeLocal && pendentesRef.current.size === 0) setLocalModal(item) }}
                localBloqueado={!podeLocal || itensPendentes.size > 0}
                podeConferir={podeConferir}
                divergenciaBloqueada={!podeDivergencia}
                onDivClick={() => { if (podeDivergencia && pendentesRef.current.size === 0) setDivModal(item) }}
              />
            ))}
          </>
        ) : activeTab === 'os' ? (
          <>
            {filtered.map(item => (
              <OSItemCard
                key={item.id}
                item={item}
                isFechado={isFechado || isCancelado}
                podeConferir={podeConferir}
                podeDivergencia={podeDivergencia}
                pendente={itensPendentes.has(item.id)}
                erro={errosConferencia[item.id]}
                onAlterarQuantidade={delta => alterarQuantidadeOS(item,delta)}
                onDivClick={() => { if (podeDivergencia && pendentesRef.current.size === 0) setDivModal(item) }}
              />
            ))}
          </>
        ) : (
          <DivergenciasTab recebimentoId={recebimentoId} itens={recebimento.itens} onReload={loadRecebimento} />
        )}

        {filtered.length === 0 && activeTab !== 'divergencias' && (
          <p className="text-center py-10 text-slate-400 text-sm">Nenhum item encontrado</p>
        )}
      </div>

      {/* Finalizar Modal */}
      {/* Pausa revisável pendente (>15min sem interação) */}
      {pausaEmRevisao && podeTempo && (
        <PausaRevisavelModal
          pausa={pausaEmRevisao}
          onFechar={fecharPausaSemResponder}
          onResponder={(decisao, inicio, fim) => responderPausa(pausaEmRevisao.id, decisao, inicio, fim)}
        />
      )}

      {showFinalizar && podeFinalizar && (
        <FinalizarModal
          pilotoContinuado={Boolean(sessaoPiloto)}
          podeTempo={podeTempo}
          podeDivergencia={podeDivergencia}
          recebimentoId={recebimentoId}
          pausasIniciais={recebimento?.pausas || []}
          onClose={() => setShowFinalizar(false)}
          onSuccess={() => router.push('/recebimento')}
        />
      )}

      {/* Cancelar Modal */}
      {showCancelar && podeCancelar && (
        <CancelarModal
          pilotoContinuado={Boolean(sessaoPiloto)}
          recebimentoId={recebimentoId}
          onClose={() => setShowCancelar(false)}
          onSuccess={() => {
            setRecebimento(prev => prev ? { ...prev, status: 'cancelado' } : prev)
            setShowCancelar(false)
          }}
        />
      )}

      {/* Local Modal */}
      {localModal && podeLocal && (
        <LocalModal
          item={localModal}
          recebimentoId={recebimentoId}
          onClose={() => setLocalModal(null)}
          onSave={async (corredor, nivel, prateleira, volumesPorItem) => {
            setLocalModal(null)
            // Reload data from server to get new volumes created/deleted
            await loadRecebimento()
          }}
        />
      )}

      {/* Divergência Modal */}
      {divModal && podeDivergencia && (
        <DivergenciaModal
          item={divModal}
          recebimentoId={recebimentoId}
          onClose={() => setDivModal(null)}
          onSave={(tipo, obs, pausaCriada, osAtualizadoEm) => {
            setRecebimento(prev => {
              if (!prev) return prev
              return {
                ...prev,
                itens: prev.itens.map(it =>
                  (it.id === divModal.id || (divModal.is_os && it.is_os && it.os_numero === divModal.os_numero))
                    ? { ...it, divergencia_tipo: tipo, divergencia_obs: obs, ...(osAtualizadoEm ? {os_atualizado_em:osAtualizadoEm} : {}) }
                    : it
                ),
              }
            })
            setDivModal(null)
            notificarPausaCriada(pausaCriada)
          }}
        />
      )}
    </div>
  )
}

// =========================================================
// Item Card
// =========================================================

function ItemCard({
  item,
  isFechado,
  onAlterarQuantidade,
  pendente,
  conferindoTudo,
  erro,
  localBloqueado,
  podeConferir,
  divergenciaBloqueada,
  onLocalClick,
  onDivClick,
}: {
  item: RecebimentoItem
  isFechado: boolean
  onAlterarQuantidade: (alteracao?: { volumeNumero: number; delta: number }) => Promise<void>
  pendente: boolean
  conferindoTudo: boolean
  erro?: string
  localBloqueado: boolean
  podeConferir: boolean
  divergenciaBloqueada: boolean
  onLocalClick: () => void
  onDivClick: () => void
}) {
  const conferirTodos = useAsyncAction(async () => { await onAlterarQuantidade() })
  const todosConferidos = item.recebimento_item_volumes.length > 0
    && item.recebimento_item_volumes.every(v => v.qtd_recebida === v.qtd_prevista)
    && item.volumes_recebidos_total === item.volumes_previstos_total

  const status = item.status_calculado
  const bgColor =
    status === 'concluido' ? 'border-green-300 bg-green-50/50'
      : status === 'parcial' ? 'border-amber-300 bg-amber-50/30'
        : 'border-slate-200 bg-white'

  const totalPct = item.volumes_previstos_total > 0
    ? Math.round((item.volumes_recebidos_total / item.volumes_previstos_total) * 100)
    : 0

  return (
    <div className={`rounded-xl border-2 p-4 transition-all ${bgColor}`}>
      {/* Header */}
      <div className="flex items-start justify-between mb-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5 flex-wrap">
            <p className="text-xs font-mono text-slate-500">{(item as { refs_display?: string }).refs_display || item.nfe_item?.codigo_produto}</p>
            {item.nf_sources && item.nf_sources.length > 0 ? (
              item.nf_sources.map(nf => (
                <span key={nf} className="text-[10px] bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded font-mono">
                  NF {nf}
                </span>
              ))
            ) : item.numero_nf && (
              <span className="text-[10px] bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded font-mono">
                NF {item.numero_nf}
              </span>
            )}
            {item.nf_sources && item.nf_sources.length > 1 && (
              <span 
                className="text-[10px] bg-purple-50 text-purple-700 px-1.5 py-0.5 rounded font-semibold cursor-help" 
                title={`Agrupado de ${item.nf_sources.length} NFs: ${item.nf_sources.join(', ')}`}
              >
                📦 {item.nf_sources.length} NFs
              </span>
            )}
          </div>
          <p className="font-semibold text-sm text-slate-800 leading-tight">
            {item.sku_descricao || item.nfe_item?.descricao}
          </p>
        </div>
        {!isFechado && podeConferir ? (
          <ActionButton
            type="button"
            variant="secondary"
            size="sm"
            className="ml-2 min-h-10 whitespace-normal text-center"
            aria-label={'Conferir todos os volumes de ' + (item.sku_descricao || item.nfe_item?.descricao || 'produto')}
            loading={conferindoTudo || conferirTodos.loading}
            disabled={pendente || todosConferidos}
            onClick={() => { void conferirTodos.run() }}
          >
            {conferindoTudo || conferirTodos.loading ? 'Conferindo…' : todosConferidos ? 'Conferido' : 'Conferir todos'}
          </ActionButton>
        ) : status === 'concluido' && (
          <div className="ml-2 p-1 rounded-full bg-green-100">
            <CheckCircle2 className="w-4 h-4 text-green-600" />
          </div>
        )}
      </div>
      {erro && <Alert tone="danger" className="mb-3 text-xs">{erro}</Alert>}

      {/* Local info */}
      <div className="flex items-center gap-2 text-xs mb-3">
        <MapPin className="w-3.5 h-3.5 text-slate-500" />
        <span className={`font-bold ${
          (item.corredor_final || item.sku_corredor_sugerido) === 'A' ? 'text-orange-600' :
          (item.corredor_final || item.sku_corredor_sugerido) === 'B' ? 'text-blue-700' :
          'text-slate-600'
        }`}>
          {item.corredor_final || item.sku_corredor_sugerido || '—'}
          {' / '}
          {(item.prateleira_final || item.sku_prateleira_sugerida) || '—'}
          {' / '}
          {item.nivel_final || item.sku_nivel_sugerido || '—'}
        </span>
        <span className="text-[10px] bg-slate-100 px-1.5 py-0.5 rounded font-medium">
          {item.recebimento_item_volumes.length}vol
        </span>
        {item.divergencia_tipo && (
          <span className="ml-auto px-2 py-0.5 rounded-full bg-red-100 text-red-600 font-medium">
            {item.divergencia_tipo}
          </span>
        )}
      </div>

      {/* Progress */}
      <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
        <span>Total: <span className={`${
          item.volumes_previstos_total >= 7 ? 'px-1.5 py-0.5 rounded bg-red-100 text-red-700 font-semibold' :
          item.volumes_previstos_total >= 4 ? 'px-1.5 py-0.5 rounded bg-orange-100 text-orange-700 font-semibold' :
          ''
        }`}>{item.volumes_recebidos_total}/{item.volumes_previstos_total}</span></span>
        <span>{totalPct}%</span>
      </div>
      <div className="w-full bg-slate-100 rounded-full h-1.5 mb-3">
        <div
          className={`h-1.5 rounded-full transition-all ${
            totalPct >= 100 ? 'bg-green-500' : totalPct > 0 ? 'bg-amber-400' : 'bg-slate-200'
          }`}
          style={{ width: `${Math.min(totalPct, 100)}%` }}
        />
      </div>

      {/* Volume badges - horizontal row with individual tap buttons */}
      <div className="space-y-2">
        {item.recebimento_item_volumes.map(vol => {
          const volComplete = vol.qtd_recebida >= vol.qtd_prevista
          const volProgress = vol.qtd_prevista > 0 ? (vol.qtd_recebida / vol.qtd_prevista) * 100 : 0
          
          return (
            <div key={vol.id} className="flex items-center gap-2">
              {/* Volume badge */}
              <div className={`flex-shrink-0 w-14 h-10 rounded-lg flex items-center justify-center font-bold text-xs ${
                volComplete ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'
              }`}>
                V{vol.volume_numero}
              </div>
              
              {/* Progress bar */}
              <div className="flex-1 h-10 rounded-lg border-2 border-slate-200 overflow-hidden relative bg-white">
                <div 
                  className={`absolute inset-y-0 left-0 transition-all ${
                    volComplete ? 'bg-green-200' : 'bg-blue-100'
                  }`}
                  style={{ width: `${volProgress}%` }}
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className={`text-sm font-bold ${
                    volComplete ? 'text-green-700' :
                    vol.qtd_prevista >= 7 ? 'px-1.5 py-0.5 rounded bg-red-100 text-red-700' :
                    vol.qtd_prevista >= 4 ? 'px-1.5 py-0.5 rounded bg-orange-100 text-orange-700' :
                    'text-slate-700'
                  }`}>
                    {vol.qtd_recebida}/{vol.qtd_prevista}
                  </span>
                </div>
              </div>
              
              {/* +/- Buttons */}
              {!isFechado && podeConferir && (
                <div className="flex gap-1">
                  {/* - Button (only show if volume has items) */}
                  {vol.qtd_recebida > 0 && (
                    <button
                      onClick={() => onAlterarQuantidade({ volumeNumero: vol.volume_numero, delta: -1 })}
                      disabled={pendente}
                      className="flex-shrink-0 w-10 h-10 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-30 flex items-center justify-center transition-all shadow-sm active:scale-95"
                    >
                      <span className="text-slate-600 font-bold text-lg">−</span>
                    </button>
                  )}
                  
                  {/* + Button */}
                  <button
                    onClick={() => onAlterarQuantidade({ volumeNumero: vol.volume_numero, delta: 1 })}
                    disabled={volComplete || pendente}
                    className="flex-shrink-0 w-10 h-10 rounded-lg bg-[#00A5E6] hover:bg-[#0090cc] disabled:opacity-30 disabled:bg-slate-200 flex items-center justify-center transition-all shadow-sm active:scale-95"
                  >
                    {volComplete ? (
                      <CheckCircle2 className="w-5 h-5 text-green-600" />
                    ) : (
                      <Plus className="w-5 h-5 text-white" />
                    )}
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Actions */}
      {!isFechado && (
        <div className="flex gap-2 mt-3">
          <button
            onClick={onLocalClick}
            disabled={localBloqueado}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors"
          >
            <MapPin className="w-3.5 h-3.5" />
            Local
          </button>
          <button
            onClick={onDivClick}
            disabled={divergenciaBloqueada}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Divergência
          </button>
        </div>
      )}
    </div>
  )
}

// =========================================================
// Local Modal
// =========================================================

function LocalModal({
  item,
  recebimentoId,
  onClose,
  onSave,
}: {
  item: RecebimentoItem
  recebimentoId: string
  onClose: () => void
  onSave: (corredor: string, nivel: string, prateleira: string, volumesPorItem: number) => Promise<void>
}) {
  const [corredor, setCorredor] = useState(item.corredor_final || item.sku_corredor_sugerido || '')
  const [nivel, setNivel] = useState(item.nivel_final || item.sku_nivel_sugerido || '')
  const [prateleira, setPrateleira] = useState(item.prateleira_final || item.sku_prateleira_sugerida || '')
  const [volumesPorItem, setVolumesPorItem] = useState(item.volumes_por_item || 1)
  const [saving, setSaving] = useState(false)
  const [editRefMeia, setEditRefMeia] = useState(item.sku_ref_meia || '')
  const [editRefInteira, setEditRefInteira] = useState(item.sku_ref_inteira || '')
  const [savingRefs, setSavingRefs] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)

  const refChanged = editRefMeia !== (item.sku_ref_meia || '') || editRefInteira !== (item.sku_ref_inteira || '')

  async function executeSaveRefs() {
    setSavingRefs(true)
    try {
      if (item.sku_existe && item.sku_codigo_produto) {
        // PATCH em SKU existente
        const payload: Record<string, unknown> = {}
        if (editRefMeia !== (item.sku_ref_meia || '')) payload.ref_meia = editRefMeia || null
        if (editRefInteira !== (item.sku_ref_inteira || '')) payload.ref_inteira = editRefInteira || null
        const res = await fetch(`/api/matic/sku/${encodeURIComponent(item.sku_codigo_produto)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const json = await res.json()
        if (!res.ok) {
          toast.error(`Erro ao salvar refs: ${json.error || 'desconhecido'}`)
          return false
        } else {
          toast.success('Refs salvas com sucesso')
          return true
        }
      } else {
        // POST cria SKU novo
        const codigoNF = item.nfe_item?.codigo_produto || ''
        const payload = {
          codigo_produto: codigoNF,
          descricao: item.sku_descricao || item.nfe_item?.descricao || '',
          ref_meia: editRefMeia || null,
          ref_inteira: editRefInteira || null,
          volumes_por_item: item.volumes_por_item || 1,
          ativo: true,
        }
        const res = await fetch('/api/matic/sku', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const json = await res.json()
        if (!res.ok) {
          toast.error(`Erro ao criar SKU: ${json.error || 'desconhecido'}`)
          return false
        } else {
          toast.success('SKU criado e refs salvas')
          return true
        }
      }
    } catch {
      toast.error('Erro de conexão ao salvar refs')
      return false
    } finally {
      setSavingRefs(false)
    }
  }

  function handleCancelConfirm() {
    setShowConfirm(false)
  }

  async function handleSave() {
    // Se refs foram alteradas, mostrar confirmação antes de salvar
    if (refChanged) {
      setShowConfirm(true)
      return
    }

    // Se refs não foram alteradas, salvar local direto
    await executeSaveLocalOnly()
  }

  async function executeSaveLocalOnly() {
    setSaving(true)
    try {
      const res = await fetch(`/api/recebimento/${recebimentoId}/item/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          corredor_final: corredor, 
          nivel_final: nivel,
          prateleira_final: prateleira,
          volumes_por_item: volumesPorItem 
        }),
      })
      if (!res.ok) {
        const errorText = await res.text()
        console.error('Erro ao salvar local:', errorText)
        toast.error('Não foi possível salvar o local. Verifique os dados.')
        setSaving(false)
        return
      }

      toast.success('Local salvo com sucesso')
      await onSave(corredor, nivel, prateleira, volumesPorItem)
    } catch (err) {
      console.error('Erro ao salvar local:', err)
      toast.error('Erro de conexão ao salvar local')
    } finally {
      setSaving(false)
    }
  }

  async function executeSaveWithRefs() {
    setSaving(true)
    setShowConfirm(false)
    try {
      // 1. Salvar local primeiro
      const res = await fetch(`/api/recebimento/${recebimentoId}/item/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          corredor_final: corredor, 
          nivel_final: nivel,
          prateleira_final: prateleira,
          volumes_por_item: volumesPorItem 
        }),
      })
      if (!res.ok) {
        const errorText = await res.text()
        console.error('Erro ao salvar local:', errorText)
        toast.error('Não foi possível salvar o local. Verifique os dados.')
        setSaving(false)
        return
      }

      // 2. Salvar refs
      const refsSaved = await executeSaveRefs()
      if (!refsSaved) {
        // Falha ao salvar refs - não fechar modal
        setSaving(false)
        return
      }

      // 3. Tudo salvo com sucesso
      toast.success('Local salvo com sucesso')
      await onSave(corredor, nivel, prateleira, volumesPorItem)
    } catch (err) {
      console.error('Erro ao salvar local:', err)
      toast.error('Erro de conexão ao salvar local')
    } finally {
      setSaving(false)
    }
  }

  const corredores = ['A', 'B', 'OS']
  const niveis = ['ACIMA', 'MEIO', 'ABAIXO']

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-md p-6 shadow-xl" onClick={e => e.stopPropagation()}>
        <h3 className="font-bold text-slate-800 mb-1">Local de Estocagem</h3>
        <p className="text-xs text-slate-500 mb-4">{item.nfe_item?.codigo_produto} — {item.sku_descricao}</p>

        <div className="mb-4">
          <label className="text-sm font-medium text-slate-600 block mb-2">Corredor</label>
          <div className="flex gap-2">
            {corredores.map(c => (
              <button
                key={c}
                onClick={() => setCorredor(c)}
                className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all ${
                  corredor === c
                    ? 'bg-[#00A5E6] text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-4">
          <label className="text-sm font-medium text-slate-600 block mb-2">Nível</label>
          <div className="flex gap-2">
            {niveis.map(n => (
              <button
                key={n}
                onClick={() => setNivel(n)}
                className={`flex-1 py-3 rounded-xl font-bold text-xs transition-all ${
                  nivel === n
                    ? 'bg-[#00A5E6] text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-4">
          <label className="text-sm font-medium text-slate-600 block mb-2">
            Prateleira
            <span className="text-xs text-slate-400 ml-1">(número da prateleira)</span>
          </label>
          <input
            type="text"
            placeholder="Ex: 1, 2, 15, 30..."
            value={prateleira}
            onChange={e => setPrateleira(e.target.value)}
            className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#00A5E6]/30 focus:border-[#00A5E6]"
          />
        </div>

        <div className="mb-6">
          <label className="text-sm font-medium text-slate-600 block mb-2">
            Volumes por Item
            <span className="text-xs text-slate-400 ml-1">(quantos volumes cada unidade tem)</span>
          </label>
          <input
            type="number"
            min="1"
            max="20"
            value={volumesPorItem}
            onChange={e => setVolumesPorItem(Math.max(1, parseInt(e.target.value) || 1))}
            className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#00A5E6]/30 focus:border-[#00A5E6]"
          />
        </div>

        {/* Refs edit (sensíveis) */}
        <div className="bg-amber-50/40 border border-amber-200 rounded-lg p-3 mb-6">
          <div className="flex items-center gap-1.5 mb-2">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            <span className="text-xs font-semibold text-amber-700">Refs do cadastro SKU (sensível)</span>
          </div>
          <div className="flex gap-2 items-end">
            <div className="flex-1 min-w-0">
              <label className="text-xs text-amber-600 block mb-1">Ref meia</label>
              <input
                type="text"
                value={editRefMeia}
                onChange={e => setEditRefMeia(e.target.value)}
                className="w-full border border-amber-300 rounded-md px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-amber-400 bg-white"
                placeholder="Ref meia"
              />
            </div>
            <div className="flex-1 min-w-0">
              <label className="text-xs text-amber-600 block mb-1">Ref inteira</label>
              <input
                type="text"
                value={editRefInteira}
                onChange={e => setEditRefInteira(e.target.value)}
                className="w-full border border-amber-300 rounded-md px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-amber-400 bg-white"
                placeholder="Ref inteira"
              />
            </div>
          </div>

          {/* Modal de confirmação inline */}
          {showConfirm && (
            <div className="mt-3 p-2.5 bg-amber-100 border border-amber-300 rounded-md">
              <p className="text-xs text-amber-800 mb-2 leading-relaxed">
                <strong>Atenção:</strong> Alterar Ref meia ou Ref inteira pode afetar o matching de futuras notas fiscais e pode gerar SKU duplicado se preenchido incorretamente. Confirma salvar?
              </p>
              <div className="flex gap-2">
                <button
                  onClick={handleCancelConfirm}
                  className="flex-1 py-1.5 rounded-md text-xs font-medium border border-amber-300 text-amber-700 hover:bg-amber-50 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={executeSaveWithRefs}
                  disabled={saving}
                  className="flex-1 py-1.5 rounded-md text-xs font-medium bg-amber-600 text-white hover:bg-amber-700 transition-colors disabled:opacity-50"
                >
                  {saving ? 'Salvando...' : 'Confirmar e Salvar'}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex gap-3">
          <Button variant="outline" onClick={onClose} className="flex-1" disabled={saving}>Cancelar</Button>
          <Button onClick={handleSave} className="flex-1" disabled={saving}>
            {saving ? 'Salvando...' : 'Salvar'}
          </Button>
        </div>
      </div>
    </div>
  )
}

// =========================================================
// Divergência Modal
// =========================================================

function DivergenciaModal({
  item,
  recebimentoId,
  onClose,
  onSave,
}: {
  item: RecebimentoItem
  recebimentoId: string
  onClose: () => void
  onSave: (tipo: string | null, obs: string | null, pausaCriada?: PausaRevisavel | null, osAtualizadoEm?: string) => void
}) {
  const [tipo, setTipo] = useState(item.divergencia_tipo || '')
  const [obs, setObs] = useState(item.divergencia_obs || '')
  const [saving, setSaving] = useState(false)

  const tipos = [
    { value: 'faltou', label: 'Faltou', color: 'bg-red-100 text-red-700 border-red-300' },
    { value: 'sobrou', label: 'Sobrou', color: 'bg-blue-100 text-blue-700 border-blue-300' },
    { value: 'avaria', label: 'Avaria', color: 'bg-amber-100 text-amber-700 border-amber-300' },
  ]

  async function handleSave() {
    setSaving(true)
    try {
      const endpoint = item.is_os && item.os_numero
        ? `/api/recebimento/${recebimentoId}/os/${encodeURIComponent(item.os_numero)}`
        : `/api/recebimento/${recebimentoId}/item/${item.id}`
      const payload = item.is_os
        ? {
            volumes_recebidos: item.volumes_recebidos_total,
            volumes_previstos: item.volumes_previstos_total,
            volumes_recebidos_esperado: item.volumes_recebidos_total,
            atualizado_em_esperado: item.os_atualizado_em ?? null,
            divergencia_tipo: tipo || null,
            divergencia_obs: obs || null,
          }
        : {
            divergencia_tipo: tipo || null,
            divergencia_obs: obs || null,
          }
      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (res.ok) {
        const data = await res.json().catch(() => null)
        toast.success(tipo ? 'Divergência registrada' : 'Divergência removida')
        onSave(tipo || null, obs || null, data?.pausa_criada, data?.updated_at)
      } else {
        const falha = await res.json().catch(() => null)
        toast.error(falha?.error || 'Não foi possível salvar a divergência')
      }
    } catch (err) {
      console.error('Erro ao salvar divergência:', err)
      toast.error('Erro de conexão ao salvar divergência')
    } finally {
      setSaving(false)
    }
  }

  function handleClear() {
    setTipo('')
    setObs('')
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-md p-6 shadow-xl" onClick={e => e.stopPropagation()}>
        <h3 className="font-bold text-slate-800 mb-1">Registrar Divergência</h3>
        <p className="text-xs text-slate-500 mb-4">
          {item.is_os ? `OS ${item.os_numero}` : item.nfe_item?.codigo_produto} — {item.sku_descricao}
        </p>

        <div className="mb-4">
          <label className="text-sm font-medium text-slate-600 block mb-2">Tipo</label>
          <div className="flex gap-2">
            {tipos.map(t => (
              <button
                key={t.value}
                onClick={() => setTipo(tipo === t.value ? '' : t.value)}
                className={`flex-1 py-3 rounded-xl font-bold text-sm border-2 transition-all ${
                  tipo === t.value ? t.color : 'bg-slate-50 text-slate-500 border-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-6">
          <label className="text-sm font-medium text-slate-600 block mb-1">Observação</label>
          <textarea
            value={obs}
            onChange={e => setObs(e.target.value)}
            rows={3}
            placeholder="Descreva a divergência..."
            className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#00A5E6]/30 focus:border-[#00A5E6] resize-none"
          />
        </div>

        {(tipo || obs) && (
          <button onClick={handleClear} className="text-xs text-red-500 hover:underline mb-3 block">
            Limpar divergência
          </button>
        )}

        <div className="flex gap-3">
          <Button variant="outline" onClick={onClose} className="flex-1" disabled={saving}>Cancelar</Button>
          <Button onClick={handleSave} className="flex-1" disabled={saving}>
            {saving ? 'Salvando...' : 'Salvar'}
          </Button>
        </div>
      </div>
    </div>
  )
}

// =========================================================
// Finalizar Modal
// =========================================================

interface ProblemaPendente {
  id: string
  descricao: string
  recebimento_id: string
  created_at: string
}

/** Formata um Date para o valor esperado por <input type="datetime-local"> (hora local do navegador). */
function paraDatetimeLocal(data: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${data.getFullYear()}-${pad(data.getMonth() + 1)}-${pad(data.getDate())}T${pad(data.getHours())}:${pad(data.getMinutes())}`
}

/** Formata segundos como "XXh XXmin" para exibição breve ao operador. */
function formatarDuracaoBreve(segundos: number): string {
  const horas = Math.floor(segundos / 3600)
  const minutos = Math.floor((segundos % 3600) / 60)
  return `${horas}h ${String(minutos).padStart(2, '0')}min`
}

// =========================================================
// Modal de pausa revisável (>15min sem interação)
// =========================================================

function PausaRevisavelModal({
  pausa,
  onFechar,
  onResponder,
}: {
  pausa: PausaRevisavel
  onFechar: () => void
  onResponder: (decisao: DecisaoPausa, inicioIso?: string, fimIso?: string) => Promise<boolean>
}) {
  const [view, setView] = useState<'principal' | 'editar'>('principal')
  const [salvando, setSalvando] = useState<DecisaoPausa | null>(null)
  const [erro, setErro] = useState('')

  const inicioPausa = new Date(pausa.inicio_pausa)
  const fimPausa = new Date(pausa.fim_pausa)
  const ultimaAtividade = new Date(pausa.ultima_atividade)

  const totalSemInteracaoMin = Math.round((fimPausa.getTime() - ultimaAtividade.getTime()) / 60000)
  const tempoPausadoMin = Math.round(pausa.duracao_pausa_segundos / 60)

  // A pausa quase sempre cabe no mesmo dia — nesse caso só pede horário
  // (sem pedir data completa desnecessariamente). Só usa datetime-local
  // completo quando a pausa atravessa a meia-noite.
  const mesmoDia = inicioPausa.toDateString() === fimPausa.toDateString()

  const pad = (n: number) => String(n).padStart(2, '0')
  const paraHora = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`

  const [horaInicio, setHoraInicio] = useState(mesmoDia ? paraHora(inicioPausa) : paraDatetimeLocal(inicioPausa))
  const [horaFim, setHoraFim] = useState(mesmoDia ? paraHora(fimPausa) : paraDatetimeLocal(fimPausa))

  async function decidir(decisao: DecisaoPausa) {
    setSalvando(decisao)
    await onResponder(decisao)
    setSalvando(null)
  }

  async function confirmarEdicao() {
    setErro('')
    let inicioIso: string
    let fimIso: string

    if (mesmoDia) {
      const [hI, mI] = horaInicio.split(':').map(Number)
      const [hF, mF] = horaFim.split(':').map(Number)
      const dIni = new Date(inicioPausa)
      dIni.setHours(hI, mI, 0, 0)
      const dFim = new Date(inicioPausa)
      dFim.setHours(hF, mF, 0, 0)
      inicioIso = dIni.toISOString()
      fimIso = dFim.toISOString()
    } else {
      inicioIso = new Date(horaInicio).toISOString()
      fimIso = new Date(horaFim).toISOString()
    }

    const validacao = validarPeriodoTrabalhadoEditado(pausa, { inicio: inicioIso, fim: fimIso })
    if (!validacao.valido) {
      setErro(validacao.erro)
      return
    }

    setSalvando('editado')
    const ok = await onResponder('editado', validacao.inicioIso, validacao.fimIso)
    setSalvando(null)
    if (!ok) setErro('Não foi possível salvar. Tente novamente.')
  }

  const formatarHorario = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl">
        <div className="flex items-start justify-between mb-4">
          <h3 className="font-bold text-lg text-slate-800">Recebimento pausado</h3>
          <button onClick={onFechar} className="text-slate-400 hover:text-slate-600 p-1" aria-label="Fechar">
            <X className="w-5 h-5" />
          </button>
        </div>

        {view === 'principal' ? (
          <>
            <p className="text-sm text-slate-700 mb-2">
              Você ficou <strong>{totalSemInteracaoMin} minutos</strong> sem interação com o sistema.
            </p>
            <p className="text-sm text-slate-700 mb-4">
              O timer ficou pausado por <strong>{tempoPausadoMin} minutos</strong>.
            </p>
            <p className="text-sm text-slate-800 font-medium mb-4">
              Durante esse período pausado, você continuou trabalhando neste recebimento?
            </p>

            <div className="space-y-2">
              <button
                onClick={() => decidir('trabalhando')}
                disabled={salvando !== null}
                className="w-full py-4 rounded-xl bg-green-600 hover:bg-green-700 text-white font-bold text-base disabled:opacity-60"
              >
                {salvando === 'trabalhando' ? 'Salvando...' : 'SIM, ESTAVA RECEBENDO'}
              </button>
              <button
                onClick={() => decidir('pausado')}
                disabled={salvando !== null}
                className="w-full py-4 rounded-xl bg-slate-600 hover:bg-slate-700 text-white font-bold text-base disabled:opacity-60"
              >
                {salvando === 'pausado' ? 'Salvando...' : 'NÃO, ESTAVA PAUSADO'}
              </button>
              <button
                onClick={() => setView('editar')}
                disabled={salvando !== null}
                className="w-full py-3 rounded-xl border border-slate-300 text-slate-700 font-medium text-sm hover:bg-slate-50 disabled:opacity-60"
              >
                EDITAR PERÍODO DE PAUSA
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-slate-600 mb-3">
              Período pausado: <strong>{formatarHorario(inicioPausa)} → {formatarHorario(fimPausa)}</strong>
            </p>
            <p className="text-xs text-slate-500 mb-4">
              Indique a parte desse período em que você estava efetivamente recebendo.
            </p>

            <div className="grid grid-cols-2 gap-3 mb-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Início do trabalho</label>
                <input
                  type={mesmoDia ? 'time' : 'datetime-local'}
                  value={horaInicio}
                  onChange={(e) => setHoraInicio(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Fim do trabalho</label>
                <input
                  type={mesmoDia ? 'time' : 'datetime-local'}
                  value={horaFim}
                  onChange={(e) => setHoraFim(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500"
                />
              </div>
            </div>

            {erro && <p className="text-sm text-red-500 mb-4 p-3 bg-red-50 rounded-lg">{erro}</p>}

            <div className="flex gap-3">
              <button
                onClick={() => setView('principal')}
                className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-700 font-medium text-sm hover:bg-slate-50"
              >
                Voltar
              </button>
              <button
                onClick={confirmarEdicao}
                disabled={salvando !== null}
                className="flex-1 py-3 rounded-xl bg-green-600 hover:bg-green-700 text-white font-bold text-sm disabled:opacity-60"
              >
                {salvando === 'editado' ? 'Salvando...' : 'Confirmar'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function FinalizarModal({
  pilotoContinuado = false,
  recebimentoId,
  pausasIniciais,
  onClose,
  onSuccess,
  podeTempo,
  podeDivergencia,
}: {
  pilotoContinuado?: boolean
  recebimentoId: string
  pausasIniciais: PausaRevisavel[]
  onClose: () => void
  onSuccess: () => void
  podeTempo: boolean
  podeDivergencia: boolean
}) {
  const [saving, setSaving] = useState(false)
  const [finalizacaoIncerta, setFinalizacaoIncerta] = useState(false)
  const [fatoConfirmado, setFatoConfirmado] = useState(false)
  const [error, setError] = useState('')
  const [horasManuais, setHorasManuais] = useState('')
  const [minutosManuais, setMinutosManuais] = useState('')
  const temDuracaoManual = podeTempo && (horasManuais !== '' || minutosManuais !== '')
  const [problemasPendentes, setProblemasPendentes] = useState<ProblemaPendente[]>([])
  const [problemasResolvidos, setProblemasResolvidos] = useState<Set<string>>(new Set())
  const [formData, setFormData] = useState({
    quemFinalizou: '',
    quantidadeChapas: '',
    motoristaAjudou: 'Sim',
    problemaProximosCarregamentos: '',
    outrosProblemas: '',
  })

  // Seção "Períodos de pausa" — permite rever/alterar decisões antes de
  // finalizar. Mantém cópia local para refletir mudanças sem precisar
  // recarregar o recebimento inteiro a cada decisão.
  const [pausas, setPausas] = useState<PausaRevisavel[]>(pausasIniciais)
  const [pausaEditando, setPausaEditando] = useState<PausaRevisavel | null>(null)
  const pausasOrdenadas = [...pausas].sort((a, b) => new Date(a.inicio_pausa).getTime() - new Date(b.inicio_pausa).getTime())
  const existePendente = pausas.some(p => p.status === 'pendente')

  async function responderPausaNaFinalizacao(
    pausaId: string,
    decisao: DecisaoPausa,
    inicioIso?: string,
    fimIso?: string
  ): Promise<boolean> {
    try {
      const res = await fetch(`/api/recebimento/${recebimentoId}/pausas/${pausaId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decisao, periodo_trabalhado_inicio: inicioIso, periodo_trabalhado_fim: fimIso }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        toast.error(data.error || 'Não foi possível salvar a decisão')
        return false
      }
      const pausaAtualizada = await res.json()
      setPausas(prev => prev.map(p => (p.id === pausaId ? pausaAtualizada : p)))
      if (pausaEditando?.id === pausaId) setPausaEditando(null)
      return true
    } catch (err) {
      console.error('Erro ao responder pausa na finalização:', err)
      toast.error('Erro de conexão ao salvar a decisão')
      return false
    }
  }

  // Fallback manual de duração — só aparece quando o backend detecta que o
  // tempo automático (já reconciliado pelo timer) ultrapassou 12h. Ver
  // src/lib/recebimento/correcao-manual-tempo.ts (mesma validação usada
  // aqui e no servidor — o servidor sempre valida de novo, este é só feedback
  // imediato ao operador).
  const [correcaoManual, setCorrecaoManual] = useState<{
    tempoCalculadoSegundos: number
    inicio: string
    fim: string
  } | null>(null)

  const precisaCorrecao = correcaoManual !== null

  // Buscar problemas pendentes de recebimentos anteriores
  useEffect(() => {
    async function loadProblemasPendentes() {
      try {
        const res = await fetch(`/api/recebimento/problemas-pendentes?apenas_nao_resolvidos=true`)
        if (res.ok) {
          const data = await res.json()
          setProblemasPendentes(data)
        }
      } catch (err) {
        console.error('Erro ao carregar problemas pendentes:', err)
      }
    }
    loadProblemasPendentes()
  }, [])

  async function handleFinalizar() {
    if (fatoConfirmado) { onSuccess(); return }
    if (finalizacaoIncerta) {
      setSaving(true)
      if (await consultarFatoFinalizacao(recebimentoId)) {
        setFatoConfirmado(true)
        setFinalizacaoIncerta(false)
        setError('')
      } else setError('Finalização não confirmada. Recarregue os dados antes de uma nova tentativa.')
      setSaving(false)
      return
    }
    // Validação básica
    if (!formData.quemFinalizou.trim()) {
      setError('Por favor, preencha quem está finalizando o recebimento')
      return
    }

    // Pausas pendentes bloqueiam a finalização — o backend também valida
    // isso (nunca confiar só no frontend), mas aqui evitamos uma requisição
    // inútil e já guiamos o operador para a seção de revisão.
    if (existePendente && !temDuracaoManual) {
      setError('Existem períodos de pausa que precisam ser revisados antes de finalizar o recebimento.')
      return
    }

    // Quando o fallback de >12h está visível, valida no cliente com a MESMA
    // regra do servidor antes de gastar uma requisição — mas quem decide de
    // verdade é sempre o backend (ver finalizar/route.ts).
    if (temDuracaoManual) {
      const horas = Number(horasManuais || 0)
      const minutos = Number(minutosManuais || 0)
      const validacao = validarDuracaoManual(horas * 3600 + minutos * 60)
      if (!Number.isInteger(horas) || !Number.isInteger(minutos) || horas < 0 || minutos < 0 || minutos > 59 || !validacao.valido) {
        setError('Informe horas e minutos válidos, com duração maior que zero e de até 12 horas.')
        return
      }
    }
    if (precisaCorrecao && !temDuracaoManual) {
      const validacao = validarCorrecaoManual({
        inicio: correcaoManual.inicio ? new Date(correcaoManual.inicio).toISOString() : null,
        fim: correcaoManual.fim ? new Date(correcaoManual.fim).toISOString() : null,
      })
      if (!validacao.valido) {
        setError(validacao.erro)
        return
      }
    }

    setSaving(true)
    setError('')
    try {
      // Primeiro finalizar o recebimento
      const res = await fetch(`/api/recebimento/${recebimentoId}/finalizar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quem_finalizou: formData.quemFinalizou,
          ...(temDuracaoManual ? { duracao_manual_segundos: Number(horasManuais || 0) * 3600 + Number(minutosManuais || 0) * 60 } : {}),
          quantidade_chapas: parseInt(formData.quantidadeChapas) || 0,
          motorista_ajudou: formData.motoristaAjudou,
          problema_proximos_carregamentos: podeDivergencia ? formData.problemaProximosCarregamentos : '',
          outros_problemas: formData.outrosProblemas,
          ...(podeTempo && precisaCorrecao && correcaoManual.inicio && correcaoManual.fim
            ? {
                correcao_manual_inicio: new Date(correcaoManual.inicio).toISOString(),
                correcao_manual_fim: new Date(correcaoManual.fim).toISOString(),
              }
            : {}),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        if (pilotoContinuado && [409,500,503].includes(res.status)) {
          setFinalizacaoIncerta(true)
          if (await consultarFatoFinalizacao(recebimentoId)) {
            setFatoConfirmado(true)
            setFinalizacaoIncerta(false)
            setError('')
            setSaving(false)
            return
          }
        }
        if (data.requer_correcao_manual) {
          // Primeira tentativa (ou correção ainda inválida): mostra o aviso
          // e os campos de início/fim reais em vez de só um erro genérico.
          setCorrecaoManual(prev => ({
            tempoCalculadoSegundos: data.tempo_calculado_segundos,
            inicio: prev?.inicio || '',
            fim: prev?.fim || paraDatetimeLocal(new Date()),
          }))
        }
        setError(data.error || 'Erro ao finalizar')
        setSaving(false)
        return
      }
      if (data.reconciliado === true && data.efeito_novo === false) {
        setFatoConfirmado(true)
        setFinalizacaoIncerta(false)
        setError('')
        setSaving(false)
        return
      }

      // Feedback sobre envio para planilha via toast
      const sheetsStatus = data.sheets_status || 'not_configured'
      const sheetsError = data.sheets_error || null
      
      if (sheetsStatus === 'simulado') {
        toast.info('Homologação: integrações simuladas; nenhum envio externo foi realizado.', { duration: 6000 })
      } else if (sheetsStatus === 'success') {
        toast.success('Dados enviados para a planilha do Google!', { duration: 5000 })
      } else if (sheetsStatus === 'error') {
        toast.error(`Erro ao enviar para planilha: ${sheetsError}`, { duration: 8000 })
      } else if (sheetsStatus === 'not_configured') {
        toast.warning('Planilha não configurada. Recebimento finalizado sem registro na planilha.', { duration: 6000 })
      }
      
      // Marcar problemas como resolvidos
      if (podeDivergencia && problemasResolvidos.size > 0) {
        await fetch('/api/recebimento/problemas-pendentes/resolver', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            problema_ids: Array.from(problemasResolvidos),
          }),
        })
      }
      
      setSaving(false)
      toast.success('Recebimento finalizado com sucesso!')
      
      // Aguardar 1.5 segundos antes de redirecionar
      setTimeout(() => {
        onSuccess()
      }, 1500)
    } catch {
      if (pilotoContinuado) {
        setFinalizacaoIncerta(true)
        if (await consultarFatoFinalizacao(recebimentoId)) {
          setFatoConfirmado(true)
          setFinalizacaoIncerta(false)
          setError('')
          setSaving(false)
          return
        }
      }
      setError('Erro de conexão')
      toast.error('Erro de conexão ao finalizar recebimento')
      setSaving(false)
    }
  }

  const acaoFinalizar = useAsyncAction(handleFinalizar)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/40 p-4" onClick={onClose}>
      <div className="my-0 max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl bg-white p-6 shadow-xl [scrollbar-gutter:stable] [-webkit-overflow-scrolling:touch]" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5 text-green-600" />
          </div>
          <div>
            <h3 className="font-bold text-slate-800">Finalizar Recebimento</h3>
            <p className="text-xs text-slate-500">Preencha as informações para registro</p>
          </div>
        </div>

        {fatoConfirmado && <Alert tone="info" title="Finalização anterior confirmada" className="mb-4">
          O pedido atual não foi executado. Consulte as integrações pendentes; nenhuma entrega foi repetida nesta consulta.
        </Alert>}
        {error && <p className="text-sm text-red-500 mb-4 p-3 bg-red-50 rounded-lg">{error}</p>}

        {podeTempo && (
        <div className="rounded-lg border border-orange-300 bg-orange-50 p-3 mb-4">
          <p className="font-semibold text-orange-900">Ajuste manual da duração</p>
          <p className="text-sm text-orange-800">Use apenas se o tempo automático estiver incorreto. O valor informado substitui o tempo calculado, incluindo as pausas.</p>
          <div className="mt-2 flex gap-3">
            <label className="text-sm text-orange-900">Horas<input type="number" min="0" max="12" inputMode="numeric" value={horasManuais} onChange={e => setHorasManuais(e.target.value)} className="ml-2 w-16 rounded border border-orange-300 p-1" /></label>
            <label className="text-sm text-orange-900">Minutos<input type="number" min="0" max="59" inputMode="numeric" value={minutosManuais} onChange={e => setMinutosManuais(e.target.value)} className="ml-2 w-16 rounded border border-orange-300 p-1" /></label>
          </div>
        </div>
        )}

        {pausasOrdenadas.length > 0 && (
          <div className="mb-6 p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
            <h4 className="text-sm font-semibold text-slate-800 mb-1">Períodos de pausa</h4>
            {pausasOrdenadas.map(pausa => {
              const inicio = new Date(pausa.inicio_pausa)
              const fim = new Date(pausa.fim_pausa)
              const horario = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
              const duracaoMin = Math.round(pausa.duracao_pausa_segundos / 60)
              const reintegradoMin = Math.round(calcularSegundosReintegrados(pausa) / 60)

              let descricao: string
              if (pausa.status === 'pendente') {
                descricao = 'Pendente de revisão'
              } else if (pausa.decisao === 'trabalhando') {
                descricao = `Estava recebendo — ${reintegradoMin} min considerados`
              } else if (pausa.decisao === 'pausado') {
                descricao = 'Pausa — não considerado'
              } else {
                descricao = `${reintegradoMin} min considerados`
              }

              return (
                <div
                  key={pausa.id}
                  className={`flex items-center justify-between gap-3 rounded-lg p-2.5 text-sm ${
                    pausa.status === 'pendente' ? 'bg-amber-50 border border-amber-200' : 'bg-white border border-slate-200'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-800">{horario(inicio)}–{horario(fim)} <span className="text-slate-400 font-normal">({duracaoMin} min)</span></p>
                    <p className={pausa.status === 'pendente' ? 'text-amber-700' : 'text-slate-500'}>{descricao}</p>
                  </div>
                  <button
                    disabled={!podeTempo}
                    onClick={() => { if (podeTempo) setPausaEditando(pausa) }}
                    className="shrink-0 text-xs font-medium text-primary hover:underline px-2 py-1"
                  >
                    {pausa.status === 'pendente' ? 'Revisar' : 'Editar'}
                  </button>
                </div>
              )
            })}
          </div>
        )}

        {precisaCorrecao && (
          <div className="mb-6 p-4 bg-amber-50 border border-amber-300 rounded-lg space-y-3">
            <h4 className="text-sm font-semibold text-amber-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              Duração acima do esperado
            </h4>
            <p className="text-sm text-amber-800">
              Este recebimento está com duração superior a 12 horas, o que foge do padrão esperado.
              Confirme a data e o horário reais de início e de término da conferência.
            </p>
            <p className="text-xs text-amber-700">
              Tempo calculado pelo sistema: <strong>{formatarDuracaoBreve(correcaoManual.tempoCalculadoSegundos)}</strong>
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Início real *</label>
                <input
                  type="datetime-local"
                  value={correcaoManual.inicio}
                  onChange={(e) => setCorrecaoManual({ ...correcaoManual, inicio: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                  disabled={saving}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Término real *</label>
                <input
                  type="datetime-local"
                  value={correcaoManual.fim}
                  onChange={(e) => setCorrecaoManual({ ...correcaoManual, fim: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                  disabled={saving}
                />
              </div>
            </div>

            {correcaoManual.inicio && correcaoManual.fim && (() => {
              const validacao = validarCorrecaoManual({
                inicio: new Date(correcaoManual.inicio).toISOString(),
                fim: new Date(correcaoManual.fim).toISOString(),
              })
              return validacao.valido ? (
                <p className="text-xs text-amber-800">
                  Duração corrigida: <strong>{formatarDuracaoBreve(validacao.segundos)}</strong>
                </p>
              ) : null
            })()}
          </div>
        )}

        <div className="space-y-4 mb-6">
          {/* Problemas pendentes de recebimentos anteriores */}
          {problemasPendentes.length > 0 && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
              <h4 className="text-sm font-semibold text-amber-900 mb-2 flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                Problemas pendentes
              </h4>
              <div className="space-y-2">
                {problemasPendentes.map((problema) => (
                  <label key={problema.id} className="flex items-start gap-2 text-sm text-amber-800 cursor-pointer hover:bg-amber-100 p-2 rounded">
                    <input
                      type="checkbox"
                      disabled={!podeDivergencia || saving}
                      checked={problemasResolvidos.has(problema.id)}
                      onChange={(e) => {
                        const newSet = new Set(problemasResolvidos)
                        if (e.target.checked) {
                          newSet.add(problema.id)
                        } else {
                          newSet.delete(problema.id)
                        }
                        setProblemasResolvidos(newSet)
                      }}
                      className="mt-0.5 rounded border-amber-300"
                    />
                    <span className="flex-1">{problema.descricao}</span>
                  </label>
                ))}
              </div>
              <p className="text-xs text-amber-700 mt-2">✓ Marque os problemas que foram resolvidos</p>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Quem está finalizando? *</label>
            <input
              type="text"
              value={formData.quemFinalizou}
              onChange={(e) => setFormData({ ...formData, quemFinalizou: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500"
              placeholder="Ex: LUCAS"
              disabled={saving}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Quantidade de chapas</label>
            <input
              type="number"
              value={formData.quantidadeChapas}
              onChange={(e) => setFormData({ ...formData, quantidadeChapas: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500"
              placeholder="0"
              min="0"
              disabled={saving}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Motorista ajudou?</label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFormData({ ...formData, motoristaAjudou: 'Sim' })}
                className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all ${
                  formData.motoristaAjudou === 'Sim'
                    ? 'bg-green-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
                disabled={saving}
              >
                Sim
              </button>
              <button
                type="button"
                onClick={() => setFormData({ ...formData, motoristaAjudou: 'Não' })}
                className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all ${
                  formData.motoristaAjudou === 'Não'
                    ? 'bg-red-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
                disabled={saving}
              >
                Não
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Algum problema que deve ser resolvido nos próximos carregamentos?
            </label>
            <p className="text-xs text-slate-500 mb-2">
              Faltou algum volume, não veio alguma assistência, etc... Anote o que aconteceu, colocando número da NF ou os que faltou.
            </p>
            <textarea
              disabled={!podeDivergencia || saving}
              value={formData.problemaProximosCarregamentos}
              onChange={(e) => setFormData({ ...formData, problemaProximosCarregamentos: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500 resize-none"
              rows={3}
              placeholder="Descreva problemas que devem ser resolvidos..."
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Outros tipos de problemas</label>
            <p className="text-xs text-slate-500 mb-2">
              Problemas que não precisam ser resolvidos nos próximos carregamentos, como por exemplo: Muitas caixas abertas, falar com a fábrica pra ajustar o processo interno.
            </p>
            <textarea
              value={formData.outrosProblemas}
              onChange={(e) => setFormData({ ...formData, outrosProblemas: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500 resize-none"
              rows={3}
              placeholder="Outros problemas ou observações..."
              disabled={saving}
            />
          </div>
        </div>

        <div className="flex gap-3">
          <Button variant="outline" onClick={onClose} className="flex-1" disabled={saving}>Cancelar</Button>
          {pilotoContinuado ? <ActionButton
            onClick={() => { void acaoFinalizar.run() }}
            loading={acaoFinalizar.loading}
            className="flex-1"
            disabled={saving || (!fatoConfirmado && !finalizacaoIncerta && ((existePendente && !temDuracaoManual) || (precisaCorrecao && !temDuracaoManual && (!correcaoManual.inicio || !correcaoManual.fim))))}
          >
            {fatoConfirmado ? 'Sair da conferência' : finalizacaoIncerta ? 'Consultar finalização' : 'Finalizar'}
          </ActionButton> : <Button
            onClick={handleFinalizar}
            className="flex-1 bg-green-600 hover:bg-green-700"
            disabled={saving || (existePendente && !temDuracaoManual) || (precisaCorrecao && !temDuracaoManual && (!correcaoManual.inicio || !correcaoManual.fim))}
          >
            {saving ? 'Finalizando...' : 'Finalizar'}
          </Button>}
        </div>
      </div>

      {pausaEditando && podeTempo && (
        <PausaRevisavelModal
          pausa={pausaEditando}
          onFechar={() => setPausaEditando(null)}
          onResponder={(decisao, inicio, fim) => responderPausaNaFinalizacao(pausaEditando.id, decisao, inicio, fim)}
        />
      )}
    </div>
  )
}

// =========================================================
// Cancelar Modal
// =========================================================

function CancelarModal({
  recebimentoId,
  pilotoContinuado = false,
  onClose,
  onSuccess,
}: {
  pilotoContinuado?: boolean
  recebimentoId: string
  onClose: () => void
  onSuccess: () => void
}) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [consultaPendente, setConsultaPendente] = useState(false)
  async function consultar() {
    setConsultaPendente(true)
    if (await consultarCancelamentoCliente(recebimentoId)) { toast.success('Cancelamento anterior confirmado'); onSuccess(); return true }
    setError('Cancelamento ainda não confirmado. Consulte novamente o estado salvo antes de enviar outro comando.')
    return false
  }

  async function handleCancelar() {
    if (saving) return
    setSaving(true)
    if (consultaPendente) { try { await consultar() } finally { setSaving(false) }; return }
    setError('')
    try {
      const res = await fetch(`/api/recebimento/${recebimentoId}/cancelar`, {
        method: 'POST',
      })
      const data = await res.json()
      if (!res.ok) {
        if (pilotoContinuado && res.status >= 409) { await consultar(); setSaving(false); return }
        setError(data.error || 'Erro ao cancelar')
        toast.error(data.error || 'Não foi possível cancelar o recebimento')
        setSaving(false)
        return
      }
      toast.success('Recebimento cancelado com sucesso')
      onSuccess()
    } catch {
      if (pilotoContinuado) { await consultar(); setSaving(false); return }
      setError('Erro de conexão')
      toast.error('Erro de conexão ao cancelar recebimento')
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
            <X className="w-5 h-5 text-red-600" />
          </div>
          <div>
            <h3 className="font-bold text-slate-800">Cancelar Recebimento</h3>
            <p className="text-xs text-slate-500">O recebimento ficará marcado como cancelado</p>
          </div>
        </div>

        {error && <p className="text-sm text-red-500 mb-3">{error}</p>}

        <div className="flex gap-3">
          <Button variant="outline" onClick={onClose} className="flex-1" disabled={saving}>Voltar</Button>
          <Button onClick={handleCancelar} className="flex-1 bg-red-600 hover:bg-red-700" disabled={saving}>
            {saving ? (consultaPendente ? 'Consultando...' : 'Cancelando...') : consultaPendente ? 'Consultar cancelamento' : 'Confirmar Cancelamento'}
          </Button>
        </div>
      </div>
    </div>
  )
}

// =========================================================
// Divergências Tab
// =========================================================

function DivergenciasTab({
  recebimentoId,
  itens,
  onReload,
}: {
  recebimentoId: string
  itens: RecebimentoItem[]
  onReload: () => void
}) {
  const [problemasPendentes, setProblemasPendentes] = useState<ProblemaPendente[]>([])
  const [resolvendo, setResolvendo] = useState<Set<string>>(new Set())

  useEffect(() => {
    loadProblemas()
  }, [])

  async function loadProblemas() {
    try {
      const res = await fetch('/api/recebimento/problemas-pendentes?apenas_nao_resolvidos=true')
      if (res.ok) {
        const data = await res.json()
        setProblemasPendentes(data)
      }
    } catch (err) {
      console.error('Erro ao carregar problemas:', err)
      toast.error('Não foi possível carregar os problemas pendentes')
    }
  }

  async function marcarComoResolvido(problemaId: string) {
    setResolvendo(prev => new Set(prev).add(problemaId))
    
    // Remover localmente para feedback imediato (optimistic update)
    setProblemasPendentes(prev => prev.filter(p => p.id !== problemaId))
    
    try {
      const res = await fetch('/api/recebimento/problemas-pendentes/resolver', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ problema_ids: [problemaId] }),
      })
      if (res.ok) {
        toast.success('Problema marcado como resolvido')
      } else {
        // Reverter se falhar
        await loadProblemas()
        toast.error('Não foi possível marcar o problema como resolvido')
      }
    } catch (err) {
      console.error('Erro ao resolver problema:', err)
      // Reverter se falhar
      await loadProblemas()
      toast.error('Erro de conexão ao marcar problema como resolvido')
    } finally {
      setResolvendo(prev => {
        const newSet = new Set(prev)
        newSet.delete(problemaId)
        return newSet
      })
    }
  }

  const itensDivergentes = itens.filter(item => item.divergencia_tipo)

  return (
    <div className="space-y-4">
      {/* Problemas pendentes de outros recebimentos */}
      {problemasPendentes.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <h3 className="font-semibold text-amber-900 mb-3 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5" />
            Problemas de recebimentos anteriores ({problemasPendentes.length})
          </h3>
          <div className="space-y-2">
            {problemasPendentes.map(problema => (
              <div key={problema.id} className="bg-white rounded-lg p-3 border border-amber-200">
                <p className="text-sm text-slate-700 mb-2">{problema.descricao}</p>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500">
                    {new Date(problema.created_at).toLocaleDateString('pt-BR')}
                  </span>
                  <Button
                    size="sm"
                    onClick={() => marcarComoResolvido(problema.id)}
                    disabled={resolvendo.has(problema.id)}
                    className="bg-green-600 hover:bg-green-700 text-xs h-7"
                  >
                    {resolvendo.has(problema.id) ? 'Marcando...' : 'Marcar como resolvido'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Itens com divergência neste recebimento */}
      {itensDivergentes.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <h3 className="font-semibold text-slate-800 mb-3 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-orange-600" />
            Itens com divergência neste recebimento ({itensDivergentes.length})
          </h3>
          <div className="space-y-2">
            {itensDivergentes.map(item => (
              <div key={item.id} className="bg-slate-50 rounded-lg p-3 border border-slate-200">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <p className="font-medium text-slate-800 text-sm">
                      {item.is_os ? `OS ${item.os_numero}` : item.nfe_item?.codigo_produto} - {item.sku_descricao || item.nfe_item?.descricao}
                    </p>
                    {item.numero_nf && (
                      <p className="text-xs text-slate-500">NF: {item.numero_nf}</p>
                    )}
                  </div>
                  <span className="px-2 py-1 bg-orange-100 text-orange-800 text-xs font-medium rounded">
                    {item.divergencia_tipo}
                  </span>
                </div>
                {item.divergencia_obs && (
                  <p className="text-sm text-slate-600 bg-white p-2 rounded border border-slate-200">
                    {item.divergencia_obs}
                  </p>
                )}
                <div className="mt-2 flex items-center gap-4 text-xs text-slate-500">
                  <span>Previsto: {item.volumes_previstos_total} vol</span>
                  <span>Recebido: {item.volumes_recebidos_total} vol</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {problemasPendentes.length === 0 && itensDivergentes.length === 0 && (
        <div className="text-center py-12">
          <CheckCircle2 className="w-12 h-12 text-green-600 mx-auto mb-3" />
          <p className="text-slate-600 font-medium">Nenhuma divergência encontrada</p>
          <p className="text-sm text-slate-400">Todos os itens estão corretos!</p>
        </div>
      )}
    </div>
  )
}
