import { redirect } from 'next/navigation';
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access';
import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor';
import { HorariosAgendamentosPage } from '@/components/HorariosAgendamentosPage';

export default async function Page() {
    const access = await checkModuleAndWindowAccess('horarios_agendamentos');
    if (!access.ok) redirect(access.redirectTo);
    if (await exigirCapacidade(access.moduleAccess,'horarios_agendamentos.visualizar',gatesConsulta(true))) redirect('/acesso-negado');

    return <HorariosAgendamentosPage />;
}
