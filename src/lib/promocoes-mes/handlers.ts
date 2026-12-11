import { NextResponse } from 'next/server'
import { requireModuleAccess } from '@/lib/auth/module-access'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import { exigirCapacidade } from '@/lib/auth/permissoes/migracao-servidor'
import { createServiceClient } from '@/lib/supabase/service'
import { ErroFormularioPromocao, lerFormularioPromocao } from './formulario'
import {
  ErroPromocao,
  atualizarPromocao,
  criarPromocao,
  excluirPromocao,
  listarPromocoesAdmin,
  listarVigentes,
  obterPromocaoComUrls,
  reconciliarStorage,
} from './repositorio'
import { lerFiltrosPromocoes } from './filtros'
import { hojeOperacional } from './vigencia'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const naoEncontrada = () => NextResponse.json({ ok: false, code: 'NAO_ENCONTRADA', message: 'Promoção não encontrada.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } })

const SEM_CACHE = { 'Cache-Control': 'no-store' }

function erro(e: unknown) {
  if (e instanceof ErroFormularioPromocao) {
    return NextResponse.json({ ok: false, code: e.codigo, message: e.mensagem }, { status: e.status, headers: SEM_CACHE })
  }
  if (e instanceof ErroPromocao) {
    return NextResponse.json({ ok: false, code: e.codigo, message: e.mensagem }, { status: e.status, headers: SEM_CACHE })
  }
  console.error('[PROMOCOES MES] erro inesperado', e)
  return NextResponse.json({ ok: false, code: 'ERRO_INTERNO', message: 'Erro ao processar requisição.' }, { status: 500, headers: SEM_CACHE })
}

function ok(corpo: Record<string, unknown>, status = 200) {
  return NextResponse.json({ ok: true, hoje: hojeOperacional(), ...corpo }, { status, headers: SEM_CACHE })
}

// Administração: módulo `promocoes_mes` (perfil gestao via migration; superadmin sempre).
const exigirAdmin = () => requireModuleAccess('promocoes_mes')
// Consulta das vigentes disponível a qualquer usuário ativo autenticado.
const exigirLeitura = () => requireAuthenticatedUser({ requireAllowedUser: true, requireActive: true })

export async function listarAdmin(request?: Request) {
  const acesso = await exigirAdmin()
  if (!acesso.ok) return acesso.response
  const negada = await exigirCapacidade(acesso,'promocoes_mes.visualizar')
  if (negada) return negada
  try {
    const hoje = hojeOperacional()
    const filtros = lerFiltrosPromocoes(request ? new URL(request.url).searchParams : new URLSearchParams())
    const { promocoes, meta } = await listarPromocoesAdmin(createServiceClient(), hoje, filtros)
    return ok({ promocoes, meta })
  } catch (e) { return erro(e) }
}

export async function criar(request: Request) {
  const acesso = await exigirAdmin()
  if (!acesso.ok) return acesso.response
  const negada = await exigirCapacidade(acesso,'promocoes_mes.criar')
  if (negada) return negada
  try {
    const form = await lerFormularioPromocao(request)
    return ok({ promocao: await criarPromocao(createServiceClient(), form, acesso.email, hojeOperacional()) }, 201)
  } catch (e) { return erro(e) }
}

export async function obter(id: string) {
  const acesso = await exigirAdmin()
  if (!acesso.ok) return acesso.response
  const negada = await exigirCapacidade(acesso,'promocoes_mes.visualizar')
  if (negada) return negada
  if (!UUID.test(id)) return naoEncontrada()
  try {
    return ok({ promocao: await obterPromocaoComUrls(createServiceClient(), id, hojeOperacional()) })
  } catch (e) { return erro(e) }
}

export async function atualizar(request: Request, id: string) {
  const acesso = await exigirAdmin()
  if (!acesso.ok) return acesso.response
  const negada = await exigirCapacidade(acesso,'promocoes_mes.editar')
  if (negada) return negada
  if (!UUID.test(id)) return naoEncontrada()
  try {
    const form = await lerFormularioPromocao(request)
    return ok({ promocao: await atualizarPromocao(createServiceClient(), id, form, hojeOperacional()) })
  } catch (e) { return erro(e) }
}

export async function excluir(id: string) {
  const acesso = await exigirAdmin()
  if (!acesso.ok) return acesso.response
  const negada = await exigirCapacidade(acesso,'promocoes_mes.excluir')
  if (negada) return negada
  if (!UUID.test(id)) return naoEncontrada()
  try {
    return ok(await excluirPromocao(createServiceClient(), id))
  } catch (e) { return erro(e) }
}

export async function vigentes() {
  const acesso = await exigirLeitura()
  if (!acesso.ok) return acesso.response
  const negada = await exigirCapacidade(acesso,'promocoes_mes.vigentes_visualizar')
  if (negada) return negada
  try {
    return ok({ promocoes: await listarVigentes(createServiceClient(), hojeOperacional()) })
  } catch (e) { return erro(e) }
}

export async function reconciliar(aplicar: boolean) {
  const acesso = await exigirAdmin()
  if (!acesso.ok) return acesso.response
  try {
    return ok({ relatorio: await reconciliarStorage(createServiceClient(), aplicar) })
  } catch (e) { return erro(e) }
}
