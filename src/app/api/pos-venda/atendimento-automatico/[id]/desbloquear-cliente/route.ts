import { NextRequest } from 'next/server'
import { controlarAtendimentoAdministrativo } from '@/lib/atendimento-automatico/controle-administrativo'

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return controlarAtendimentoAdministrativo(request, (await params).id, 'desbloquear-cliente')
}
