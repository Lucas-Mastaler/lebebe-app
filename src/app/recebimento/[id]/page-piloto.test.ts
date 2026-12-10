import React from 'react'
import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import Page from './page'
const m=vi.hoisted(()=>({access:vi.fn(),cap:vi.fn(),enabled:vi.fn(),obter:vi.fn(),redirect:vi.fn()}))
vi.mock('server-only',()=>({}))
vi.mock('./PageClient',()=>({default:()=>null}))
vi.mock('@/lib/auth/module-access',()=>({checkModuleAndWindowAccess:m.access}))
vi.mock('@/lib/auth/permissoes/migracao-servidor',()=>({exigirCapacidade:m.cap,gatesConsulta:()=>({})}))
vi.mock('next/navigation',()=>({redirect:m.redirect}))
vi.mock('@/lib/auth/sessao-confiavel',()=>({pilotoDeltaRecebimentoHabilitado:m.enabled,criarLeitorSessaoConfiavelPorRequisicao:()=>({obter:m.obter})}))
beforeEach(()=>{vi.resetAllMocks();vi.stubGlobal('React',React);m.access.mockResolvedValue({ok:true,moduleAccess:{acessoTotal:false,allowedUser:{role:'user'}}});m.cap.mockResolvedValue(null);m.enabled.mockReturnValue(true);m.obter.mockResolvedValue({ok:true,authUserId:'own-user',sessionId:'own-session',email:'PRIVATE_EMAIL'});m.redirect.mockImplementation((to:string)=>{throw Error('REDIRECT:'+to)})})
afterEach(()=>vi.unstubAllGlobals())
it('opt-in ausente preserva cliente legado sem capturar sessão extra',async()=>{m.enabled.mockReturnValue(false);const page=await Page();expect(page.props.sessaoPiloto).toBeNull();expect(m.obter).not.toHaveBeenCalled()})
it('superadmin fica legado apesar da flag, sem criar terceira origem temporal',async()=>{m.access.mockResolvedValue({ok:true,moduleAccess:{acessoTotal:true,allowedUser:{role:'superadmin'}}});const page=await Page();expect(page.props.sessaoPiloto).toBeNull();expect(m.obter).not.toHaveBeenCalled()})
it('somente sujeito a janela recebe IDs de escopo, sem email/tokens',async()=>{const page=await Page();expect(page.props.sessaoPiloto).toEqual({authUserId:'own-user',sessionId:'own-session'});expect(JSON.stringify(page.props)).not.toContain('PRIVATE_EMAIL');expect(m.access).toHaveBeenCalledWith('recebimento')})
it('negação de janela/módulo mantém redirect antes de preparar piloto',async()=>{m.access.mockResolvedValue({ok:false,redirectTo:'/fora-do-horario'});await expect(Page()).rejects.toThrow('REDIRECT:/fora-do-horario');expect(m.obter).not.toHaveBeenCalled();expect(m.cap).not.toHaveBeenCalled()})
it('capacidade negada mantém redirect e não prepara piloto',async()=>{m.cap.mockResolvedValue({});await expect(Page()).rejects.toThrow('REDIRECT:/acesso-negado');expect(m.obter).not.toHaveBeenCalled()})
it('sessão401 não degrada para cliente legado',async()=>{m.obter.mockResolvedValue({ok:false,status:401});await expect(Page()).rejects.toThrow('REDIRECT:/login')})
it('sessão503 falha fechada sem devolver cliente legado',async()=>{m.obter.mockResolvedValue({ok:false,status:503});await expect(Page()).rejects.toThrow('Não foi possível confirmar a sessão do piloto')})
