'use client'

import { useState } from 'react'
import { Caveat, Nunito } from 'next/font/google'
import { useSearchParams } from 'next/navigation'
import { Alert } from '@/components/design-system/Alert'
import { Button } from '@/components/design-system/Button'
import { CenaCuritiba } from '@/components/login-cena/CenaCuritiba'
import { LOGO } from '@/components/login-cena/embutidas'
import { IconePeriodo } from '@/components/login-cena/IconePeriodo'
import { SAUDACAO, type Periodo } from '@/components/login-cena/periodo'
import { usePeriodo } from '@/components/login-cena/usePeriodo'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import estilos from './login.module.css'

const nunito = Nunito({ subsets: ['latin'], weight: ['600', '800', '900'] })
const manuscrita = Caveat({ subsets: ['latin'], weight: '600' })

const ERROR_MESSAGES: Record<string, string> = {
  not_allowed: 'Usuário não permitido. Entre em contato com o administrador.',
  blocked: 'Usuário bloqueado. Entre em contato com o administrador.',
  auth_failed: 'Falha na autenticação. Tente novamente.',
}

export function PageClient({ periodoInicial }: { periodoInicial: Periodo }) {
  const periodo = usePeriodo(periodoInicial)
  const searchParams = useSearchParams()
  const errorParam = searchParams.get('error')
  const initialError = errorParam && ERROR_MESSAGES[errorParam] ? ERROR_MESSAGES[errorParam] : ''

  const [error, setError] = useState(initialError)
  const [loading, setLoading] = useState(false)

  async function handleGoogleLogin() {
    try {
      setLoading(true)
      setError('')
      const supabase = createClient()
      // Escopos necessários para Apps Script Execution API
      const googleScopes = [
        'openid',
        'email',
        'profile',
        'https://www.googleapis.com/auth/userinfo.email',
        'https://www.googleapis.com/auth/script.external_request',
        'https://www.googleapis.com/auth/spreadsheets',
        'https://www.googleapis.com/auth/drive',
        'https://www.googleapis.com/auth/calendar',
        'https://www.googleapis.com/auth/script.scriptapp',
      ].join(' ')

      console.log('[OAuth Login] Iniciando login Google com escopos:', googleScopes)

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
          queryParams: {
            access_type: 'offline',
            prompt: 'consent',
            include_granted_scopes: 'true',
            response_type: 'code',
            scope: googleScopes,
          },
          scopes: googleScopes,
        },
      })

      if (error) {
        setError('Erro ao conectar com Google')
        console.error('Google OAuth error:', error)
        setLoading(false)
      }
    } catch (err) {
      console.error('Erro no login com Google:', err)
      setError('Erro ao processar login com Google')
      setLoading(false)
    }
  }

  return (
    <div className={cn(estilos.tela, nunito.className)}>
      <CenaCuritiba periodo={periodo} />

      <p className={cn(estilos.frase, manuscrita.className)}>
        Grandes histórias começam aqui.
        <svg viewBox="0 0 80 10" fill="none" aria-hidden="true">
          <path d="M2 8Q38 1 78 3" stroke="#FFDD3C" strokeWidth="4" strokeLinecap="round" />
        </svg>
      </p>

      <main className={estilos.conteudo}>
        <section className={estilos.cartao}>
          {/* Embutido na página: o logo não pode depender de mais um pedido à rede. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={LOGO} alt="le bébé" width={500} height={200} className={estilos.logo} />
          <h1 className={estilos.saudacao}>
            {SAUDACAO[periodo]}
            <IconePeriodo periodo={periodo} />
          </h1>
          <p className={estilos.apoio}>Que bom ter você aqui.</p>

          {error && <Alert tone="danger" className={estilos.erro}>{error}</Alert>}

          <Button type="button" onClick={handleGoogleLogin} loading={loading} className={estilos.entrar}>
            {!loading && (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
            )}
            {loading ? 'Conectando...' : 'Entrar com Google'}
          </Button>

          <p className={estilos.dica}>Use sua conta Google autorizada.</p>
        </section>
      </main>
    </div>
  )
}
