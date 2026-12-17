'use client'

import Link from 'next/link'
import { ArrowUpRight, CalendarSearch, ContactRound, Package } from 'lucide-react'
import { PageContainer } from '@/components/design-system'
import { Card } from '@/components/design-system/Card'
import { BrandLogo } from '@/components/BrandLogo'
import { BichosPassando } from '@/components/inicio/BichosPassando'
import { usePermissoes } from '@/lib/hooks/usePermissoes'
import { NAVIGATION_GROUPS, type AppModuleKey } from '@/lib/auth/modulos-app'
import { SECTION_TONE_CLASSES, type SectionTone } from '@/lib/design-system/section-tones'
import { cn } from '@/lib/utils'

const SHORTCUTS: {
  moduleKey: AppModuleKey
  title: string
  description: string
  icon: React.ElementType
  tone: SectionTone
}[] = [
  { moduleKey: 'atendimento_presencial_ficha', title: 'Prancheta Virtual de Atendimento', description: 'Registre e acompanhe o atendimento presencial.', icon: ContactRound, tone: 'section-1' },
  { moduleKey: 'pedidos_personalizados_novo', title: 'Pedidos personalizados', description: 'Cadastre um novo pedido personalizado.', icon: Package, tone: 'section-2' },
  { moduleKey: 'procurar_datas', title: 'Procurar datas', description: 'Consulte as datas disponíveis para entrega.', icon: CalendarSearch, tone: 'section-3' },
]

const NAVIGATION_ITEMS = NAVIGATION_GROUPS.flatMap((group) => group.items)

export function InicioBoasVindas() {
  const { loading, acessoTotal, chavesPermitidas } = usePermissoes()

  // Mesma regra de visibilidade da Sidebar; a rota vem do catálogo central de módulos.
  const shortcuts = SHORTCUTS.flatMap((shortcut) => {
    const item = NAVIGATION_ITEMS.find((i) => i.moduleKey === shortcut.moduleKey)
    if (!item) return []
    const visible =
      item.access === 'public' || (item.access === 'superadmin' ? acessoTotal : acessoTotal || chavesPermitidas.includes(item.moduleKey))
    return visible ? [{ ...shortcut, href: item.href }] : []
  })

  return (
    <PageContainer>
      <div className="@container relative isolate">
        {/* Banner: boas-vindas e as três lojas */}
        <section className="relative flex flex-col overflow-hidden rounded-3xl border border-sky-100 bg-gradient-to-r from-[#f4faff] to-[#d7f0fc] @3xl:flex-row @3xl:items-stretch">
          <div className="flex flex-1 flex-col justify-center px-6 pb-2 pt-7 @3xl:py-6 @3xl:pl-10 @3xl:pr-0">
            <BrandLogo className="w-[170px] @5xl:w-[210px]" sizes="210px" priority />
            <h1 className="relative z-10 mt-4 text-3xl font-extrabold tracking-tight text-slate-900 @3xl:whitespace-nowrap @3xl:text-[1.7rem] @5xl:text-4xl">
              Boas-vindas à <span className="whitespace-nowrap text-primary">Le Bébé!</span>
            </h1>
            <p className="mt-1 text-base text-slate-600 @5xl:text-xl">O que vamos fazer hoje?</p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/inicio/lojas.webp"
            alt="Fachadas das três lojas Le Bébé em Curitiba"
            width={928}
            height={367}
            fetchPriority="high"
            className="h-auto w-full self-end [mask-image:linear-gradient(to_bottom,transparent,black_18%)] @3xl:w-[55%] @3xl:[mask-composite:intersect] @3xl:[mask-image:linear-gradient(to_right,transparent,black_16%),linear-gradient(to_bottom,transparent,black_14%)]"
          />
        </section>

        {/* Atalhos: só módulos que o usuário pode acessar */}
        <div className="mt-4 grid min-h-[7.5rem] gap-4 @3xl:grid-cols-3">
          {loading
            ? SHORTCUTS.map((s) => <div key={s.moduleKey} className="h-44 animate-pulse rounded-2xl bg-white" />)
            : shortcuts.map((shortcut) => {
                const tone = SECTION_TONE_CLASSES[shortcut.tone]
                const Icon = shortcut.icon
                return (
                  <Link
                    key={shortcut.moduleKey}
                    href={shortcut.href}
                    className="group block rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <Card className="relative flex h-full items-center gap-4 p-5 transition-transform group-hover:-translate-y-1 @3xl:flex-col @3xl:items-start">
                      <span className={cn('flex size-14 shrink-0 items-center justify-center rounded-2xl @3xl:size-16', tone.surface, tone.icon)}>
                        <Icon aria-hidden="true" className="size-7 @3xl:size-9" strokeWidth={1.75} />
                      </span>
                      <span className="min-w-0 flex-1 pr-6 @3xl:pr-0">
                        <span className="block text-lg font-bold text-slate-900">{shortcut.title}</span>
                        <span className="mt-1 block text-sm text-slate-600">{shortcut.description}</span>
                      </span>
                      <ArrowUpRight
                        aria-hidden="true"
                        className="absolute right-4 top-4 size-6 text-slate-400 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary"
                      />
                    </Card>
                  </Link>
                )
              })}
        </div>

        <BichosPassando className="pointer-events-none absolute inset-0 z-10 size-full" />
      </div>
    </PageContainer>
  )
}
