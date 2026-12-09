'use client'

import { useState } from 'react'
import { Info } from 'lucide-react'
import { Button } from '@/components/design-system'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { obterPermissao, type ChavePermissao } from '@/lib/auth/permissoes-app'

// Texto de ajuda da interface, sem mudar o catálogo ou a autorização.
const AJUDA_SIMPLES: Partial<Record<ChavePermissao, string>> = {
  'recebimento.nfe_importar': 'Importar uma nota fiscal pelo arquivo ou consultar pela chave de acesso.',
  'recebimento.sku_editar': 'Corrigir a localização e a identificação dos produtos.',
  'recebimento.agenda_sincronizar': 'Atualizar os agendamentos das ordens de serviço.',
  'hub_vendas_gestao.fila_operar': 'Cancelar uma tarefa ou tentar executá-la novamente.',
  'promocoes_mes.vigentes_visualizar': 'Ver as promoções atuais e abrir ou baixar seus arquivos.',
  'superadmin_usuarios.visualizar': 'Ver os usuários e as informações de acesso de cada um.',
  'inteligencia_comercial.ia_executar': 'Gerar uma análise com inteligência artificial ou refazer uma análise existente.',
  'procurar_datas_performance.visualizar': 'Ver os indicadores das pesquisas de datas.',
}

export default function InformacaoPermissao({ chave, label }: { chave: ChavePermissao; label: string }) {
  const [aberto, setAberto] = useState(false)
  const texto = AJUDA_SIMPLES[chave] ?? `${obterPermissao(chave)!.nome}.`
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
