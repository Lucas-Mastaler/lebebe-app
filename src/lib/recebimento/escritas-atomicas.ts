import { previewProtegido } from '@/lib/preview/transporte'
import { NextResponse } from 'next/server'

export function escritasAtomicasDevAtivas(): boolean {
  return process.env.LEBEBE_RECEBIMENTO_ESCRITAS_ATOMICAS_DEV === 'true'
    && ((process.env.NODE_ENV === 'development' && !process.env.VERCEL) || previewProtegido())
    && process.env.LEBEBE_ENV === 'development' && process.env.LEBEBE_EXTERNAL_MODE === 'blocked'
    && process.env.NEXT_PUBLIC_SUPABASE_URL === 'https://lwsahhiivxewvwlctppx.supabase.co'
}

export function falhaEscritaAtomica(code?: string) {
  const status = ({PT400:400,PT403:403,PT404:404,PT409:409,PT422:422} as Record<string,number>)[code ?? ''] ?? 503
  return NextResponse.json({error:status===403?'Acesso negado':'Não foi possível confirmar a operação. Consulte o estado salvo antes de tentar novamente.'},{status})
}
