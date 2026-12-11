import 'server-only'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { timingSafeEqual } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { pilotoDeltaRecebimentoHabilitado } from './sessao-confiavel'

const DEV_REF = 'lwsahhiivxewvwlctppx'
const MANIFESTO = '.env.matic-homologacao-d030.json'
const UUID = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const TTL_MAXIMO_MS = 24 * 60 * 60 * 1000
export const ACAO_CRON_19H_DEV = 'AUTO_LOGOUT_19H_DEV_OBSERVADO'

type Escopo = {
  nonce: string
  authId: string
  operationalId: string
  profile: string
  email: string
  expires: number
}

function resposta(error: string, status: number) {
  return NextResponse.json({
    error, mode: 'dev_observacao', revocationConfirmed: false, authMutationAttempted: false,
  }, { status })
}

function lerEscopo(): Escopo | null {
  try {
    if (process.env.LEBEBE_MATIC_HOMOLOGACAO_ESCOPO !== MANIFESTO
      || readFileSync(path.join(process.cwd(), '.env.lebebe-dev-worktree'), 'utf8').trim() !== DEV_REF) return null
    const s = JSON.parse(readFileSync(path.join(process.cwd(), MANIFESTO), 'utf8'))
    const agora = Date.now()
    if (s?.version !== 1 || s.purpose !== 'd030-matic-dev' || s.project !== DEV_REF
      || ![s.nonce, s.authId, s.operationalId, s.profile].every(v => typeof v === 'string' && UUID.test(v))
      || s.email !== `matic-homologacao-${s.nonce}@example.invalid`
      || !Number.isSafeInteger(s.expires) || agora >= s.expires || s.expires - agora > TTL_MAXIMO_MS) return null
    return { nonce: s.nonce, authId: s.authId, operationalId: s.operationalId, profile: s.profile, email: s.email, expires: s.expires }
  } catch {
    return null
  }
}

/** null conserva o cron legado OFF/PROD. O piloto local não consulta a lista de
 * Auth nem executa ban/unban/signOut ou altera o controle de último logout. */
export async function processarCron19hDev(request: NextRequest): Promise<NextResponse | null> {
  if (process.env.NODE_ENV !== 'development' || process.env.VERCEL || process.env.VERCEL_ENV
    || process.env.LEBEBE_CRON_19H_DEV !== 'true') return null

  const u = new URL(request.url)
  if (!['http:', 'https:'].includes(u.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) || u.username || u.password
    || process.env.LEBEBE_ENV !== 'development' || process.env.LEBEBE_EXTERNAL_MODE !== 'blocked'
    || process.env.LEBEBE_EXPECTED_SUPABASE_REF !== DEV_REF
    || process.env.NEXT_PUBLIC_SUPABASE_URL !== `https://${DEV_REF}.supabase.co`
    || !pilotoDeltaRecebimentoHabilitado()) return resposta('Piloto de cron DEV indisponível', 503)

  const secret = process.env.LEBEBE_CRON_19H_DEV_SECRET
  if (!secret || secret.length < 32 || secret === process.env.CRON_SECRET) return resposta('Configuração de cron DEV inválida', 503)
  const recebido = Buffer.from(request.headers.get('authorization') ?? '')
  const esperado = Buffer.from(`Bearer ${secret}`)
  if (recebido.length !== esperado.length || !timingSafeEqual(recebido, esperado)) return resposta('Unauthorized', 401)
  const s = lerEscopo()
  if (!s || !process.env.SUPABASE_SERVICE_ROLE_KEY) return resposta('Escopo de homologação DEV indisponível', 503)

  try {
    const db = createClient(`https://${DEV_REF}.supabase.co`, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const [{ data: usuario, error: erroUsuario }, { data: vinculo, error: erroVinculo }, { data: auth, error: erroAuth }] = await Promise.all([
      db.from('usuarios_permitidos').select('id,email,role,ativo').eq('id', s.operationalId).eq('email', s.email).eq('ativo', true).maybeSingle(),
      db.from('app_usuarios_perfis').select('perfil_id').eq('usuario_id', s.operationalId).maybeSingle(),
      db.auth.admin.getUserById(s.authId),
    ])
    if (erroUsuario || erroVinculo || erroAuth) return resposta('Não foi possível confirmar a identidade de homologação', 503)
    if (!usuario || usuario.id !== s.operationalId || usuario.email !== s.email || usuario.role !== 'user' || usuario.ativo !== true
      || vinculo?.perfil_id !== s.profile || auth?.user?.id !== s.authId || auth.user.email !== s.email) return resposta('Identidade de homologação recusada', 403)
    if (Date.now() >= s.expires) return resposta('Escopo de homologação expirado', 503)

    const agora = new Date().toISOString()
    const { data: audit, error } = await db.from('auditoria_acessos').insert({
      acao: ACAO_CRON_19H_DEV, email: s.email, ip: null, user_agent: 'D030_CRON_DEV',
      metadata: {
        projeto: DEV_REF, ensaio: s.nonce, usuario_operacional_id: s.operationalId, auth_user_id: s.authId, perfil_id: s.profile,
        evento: '19h', horario_utc: agora, revocationConfirmed: false, authMutationAttempted: false, enforcement: 'http_entidade_rpc_rls',
      },
    }).select('id').single()
    if (error || !audit || typeof audit.id !== 'string' || !UUID.test(audit.id)) return resposta('Auditoria de cron DEV não confirmada', 503)
    return NextResponse.json({
      success: true, mode: 'dev_observacao', disconnected: 0, revocationConfirmed: false, authMutationAttempted: false,
      auditRecorded: true, auditId: audit.id, timestamp: agora,
    })
  } catch {
    console.error('[CRON19H][DEV] Auditoria não confirmada')
    return resposta('Auditoria de cron DEV não confirmada', 503)
  }
}
