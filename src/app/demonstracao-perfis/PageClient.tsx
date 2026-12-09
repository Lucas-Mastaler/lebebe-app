'use client'
import { useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { Alert, Button, PageContainer, PageHeader, SegmentedTabsList, SegmentedTabsTrigger, Tabs, TabsContent } from '@/components/design-system'
import EditorCapacidades from '../superadmin/_components/EditorCapacidades'
import { criarTransporteDemonstracao } from '@/lib/auth/permissoes/editor-fixtures'

export default function DemonstracaoPerfis() {
  const [transporte] = useState(criarTransporteDemonstracao)
  const [aba, setAba] = useState('perfis')
  return <PageContainer><div className="space-y-6">
    <PageHeader icon={<ShieldCheck />} eyebrow="Homologação local" title="Gerenciamento de perfis" description="Revise a interface antes da migração das permissões operacionais." />
    <Tabs value={aba} onValueChange={valor => {
      const evento = new CustomEvent('perfis-antes-de-navegar', { cancelable: true, detail: { href: '/demonstracao-perfis' } })
      if (window.dispatchEvent(evento)) setAba(valor)
    }}>
      <SegmentedTabsList><SegmentedTabsTrigger value="usuarios">Usuários</SegmentedTabsTrigger><SegmentedTabsTrigger value="perfis">Perfis</SegmentedTabsTrigger><SegmentedTabsTrigger value="auditoria">Auditoria</SegmentedTabsTrigger></SegmentedTabsList>
      <TabsContent value="usuarios"><Alert tone="info" title="Usuários preservados">Este ambiente demonstra somente o editor de perfis. O gerenciamento atual de usuários permanece protegido em Superadmin.</Alert></TabsContent>
      <TabsContent value="auditoria"><Alert tone="info" title="Auditoria de teste">O histórico funcional aparece no editor após salvar e atualizar o histórico. A aba de auditoria de acessos existente permanece preservada.</Alert></TabsContent>
      <TabsContent value="perfis"><div className="mt-5 space-y-4">
        <EditorCapacidades transporte={transporte} demonstracao />
        <details className="text-sm text-slate-500"><summary className="cursor-pointer">Cenários de teste de salvamento</summary><p className="my-2">Use após editar uma permissão e antes de confirmar o salvamento.</p><div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={() => transporte.falharProximoSave()}>Simular falha no próximo salvamento</Button><Button variant="secondary" onClick={() => { for (const id of ['demo-consultora', 'demo-supervisora', 'demo-gestao', 'demo-pos-venda']) transporte.simularConflito(id) }}>Simular alteração por outro administrador</Button></div></details>
        <Alert tone="info" title="Horários atuais preservados">Segunda a sexta, sábado e domingo continuam na seção de horários do editor existente. Esta demonstração não consulta nem altera janelas reais. A decisão sobre continuidade e janelas individuais permanece pendente.</Alert>
      </div></TabsContent>
    </Tabs>
  </div></PageContainer>
}
