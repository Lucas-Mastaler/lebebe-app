import { NextRequest, NextResponse } from 'next/server';
import { buscarAgendamentosFormatados } from '@/lib/digisac/agendamentos';
import { requireAuthenticatedUser } from '@/lib/auth/api-auth';
import { exigirCapacidade } from '@/lib/auth/permissoes/migracao-servidor';
import { TABLE_PAGE_SIZE, clampPageSize } from '@/lib/design-system/pagination';

export async function POST(request: NextRequest) {
    try {
        const auth = await requireAuthenticatedUser({
            requireAllowedUser: true,
            requireActive: true,
        });

        if (!auth.ok) return auth.response;
        const negada = await exigirCapacidade(auth, 'agendamentos.visualizar');
        if (negada) return negada;

        const body = await request.json();
        const {
            dataAgendamentoInicio,
            dataAgendamentoFim,
            dataCriacaoInicio,
            dataCriacaoFim,
            departmentId,
            userId,
            status,
            conversaAberta,
            dataUltimoChamadoFechadoInicio,
            dataUltimoChamadoFechadoFim,
            page = 1,
            perPage = TABLE_PAGE_SIZE
        } = body;

        const resultado = await buscarAgendamentosFormatados({
            dataAgendamentoInicio,
            dataAgendamentoFim,
            dataCriacaoInicio,
            dataCriacaoFim,
            departmentId,
            userId,
            status,
            conversaAberta,
            dataUltimoChamadoFechadoInicio,
            dataUltimoChamadoFechadoFim,
            page,
            perPage: clampPageSize(perPage)
        });

        return NextResponse.json(resultado);

    } catch (error: unknown) {
        console.error('Erro na rota /api/agendamentos/pesquisar:', error);

        const errorMessage = error instanceof Error ? error.message : '';

        // Tratamento de erros conhecidos
        if (errorMessage.includes('autenticação')) {
            return NextResponse.json({ error: 'Falha de autenticação com provedor' }, { status: 401 });
        }
        if (errorMessage.includes('Rate Limit')) {
            return NextResponse.json({ error: 'Muitas requisições. Tente novamente em instantes.' }, { status: 429 });
        }
        if (errorMessage.includes('Data inválida')) {
            return NextResponse.json({ error: errorMessage }, { status: 400 });
        }

        return NextResponse.json(
            { error: 'Erro interno ao processar pesquisa' },
            { status: 500 }
        );
    }
}
