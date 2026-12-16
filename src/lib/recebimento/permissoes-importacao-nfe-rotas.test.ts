import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
const mocks=vi.hoisted(()=>({auth:vi.fn(),email:vi.fn(),script:vi.fn(),banco:vi.fn(),gmail:vi.fn(),jwt:vi.fn(),fetch:vi.fn()}))
vi.mock('@/lib/auth/matic-auth',()=>({validateMaticUser:mocks.auth}))
vi.mock('./permissoes-importacao-nfe',()=>({exigirImportacaoNfeEmail:mocks.email,exigirImportacaoNfeAppsScript:mocks.script}))
vi.mock('@/lib/supabase/server',()=>({createClient:mocks.banco}))
vi.mock('googleapis',()=>({google:{gmail:mocks.gmail}}))
vi.mock('google-auth-library',()=>({JWT:mocks.jwt}))
vi.mock('@/lib/google/drive-xml',()=>({sha256Xml:vi.fn()}))
const rotas=[
  {nome:'Gmail compartilhado',carregar:()=>import('@/app/api/nfe/importar/route'),guard:mocks.email},
  {nome:'Apps Script',carregar:()=>import('@/app/api/matic/importar-via-appscript/route'),guard:mocks.script},
  {nome:'proxy Apps Script legado',carregar:()=>import('@/app/api/matic/importar-nfe/route'),guard:mocks.script},
]
beforeEach(()=>{
  vi.resetAllMocks();vi.stubGlobal('fetch',mocks.fetch)
  mocks.auth.mockResolvedValue({authorized:true,userId:'auth-sintetico',email:'matic@example.invalid'})
})
afterEach(()=>vi.unstubAllGlobals())
describe.each(rotas)('$nome: guard antes de payload e efeitos',({carregar,guard})=>{
  it.each([403,503])('nega com%d sem banco, Gmail ou Apps Script',async status=>{
    guard.mockResolvedValue(new Response(null,{status}))
    const {POST}=await carregar()
    const response=await POST(new NextRequest('http://localhost/api/importar',{method:'POST',body:'JSON inválido'}))
    expect(response.status).toBe(status);expect(guard).toHaveBeenCalledTimes(1)
    expect(mocks.banco).not.toHaveBeenCalled();expect(mocks.gmail).not.toHaveBeenCalled();expect(mocks.jwt).not.toHaveBeenCalled();expect(mocks.fetch).not.toHaveBeenCalled()
  })
  it('capacidade não substitui a whitelist legada',async()=>{
    mocks.auth.mockResolvedValue({authorized:false})
    const {POST}=await carregar()
    expect((await POST(new NextRequest('http://localhost/api/importar',{method:'POST',body:'{}'}))).status).toBe(403)
    expect(guard).not.toHaveBeenCalled();expect(mocks.banco).not.toHaveBeenCalled();expect(mocks.fetch).not.toHaveBeenCalled()
  })
  it('guard permitido preserva validação de período antes de provedores',async()=>{
    guard.mockResolvedValue(null)
    const {POST}=await carregar()
    expect((await POST(new NextRequest('http://localhost/api/importar',{method:'POST',body:'{}'}))).status).toBe(400)
    expect(mocks.banco).not.toHaveBeenCalled();expect(mocks.gmail).not.toHaveBeenCalled();expect(mocks.fetch).not.toHaveBeenCalled()
  })
})
