import { NextResponse } from 'next/server'
import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { editorDevHabilitado } from '@/lib/auth/permissoes/editor-ambiente'
import { salvarPermissoesFuncionais } from '@/lib/auth/permissoes/servidor'
import { dependenciasInvalidas, type Concessoes } from '@/lib/auth/permissoes/editor-modelo'
import { obterPermissao } from '@/lib/auth/permissoes-app'

export const runtime = 'nodejs'
const resposta = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
type Contexto = { params: Promise<{ id: string }> }
async function autorizar() {
  if (!editorDevHabilitado()) return resposta({ ok: false }, 404)
  const auth = await requireAuthenticatedUser({ requireAllowedUser: true, requireActive: true, requiredRole: 'superadmin' })
  return auth.ok ? null : auth.response
}

export async function GET(_request: Request, { params }: Contexto) {
  const negada = await autorizar()
  if (negada) return negada
  const { id } = await params
  if (!uuid.test(id)) return resposta({ ok: false }, 422)
  try {
    const db = createServiceClient()
    const perfil = await db.from('app_perfis_acesso').select('id,chave').eq('id', id).eq('ativo', true).maybeSingle()
    if (perfil.error) throw new Error('perfil_leitura')
    if (!perfil.data) return resposta({ ok: false }, 404)
    const versaoInicial = await db.from('app_permissoes_versoes').select('id,versao').eq('perfil_id', id).maybeSingle()
    if (versaoInicial.error) throw new Error('versao_leitura')
    const concessoes = await db.from('app_permissoes_funcionais_perfil').select('permissao_chave,permitido').eq('perfil_id', id)
    if (concessoes.error) throw new Error('concessoes_leitura')
    const auditoria = versaoInicial.data ? await db.from('app_permissoes_auditoria').select('versao_resultante,adicionadas,removidas,criado_em').eq('configuracao_id', versaoInicial.data.id).order('versao_resultante', { ascending: false }).limit(20) : { data: [], error: null }
    if (auditoria.error) throw new Error('auditoria_leitura')
    const versaoFinal = await db.from('app_permissoes_versoes').select('versao').eq('perfil_id', id).maybeSingle()
    if (versaoFinal.error) throw new Error('versao_final_leitura')
    const versao = versaoFinal.data?.versao ?? 0
    if (versao !== (versaoInicial.data?.versao ?? 0)) return resposta({ ok: false, motivo: 'conflito_versao' }, 409)
    let somenteLeitura = true
    if (id === process.env.LEBEBE_PERFIS_ALVO_SINTETICO && perfil.data.chave?.startsWith('teste_permissoes_')) {
      const vinculos = await db.from('app_usuarios_perfis').select('usuario_id', { count: 'exact', head: true }).eq('perfil_id', id)
      if (vinculos.error) throw new Error('vinculos_leitura')
      somenteLeitura = vinculos.count !== 0
    }
    return resposta({ ok: true, snapshot: { perfilId: id, versao, somenteLeitura,
      concessoes: Object.fromEntries((concessoes.data ?? []).map(c => [c.permissao_chave, c.permitido])),
      auditoria: (auditoria.data ?? []).map(a => ({ versao: a.versao_resultante, adicionadas: a.adicionadas, removidas: a.removidas, criadoEm: a.criado_em })) } })
  } catch (error) {
    console.error('[PERFIS CAPACIDADES] Falha de leitura', { etapa: error instanceof Error ? error.message : 'desconhecida' })
    return resposta({ ok: false, motivo: 'leitura_nao_confirmada' }, 503)
  }
}

export async function PUT(request: Request, { params }: Contexto) {
  const negada = await autorizar()
  if (negada) return negada
  const { id } = await params
  // Fechado por padrão. Somente um alvo sintético previamente reservado pode
  // alcançar a RPC; nenhum perfil operacional é habilitado por esta entrega.
  if (!uuid.test(id) || !process.env.LEBEBE_PERFIS_ALVO_SINTETICO || id !== process.env.LEBEBE_PERFIS_ALVO_SINTETICO) return resposta({ ok: false, motivo: 'perfil_somente_leitura' }, 403)
  try {
    const db = createServiceClient()
    const perfil = await db.from('app_perfis_acesso').select('chave').eq('id', id).maybeSingle()
    const vinculos = await db.from('app_usuarios_perfis').select('usuario_id', { count: 'exact', head: true }).eq('perfil_id', id)
    if (perfil.error || vinculos.error) return resposta({ ok: false }, 503)
    if (!perfil.data?.chave.startsWith('teste_permissoes_') || vinculos.count !== 0) return resposta({ ok: false }, 403)
    const payload = await request.json()
    if (!Number.isSafeInteger(payload.versaoEsperada) || payload.versaoEsperada < 0 || !payload.concessoes || typeof payload.concessoes !== 'object' || Array.isArray(payload.concessoes)
      || Object.entries(payload.concessoes).some(([k, v]) => !obterPermissao(k) || typeof v !== 'boolean') || dependenciasInvalidas(payload.concessoes as Concessoes).length) return resposta({ ok: false }, 422)
    const resultado = await salvarPermissoesFuncionais({ tipo: 'perfil', alvoId: id, versaoEsperada: payload.versaoEsperada, concessoes: payload.concessoes })
    return resposta(resultado, resultado.ok ? 200 : resultado.status)
  } catch { return resposta({ ok: false, motivo: 'alteracao_nao_confirmada' }, 503) }
}
