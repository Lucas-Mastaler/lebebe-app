import { NextRequest, NextResponse } from 'next/server'
import { nomeFilialAtual } from '@/lib/filiais/nomes'
import { createClient } from '@/lib/supabase/server'
import { validateComercialUser } from '@/lib/auth/sgi-auth'
import type { SgiVendaDetalhe, SgiVendaClienteResumo } from '@/types/sgi'
import { gerarVariacoesTelefone } from '@/lib/digisac/sgi-sync'
import { carregarContextoPedidosPersonalizados } from '@/lib/pedidos-personalizados/server/contexto'
import { buscarPedidosPersonalizadosPorTelefones } from '@/lib/pedidos-personalizados/server/historico'

export const runtime = 'nodejs'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ numero_lancamento: string }> }
) {
  const auth = await validateComercialUser()
  if (!auth.authorized) {
    return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
  }

  const { numero_lancamento } = await params

  if (!numero_lancamento?.trim()) {
    return NextResponse.json({ error: 'Número de lançamento obrigatório' }, { status: 400 })
  }

  console.log('[API][SGI][VENDA] GET numero_lancamento=', numero_lancamento)

  const supabase = await createClient()

  // ── Buscar vendas relacionadas do mesmo cliente (por telefone) ───────
  let vendasCliente: SgiVendaClienteResumo[] = []
  try {
    // Buscar todos os telefones da venda atual
    const { data: contatosAtuais } = await supabase
      .from('sgi_documentos_saida_contatos')
      .select('telefone_normalizado, telefone_normalizado_ddi')
      .eq('numero_lancamento', numero_lancamento.trim())

    if (contatosAtuais && contatosAtuais.length > 0) {
      // Coletar todas as variações de telefone
      const todasVariacoes = new Set<string>()
      contatosAtuais.forEach(c => {
        if (c.telefone_normalizado) {
          gerarVariacoesTelefone(c.telefone_normalizado).forEach(v => todasVariacoes.add(v))
        }
        if (c.telefone_normalizado_ddi) {
          gerarVariacoesTelefone(c.telefone_normalizado_ddi).forEach(v => todasVariacoes.add(v))
        }
      })
      const variacoesArray = Array.from(todasVariacoes)

      if (variacoesArray.length > 0) {
        console.log(`[VENDA-CLIENTE] numero_lancamento=${numero_lancamento}`)
        // Abordagem mais confiável: duas queries separadas com .in()
        // IMPORTANTE: NÃO excluir o lançamento atual — precisamos dele para marcar venda_atual
        const [porTelefoneNormalizado, porTelefoneDdi] = await Promise.all([
          supabase
            .from('sgi_documentos_saida_contatos')
            .select('numero_lancamento, telefone_normalizado, telefone_normalizado_ddi')
            .in('telefone_normalizado', variacoesArray),
          supabase
            .from('sgi_documentos_saida_contatos')
            .select('numero_lancamento, telefone_normalizado, telefone_normalizado_ddi')
            .in('telefone_normalizado_ddi', variacoesArray)
        ])

        // Unir resultados das duas queries
        const todosContatosRelacionados = [
          ...(porTelefoneNormalizado.data ?? []),
          ...(porTelefoneDdi.data ?? [])
        ]

        console.log(`[VENDA-CLIENTE] contatos relacionados encontrados:`, todosContatosRelacionados.length)
        console.log(`[VENDA-CLIENTE] lançamentos encontrados antes dedup:`, todosContatosRelacionados.map(c => c.numero_lancamento))

        // Garantir que lançamentos são strings limpas e incluir o atual
        const lancamentosUnicos = [...new Set(todosContatosRelacionados.map(v => String(v.numero_lancamento).trim()))].filter(Boolean)
        
        // Sempre incluir o lançamento atual
        const numeroLancamentoAtual = numero_lancamento.trim()
        if (!lancamentosUnicos.includes(numeroLancamentoAtual)) {
          lancamentosUnicos.push(numeroLancamentoAtual)
        }
        
        console.log(`[VENDA-CLIENTE] lançamentos únicos:`, lancamentosUnicos)

          // Buscar dados completos das vendas relacionadas
          console.log(`[VENDA-CLIENTE] buscando documentos para lançamentos:`, lancamentosUnicos)
          
          const { data: vendasDados, error: erroDocs } = await supabase
            .from('sgi_documentos_saida')
            .select(`
              numero_lancamento,
              numero_documento,
              data_fechamento,
              cliente,
              filial,
              vendedor,
              operacao,
              status,
              valor_total,
              valor_total_texto
            `)
            .in('numero_lancamento', lancamentosUnicos)
            .order('data_fechamento', { ascending: false })

          console.log(`[VENDA-CLIENTE] documentos encontrados:`, vendasDados?.length ?? 0, vendasDados?.map(v => v.numero_lancamento))
          console.log(`[VENDA-CLIENTE] erro documentos:`, erroDocs)

          if (vendasDados && vendasDados.length > 0) {
            vendasCliente = vendasDados.map(v => ({
              numero_lancamento: v.numero_lancamento,
              data_fechamento: v.data_fechamento,
              cliente: v.cliente,
              filial: nomeFilialAtual(v.filial),
              vendedor: v.vendedor,
              operacao: v.operacao,
              status: v.status,
              valor_total: v.valor_total,
              digisac_chamados_ciclo: null, // campo calculado - não existe em sgi_documentos_saida
              digisac_status: null, // campo calculado - não existe em sgi_documentos_saida
              venda_atual: String(v.numero_lancamento).trim() === numeroLancamentoAtual,
            }))
            console.log(`[VENDA-CLIENTE] vendasCliente mapeadas:`, vendasCliente.map(v => ({ n: v.numero_lancamento, atual: v.venda_atual })))
          } else {
            console.log(`[VENDA-CLIENTE] NENHUM documento encontrado para:`, lancamentosUnicos)
          }
      }
    }
  } catch (err) {
    console.error('[API][SGI][VENDA] Erro ao buscar vendas relacionadas:', err)
  }

  const { data: doc, error: docError } = await supabase
    .from('sgi_documentos_saida')
    .select('*')
    .eq('numero_lancamento', numero_lancamento.trim())
    .single()

  if (docError || !doc) {
    console.error('[API][SGI][VENDA] Não encontrado:', docError)
    return NextResponse.json({ error: 'Venda não encontrada' }, { status: 404 })
  }

  const [contatosResult, produtosResult, pagamentosResult] = await Promise.all([
    supabase
      .from('sgi_documentos_saida_contatos')
      .select('id, documento_saida_id, numero_lancamento, telefone_original, telefone_normalizado, telefone_normalizado_ddi, principal')
      .eq('documento_saida_id', doc.id)
      .order('principal', { ascending: false }),
    supabase
      .from('sgi_documentos_saida_produtos')
      .select('id, documento_saida_id, numero_lancamento, codigo, produto, local_estocagem, quantidade, quantidade_texto, valor_total, valor_total_texto, categoria_sugerida, departamento_classificado, subgrupo_classificado')
      .eq('documento_saida_id', doc.id),
    supabase
      .from('sgi_documentos_saida_pagamentos')
      .select('id, documento_saida_id, numero_lancamento, forma_pagamento, numero_parcelas, numero_parcelas_texto, percentual, percentual_texto, valor, valor_texto, nsu, numero_autorizacao')
      .eq('documento_saida_id', doc.id),
  ])

  const contextoPedidos = await carregarContextoPedidosPersonalizados(['pedidos_personalizados_gestao'])
  const pedidosPersonalizados = contextoPedidos.ok
    ? await buscarPedidosPersonalizadosPorTelefones(contextoPedidos.contexto.supabase, {
        telefones: (contatosResult.data ?? []).flatMap((contato) => [
          contato.telefone_normalizado,
          contato.telefone_normalizado_ddi,
        ]),
        unidadeIds: contextoPedidos.contexto.unidades.map((unidade) => unidade.id),
        limit: 10,
      })
    : null

  // Deduplicar vendasCliente por numero_lancamento (evita duplicatas quando query já retorna a venda atual)
  const vendasClienteMap = new Map<string, SgiVendaClienteResumo>()
  const numeroLancamentoAtualStr = String(doc.numero_lancamento).trim()
  
  console.log(`[VENDA-CLIENTE] vendasCliente ANTES dedup:`, vendasCliente.length, vendasCliente.map(v => v.numero_lancamento))
  
  for (const venda of vendasCliente) {
    const numero = String(venda.numero_lancamento).trim()
    if (!numero) continue
    
    // Só adiciona se não existir, ou se for a venda atual (prioriza a venda atual)
    if (!vendasClienteMap.has(numero) || numero === numeroLancamentoAtualStr) {
      vendasClienteMap.set(numero, {
        ...venda,
        venda_atual: numero === numeroLancamentoAtualStr, // garante flag correta
      })
    }
  }
  
  // Se a venda atual não está no map, adicionar manualmente
  if (!vendasClienteMap.has(numeroLancamentoAtualStr)) {
    console.log(`[VENDA-CLIENTE] adicionando venda atual manualmente:`, numeroLancamentoAtualStr)
    vendasClienteMap.set(numeroLancamentoAtualStr, {
      numero_lancamento: doc.numero_lancamento,
      data_fechamento: doc.data_fechamento,
      cliente: doc.cliente,
      filial: nomeFilialAtual(doc.filial),
      vendedor: doc.vendedor,
      operacao: doc.operacao,
      status: doc.status,
      valor_total: doc.valor_total,
      digisac_chamados_ciclo: doc.digisac_chamados_ciclo,
      digisac_status: doc.digisac_status,
      venda_atual: true,
    })
  }
  
  // Converter para array e ordenar por data_fechamento DESC
  const vendasClienteFinal = Array.from(vendasClienteMap.values())
    .sort((a, b) => {
      const dataA = new Date(a.data_fechamento || '1970-01-01').getTime()
      const dataB = new Date(b.data_fechamento || '1970-01-01').getTime()
      return dataB - dataA // DESC
    })
  
  console.log(`[VENDA-CLIENTE] vendasCliente DEPOIS dedup:`, vendasClienteFinal.length, vendasClienteFinal.map(v => ({ n: v.numero_lancamento, atual: v.venda_atual })))

  const detalhe: SgiVendaDetalhe = {
    ...doc,
    filial: nomeFilialAtual(doc.filial),
    contatos_lista: contatosResult.data ?? [],
    produtos: produtosResult.data ?? [],
    pagamentos: pagamentosResult.data ?? [],
    vendasCliente: vendasClienteFinal,
    ...(pedidosPersonalizados === null ? {} : { pedidosPersonalizados }),
  }

  return NextResponse.json(detalhe)
}
