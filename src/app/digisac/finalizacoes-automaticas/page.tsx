import { redirect } from 'next/navigation';
import { checkModuleAndWindowAccess } from '@/lib/auth/module-access';
import { exigirCapacidade, gatesConsulta } from '@/lib/auth/permissoes/migracao-servidor';
import FinalizacoesAutomaticasPageClient from './PageClient';

export default async function FinalizacoesAutomaticasPage() {
  const access = await checkModuleAndWindowAccess('digisac_finalizacoes_automaticas');
  if (!access.ok) redirect(access.redirectTo);
  if (await exigirCapacidade(access.moduleAccess,'digisac_finalizacoes_automaticas.visualizar',gatesConsulta(true))) redirect('/acesso-negado');

  return <FinalizacoesAutomaticasPageClient />;
}
