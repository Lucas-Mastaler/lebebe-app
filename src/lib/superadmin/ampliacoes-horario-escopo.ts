import 'server-only'
import { readFile } from 'node:fs/promises'
import { editorDevHabilitado } from '@/lib/auth/permissoes/editor-ambiente'
import { laboratorioHabilitado } from '@/lib/auth/laboratorio-ambiente'
import { createServiceClient } from '@/lib/supabase/service'
import { objetoAmpliacao, respostaAmpliacoes, uuidAmpliacaoValido } from './ampliacoes-horario-usuario'

const arquivoEscopo = '.env.permissoes-escopo.json'
const refDev = 'lwsahhiivxewvwlctppx'
type AtorSintetico = { operationalId: string; authId: string; email: string }
const negar = (message: string, status: number) => ({ ok: false as const, response: respostaAmpliacoes({ ok: false, message }, status) })

// A combinação exclui também Preview; o laboratório isoladamente o admite.
export function ambienteAmpliacoesHabilitado() {
  return editorDevHabilitado() && laboratorioHabilitado()
}

function lerAtores(v: unknown): AtorSintetico[] {
  const agora = Date.now()
  if (!objetoAmpliacao(v) || v.version !== 1 || v.project !== refDev || typeof v.expires !== 'number' || !Number.isSafeInteger(v.expires)
    || v.expires <= agora || v.expires > agora + 3_600_000 || !uuidAmpliacaoValido(v.profile)
    || typeof v.profileKey !== 'string' || !/^teste_permissoes_[0-9a-f_]+$/.test(v.profileKey)
    || !Array.isArray(v.actors) || v.actors.length === 0 || v.actors.length > 4) throw Error('escopo_invalido')
  const atores: AtorSintetico[] = v.actors.map(a => {
    if (!objetoAmpliacao(a) || !uuidAmpliacaoValido(a.operationalId) || !uuidAmpliacaoValido(a.authId)
      || typeof a.email !== 'string' || !/^permissoes-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}@example\.invalid$/.test(a.email)) throw Error('escopo_invalido')
    return { operationalId: a.operationalId.toLowerCase(), authId: a.authId.toLowerCase(), email: a.email }
  })
  if (new Set(atores.map(a => a.operationalId)).size !== atores.length || new Set(atores.map(a => a.authId)).size !== atores.length
    || new Set(atores.map(a => a.email)).size !== atores.length) throw Error('escopo_invalido')
  return atores
}

async function carregarAtores() {
  if (process.env.LEBEBE_PERMISSOES_ESCOPO !== arquivoEscopo) throw Error('escopo_invalido')
  return lerAtores(JSON.parse(await readFile(arquivoEscopo, 'utf8')))
}

// Projeção de apresentação, chamada pela página somente após Auth SA ativo.
// Não concede acesso: a API revalida manifesto e identidade no DB por comando.
export async function listarAlvosAmpliacoesParaUI(): Promise<string[]> {
  if (!ambienteAmpliacoesHabilitado()) return []
  try {
    return (await carregarAtores()).map(a => a.operationalId)
  } catch {
    console.error('[SUPERADMIN AMPLIACOES] Escopo não confirmado', { codigo: 'manifesto_ou_leitura_invalida' })
    return []
  }
}

// Usar depois de Auth SA ativo. Identidades vêm do manifesto reservado pelo
// procedimento existente; nenhum campo do request escolhe arquivo ou identidade.
export async function exigirAlvoSinteticoAmpliacoes(usuario: string) {
  if (!ambienteAmpliacoesHabilitado()) return negar('Recurso indisponível', 404)
  if (!uuidAmpliacaoValido(usuario)) return negar('ID do usuário inválido', 400)
  usuario = usuario.toLowerCase()
  try {
    const atores = await carregarAtores()
    const alvo = atores.find(a => a.operationalId === usuario)
    if (!alvo) return negar('Alvo fora do escopo de homologação', 403)
    const resultado = await createServiceClient().from('usuarios_permitidos').select('id,email').eq('id', usuario).maybeSingle()
    if (resultado.error) return negar('Escopo de homologação não confirmado', 503)
    if (!resultado.data) return negar('Usuário não encontrado', 404)
    if (resultado.data.id !== usuario || typeof resultado.data.email !== 'string' || resultado.data.email.toLowerCase() !== alvo.email) return negar('Alvo fora do escopo de homologação', 403)
    // Ativo/perfil são autoridade da RPC; revogar/ler alvo inativo permanece possível.
    return { ok: true as const }
  } catch {
    console.error('[SUPERADMIN AMPLIACOES] Escopo não confirmado', { codigo: 'manifesto_ou_leitura_invalida' })
    return negar('Escopo de homologação não confirmado', 503)
  }
}
