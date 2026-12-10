import 'server-only'
import { headers } from 'next/headers'
import type { AcaoAuditoria } from '@/types/supabase'
import { createServiceClient } from '@/lib/supabase/service'
import { ACOES_PERMITIDAS, EMAIL_REGEX, METADATA_MAX_BYTES } from './auditoria-contrato'

function falha(etapa: string, codigo: string) {
  console.error('[AUDITORIA SERVIDOR] Registro não confirmado', { etapa, codigo })
}

export async function registrarAuditoria(acao: AcaoAuditoria, email?: string, metadata?: Record<string, unknown>): Promise<void> {
  let dados: { acao?: unknown; email?: unknown; metadata?: unknown }
  try {
    // Mantém a representação JSON do transporte anterior (undefined/NaN/toJSON)
    // antes de aplicar os mesmos limites do receiver.
    dados = JSON.parse(JSON.stringify({ acao, email, metadata }))
  } catch { falha('serializacao', 'PAYLOAD_INVALIDO'); return }
  if (typeof dados.acao !== 'string' || !(ACOES_PERMITIDAS as readonly string[]).includes(dados.acao)) {
    falha('validacao', 'ACAO_INVALIDA'); return
  }
  const emailFinal = dados.email ?? null
  if (emailFinal !== null && (typeof emailFinal !== 'string' || emailFinal.length > 255 || !EMAIL_REGEX.test(emailFinal))) {
    falha('validacao', 'EMAIL_INVALIDO'); return
  }
  const metadataFinal = dados.metadata ?? null
  if (metadataFinal !== null && (typeof metadataFinal !== 'object' || Array.isArray(metadataFinal))) {
    falha('validacao', 'METADATA_INVALIDO'); return
  }
  if (metadataFinal !== null && JSON.stringify(metadataFinal).length > METADATA_MAX_BYTES) {
    falha('validacao', 'METADATA_EXCEDIDO'); return
  }
  let etapa = 'headers'
  try {
    const contexto = await headers()
    // Mesma precedência do receiver; agora são os headers da requisição original,
    // em vez dos headers gerados por um POST HTTP do servidor para si próprio.
    const ip = contexto.get('x-forwarded-for')?.split(',')[0]?.trim() || contexto.get('x-real-ip') || 'unknown'
    const userAgent = contexto.get('user-agent') || 'unknown'
    etapa = 'persistencia'
    const { error } = await createServiceClient().from('auditoria_acessos').insert({
      acao: dados.acao as AcaoAuditoria, email: emailFinal, ip, user_agent: userAgent, metadata: metadataFinal,
    })
    if (error) falha(etapa, /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(error.code ?? '') ? error.code : 'ERRO_BANCO')
  } catch { falha(etapa, 'ERRO_NAO_CONFIRMADO') }
}
