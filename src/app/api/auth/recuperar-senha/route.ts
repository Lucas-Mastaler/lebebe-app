import { createServiceClient } from '@/lib/supabase/service'
import { registrarAuditoria } from '@/lib/auth/auditoria-servidor'
import { enviarEmail, gerarHtmlResetSenha } from '@/lib/email/resend'
import { checkRateLimit } from '@/lib/ratelimit'
import { NextRequest, NextResponse } from 'next/server'

const respostaPublica = () => NextResponse.json({
  ok: true,
  message: 'Se o email estiver cadastrado, você receberá um link para redefinir sua senha.',
}, { headers: { 'Cache-Control': 'no-store' } })

export async function POST(request: NextRequest) {
  let payload: unknown
  try { payload = await request.json() } catch {
    return NextResponse.json({ ok: false, message: 'Email inválido' }, { status: 400 })
  }
  const email = payload && typeof payload === 'object' && 'email' in payload ? payload.email : null
  if (typeof email !== 'string' || !email.trim() || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return NextResponse.json({ ok: false, message: 'Email inválido' }, { status: 400 })
  }
  const emailNormalizado = email.toLowerCase().trim()
  try {
    const limite = await checkRateLimit(request)
    if (!limite.success) return NextResponse.json({ ok: false, message: 'Muitas solicitações. Tente novamente mais tarde.' }, { status: 429 })
    // Recuperação começa sem sessão: cliente de cookies/anon não pode ler esta
    // tabela. A consulta fica no servidor, sem abrir a policy de leitura.
    const admin = createServiceClient()
    const { data: usuario, error } = await admin.from('usuarios_permitidos')
      .select('email, ativo').eq('email', emailNormalizado).maybeSingle()
    if (error) {
      console.error('[RESET] Falha na consulta de elegibilidade', { code: error.code })
      return respostaPublica()
    }
    if (!usuario?.ativo) return respostaPublica()
    const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '') || 'http://localhost:3000'
    const { data, error: linkError } = await admin.auth.admin.generateLink({
      type: 'recovery', email: emailNormalizado, options: { redirectTo: `${appUrl}/resetar-senha` },
    })
    if (linkError || !data.properties?.action_link) {
      console.error('[RESET] Link de recuperação não confirmado', { etapa: 'generateLink' })
      await registrarAuditoria('RESET_EMAIL_FAILED', emailNormalizado, { etapa: 'generateLink' })
      return respostaPublica()
    }
    try {
      await enviarEmail({ to: emailNormalizado, subject: 'Recuperação de Senha - le bébé',
        html: gerarHtmlResetSenha({ confirmUrl: data.properties.action_link, email: emailNormalizado }) })
    } catch {
      console.error('[RESET] Envio de recuperação não confirmado', { etapa: 'email' })
      await registrarAuditoria('RESET_EMAIL_FAILED', emailNormalizado, { etapa: 'email' })
      return respostaPublica()
    }
    // Destino da auditoria vem da configuração confiável; nunca do Origin.
    await registrarAuditoria('RESET_EMAIL_SENT', emailNormalizado, { action: 'password_reset' })
    await registrarAuditoria('RESET_SOLICITADO', emailNormalizado, {})
    return respostaPublica()
  } catch {
    console.error('[RESET] Recuperação não confirmada', { etapa: 'processamento' })
    return respostaPublica()
  }
}
