'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Alert, Badge, Button, ConfirmDialog, DateField, Dialog, DialogBody, DialogContent, DialogHeader,
  FormErrorSummary, FormField, Input, Spinner, UnsavedChangesNotice, useAsyncAction,
} from '@/components/design-system'
import { dateToIso, parseBrDate, validateDateRange } from '@/lib/design-system/dates'
import type { DadosAmpliacao, OperacaoAmpliacao, SnapshotAmpliacoes } from '@/lib/superadmin/ampliacoes-horario-usuario'

type Janela = SnapshotAmpliacoes['janelas'][number]
type Edicao = { id: string; operacao: 'criar' | 'alterar'; dados: DadosAmpliacao }
type Usuario = { id: string; email: string; perfil: { nome: string } | null }
const dias = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
const exibirData = (iso: string | null) => iso ? iso.split('-').reverse().join('/') : 'Não informada'
const exibirInstante = (iso: string | null) => iso ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'America/Sao_Paulo' }).format(new Date(iso)) : 'Não informado'
const horaValida = (v: string) => /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$|^24:00(?::00)?$/.test(v)
const segundos = (v: string) => v.length === 5 ? v + ':00' : v
const formatarHora = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 6)
  return d.length > 4 ? `${d.slice(0, 2)}:${d.slice(2, 4)}:${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d
}

function errosEdicao(d: DadosAmpliacao): Record<string, string> {
  const erros: Record<string, string> = {}
  if (!parseBrDate(d.vigenciaInicio)) erros.vigenciaInicio = 'Informe uma data inicial válida.'
  if (!parseBrDate(d.vigenciaFim)) erros.vigenciaFim = 'Informe uma data final válida.'
  const periodo = validateDateRange(d.vigenciaInicio, d.vigenciaFim)
  if (!erros.vigenciaInicio && !erros.vigenciaFim && !periodo.ok) erros.vigenciaFim = periodo.message!
  if (!d.diasSemana.length) erros.diasSemana = 'Selecione pelo menos um dia da semana.'
  if (!horaValida(d.horaInicio)) erros.horaInicio = 'Informe HH:mm ou HH:mm:ss.'
  if (!horaValida(d.horaFim)) erros.horaFim = 'Informe HH:mm ou HH:mm:ss; o fim pode ser 24:00.'
  if (!erros.horaInicio && !erros.horaFim && segundos(d.horaInicio) >= segundos(d.horaFim)) erros.horaFim = 'A hora final deve ser posterior à inicial.'
  return erros
}

// Confirma o mínimo necessário para consumir o DTO administrativo. Nunca decide
// autorização temporal; a API revalida todos os comandos e a referência é do DB.
function snapshotConfirmado(v: SnapshotAmpliacoes | undefined, usuario: string): v is SnapshotAmpliacoes {
  return !!v && v.usuarioId === usuario && typeof v.usuarioAtivo === 'boolean' && typeof v.perfilAtivo === 'boolean'
    && /^[a-f0-9]{64}$/.test(v.revisao) && Number.isFinite(Date.parse(v.referencia)) && Array.isArray(v.janelas)
    && v.janelas.every(j => typeof j.id === 'string' && Array.isArray(j.diasSemana) && j.diasSemana.every(d => Number.isInteger(d) && d >= 0 && d <= 6)
      && typeof j.horaInicio === 'string' && horaValida(j.horaInicio) && typeof j.horaFim === 'string' && horaValida(j.horaFim)
      && j.timezone === 'America/Sao_Paulo' && typeof j.ativo === 'boolean' && typeof j.vigente === 'boolean' && typeof j.contratoTemporalCompleto === 'boolean'
      && [j.vigenciaInicio, j.vigenciaFim].every(d => d === null || (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))
      && [j.autorizadoEm, j.revogadoEm].every(d => d === null || (typeof d === 'string' && Number.isFinite(Date.parse(d)))))
}

function statusJanela(j: Janela, referencia: string) {
  if (j.revogadoEm || !j.ativo) return 'Revogada'
  if (!j.contratoTemporalCompleto) return 'Cadastro legado incompleto'
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(referencia))
  if (j.vigenciaFim && j.vigenciaFim < hoje) return 'Expirada'
  if (j.vigenciaInicio && j.vigenciaInicio > hoje) return 'Programada'
  return j.vigente ? 'Vigente na consulta' : 'Fora do horário permitido'
}

export default function AmpliacoesHorarioUsuario({ usuario, usuarios, onClose }: {
  usuario: Usuario; usuarios: { id: string; email: string }[]; onClose: () => void
}) {
  const [snapshot, setSnapshot] = useState<SnapshotAmpliacoes | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [bloqueado, setBloqueado] = useState(false)
  const [negado, setNegado] = useState(false)
  const [mensagem, setMensagem] = useState('')
  const [sucesso, setSucesso] = useState('')
  const [edicao, setEdicao] = useState<Edicao | null>(null)
  const [original, setOriginal] = useState('')
  const [tocados, setTocados] = useState<Record<string, boolean>>({})
  const [revogar, setRevogar] = useState<Janela | null>(null)
  const [tentouFechar, setTentouFechar] = useState(false)
  const geracao = useRef(0)
  const ativo = useRef(true)
  const controller = useRef<AbortController | null>(null)
  const enviando = useRef(false)
  const dirty = !!edicao && JSON.stringify(edicao.dados) !== original
  const erros = edicao ? errosEdicao(edicao.dados) : {}
  const errosVisiveis = Object.fromEntries(Object.entries(erros).filter(([campo]) => tocados[campo]))

  const limparEdicao = useCallback(() => { setEdicao(null); setOriginal(''); setTocados({}); setTentouFechar(false) }, [])
  const carregar = useCallback(async (descartar = false) => {
    if (enviando.current) return
    controller.current?.abort()
    const abort = new AbortController(); controller.current = abort
    const versao = ++geracao.current
    setCarregando(true); setMensagem(''); setSucesso(''); setRevogar(null)
    try {
      const response = await fetch(`/api/superadmin/usuarios/${usuario.id}/ampliacoes-horario`, { cache: 'no-store', signal: abort.signal })
      const body = await response.json()
      if (!ativo.current || versao !== geracao.current) return
      if (!response.ok || body.ok !== true || !snapshotConfirmado(body.snapshot, usuario.id)) {
        setNegado([401, 403, 404].includes(response.status)); setBloqueado(true)
        setMensagem('Não foi possível confirmar as ampliações. Recarregue os dados antes de qualquer alteração.')
        return
      }
      setSnapshot(body.snapshot); setBloqueado(false); setNegado(false)
      if (descartar) limparEdicao()
    } catch {
      if (ativo.current && versao === geracao.current && !abort.signal.aborted) {
        setBloqueado(true); setMensagem('Leitura não confirmada. Recarregue os dados antes de alterar.')
      }
    } finally { if (ativo.current && versao === geracao.current) setCarregando(false) }
  }, [usuario.id, limparEdicao])

  useEffect(() => {
    ativo.current = true
    void carregar()
    return () => { ativo.current = false; controller.current?.abort() }
  }, [carregar])

  useEffect(() => {
    const impedirSaida = (event: Event) => { if (dirty || enviando.current) { event.preventDefault(); setTentouFechar(true) } }
    const impedirUnload = (event: BeforeUnloadEvent) => { if (dirty || enviando.current) event.preventDefault() }
    window.addEventListener('perfis-antes-de-navegar', impedirSaida)
    window.addEventListener('beforeunload', impedirUnload)
    return () => { window.removeEventListener('perfis-antes-de-navegar', impedirSaida); window.removeEventListener('beforeunload', impedirUnload) }
  }, [dirty])

  const comando = useAsyncAction(async (operacao: OperacaoAmpliacao, janelaId: string, dados: DadosAmpliacao | null) => {
    if (enviando.current || carregando || bloqueado || negado || !snapshot) return
    if (operacao !== 'revogar' && (!snapshot.usuarioAtivo || !snapshot.perfilAtivo)) return
    enviando.current = true; setMensagem(''); setSucesso('')
    try {
      const response = await fetch(`/api/superadmin/usuarios/${usuario.id}/ampliacoes-horario`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
        body: JSON.stringify({ operacao, janelaId, revisaoEsperada: snapshot.revisao, ...(dados ? { dados } : {}) }),
      })
      const body = await response.json()
      if (!ativo.current) return
      if (!response.ok) {
        if ([401, 403, 404].includes(response.status)) setNegado(true)
        if (response.status === 409 || response.status >= 500 || [401, 403, 404].includes(response.status)) setBloqueado(true)
        setMensagem(response.status === 409 ? 'Os dados mudaram. Sua edição foi preservada. Descarte e recarregue antes de enviar novamente.'
          : response.status >= 500 ? 'Resultado não confirmado. Recarregue para reconciliar antes de qualquer novo comando.' : 'Alteração não aceita. Confira os dados e o acesso antes de tentar novamente.')
        return
      }
      if (body.ok !== true || !snapshotConfirmado(body.snapshot, usuario.id)) throw Error('snapshot_nao_confirmado')
      setSnapshot(body.snapshot); limparEdicao(); setSucesso(operacao === 'revogar' ? 'Ampliação revogada e registrada.' : 'Ampliação salva e registrada.')
    } catch {
      if (ativo.current) { setBloqueado(true); setMensagem('Resultado não confirmado. Recarregue para reconciliar antes de qualquer novo comando.') }
    } finally { enviando.current = false; if (ativo.current) setRevogar(null) }
  })

  const indisponivel = carregando || comando.loading || bloqueado || negado || !snapshot
  const podeSalvar = !indisponivel && snapshot?.usuarioAtivo && snapshot?.perfilAtivo
  function iniciar(j?: Janela) {
    if (!podeSalvar || dirty || (j && (!j.ativo || j.revogadoEm))) return
    const dados = j ? { diasSemana: [...j.diasSemana], horaInicio: j.horaInicio, horaFim: j.horaFim,
      vigenciaInicio: j.vigenciaInicio ? exibirData(j.vigenciaInicio) : '', vigenciaFim: j.vigenciaFim ? exibirData(j.vigenciaFim) : '' }
      : { diasSemana: [], horaInicio: '', horaFim: '', vigenciaInicio: '', vigenciaFim: '' }
    setEdicao({ id: j?.id ?? crypto.randomUUID(), operacao: j ? 'alterar' : 'criar', dados }); setOriginal(JSON.stringify(dados)); setTocados({}); setMensagem(''); setSucesso('')
  }
  function alterar(campo: keyof DadosAmpliacao, valor: string | number[]) {
    if (indisponivel) return
    setEdicao(e => e ? { ...e, dados: { ...e.dados, [campo]: valor } } : null)
  }
  function fechar() { if (dirty || enviando.current) setTentouFechar(true); else onClose() }
  function salvar() {
    if (enviando.current || !edicao || !podeSalvar) return
    setTocados(Object.fromEntries(['vigenciaInicio', 'vigenciaFim', 'diasSemana', 'horaInicio', 'horaFim'].map(k => [k, true])))
    if (Object.keys(erros).length) return
    const inicio = parseBrDate(edicao.dados.vigenciaInicio)!, fim = parseBrDate(edicao.dados.vigenciaFim)!
    void comando.run(edicao.operacao, edicao.id, { ...edicao.dados, vigenciaInicio: dateToIso(inicio), vigenciaFim: dateToIso(fim) })
  }

  return <Dialog open onOpenChange={open => { if (!open) fechar() }}>
    <DialogContent className="sm:max-w-2xl">
      <DialogHeader title="Ampliações individuais de horário" description={`${usuario.email} · ${usuario.perfil?.nome ?? 'Sem perfil'}`} />
      <DialogBody className="space-y-4">
        <Alert tone="info">Preparação em DEV local, restrita aos alvos de homologação. Este cadastro ainda não altera o acesso operacional. Horários de Brasília.</Alert>
        {carregando && <p role="status" className="flex items-center gap-2"><Spinner size={16} />Confirmando ampliações...</p>}
        {mensagem && <Alert tone="danger">{mensagem}</Alert>}
        {sucesso && <Alert tone="success">{sucesso}</Alert>}
        {tentouFechar && (dirty || comando.loading) && <Alert tone="info">{comando.loading ? 'Aguarde a confirmação do comando antes de sair.' : 'Descarte as alterações para fechar ou continue a edição.'}</Alert>}
        {dirty && !comando.loading && <UnsavedChangesNotice discardLabel={bloqueado ? 'Descartar e reconciliar' : 'Descartar'} onDiscard={() => {
          if (bloqueado) void carregar(true)
          else { limparEdicao(); if (tentouFechar) onClose() }
        }} />}
        {bloqueado && !dirty && <Button variant="secondary" onClick={() => void carregar(true)} disabled={carregando || comando.loading}>Recarregar dados</Button>}
        {snapshot && <>
          <p className="text-xs text-slate-500">Consulta confirmada em {exibirInstante(snapshot.referencia)}.</p>
          {(!snapshot.usuarioAtivo || !snapshot.perfilAtivo) && <Alert tone="info">Usuário ou perfil inativo. Criação e edição indisponíveis; revogação permanece disponível.</Alert>}
          <div className="space-y-3">
            {snapshot.janelas.length === 0 && <p className="text-sm text-slate-600">Nenhuma ampliação cadastrada.</p>}
            {snapshot.janelas.map((j, indice) => <section key={j.id} aria-label={`Ampliação ${indice + 1}`} className="space-y-2 rounded-md border border-slate-200 p-3">
              <Badge tone={j.vigente ? 'success' : 'neutral'}>{statusJanela(j, snapshot.referencia)}</Badge>
              <p className="text-sm">{exibirData(j.vigenciaInicio)} a {exibirData(j.vigenciaFim)} · {j.horaInicio}–{j.horaFim}</p>
              <p className="text-sm">{j.diasSemana.map(d => dias[d]).join(', ')}</p>
              <p className="text-xs text-slate-500">Autorizador: {usuarios.find(u => u.id === j.autorizadorId)?.email ?? 'Não disponível na lista'} · {exibirInstante(j.autorizadoEm)}</p>
              {j.revogadoEm && <p className="text-xs text-slate-500">Revogada em {exibirInstante(j.revogadoEm)}.</p>}
              {j.ativo && !j.revogadoEm && <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" disabled={!podeSalvar || dirty} onClick={() => iniciar(j)}>Editar ampliação {indice + 1}</Button>
                <Button size="sm" variant="destructive" disabled={indisponivel || dirty} onClick={() => setRevogar(j)}>Revogar ampliação {indice + 1}</Button>
              </div>}
            </section>)}
          </div>
          {!edicao && <Button disabled={!podeSalvar} onClick={() => iniciar()}>Nova ampliação</Button>}
        </>}
        {edicao && <form className="space-y-4" onSubmit={event => { event.preventDefault(); salvar() }}>
          <h3 className="font-semibold text-slate-900">{edicao.operacao === 'criar' ? 'Nova ampliação' : 'Editar ampliação'}</h3>
          <FormErrorSummary errors={errosVisiveis} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {(['vigenciaInicio', 'vigenciaFim'] as const).map(campo => <FormField key={campo} id={`ampliacao-${campo}`} label={campo === 'vigenciaInicio' ? 'Data inicial' : 'Data final'} required error={errosVisiveis[campo]}>
              {props => <DateField {...props} value={edicao.dados[campo]} onChange={v => alterar(campo, v)} onBlur={() => setTocados(t => ({ ...t, [campo]: true }))} disabled={indisponivel} />}
            </FormField>)}
            {(['horaInicio', 'horaFim'] as const).map(campo => <FormField key={campo} id={`ampliacao-${campo}`} label={campo === 'horaInicio' ? 'Hora inicial' : 'Hora final'} required helper="HH:mm ou HH:mm:ss. Fim: até 24:00." error={errosVisiveis[campo]}>
              {props => <Input {...props} inputMode="numeric" placeholder="HH:mm" value={edicao.dados[campo]} onChange={e => alterar(campo, formatarHora(e.target.value))} onBlur={() => setTocados(t => ({ ...t, [campo]: true }))} disabled={indisponivel} />}
            </FormField>)}
          </div>
          <FormField id="ampliacao-diasSemana" label="Dias da semana" required error={errosVisiveis.diasSemana}>
            {props => <div id={props.id} role="group" aria-label="Dias da semana" aria-describedby={props['aria-describedby']} className="flex flex-wrap gap-x-4 gap-y-2">
              {dias.map((dia, i) => <label key={dia} className="flex items-center gap-2 text-sm"><input type="checkbox" aria-invalid={props['aria-invalid']} checked={edicao.dados.diasSemana.includes(i)} disabled={indisponivel}
                className="rounded border-slate-300 text-primary focus:ring-primary/40"
                onChange={() => { alterar('diasSemana', edicao.dados.diasSemana.includes(i) ? edicao.dados.diasSemana.filter(d => d !== i) : [...edicao.dados.diasSemana, i].sort()); setTocados(t => ({ ...t, diasSemana: true })) }} />{dia}</label>)}
            </div>}
          </FormField>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" loading={comando.loading} disabled={!podeSalvar}>Salvar ampliação</Button>
            {!dirty && <Button variant="ghost" type="button" disabled={comando.loading} onClick={limparEdicao}>Cancelar edição</Button>}
          </div>
        </form>}
        <ConfirmDialog open={revogar !== null} onOpenChange={open => { if (!open && !comando.loading) setRevogar(null) }} title="Revogar esta ampliação?"
          description="Esta ampliação não poderá ser reativada. A revogação será registrada." confirmLabel="Revogar" loading={comando.loading}
          onConfirm={() => { if (revogar && !indisponivel && !enviando.current) void comando.run('revogar', revogar.id, null) }} />
      </DialogBody>
    </DialogContent>
  </Dialog>
}
