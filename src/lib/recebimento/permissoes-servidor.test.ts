import { beforeEach, describe, expect, it, vi } from 'vitest'
import { criarVerificadorPermissoesRecebimento } from './permissoes-servidor'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import { criarMigracaoServidor, integracaoDevHabilitada } from '@/lib/auth/permissoes/migracao-servidor'
import { MATIC_ALLOWED_EMAILS } from '@/lib/auth/matic-emails'

vi.mock('@/lib/auth/api-auth',()=>({requireAuthenticatedUser:vi.fn()}))
vi.mock('@/lib/auth/permissoes/migracao-servidor',()=>({criarMigracaoServidor:vi.fn(),integracaoDevHabilitada:vi.fn(),gatesConsulta:()=>({})}))
const exigir=vi.fn()
beforeEach(()=>{vi.resetAllMocks();vi.mocked(integracaoDevHabilitada).mockReturnValue(true);vi.mocked(requireAuthenticatedUser).mockResolvedValue({ok:true,email:MATIC_ALLOWED_EMAILS[0]} as never);vi.mocked(criarMigracaoServidor).mockReturnValue({exigir} as never);exigir.mockResolvedValue(null)})
describe('adapter Matic por requisição',()=>{
  it('duas capacidades compartilham a mesma Auth/contexto e usam entradas explícitas',async()=>{
    const verificar=criarVerificadorPermissoesRecebimento()
    await verificar('recebimento.finalizar','/recebimento/[id]');await verificar('recebimento.tempo_revisar','/recebimento/[id]')
    expect(requireAuthenticatedUser).toHaveBeenCalledTimes(1);expect(criarMigracaoServidor).toHaveBeenCalledTimes(1)
    expect(requireAuthenticatedUser).toHaveBeenCalledWith({requireAllowedUser:true,requireActive:true})
    expect(exigir).toHaveBeenCalledWith('recebimento.tempo_revisar',{whitelist:{aplica:true,permitido:true}}, {modulo:'recebimento',rota:'/recebimento/[id]'})
  })
  it('fora da integração isolada não faz Auth nem consulta nova',async()=>{
    vi.mocked(integracaoDevHabilitada).mockReturnValue(false)
    expect(await criarVerificadorPermissoesRecebimento()('recebimento.conferir','/recebimento/[id]')).toBe(null)
    expect(requireAuthenticatedUser).not.toHaveBeenCalled();expect(criarMigracaoServidor).not.toHaveBeenCalled()
  })
})
