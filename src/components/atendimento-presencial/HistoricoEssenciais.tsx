'use client'
import { useEffect, useState } from 'react'
import { ClipboardCheck } from 'lucide-react'
import { Badge, Button, Section } from '@/components/design-system'
import { ESSENCIAIS_HABILITADOS, PRODUTOS_ESSENCIAIS, rotuloFaseEssenciais, type SnapshotEssenciais } from '@/lib/atendimento-presencial/essenciais'
import { requisicaoLimitada } from '@/lib/atendimento-presencial/requisicao-limitada'
import { nomeFilialAtual } from '@/lib/filiais/nomes'

export function ResumoEssenciais({ itens }: { itens: SnapshotEssenciais[] }) {
  if (!itens.length) return null
  return <section aria-label="Histórico de produtos essenciais">
    <Section title="Produtos essenciais" description="Respostas e confirmações registradas no atendimento" icon={<ClipboardCheck className="size-4" aria-hidden="true" />} tone="section-2">
      {itens.map(item => <article key={`${item.atendimentoId}/${item.criancaId}`} className="rounded-xl border border-white bg-white/85 p-3 text-sm shadow-sm">
        <p><strong>{item.nome || 'Nome não informado'}</strong> · {rotuloFaseEssenciais(item.fase)}</p>
        <p className="text-xs text-slate-600">{new Date(item.registradoEm).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })} · {nomeFilialAtual(item.filial)} · {item.consultora}</p>
        {item.respostas.length ? <ul className="mt-2 grid grid-cols-1 gap-1.5 min-[400px]:grid-cols-2">
          {item.respostas.map(r => <li key={r.produto} className="min-w-0 rounded-lg border border-slate-100 bg-white/50 px-2 py-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <strong className="min-w-0">{PRODUTOS_ESSENCIAIS[r.produto]}:</strong>
              <Badge tone={r.resposta === 'sim' ? 'success' : 'danger'}>{r.resposta === 'sim' ? 'Sim' : 'Não'}</Badge>
            </div>
            <Badge className="mt-1.5 max-w-full whitespace-normal" tone={r.confirmada ? 'success' : 'info'}>{r.confirmada ? 'Confirmado neste atendimento' : 'Atendimento anterior'}</Badge>
          </li>)}
        </ul> : <p>Sem questionário para esta fase.</p>}
      </article>)}
    </Section>
  </section>
}

export function HistoricoEssenciaisCliente({ clienteId }: { clienteId: string }) {
  const [estado, setEstado] = useState<{ clienteId: string; itens: SnapshotEssenciais[]; mais: boolean }>({ clienteId: '', itens: [], mais: false })
  const [pagina, setPagina] = useState(0)
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [tentativa, setTentativa] = useState(0)
  useEffect(() => {
    if (!ESSENCIAIS_HABILITADOS) return
    const abort = new AbortController()
    requisicaoLimitada(`/api/atendimento-presencial/clientes/${clienteId}/essenciais?pagina=${pagina}`, { signal: abort.signal })
      .then(async response => {
        const data = await response.json()
        if (!response.ok || !data.ok) throw new Error(data.message ?? 'Falha ao consultar respostas anteriores.')
        if (!abort.signal.aborted) { setEstado(atual => ({ clienteId, itens: pagina && atual.clienteId === clienteId ? [...atual.itens, ...data.historico] : data.historico, mais: data.mais })); setErro('') }
      }).catch(error => { if (!abort.signal.aborted) setErro(error instanceof Error ? error.message : 'Falha ao consultar essenciais.') })
      .finally(() => { if (!abort.signal.aborted) setCarregando(false) })
    return () => abort.abort()
  }, [clienteId, pagina, tentativa])
  if (!ESSENCIAIS_HABILITADOS) return null
  return <div className="my-4">{erro ? <div role="alert"><p>{erro}</p><Button type="button" variant="secondary" onClick={() => { setCarregando(true); setTentativa(t => t + 1) }}>Tentar novamente</Button></div> : estado.clienteId !== clienteId || carregando ? <p role="status">Carregando produtos essenciais…</p> : <>
    <ResumoEssenciais itens={estado.itens} />
    {estado.mais && <Button type="button" variant="secondary" onClick={() => { setCarregando(true); setPagina(p => p + 1) }}>Consultar respostas mais antigas</Button>}
  </>}</div>
}
