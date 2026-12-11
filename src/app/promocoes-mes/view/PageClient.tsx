'use client'

import { usePermissoes } from '@/lib/hooks/usePermissoes'

import { useCallback, useEffect, useState } from 'react'
import { CalendarDays, Eye, FileText, Megaphone } from 'lucide-react'
import { Badge, Button, Dialog, DialogContent, DialogHeader, LoadingLeBebe, PageContainer, PageHeader } from '@/components/design-system'
import { CarrosselArquivos } from '@/components/promocoes-mes/CarrosselArquivos'
import type { Promocao } from '@/lib/promocoes-mes/repositorio'

export default function PageClient() {
  const { error: erroPermissoes, capacidades } = usePermissoes()
  const podeConsultar = !erroPermissoes && capacidades['promocoes_mes.vigentes_visualizar'] !== false

  const [promocoes, setPromocoes] = useState<Promocao[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(false)
  const [selecionadaId, setSelecionadaId] = useState<string | null>(null)
  const selecionada = promocoes.find((promocao) => promocao.id === selecionadaId)
  const carregar = useCallback(async () => {
    if (!podeConsultar) return
    setErro(false)
    try {
      const resposta = await fetch('/api/promocoes-mes/vigentes', { cache: 'no-store' })
      if (resposta.status === 401) {
        window.location.assign('/login')
        return
      }
      const corpo = await resposta.json()
      if (!resposta.ok || !corpo.ok) throw new Error('Falha ao consultar promoções vigentes')
      setPromocoes(corpo.promocoes)
    } catch {
      setErro(true)
    } finally {
      setCarregando(false)
    }
  }, [podeConsultar])

  useEffect(() => {
    void carregar()
    const atualizar = () => { if (document.visibilityState === 'visible') void carregar() }
    window.addEventListener('focus', atualizar)
    document.addEventListener('visibilitychange', atualizar)
    const timer = window.setInterval(atualizar, 60_000)
    return () => {
      window.removeEventListener('focus', atualizar)
      document.removeEventListener('visibilitychange', atualizar)
      window.clearInterval(timer)
    }
  }, [carregar])

  if (!podeConsultar) return <PageContainer><p role="alert">Acesso às promoções não disponível.</p></PageContainer>

  return <PageContainer>
    <PageHeader icon={<Megaphone aria-hidden="true" />} title="Promoções do mês" description="Escolha uma promoção para consultar os detalhes e arquivos." />
    {carregando ? <LoadingLeBebe /> : erro ? (
      <div role="alert">
        <p>Não foi possível carregar as promoções.</p>
        <Button onClick={() => void carregar()}>Tentar novamente</Button>
      </div>
    ) : promocoes.length === 0 ? (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500">
        <Megaphone className="mx-auto mb-3 size-8" aria-hidden="true" />
        <p>Nenhuma promoção vigente no momento.</p>
      </div>
    ) : (
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {promocoes.map((promocao) => (
          <li key={promocao.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-3">
              <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary">
                <Megaphone className="size-5" aria-hidden="true" />
              </span>
              <Badge tone="success">Vigente</Badge>
            </div>
            <h2 className="break-words text-lg font-semibold text-slate-900">{promocao.titulo}</h2>
            <p className="mt-3 flex items-center gap-2 text-sm text-slate-600">
              <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
              {promocao.inicio.split('-').reverse().join('/')} a {promocao.fim.split('-').reverse().join('/')}
            </p>
            <p className="mt-2 flex items-center gap-2 text-sm text-slate-500">
              <FileText className="size-4" aria-hidden="true" />
              {promocao.arquivos.length} {promocao.arquivos.length === 1 ? 'arquivo' : 'arquivos'}
            </p>
            <div className="mt-auto pt-5">
              <Button className="w-full" onClick={() => setSelecionadaId(promocao.id)} aria-label={`Ver promoção ${promocao.titulo}`}>
                <Eye aria-hidden="true" />Ver
              </Button>
            </div>
          </li>
        ))}
      </ul>
    )}
    <Dialog open={Boolean(selecionada) && !erro} onOpenChange={(aberto) => { if (!aberto) setSelecionadaId(null) }}>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-3xl max-h-[95dvh] lg:h-[94dvh] lg:w-[96vw] lg:max-w-[100rem]">
        <DialogHeader title={selecionada?.titulo ?? 'Promoção'} />
        {selecionada && <CarrosselArquivos key={selecionada.id} promocoes={[selecionada]} aoTentarNovamente={() => void carregar()} />}
      </DialogContent>
    </Dialog>
  </PageContainer>
}
