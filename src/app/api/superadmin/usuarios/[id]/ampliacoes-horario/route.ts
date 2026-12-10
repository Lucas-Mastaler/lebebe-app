import { requireAuthenticatedUser } from '@/lib/auth/api-auth'
import { ambienteAmpliacoesHabilitado, exigirAlvoSinteticoAmpliacoes } from '@/lib/superadmin/ampliacoes-horario-escopo'
import { dadosAmpliacaoValidos, objetoAmpliacao, operarAmpliacoesUsuario, respostaAmpliacoes, revisaoAmpliacaoValida, uuidAmpliacaoValido, type DadosAmpliacao, type OperacaoAmpliacao } from '@/lib/superadmin/ampliacoes-horario-usuario'

export const runtime = 'nodejs'
type Contexto = { params: Promise<{ id: string }> }

async function autorizar(contexto: Contexto) {
  if (!ambienteAmpliacoesHabilitado()) return { ok: false as const, response: respostaAmpliacoes({ ok: false }, 404) }
  const auth = await requireAuthenticatedUser({ requireAllowedUser: true, requireActive: true, requiredRole: 'superadmin' })
  if (!auth.ok) {
    auth.response.headers.set('Cache-Control', 'no-store')
    return auth
  }
  if (!auth.allowedUser || auth.allowedUser.role !== 'superadmin' || auth.allowedUser.ativo !== true) return { ok: false as const, response: respostaAmpliacoes({ ok: false, message: 'Acesso negado' }, 403) }
  const { id } = await contexto.params
  if (!uuidAmpliacaoValido(id) || !uuidAmpliacaoValido(auth.allowedUser.id)) return { ok: false as const, response: respostaAmpliacoes({ ok: false, message: 'ID do usuário inválido' }, 400) }
  const usuario = id.toLowerCase()
  const escopo = await exigirAlvoSinteticoAmpliacoes(usuario)
  if (!escopo.ok) return escopo
  return { ok: true as const, ator: auth.allowedUser.id.toLowerCase(), usuario }
}

export async function GET(_request: Request, contexto: Contexto) {
  try {
    const acesso = await autorizar(contexto)
    if (!acesso.ok) return acesso.response
    const resultado = await operarAmpliacoesUsuario(acesso.ator, acesso.usuario)
    return resultado.ok ? respostaAmpliacoes({ ok: true, snapshot: resultado.snapshot }) : resultado.response
  } catch {
    console.error('[SUPERADMIN AMPLIACOES GET] Leitura não confirmada')
    return respostaAmpliacoes({ ok: false, message: 'Alteração ou leitura não confirmada' }, 503)
  }
}

export async function PUT(request: Request, contexto: Contexto) {
  try {
    const acesso = await autorizar(contexto)
    if (!acesso.ok) return acesso.response
    let body: unknown
    try { body = await request.json() } catch { return respostaAmpliacoes({ ok: false, message: 'Payload inválido' }, 400) }
    if (!objetoAmpliacao(body) || Object.keys(body).some(k => !['operacao', 'janelaId', 'revisaoEsperada', 'dados'].includes(k))
      || typeof body.operacao !== 'string' || !['criar', 'alterar', 'revogar'].includes(body.operacao) || !uuidAmpliacaoValido(body.janelaId) || !revisaoAmpliacaoValida(body.revisaoEsperada)
      || (body.operacao === 'revogar' ? body.dados !== undefined && body.dados !== null : !dadosAmpliacaoValidos(body.dados))) {
      return respostaAmpliacoes({ ok: false, message: 'Dados de ampliação inválidos' }, 400)
    }
    const resultado = await operarAmpliacoesUsuario(acesso.ator, acesso.usuario, { operacao: body.operacao as OperacaoAmpliacao,
      janelaId: body.janelaId.toLowerCase(), revisaoEsperada: body.revisaoEsperada, dados: body.operacao === 'revogar' ? null : body.dados as DadosAmpliacao })
    return resultado.ok ? respostaAmpliacoes({ ok: true, snapshot: resultado.snapshot }) : resultado.response
  } catch {
    console.error('[SUPERADMIN AMPLIACOES PUT] Operação não confirmada')
    return respostaAmpliacoes({ ok: false, message: 'Alteração ou leitura não confirmada' }, 503)
  }
}
