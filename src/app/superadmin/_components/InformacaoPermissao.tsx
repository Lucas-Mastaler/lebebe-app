'use client'

import { useState } from 'react'
import { Info } from 'lucide-react'
import { Button } from '@/components/design-system'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { ChavePermissao } from '@/lib/auth/permissoes-app'

// Texto de ajuda da interface, sem mudar o catálogo ou a autorização.
const AJUDA_COMPLEMENTAR: Partial<Record<ChavePermissao, string>> = {
  'atendimento_presencial.clientes_criar': 'A mesma permissão é usada na Prancheta e em Clientes. Mudar aqui também muda essa opção na outra página.',
  'atendimento_presencial.clientes_editar': 'A mesma permissão é usada na Prancheta e em Clientes. Mudar aqui também muda essa opção na outra página.',
  'hub_vendas_gestao.fila_operar': 'Ao marcar esta opção, a permissão de consultar o Hub de Vendas também fica incluída.',
}

export default function InformacaoPermissao({ chave, label }: { chave: ChavePermissao; label: string }) {
  const [aberto, setAberto] = useState(false)
  const texto = AJUDA_COMPLEMENTAR[chave]
  if (!texto) return null
  return <Tooltip open={aberto} onOpenChange={setAberto}>
    <TooltipTrigger asChild>
      <Button type="button" variant="ghost" size="sm" className="h-8 shrink-0 px-2" aria-label={`Informações: ${label}`} aria-expanded={aberto} onClick={e => {
        // O Tooltip padrão fecha no clique. Aqui o mesmo balão também abre
        // por clique/toque, preservando hover, foco, Escape e clique fora.
        e.preventDefault()
        setAberto(true)
      }}><Info className="size-3.5" /></Button>
    </TooltipTrigger>
    <TooltipContent side="top" sideOffset={6} collisionPadding={16} className="max-w-[min(18rem,calc(100vw-2rem))] text-left text-xs leading-relaxed">{texto}</TooltipContent>
  </Tooltip>
}
