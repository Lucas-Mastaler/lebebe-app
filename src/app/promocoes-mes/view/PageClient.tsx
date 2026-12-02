'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button, LoadingLeBebe, PageContainer, PageHeader } from '@/components/design-system'
import { CarrosselArquivos, montarSlides } from '@/components/promocoes-mes/CarrosselArquivos'
import type { Promocao } from '@/lib/promocoes-mes/repositorio'

export default function PageClient() {
  const [promocoes, setPromocoes] = useState<Promocao[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(false)
  const carregar = useCallback(async () => {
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
  }, [])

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

  return <PageContainer>
    <PageHeader title="Promoções do mês" description="Consulte as promoções vigentes." />
    {carregando ? <LoadingLeBebe /> : erro ? (
      <div role="alert">
        <p>Não foi possível carregar as promoções.</p>
        <Button onClick={() => void carregar()}>Tentar novamente</Button>
      </div>
    ) : montarSlides(promocoes).length === 0 ? (
      <p>Nenhuma promoção vigente no momento.</p>
    ) : (
      <div className="flex h-[85dvh] min-h-0 flex-col">
        <CarrosselArquivos promocoes={promocoes} aoTentarNovamente={() => void carregar()} />
      </div>
    )}
  </PageContainer>
}
