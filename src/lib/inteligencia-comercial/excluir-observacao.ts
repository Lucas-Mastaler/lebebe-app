export async function excluirObservacaoConfirmada(id: string, confirmarNaTela: (id: string) => void) {
  const resposta = await fetch(`/api/sgi/observacoes/${encodeURIComponent(id)}`, { method:'DELETE' })
  if (!resposta.ok) throw Error(resposta.status === 403 ? 'Você não tem permissão para excluir esta observação.' : 'Não foi possível confirmar a exclusão. Tente novamente.')
  confirmarNaTela(id)
}
