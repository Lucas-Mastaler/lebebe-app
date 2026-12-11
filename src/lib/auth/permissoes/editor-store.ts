import { dependenciasInvalidas, temAlteracoes, type Concessoes } from './editor-modelo'

export type PerfilEditor = { id: string; chave: string; nome: string; descricao: string | null; ativo: boolean }
export type EventoAuditoria = { versao: number; adicionadas: string[]; removidas: string[]; criadoEm: string }
export type SnapshotPerfil = { perfilId: string; versao: number; concessoes: Concessoes; auditoria: EventoAuditoria[]; somenteLeitura: boolean }
export interface TransporteEditor {
  listar(): Promise<PerfilEditor[]>
  carregar(id: string): Promise<SnapshotPerfil>
  salvar(id: string, versao: number, concessoes: Concessoes): Promise<{ versao: number }>
}
export class ErroEditor extends Error {
  constructor(public status: number, message: string) { super(message) }
}
export type EstadoEditor = { perfilId: string; estado: 'vazio' | 'carregando' | 'pronto' | 'erro'; base: Concessoes; rascunho: Concessoes; versao: number; salvando: boolean; erro: string | null; conflito: boolean; salvo: boolean; somenteLeitura: boolean; auditoria: EventoAuditoria[] }
const inicial = (): EstadoEditor => ({ perfilId: '', estado: 'vazio', base: {}, rascunho: {}, versao: 0, salvando: false, erro: null, conflito: false, salvo: false, somenteLeitura: false, auditoria: [] })
export function criarEditorStore(transporte: TransporteEditor) {
  let estado = inicial(), geracao = 0
  const ouvintes = new Set<() => void>()
  const publicar = (patch: Partial<EstadoEditor>) => { estado = { ...estado, ...patch }; for (const ouvir of ouvintes) ouvir() }
  return {
    obter: () => estado,
    assinar: (ouvir: () => void) => { ouvintes.add(ouvir); return () => { ouvintes.delete(ouvir) } },
    async selecionar(id: string, descartar = false) {
      if (estado.salvando || (!descartar && temAlteracoes(estado.base, estado.rascunho))) return false
      const busca = ++geracao
      publicar({ ...inicial(), perfilId: id, estado: id ? 'carregando' : 'vazio' })
      if (!id) return true
      try {
        const dados = await transporte.carregar(id)
        if (busca !== geracao) return false
        if (dados.perfilId !== id) throw new Error('perfil_incorreto')
        publicar({ estado: 'pronto', base: { ...dados.concessoes }, rascunho: { ...dados.concessoes }, versao: dados.versao, somenteLeitura: dados.somenteLeitura, auditoria: dados.auditoria })
      } catch {
        if (busca === geracao) publicar({ estado: 'erro', erro: 'Não foi possível carregar este perfil. Tente novamente.' })
      }
      return true
    },
    editar(concessoes: Concessoes) {
      if (estado.estado === 'pronto' && !estado.salvando) publicar({ rascunho: { ...concessoes }, salvo: false })
    },
    descartar() { if (!estado.salvando) publicar({ rascunho: { ...estado.base }, erro: null, salvo: false }) },
    async salvar() {
      // Lock síncrono, inclusive dois cliques antes do próximo render React.
      if (estado.salvando || estado.estado !== 'pronto' || estado.somenteLeitura || estado.conflito || !temAlteracoes(estado.base, estado.rascunho)) return false
      if (dependenciasInvalidas(estado.rascunho).length) { publicar({ erro: 'Revise as dependências antes de salvar.' }); return false }
      const id = estado.perfilId, versao = estado.versao, concessoes = { ...estado.rascunho }, busca = geracao
      publicar({ salvando: true, erro: null, salvo: false })
      try {
        const resultado = await transporte.salvar(id, versao, concessoes)
        if (busca !== geracao) return false
        if (resultado.versao !== versao + 1) throw new Error('versao_invalida')
        publicar({ base: concessoes, versao: resultado.versao, salvo: true })
        return true
      } catch (e) {
        if (busca === geracao) publicar({ conflito: e instanceof ErroEditor && e.status === 409,
          erro: e instanceof ErroEditor && e.status === 409 ? 'Outro administrador alterou este perfil. Sua edição foi preservada. Recarregue a versão atual para revisar; nada será sobrescrito automaticamente.' : 'Salvamento não confirmado. Sua edição foi preservada; confira a versão antes de tentar novamente.' })
        return false
      } finally { if (busca === geracao) publicar({ salvando: false }) }
    },
  }
}
