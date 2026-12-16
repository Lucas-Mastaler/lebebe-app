// Somente dados sintéticos. Não é carga de compatibilidade nem acesso operacional.
import { diferenca, dependenciasInvalidas } from './editor-modelo'
import { ErroEditor, type TransporteEditor, type PerfilEditor, type SnapshotPerfil } from './editor-store'

export const PERFIS_DEMONSTRACAO: PerfilEditor[] = [
  { id: 'demo-consultora', chave: 'demo_consultora', nome: 'Consultora · demonstração', descricao: 'Dados de teste para revisar cadastro de clientes, pedidos e atendimento.', ativo: true },
  { id: 'demo-supervisora', chave: 'demo_supervisora', nome: 'Supervisora · demonstração', descricao: 'Configuração sintética para explorar grupos e dependências.', ativo: true },
  { id: 'demo-gestao', chave: 'demo_gestao', nome: 'Gestão · demonstração', descricao: 'Perfil sintético independente dos perfis operacionais.', ativo: true },
  { id: 'demo-pos-venda', chave: 'demo_pos_venda', nome: 'Pós-venda · demonstração', descricao: 'Perfil sintético vazio para experimentar a configuração.', ativo: true },
]
export function criarTransporteDemonstracao(): TransporteEditor & { simularConflito(id: string): void; falharProximoSave(): void } {
  let falhar = false
  const snapshots = new Map<string, SnapshotPerfil>(PERFIS_DEMONSTRACAO.map(p => [p.id, {
    perfilId: p.id, versao: 0, somenteLeitura: false, auditoria: [],
    concessoes: p.id === 'demo-consultora' ? { 'atendimento_presencial_ficha.visualizar': true, 'atendimento_presencial.clientes_criar': true, 'pedidos_personalizados_novo.visualizar': true, 'pedidos_personalizados.criar': true } : {},
  }]))
  return {
    listar: async () => structuredClone(PERFIS_DEMONSTRACAO),
    carregar: async id => {
      const snapshot = snapshots.get(id)
      if (!snapshot) throw new ErroEditor(404, 'Perfil de teste inexistente')
      return structuredClone(snapshot)
    },
    salvar: async (id, versao, concessoes) => {
      const snapshot = snapshots.get(id)
      if (!snapshot) throw new ErroEditor(404, 'Perfil de teste inexistente')
      if (falhar) { falhar = false; throw new ErroEditor(503, 'Falha de teste') }
      if (snapshot.versao !== versao) throw new ErroEditor(409, 'Conflito de teste')
      if (dependenciasInvalidas(concessoes).length) throw new ErroEditor(422, 'Dependências inválidas')
      const diff = diferenca(snapshot.concessoes, concessoes)
      snapshot.concessoes = structuredClone(concessoes)
      snapshot.versao++
      snapshot.auditoria.unshift({ versao: snapshot.versao, ...diff, criadoEm: new Date().toISOString() })
      return { versao: snapshot.versao }
    },
    simularConflito: id => { const s = snapshots.get(id); if (s) s.versao++ },
    falharProximoSave: () => { falhar = true },
  }
}
