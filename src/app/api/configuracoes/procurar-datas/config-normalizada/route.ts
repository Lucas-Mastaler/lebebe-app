import { NextResponse } from 'next/server'
import { requireModuleAccess } from '@/lib/auth/module-access'
import { exigirCapacidade } from '@/lib/auth/permissoes/migracao-servidor'
import { buscarConfiguracoesProcurarDatas } from '@/lib/procurar-datas/config-service'

export const runtime = 'nodejs'

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/configuracoes/procurar-datas/config-normalizada
//
// API de diagnóstico da Fase 4.
//
// Lê as configurações do banco (procurar_datas_config WHERE ativo = true),
// normaliza os tipos e retorna o objeto pronto para consumo futuro pelo motor.
//
// Fallback automático para planilha se banco estiver vazio ou incompleto.
//
// ACESSO: modulo configuracoes_procurar_datas.
// ESCRITA: nenhuma — somente leitura.
// MOTOR: não é chamado por nenhum fluxo de /procurar-datas.
// ─────────────────────────────────────────────────────────────────────────────

export async function GET() {
  try {
    const auth = await requireModuleAccess('configuracoes_procurar_datas')

    if (!auth.ok) {
      return auth.response
    }
    const negada = await exigirCapacidade(auth, 'configuracoes_procurar_datas.visualizar')
    if (negada) return negada

    // 1. Buscar e normalizar configurações
    const resultado = await buscarConfiguracoesProcurarDatas()

    if (!resultado.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: resultado.erro,
          origemErro: resultado.origemErro,
        },
        { status: 503 }
      )
    }

    return NextResponse.json(resultado, { status: 200 })
  } catch (error: unknown) {
    console.error('[CONFIG-NORMALIZADA] Erro crítico:', error)
    const message = error instanceof Error ? error.message : 'Erro desconhecido'
    return NextResponse.json({ error: 'Erro interno', message }, { status: 500 })
  }
}
