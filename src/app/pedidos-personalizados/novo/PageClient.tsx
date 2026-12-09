'use client'

import { usePermissoes } from '@/lib/hooks/usePermissoes'
import { ClipboardPlus } from 'lucide-react'
import { Alert, Spinner, FormPageContent, PageContainer, PageHeader } from '@/components/design-system'
import FormularioNovoPedido from '@/components/pedidos-personalizados/FormularioNovoPedido'

export default function NovoPedidoPersonalizadoPageClient() {
  const { loading, error, capacidades } = usePermissoes({ modulo: 'pedidos_personalizados_novo', rota: '/pedidos-personalizados/novo' })
  if (loading) return <Spinner label="Consultando permissões" />
  if (error || capacidades['pedidos_personalizados_novo.visualizar'] === false) return <Alert tone="danger">Não foi possível confirmar o acesso ao pedido.</Alert>
  return (
    <PageContainer className="space-y-6">
      <FormPageContent className="space-y-6">
        <PageHeader
          icon={<ClipboardPlus className="size-6" />}
          eyebrow="Pedidos personalizados"
          title="Novo pedido personalizado"
          description="Preencha os dados comerciais e escolha o fornecedor para continuar."
        />
        <fieldset className="contents" disabled={capacidades['pedidos_personalizados.criar'] === false}><FormularioNovoPedido /></fieldset>
      </FormPageContent>
    </PageContainer>
  )
}
