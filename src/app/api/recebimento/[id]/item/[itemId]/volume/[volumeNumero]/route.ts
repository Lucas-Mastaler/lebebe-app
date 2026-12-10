import { NextRequest, NextResponse } from 'next/server'
import { conferirVolumes, conferirDeltaPiloto } from '@/lib/recebimento/conferencia-volumes'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; itemId: string; volumeNumero: string }> },
) {
  const { id, itemId, volumeNumero } = await params
  let body: { delta?: unknown; commandId?: unknown; operationContextId?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Payload inválido' }, { status: 400 })
  }
  if (!body || (body.delta !== 1 && body.delta !== -1) || !/^[1-9]\d*$/.test(volumeNumero)) {
    return NextResponse.json({ error: 'Volume inválido ou delta diferente de +1/-1' }, { status: 400 })
  }
  if (Object.hasOwn(body, 'commandId') || Object.hasOwn(body, 'operationContextId')) {
    if (Object.keys(body).sort().join(',') !== 'commandId,delta,operationContextId' || !idsValidos(id, itemId, body.commandId, body.operationContextId) || !Number.isSafeInteger(Number(volumeNumero)) || Number(volumeNumero) > 2147483647) {
      return NextResponse.json({ error: 'Comando inválido' }, { status: 400 })
    }
    return conferirDeltaPiloto({ recebimentoId: id, itemId, volumeNumero: Number(volumeNumero), delta: body.delta,
      comandoId: body.commandId as string, contextoOperacaoId: body.operationContextId as string })
  }
  return conferirVolumes(id, itemId, { volumeNumero: Number(volumeNumero), delta: body.delta })
}


const idsValidos = (...ids: unknown[]) => ids.every(v => typeof v === 'string' && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v))
// Consulta factual de um comando próprio: não cria contexto, atividade ou delta.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string; itemId: string; volumeNumero: string }> }) {
  const { id, itemId, volumeNumero } = await params
  const q = new URL(request.url).searchParams, commandId = q.get('commandId'), operationContextId = q.get('operationContextId'), delta = q.get('delta')
  if (q.size !== 3 || [...q.keys()].sort().join(',') !== 'commandId,delta,operationContextId' || !idsValidos(id, itemId, commandId, operationContextId)
    || !/^[1-9]\d*$/.test(volumeNumero) || !Number.isSafeInteger(Number(volumeNumero)) || Number(volumeNumero) > 2147483647 || !['1','-1'].includes(delta ?? '')) return NextResponse.json({ error: 'Comando inválido' }, { status: 400 })
  return conferirDeltaPiloto({ recebimentoId: id, itemId, volumeNumero: Number(volumeNumero), delta: Number(delta) as -1 | 1,
    comandoId: commandId!, contextoOperacaoId: operationContextId! }, true)
}
