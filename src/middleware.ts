import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { deveDesconectarPorHorario, getDataHojeBRT } from '@/lib/auth/auto-logout'
import { laboratorioHabilitado } from '@/lib/auth/laboratorio-ambiente'
import { consultarContinuidadeMiddleware } from '@/lib/auth/continuidade-middleware'

type CookieToSet = {
  name: string
  value: string
  options?: Parameters<NextResponse['cookies']['set']>[2]
}

export async function middleware(request: NextRequest) {
  // Frente 0 / D-026: o laboratório não chega ao Auth/logout em Production.
  if (request.nextUrl.pathname.replace(/\/$/, '') === '/procurar-datas/dev-v2'
    && !laboratorioHabilitado()) return new NextResponse(null, { status: 404 })
  const response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  })

  const publicRoutes = ['/login', '/agente', '/recuperar-senha', '/resetar-senha', '/definir-senha', '/convite']
  const isPublicRoute = publicRoutes.some(route => request.nextUrl.pathname.startsWith(route))

  // Se as variáveis de ambiente não estão configuradas, redireciona para login
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    console.error('[MIDDLEWARE] Variáveis de ambiente do Supabase não configuradas!')
    if (!isPublicRoute) {
      return NextResponse.redirect(new URL('/login', request.url))
    }
    return response
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet: CookieToSet[]) {
          cookiesToSet.forEach((cookie: CookieToSet) => {
            request.cookies.set(cookie.name, cookie.value)
            response.cookies.set(cookie.name, cookie.value, cookie.options)
          })
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  // Usuário não autenticado tentando acessar rota protegida
  if (!user && !isPublicRoute) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  // Usuário autenticado - verificar se está na lista de permitidos
  if (user && !isPublicRoute) {
    const { data: usuarioPermitido, error } = await supabase
      .from('usuarios_permitidos')
      .select('ativo, role')
      .eq('email', user.email?.toLowerCase())
      .single()

    // Usuário não está na lista de permitidos ou ocorreu erro
    if (error || !usuarioPermitido) {
      await supabase.auth.signOut()
      return NextResponse.redirect(new URL('/login', request.url))
    }

    // Usuário está bloqueado
    if (!usuarioPermitido.ativo) {
      await supabase.auth.signOut()
      return NextResponse.redirect(new URL('/login', request.url))
    }

    // Verificar logout automático às 19h BRT (apenas para não-superadmin)
    if (usuarioPermitido.role !== 'superadmin') {
      const cookieLogoutDate = request.cookies.get('auto_logout_date')?.value

      const deveDesconectar = deveDesconectarPorHorario(
        usuarioPermitido.role,
        cookieLogoutDate
      )

      if (deveDesconectar) {
        const continuidade = await consultarContinuidadeMiddleware(request.method, request.nextUrl.pathname, user, supabase.auth)
        if (continuidade === 'indisponivel') {
          const indisponivel = new NextResponse('Não foi possível confirmar o acesso temporal', { status: 503, headers: { 'Cache-Control': 'no-store' } })
          // O SDK pode ter renovado a sessão antes da falha de leitura. Não
          // perder esses cookies ao devolver 503 e exigir reconciliação.
          response.cookies.getAll().forEach(cookie => indisponivel.cookies.set(cookie))
          return indisponivel
        }
        if (continuidade === 'fora_do_escopo') {
          const negada = new NextResponse('Fora do horário permitido para iniciar esta operação', { status: 403, headers: { 'Cache-Control': 'no-store' } })
          response.cookies.getAll().forEach(cookie => negada.cookies.set(cookie))
          return negada
        }
        if (continuidade !== 'permitido') {
          const hojeBRT = getDataHojeBRT()
          console.log(`[MIDDLEWARE-AUTO-LOGOUT] Desconectando ${user.email} - passou das 19h BRT (${hojeBRT}) e não foi desconectado hoje`)

          await supabase.auth.signOut()

          const redirectResponse = NextResponse.redirect(new URL('/login?auto_logout=true', request.url))
          // Cookie marca que o usuário já foi deslogado hoje — impede loop infinito
          redirectResponse.cookies.set('auto_logout_date', hojeBRT, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/',
            maxAge: 60 * 60 * 12, // 12h — expira automaticamente na manhã seguinte
          })
          return redirectResponse
        }
      }
    }

    // Verificar acesso a área superadmin
    if (request.nextUrl.pathname.startsWith('/superadmin')) {
      if (usuarioPermitido.role !== 'superadmin') {
        const tab = request.nextUrl.searchParams.get('tab') || 'usuarios'
        if (tab !== 'usuarios') {
          return NextResponse.redirect(new URL('/superadmin?tab=usuarios', request.url))
        }
      }
    }

    // Verificar acesso a área de configurações (superadmin only, exceto telas com gate por modulo)
    if (request.nextUrl.pathname.startsWith('/configuracoes')) {
      const isConfigProcurarDatas = request.nextUrl.pathname.startsWith('/configuracoes/procurar-datas')
      if (!isConfigProcurarDatas && usuarioPermitido.role !== 'superadmin') {
        return NextResponse.redirect(new URL('/inicio', request.url))
      }
    }
  }

  // Usuário autenticado tentando acessar página de login
  if (user && isPublicRoute) {
    return NextResponse.redirect(new URL('/inicio', request.url))
  }

  return response
}

export const config = {
  matcher: [
    '/agendamentos/:path*',
    '/dashboard/:path*',
    '/procurar-datas/:path*',
    '/configuracoes/:path*',
    '/chamados-finalizados/:path*',
    '/horarios-agendamentos/:path*',
    '/superadmin/:path*',
    '/recebimento/:path*',
    '/inteligencia-comercial/:path*',
    '/pos-venda/:path*',
    '/inicio',
    '/login',
    '/agente',
    '/recuperar-senha',
    '/resetar-senha',
    '/definir-senha',
    '/convite/:path*',
    '/',
  ],
}
