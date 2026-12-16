'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ShieldCheck, Ban, Search, X, Clock } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { AuditoriaAcesso } from '@/types/supabase'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import PerfilEditor from './_components/PerfilEditor'
import EditorCapacidades from './_components/EditorCapacidades'
import AmpliacoesHorarioUsuario from './_components/AmpliacoesHorarioUsuario'
import { carregarListaAdministrativa } from '@/lib/superadmin/carregar-lista'
import { transporteAdministrativo } from '@/lib/auth/permissoes/editor-http'
import { usePermissoes } from '@/lib/hooks/usePermissoes'
import { projetarAcoesUsuarios } from '@/lib/superadmin/permissoes-usuarios-cliente'
import {
  PageContainer, PageHeader, Card, CardHeader, CardContent, Button, IconButton,
  FormField, Input, Badge, Alert, Spinner, ResponsiveTable,
  FilterPanel, FilterFieldGroup, useFilterState,
  Dialog, DialogTrigger, DialogContent, DialogHeader, DialogBody,
  Tabs, TabsContent, SegmentedTabsList, SegmentedTabsTrigger,
} from '@/components/design-system'

type PerfilResumido = {
  id: string
  chave: string
  nome: string
  ativo: boolean
}

type UnidadeResumida = {
  id: string
  chave: string
  nome: string
  ativo: boolean
  ordem: number | null
}

type UsuarioComPerfil = {
  id: string
  email: string
  role: 'user' | 'superadmin'
  ativo: boolean
  created_at: string
  perfil: PerfilResumido | null
  unidades: UnidadeResumida[]
}

const EMAILS_PROTEGIDOS = ['lucas@lebebe.com.br', 'robyson@lebebe.com.br']
type SuperAdminTab = 'usuarios' | 'perfis' | 'auditoria'

/** Sentinela para "Sem perfil" — Radix Select não aceita `SelectItem value=""` (mesmo padrão já usado em `/procurar-datas` e `/pos-venda/atendimento-automatico`). */
const SEM_PERFIL = '__SEM_PERFIL__'

/** Mapeamento de tom registrado (lacuna: `Badge` tem só 6 tons; "Acesso total" era roxo ad hoc, sem equivalente direto — `brand` foi o tom mais próximo de um indicador de privilégio elevado, mesmo padrão de mapeamento já aceito em outras telas da fila). */
const ACAO_TONE = (acao: string): 'success' | 'danger' | 'info' => {
  if (acao.includes('SUCESSO') || acao.includes('CRIADO') || acao.includes('DESBLOQUEADO')) return 'success'
  if (acao.includes('FALHA') || acao.includes('BLOQUEADO')) return 'danger'
  return 'info'
}

type FiltrosAuditoria = { email: string; acao: string }
const FILTROS_AUDITORIA_VAZIOS: FiltrosAuditoria = { email: '', acao: '' }

