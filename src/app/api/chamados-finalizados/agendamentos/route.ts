import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/auth/api-auth';
import { exigirCapacidade } from '@/lib/auth/permissoes/migracao-servidor';
import { fetchDigisac } from '@/lib/digisac/clienteDigisac';
import { formatarDataPtBr, formatarHoraPtBr } from '@/lib/digisac/formatadores';

type ScheduleItem = {
  id: string;
  message?: string;
  data?: { message?: string };
  createdAt?: string;
  scheduledAt?: string;
  notes?: string;
  status?: string;
}

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthenticatedUser({
      requireAllowedUser: true,
      requireActive: true,
    });
    if (!auth.ok) return auth.response;
    const negada = await exigirCapacidade(auth, 'chamados_finalizados.visualizar');
    if (negada) return negada;

    const { searchParams } = new URL(request.url);
    const contactId = searchParams.get('contactId');
    if (!contactId) {
      return NextResponse.json({ error: 'Parâmetro contactId é obrigatório' }, { status: 400 });
    }

    console.log('[API][CHAMADOS][AGENDAMENTOS] GET contactId=', contactId);
    const url = `/schedule?where[contactId]=${contactId}&include[0][model]=contact&include[1][model]=department&include[2][model]=user&page=1&perPage=200&order[0][0]=createdAt&order[0][1]=DESC`;
    const res = await fetchDigisac(url);
    const items = Array.isArray(res) ? res : (res.rows || res.data || []);

    const mapped = items.map((s: ScheduleItem) => ({
      id: s.id,
      message: s.message || s.data?.message || '',
      createdAt: s.createdAt ? `${formatarDataPtBr(s.createdAt)} ${formatarHoraPtBr(s.createdAt)}` : '',
      scheduledAt: s.scheduledAt ? `${formatarDataPtBr(s.scheduledAt)} ${formatarHoraPtBr(s.scheduledAt)}` : '',
      notes: s.notes || '',
      status: s.status || 'scheduled',
      statusLabel: ((): string => {
        const st = s.status || 'scheduled';
        if (st === 'error' || st === 'canceled') return 'erro';
        if (st === 'done') return 'finalizado';
        return 'agendado';
      })(),
    }));

    console.log('[API][CHAMADOS][AGENDAMENTOS] itemsRetornados=', items.length);
    return NextResponse.json(mapped);
  } catch (error) {
    console.error('[API][CHAMADOS] Erro ao listar agendamentos por contato:', error);
    return NextResponse.json({ error: 'Erro ao buscar agendamentos' }, { status: 500 });
  }
}