export default function SuperAdminPageClient({
  initialTab,
  acessoTotal,
  editorCapacidadesDev = false,
  alvosAmpliacoes = [],
}: {
  initialTab: SuperAdminTab
  acessoTotal: boolean
  editorCapacidadesDev?: boolean
  alvosAmpliacoes?: string[]
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const permissoesUsuarios = usePermissoes({ modulo: 'superadmin_usuarios', rota: '/superadmin' })
  const { consultar: podeConsultarUsuarios, criar: podeCriarUsuario, perfil: podeAtribuirPerfil, status: podeAlterarStatus, unidades: podeAtribuirUnidades } = projetarAcoesUsuarios(permissoesUsuarios)
  const [usuarios, setUsuarios] = useState<UsuarioComPerfil[]>([])
  const [perfisDisponiveis, setPerfisDisponiveis] = useState<PerfilResumido[]>([])
  const [unidadesDisponiveis, setUnidadesDisponiveis] = useState<UnidadeResumida[]>([])
  const [auditoria, setAuditoria] = useState<AuditoriaAcesso[]>([])
  const [loading, setLoading] = useState(true)
  const [errosLeitura, setErrosLeitura] = useState({ usuarios: false, perfis: false, unidades: false })
  const [catalogosConfirmados, setCatalogosConfirmados] = useState({ perfis: false, unidades: false })
  const [carregandoCatalogos, setCarregandoCatalogos] = useState({ perfis: true, unidades: true })
  const revisoesLeitura = useRef({ usuarios: 0, perfis: 0, unidades: 0 })
  const [activeTab, setActiveTab] = useState<SuperAdminTab>(initialTab)

  const [novoEmail, setNovoEmail] = useState('')
  const [novaRole, setNovaRole] = useState<'user' | 'superadmin'>('user')
  const [novoPerfilId, setNovoPerfilId] = useState('')
  const [novasUnidadesIds, setNovasUnidadesIds] = useState<string[]>([])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [addingUser, setAddingUser] = useState(false)
  const [addUserError, setAddUserError] = useState('')
  const [addUserSuccess, setAddUserSuccess] = useState('')

  const [perfilLoadingId, setPerfilLoadingId] = useState<string | null>(null)
  const [unidadesDialogUsuario, setUnidadesDialogUsuario] = useState<UsuarioComPerfil | null>(null)
  const [unidadesSelecionadas, setUnidadesSelecionadas] = useState<string[]>([])
  const [savingUnidades, setSavingUnidades] = useState(false)
  const [usuarioAmpliacoes, setUsuarioAmpliacoes] = useState<string | null>(null)
  const podeConsultarAmpliacoes = acessoTotal && podeConsultarUsuarios && !loading && !errosLeitura.usuarios && alvosAmpliacoes.length > 0
  const alvoAmpliacoes = podeConsultarAmpliacoes && alvosAmpliacoes.includes(usuarioAmpliacoes ?? '')
    ? usuarios.find(u => u.id === usuarioAmpliacoes) : undefined

  const filtrosAuditoria = useFilterState<FiltrosAuditoria>(FILTROS_AUDITORIA_VAZIOS)

  useEffect(() => {
    const tab = searchParams.get('tab')
    if (tab === 'usuarios' || (acessoTotal && (tab === 'auditoria' || tab === 'perfis'))) {
      setActiveTab(tab)
    } else if (tab && tab !== 'usuarios') {
      router.replace('/superadmin?tab=usuarios')
    }
  }, [acessoTotal, router, searchParams])

  useEffect(() => {
    loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, podeConsultarUsuarios])

  async function loadData() {
    if (activeTab === 'usuarios') {
      if (!podeConsultarUsuarios) {
        revisoesLeitura.current.usuarios++
        revisoesLeitura.current.perfis++
        revisoesLeitura.current.unidades++
        setUsuarios([])
        setPerfisDisponiveis([])
        setUnidadesDisponiveis([])
        setCatalogosConfirmados({ perfis: false, unidades: false })
        setCarregandoCatalogos({ perfis: false, unidades: false })
        setLoading(false)
        return
      }
      await Promise.all([loadUsuarios(), loadPerfisDisponiveis(), loadUnidades()])
    } else if (activeTab === 'auditoria' && acessoTotal) {
      await loadAuditoria(filtrosAuditoria.applied)
    } else {
      setLoading(false)
    }
  }

  function handleTabChange(tab: string) {
    const evento = new CustomEvent('perfis-antes-de-navegar', { cancelable: true, detail: { href: `/superadmin?tab=${tab}` } })
    if (!window.dispatchEvent(evento)) return
    if (tab !== 'usuarios' && !acessoTotal) {
      router.push('/superadmin?tab=usuarios')
      return
    }
    if (tab === 'usuarios' || tab === 'perfis' || tab === 'auditoria') {
      setActiveTab(tab)
      router.push(`/superadmin?tab=${tab}`)
    }
  }

  async function loadUsuarios() {
    const revisao = ++revisoesLeitura.current.usuarios
    setLoading(true)
    try {
      const dados = await carregarListaAdministrativa<UsuarioComPerfil>('/api/superadmin/usuarios', 'usuarios')
      if (revisao !== revisoesLeitura.current.usuarios) return
      setUsuarios(dados)
      setErrosLeitura(atual => ({ ...atual, usuarios: false }))
    } catch {
      if (revisao !== revisoesLeitura.current.usuarios) return
      setErrosLeitura(atual => ({ ...atual, usuarios: true }))
    } finally { if (revisao === revisoesLeitura.current.usuarios) setLoading(false) }
  }

  async function loadPerfisDisponiveis() {
    const revisao = ++revisoesLeitura.current.perfis
    setCarregandoCatalogos(atual => ({ ...atual, perfis: true }))
    setCatalogosConfirmados(atual => ({ ...atual, perfis: false }))
    try {
      const dados = await carregarListaAdministrativa<PerfilResumido>('/api/superadmin/usuarios/perfis-disponiveis', 'perfis')
      if (revisao !== revisoesLeitura.current.perfis) return
      setPerfisDisponiveis(dados)
      setErrosLeitura(atual => ({ ...atual, perfis: false }))
      setCatalogosConfirmados(atual => ({ ...atual, perfis: true }))
    } catch {
      if (revisao !== revisoesLeitura.current.perfis) return
      setErrosLeitura(atual => ({ ...atual, perfis: true }))
      setCatalogosConfirmados(atual => ({ ...atual, perfis: false }))
    } finally {
      if (revisao === revisoesLeitura.current.perfis) setCarregandoCatalogos(atual => ({ ...atual, perfis: false }))
    }
  }

  async function loadUnidades() {
    const revisao = ++revisoesLeitura.current.unidades
    setCarregandoCatalogos(atual => ({ ...atual, unidades: true }))
    setCatalogosConfirmados(atual => ({ ...atual, unidades: false }))
    try {
      const dados = await carregarListaAdministrativa<UnidadeResumida>('/api/superadmin/unidades', 'unidades')
      if (revisao !== revisoesLeitura.current.unidades) return
      setUnidadesDisponiveis(dados)
      setErrosLeitura(atual => ({ ...atual, unidades: false }))
      setCatalogosConfirmados(atual => ({ ...atual, unidades: true }))
    } catch {
      if (revisao !== revisoesLeitura.current.unidades) return
      setErrosLeitura(atual => ({ ...atual, unidades: true }))
      setCatalogosConfirmados(atual => ({ ...atual, unidades: false }))
    } finally {
      if (revisao === revisoesLeitura.current.unidades) setCarregandoCatalogos(atual => ({ ...atual, unidades: false }))
    }
  }

  async function loadAuditoria(valores: FiltrosAuditoria) {
    setLoading(true)
    const supabase = createClient()
    let query = supabase
      .from('auditoria_acessos')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)

    if (valores.email) {
      query = query.ilike('email', `%${valores.email}%`)
    }
    if (valores.acao) {
      query = query.eq('acao', valores.acao)
    }

    const { data, error } = await query

    if (!error && data) {
      setAuditoria(data)
    }
    setLoading(false)
  }

  function aplicarFiltrosAuditoria() {
    filtrosAuditoria.apply()
    void loadAuditoria(filtrosAuditoria.draft)
  }

  function limparFiltrosAuditoria() {
    filtrosAuditoria.clear()
    void loadAuditoria(FILTROS_AUDITORIA_VAZIOS)
  }

  async function handleAdicionarUsuario() {
    if (!podeCriarUsuario) return
    if (!novoEmail) return
    if (addingUser) return

    if (!catalogosConfirmados.perfis || !catalogosConfirmados.unidades) return
    setAddingUser(true)
    setAddUserError('')
    setAddUserSuccess('')

    try {
      const response = await fetch('/api/superadmin/adicionar-usuario', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: novoEmail.toLowerCase().trim(),
          role: acessoTotal ? novaRole : 'user',
          perfilId: novoPerfilId || null,
          unidadeIds: novasUnidadesIds,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        setAddUserError(data.message || 'Erro ao adicionar usuário')
        setAddingUser(false)
        return
      }

      setAddUserSuccess(data.message || 'Convite enviado com sucesso!')
      setNovoEmail('')
      setNovaRole('user')
      setNovoPerfilId('')
      setNovasUnidadesIds([])

      await loadUsuarios()

      setTimeout(() => {
        setDialogOpen(false)
        setAddUserSuccess('')
      }, 2000)

    } catch (error: unknown) {
      const mensagem = error instanceof Error ? error.message : 'Erro desconhecido'
      setAddUserError('Erro ao processar requisição: ' + mensagem)
    } finally {
      setAddingUser(false)
    }
  }

  async function handleBloquearUsuario(usuario: UsuarioComPerfil) {
    if (!podeAlterarStatus) return
    if (EMAILS_PROTEGIDOS.includes(usuario.email)) {
      alert('Não é permitido bloquear os superadmins iniciais')
      return
    }

    const confirm = window.confirm(`Deseja bloquear ${usuario.email}?`)
    if (!confirm) return

    try {
      const response = await fetch(`/api/superadmin/usuarios/${usuario.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ativo: false }),
      })

      const data = await response.json()

      if (!response.ok) {
        alert(data.message || 'Erro ao bloquear usuário')
        return
      }

      await loadUsuarios()
    } catch (error: unknown) {
      const mensagem = error instanceof Error ? error.message : 'Erro desconhecido'
      alert('Erro ao bloquear usuário: ' + mensagem)
    }
  }

  async function handleDesbloquearUsuario(usuario: UsuarioComPerfil) {
    if (!podeAlterarStatus) return
    try {
      const response = await fetch(`/api/superadmin/usuarios/${usuario.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ativo: true }),
      })

      const data = await response.json()

      if (!response.ok) {
        alert(data.message || 'Erro ao desbloquear usuário')
        return
      }

      await loadUsuarios()
    } catch (error: unknown) {
      const mensagem = error instanceof Error ? error.message : 'Erro desconhecido'
      alert('Erro ao desbloquear usuário: ' + mensagem)
    }
  }

  async function handleAlterarRole(usuario: UsuarioComPerfil, role: 'user' | 'superadmin') {
    if (EMAILS_PROTEGIDOS.includes(usuario.email) && role !== 'superadmin') {
      alert('Não é permitido alterar a role dos superadmins iniciais')
      return
    }

    try {
      const response = await fetch(`/api/superadmin/usuarios/${usuario.id}/role`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      })

      const data = await response.json()

      if (!response.ok) {
        alert(data.message || 'Erro ao alterar role')
        return
      }

      await loadUsuarios()
    } catch (error: unknown) {
      const mensagem = error instanceof Error ? error.message : 'Erro desconhecido'
      alert('Erro ao alterar role: ' + mensagem)
    }
  }

  async function handleAtribuirPerfil(usuario: UsuarioComPerfil, perfilId: string) {
    if (!podeAtribuirPerfil) return
    if (!catalogosConfirmados.perfis) return
    setPerfilLoadingId(usuario.id)
    try {
      const response = await fetch(`/api/superadmin/usuarios/${usuario.id}/perfil`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ perfilId }),
      })

      const data = await response.json()

      if (!response.ok) {
        alert(data.message || 'Erro ao atribuir perfil')
        return
      }

      await loadUsuarios()
    } catch (error: unknown) {
      const mensagem = error instanceof Error ? error.message : 'Erro desconhecido'
      alert('Erro ao atribuir perfil: ' + mensagem)
    } finally {
      setPerfilLoadingId(null)
    }
  }

  async function handleRemoverPerfil(usuario: UsuarioComPerfil) {
    if (!podeAtribuirPerfil) return
    const confirm = window.confirm(`Remover perfil de ${usuario.email}?`)
    if (!confirm) return

    if (!catalogosConfirmados.perfis) return
    setPerfilLoadingId(usuario.id)
    try {
      const response = await fetch(`/api/superadmin/usuarios/${usuario.id}/perfil`, {
        method: 'DELETE',
      })

      const data = await response.json()

      if (!response.ok) {
        alert(data.message || 'Erro ao remover perfil')
        return
      }

      await loadUsuarios()
    } catch (error: unknown) {
      const mensagem = error instanceof Error ? error.message : 'Erro desconhecido'
      alert('Erro ao remover perfil: ' + mensagem)
    } finally {
      setPerfilLoadingId(null)
    }
  }

  function toggleNovaUnidade(unidadeId: string) {
    setNovasUnidadesIds((atuais) =>
      atuais.includes(unidadeId)
        ? atuais.filter((id) => id !== unidadeId)
        : [...atuais, unidadeId]
    )
  }

  function abrirDialogUnidades(usuario: UsuarioComPerfil) {
    if (!podeAtribuirUnidades) return
    setUnidadesDialogUsuario(usuario)
    setUnidadesSelecionadas(usuario.unidades.map((u) => u.id))
  }

  function toggleUnidadeSelecionada(unidadeId: string) {
    setUnidadesSelecionadas((atuais) =>
      atuais.includes(unidadeId)
        ? atuais.filter((id) => id !== unidadeId)
        : [...atuais, unidadeId]
    )
  }

  async function handleSalvarUnidades() {
    if (!podeAtribuirUnidades) return
    if (!unidadesDialogUsuario || !catalogosConfirmados.unidades) return

    setSavingUnidades(true)
    try {
      const response = await fetch(`/api/superadmin/usuarios/${unidadesDialogUsuario.id}/unidades`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unidadeIds: unidadesSelecionadas }),
      })

      const data = await response.json()

      if (!response.ok) {
        alert(data.message || 'Erro ao salvar unidades')
        return
      }

      setUnidadesDialogUsuario(null)
      setUnidadesSelecionadas([])
      await loadUsuarios()
    } catch (error: unknown) {
      const mensagem = error instanceof Error ? error.message : 'Erro desconhecido'
      alert('Erro ao salvar unidades: ' + mensagem)
    } finally {
      setSavingUnidades(false)
    }
  }

  return (
    <PageContainer>
      <PageHeader
        icon={<ShieldCheck className="size-6" />}
        eyebrow="Superadmin"
        title="Superadmin"
        description="Gestão de usuários e auditoria do sistema"
      />

      <div className="mt-6">
        <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
          <SegmentedTabsList className="mb-6">
            <SegmentedTabsTrigger value="usuarios">Usuários</SegmentedTabsTrigger>
            {acessoTotal && <SegmentedTabsTrigger value="perfis">Perfis</SegmentedTabsTrigger>}
            {acessoTotal && <SegmentedTabsTrigger value="auditoria">Auditoria</SegmentedTabsTrigger>}
          </SegmentedTabsList>

          <TabsContent value="usuarios">
            {!podeConsultarUsuarios ? <Alert tone={permissoesUsuarios.loading ? 'info' : 'danger'}>{permissoesUsuarios.loading ? 'Confirmando acesso aos usuários...' : 'Acesso aos usuários não confirmado.'}</Alert> : <>
            {Object.values(errosLeitura).some(Boolean) && <Alert tone="danger">Não foi possível confirmar {[
              errosLeitura.usuarios && 'usuários', errosLeitura.perfis && 'perfis', errosLeitura.unidades && 'unidades',
            ].filter(Boolean).join(', ')}. As alterações que dependem dessas informações estão indisponíveis. <Button variant="secondary" size="sm" onClick={() => void loadData()} disabled={loading || carregandoCatalogos.perfis || carregandoCatalogos.unidades}>Tentar novamente</Button></Alert>}
            <Card>
              <CardHeader
                title="Usuários Permitidos"
                action={
                  <Dialog open={dialogOpen && podeCriarUsuario} onOpenChange={setDialogOpen}>
                    <DialogTrigger asChild>
                      <Button disabled={!podeCriarUsuario}>Adicionar Usuário</Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader title="Adicionar Novo Usuário" />
                      <DialogBody>
                        <div className="space-y-4">
                          <FormField id="novo-email" label="E-mail">
                            {(f) => (
                              <Input
                                id={f.id}
                                type="email"
                                value={novoEmail}
                                onChange={(e) => setNovoEmail(e.target.value)}
                                disabled={addingUser}
                                placeholder="usuario@exemplo.com"
                              />
                            )}
                          </FormField>

                          {acessoTotal && (
                            <FormField id="nova-role" label="Role">
                              {(f) => (
                                <Select value={novaRole} onValueChange={(v) => setNovaRole(v as 'user' | 'superadmin')} disabled={addingUser}>
                                  <SelectTrigger id={f.id} className="w-full">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="user">User</SelectItem>
                                    <SelectItem value="superadmin">Superadmin</SelectItem>
                                  </SelectContent>
                                </Select>
                              )}
                            </FormField>
                          )}

                          <FormField id="novo-perfil" label="Perfil">
                            {(f) => (
                              <Select
                                value={novoPerfilId || SEM_PERFIL}
                                onValueChange={(v) => setNovoPerfilId(v === SEM_PERFIL ? '' : v)}
                                disabled={addingUser}
                              >
                                <SelectTrigger id={f.id} className="w-full">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value={SEM_PERFIL}>Sem perfil</SelectItem>
                                  {perfisDisponiveis.map((perfil) => (
                                    <SelectItem key={perfil.id} value={perfil.id}>
                                      {perfil.nome}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            )}
                          </FormField>

                          <div>
                            <p className="mb-2 text-sm font-medium text-slate-700">Unidades</p>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {unidadesDisponiveis.map((unidade) => (
                                <label key={unidade.id} className="flex items-center gap-2 text-sm text-slate-700">
                                  <input
                                    type="checkbox"
                                    checked={novasUnidadesIds.includes(unidade.id)}
                                    onChange={() => toggleNovaUnidade(unidade.id)}
                                    disabled={addingUser}
                                    className="rounded border-slate-300 text-primary focus:ring-primary/40"
                                  />
                                  {unidade.nome}
                                </label>
                              ))}
                            </div>
                          </div>

                          {addUserError && <Alert tone="danger">{addUserError}</Alert>}
                          {addUserSuccess && <Alert tone="success">{addUserSuccess}</Alert>}

                          <Button
                            onClick={handleAdicionarUsuario}
                            disabled={!podeCriarUsuario || !novoEmail || !catalogosConfirmados.perfis || !catalogosConfirmados.unidades}
                            loading={addingUser}
                            className="w-full"
                          >
                            Adicionar
                          </Button>
                        </div>
                      </DialogBody>
                    </DialogContent>
                  </Dialog>
                }
              />
              <CardContent>
                <ResponsiveTable<UsuarioComPerfil>
                  columns={[
                    { key: 'email', header: 'Email', render: (u) => u.email },
                    {
                      key: 'role',
                      header: 'Role',
                      width: 'compact',
                      render: (u) => {
                        const isProtegido = EMAILS_PROTEGIDOS.includes(u.email)
                        return acessoTotal ? (
                          <Select value={u.role} onValueChange={(v) => handleAlterarRole(u, v as 'user' | 'superadmin')} disabled={isProtegido}>
                            <SelectTrigger className="h-8 w-full min-w-[130px] text-sm">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="user">User</SelectItem>
                              <SelectItem value="superadmin">Superadmin</SelectItem>
                            </SelectContent>
                          </Select>
                        ) : (
                          <span className="text-slate-700">{u.role === 'superadmin' ? 'Superadmin' : 'User'}</span>
                        )
                      },
                    },
                    {
                      key: 'perfil',
                      header: 'Perfil',
                      render: (u) => {
                        if (u.role === 'superadmin') {
                          return <Badge tone="brand">Acesso total</Badge>
                        }
                        const isPerfilLoading = perfilLoadingId === u.id
                        const perfilOrfao = u.perfil && !perfisDisponiveis.some((p) => p.id === u.perfil?.id)
                        return (
                          <div className="flex items-center gap-2">
                            <Select
                              value={u.perfil?.id ?? SEM_PERFIL}
                              onValueChange={(v) => {
                                if (v === SEM_PERFIL) return
                                handleAtribuirPerfil(u, v)
                              }}
                              disabled={!podeAtribuirPerfil || isPerfilLoading || !catalogosConfirmados.perfis}
                            >
                              <SelectTrigger className="h-8 w-full min-w-[140px] text-sm">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value={SEM_PERFIL}>Sem perfil</SelectItem>
                                {perfilOrfao && u.perfil && (
                                  <SelectItem value={u.perfil.id} disabled>
                                    {u.perfil.nome}
                                  </SelectItem>
                                )}
                                {perfisDisponiveis.map((p) => (
                                  <SelectItem key={p.id} value={p.id}>
                                    {p.nome}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {u.perfil && (
                              <IconButton
                                variant="ghost"
                                aria-label="Remover perfil"
                                title="Remover perfil"
                                disabled={!podeAtribuirPerfil || isPerfilLoading || !catalogosConfirmados.perfis}
                                onClick={() => handleRemoverPerfil(u)}
                              >
                                <X className="size-3.5" />
                              </IconButton>
                            )}
                            {isPerfilLoading && <Spinner size={14} />}
                          </div>
                        )
                      },
                    },
                    {
                      key: 'unidades',
                      header: 'Unidades',
                      render: (u) => (
                        <div className="flex items-center gap-2">
                          <span className="max-w-[220px] truncate">
                            {u.unidades.length > 0 ? u.unidades.map((un) => un.nome).join(', ') : 'Sem unidade'}
                          </span>
                          <button
                            type="button"
                            onClick={() => abrirDialogUnidades(u)}
                            disabled={!podeAtribuirUnidades || (!acessoTotal && u.role === 'superadmin') || !catalogosConfirmados.unidades}
                            className="text-xs font-medium text-primary hover:text-primary/80 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Editar
                          </button>
                        </div>
                      ),
                    },
                    {
                      key: 'status',
                      header: 'Status',
                      width: 'compact',
                      render: (u) => <Badge tone={u.ativo ? 'success' : 'danger'}>{u.ativo ? 'Ativo' : 'Bloqueado'}</Badge>,
                    },
                    {
                      key: 'criado',
                      header: 'Data de Criação',
                      width: 'compact',
                      render: (u) => format(new Date(u.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR }),
                    },
                  ]}
                  rows={errosLeitura.usuarios ? [] : usuarios}
                  rowKey={(u) => u.id}
                  firstColumnSticky
                  loading={loading}
                  emptyTitle="Nenhum usuário encontrado"
                  rowActions={(u) => {
                    const isProtegido = EMAILS_PROTEGIDOS.includes(u.email)
                    return <div className="flex flex-wrap items-center gap-2">
                    {podeConsultarAmpliacoes && alvosAmpliacoes.includes(u.id) && <IconButton variant="ghost" aria-label={`Horários de ${u.email}`} title="Horários" onClick={() => setUsuarioAmpliacoes(u.id)}><Clock className="size-4" /></IconButton>}
                    {u.ativo ? (
                      <IconButton
                        variant="ghost"
                        aria-label="Bloquear usuário"
                        title="Bloquear"
                        disabled={isProtegido || !podeAlterarStatus}
                        className="text-red-600 hover:bg-red-100"
                        onClick={() => handleBloquearUsuario(u)}
                      >
                        <Ban className="size-4" />
                      </IconButton>
                    ) : (
                      <Button variant="secondary" size="sm" disabled={!podeAlterarStatus} onClick={() => handleDesbloquearUsuario(u)}>
                        Desbloquear
                      </Button>
                    )}</div>
                  }}
                  renderMobileCard={(u) => (
                    <div className="space-y-1.5 text-sm">
                      <p className="font-medium text-slate-800">{u.email}</p>
                      <div className="flex flex-wrap items-center gap-1">
                        <Badge tone={u.ativo ? 'success' : 'danger'}>{u.ativo ? 'Ativo' : 'Bloqueado'}</Badge>
                        {u.role === 'superadmin' && <Badge tone="brand">Acesso total</Badge>}
                      </div>
                      <p className="text-xs text-slate-500">
                        {u.role === 'superadmin' ? 'Superadmin' : (u.perfil?.nome ?? 'Sem perfil')}
                      </p>
                      <p className="text-xs text-slate-500">
                        {u.unidades.length > 0 ? u.unidades.map((un) => un.nome).join(', ') : 'Sem unidade'}
                      </p>
                      <p className="text-xs text-slate-400">
                        Criado: {format(new Date(u.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                      </p>
                    </div>
                  )}
                />
              </CardContent>
            </Card>
            </>}
          </TabsContent>

          {alvoAmpliacoes && <AmpliacoesHorarioUsuario key={alvoAmpliacoes.id} usuario={alvoAmpliacoes} usuarios={usuarios} onClose={() => setUsuarioAmpliacoes(null)} />}

          <Dialog
            open={unidadesDialogUsuario !== null && podeAtribuirUnidades}
            onOpenChange={(open) => {
              if (!open) {
                setUnidadesDialogUsuario(null)
                setUnidadesSelecionadas([])
              }
            }}
          >
            <DialogContent>
              <DialogHeader title="Editar Unidades" />
              <DialogBody>
                <div className="space-y-4">
                  <p className="text-sm text-slate-600">{unidadesDialogUsuario?.email}</p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {unidadesDisponiveis.map((unidade) => (
                      <label key={unidade.id} className="flex items-center gap-2 text-sm text-slate-700">
                        <input
                          type="checkbox"
                          checked={unidadesSelecionadas.includes(unidade.id)}
                          onChange={() => toggleUnidadeSelecionada(unidade.id)}
                          disabled={savingUnidades || !podeAtribuirUnidades}
                          className="rounded border-slate-300 text-primary focus:ring-primary/40"
                        />
                        {unidade.nome}
                      </label>
                    ))}
                  </div>
                  <Button onClick={handleSalvarUnidades} disabled={!podeAtribuirUnidades} loading={savingUnidades} className="w-full">
                    Salvar unidades
                  </Button>
                </div>
              </DialogBody>
            </DialogContent>
          </Dialog>

          <TabsContent value="perfis">
            {acessoTotal ? <div className="space-y-6">{editorCapacidadesDev && <EditorCapacidades transporte={transporteAdministrativo} />}<section aria-label="Acessos por módulo e horários atuais">{editorCapacidadesDev && <h2 className="mb-4 text-lg font-semibold text-slate-900">Acessos por módulo e horários atuais</h2>}<PerfilEditor /></section></div> : null}
          </TabsContent>

          <TabsContent value="auditoria">
            <Card>
              <CardHeader title="Auditoria de Acessos" />
              <CardContent>
                <FilterPanel dirty={filtrosAuditoria.dirty} onApply={aplicarFiltrosAuditoria} onClear={limparFiltrosAuditoria}>
                  <FilterFieldGroup label="Filtros" icon={<Search />} description="Email do usuário e ação registrada.">
                    <FormField id="filtro-email" label="Email">
                      {(f) => (
                        <Input
                          id={f.id}
                          placeholder="Filtrar por email"
                          value={filtrosAuditoria.draft.email}
                          onChange={(e) => filtrosAuditoria.setField('email', e.target.value)}
                        />
                      )}
                    </FormField>
                    <FormField id="filtro-acao" label="Ação">
                      {(f) => (
                        <Input
                          id={f.id}
                          placeholder="Filtrar por ação"
                          value={filtrosAuditoria.draft.acao}
                          onChange={(e) => filtrosAuditoria.setField('acao', e.target.value)}
                        />
                      )}
                    </FormField>
                  </FilterFieldGroup>
                </FilterPanel>

                <div className="mt-6">
                  <ResponsiveTable<AuditoriaAcesso>
                    columns={[
                      {
                        key: 'acao',
                        header: 'Ação',
                        width: 'compact',
                        render: (registro) => <Badge tone={ACAO_TONE(registro.acao)}>{registro.acao}</Badge>,
                      },
                      { key: 'email', header: 'Email', render: (registro) => registro.email || '-' },
                      { key: 'ip', header: 'IP', width: 'compact', render: (registro) => registro.ip || '-' },
                      {
                        key: 'data',
                        header: 'Data e Hora',
                        width: 'compact',
                        render: (registro) => format(new Date(registro.created_at), "dd/MM/yyyy 'às' HH:mm:ss", { locale: ptBR }),
                      },
                      {
                        key: 'metadata',
                        header: 'Metadata',
                        className: 'max-w-xs truncate',
                        render: (registro) => (registro.metadata ? JSON.stringify(registro.metadata) : '-'),
                      },
                    ]}
                    rows={auditoria}
                    rowKey={(registro) => registro.id}
                    loading={loading}
                    emptyTitle="Nenhum registro de auditoria encontrado"
                    renderMobileCard={(registro) => (
                      <div className="space-y-1.5 text-sm">
                        <Badge tone={ACAO_TONE(registro.acao)}>{registro.acao}</Badge>
                        <p className="font-medium text-slate-800">{registro.email || '-'}</p>
                        <p className="text-xs text-slate-500">
                          {registro.ip || '-'} • {format(new Date(registro.created_at), "dd/MM/yyyy 'às' HH:mm:ss", { locale: ptBR })}
                        </p>
                        {registro.metadata && (
                          <p className="truncate text-xs text-slate-400">{JSON.stringify(registro.metadata)}</p>
                        )}
                      </div>
                    )}
                  />
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </PageContainer>
  )
}
