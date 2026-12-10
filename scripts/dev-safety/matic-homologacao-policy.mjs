import { createHash } from 'node:crypto';
const ref = 'lwsahhiivxewvwlctppx';
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const hashes = new Map();
const sessions = new Map();
const refreshes = new Map();
const tag = s => `${s.project}:${s.nonce}:${s.authId}:${s.expires}`;
const hash = value => createHash('sha256').update(value).digest('hex');
export function maticScopeValid(s, now = Date.now()) {
  return s?.purpose === 'd030-matic-dev' && s.project === ref && s.version === 1
    && Number.isSafeInteger(s.expires) && now < s.expires && s.expires - now <= 24 * 3600000
    && uuid.test(s.operationalId) && uuid.test(s.profile) && uuid.test(s.nonce)
    && s.email === `matic-homologacao-${s.nonce}@example.invalid`
    && (s.authId === null || uuid.test(s.authId))
    && Array.isArray(s.nfeIds) && s.nfeIds.length <= 10 && s.nfeIds.every(v => uuid.test(v))
    && Array.isArray(s.nfeItemIds) && s.nfeItemIds.length <= 30 && s.nfeItemIds.every(v => uuid.test(v))
    && Array.isArray(s.operacoes) && s.operacoes.length <= 10 && s.operacoes.every(v => uuid.test(v))
    && Array.isArray(s.recebimentos) && s.recebimentos.length <= 10 && s.recebimentos.every(v => uuid.test(v))
    && (s.itemIds === undefined || Array.isArray(s.itemIds) && s.itemIds.length <= 20 && s.itemIds.every(v=>uuid.test(v)))
    && (s.pausaIds === undefined || Array.isArray(s.pausaIds) && s.pausaIds.length <= 20 && s.pausaIds.every(v=>uuid.test(v)));
}
export function reservarSessaoMatic(s, accessToken, refreshToken) {
  if (!maticScopeValid(s) || !s.authId || typeof accessToken !== 'string' || accessToken.length < 40
    || typeof refreshToken !== 'string' || refreshToken.length < 10) throw Error('MATIC_SESSAO_RECUSADA');
  sessions.set(hash(accessToken),tag(s));
  refreshes.set(hash(refreshToken),tag(s));
}
export function reservarOtpMatic(s, hash) {
  if (!maticScopeValid(s) || !s.authId || !/^[a-f0-9]{40,64}$/.test(hash)) throw Error('MATIC_OTP_RECUSADO');
  hashes.set(createHash('sha256').update(hash).digest('hex'),tag(s));
}
export function maticRequestAllowed(u, o, s) {
  if (!maticScopeValid(s) || process.env.NODE_ENV !== 'development' || process.env.VERCEL || process.env.VERCEL_ENV
    || process.env.LEBEBE_ENV !== 'development' || process.env.LEBEBE_EXTERNAL_MODE !== 'blocked') return false;
  if (['http:','https:'].includes(u.protocol) && ['localhost','127.0.0.1','[::1]'].includes(u.hostname) && !u.username && !u.password) return true;
  if (u.origin !== `https://${ref}.supabase.co` || u.hash || u.username || u.password) return false;
  const method = String(o.method ?? 'GET').toUpperCase();
  if (['GET','HEAD'].includes(method)) return true;
  if (method === 'POST' && u.pathname === '/auth/v1/logout' && u.search === '?scope=local'
    && (o.body === undefined || o.body === null || o.body === '')) {
    const bearer=new Headers(o.headers).get('authorization');
    return bearer?.startsWith('Bearer ') === true && sessions.get(hash(bearer.slice(7))) === tag(s);
  }
  let b; try { b = typeof o.body === 'string' ? JSON.parse(o.body) : null; } catch { return false; }
  if (method === 'DELETE' && s.authId && u.pathname === `/auth/v1/admin/users/${s.authId}` && !u.search) return true;
  const ownRec = value => s.recebimentos.includes(value);
  const ownItem = value => s.itemIds?.includes(value) === true;
  const keys = (obj, allowed) => Object.keys(obj).every(k=>allowed.includes(k));
  if (method === 'PATCH' && b && typeof b === 'object' && !Array.isArray(b)) {
    if (u.pathname === '/rest/v1/recebimentos') return ownRec(u.searchParams.get('id')?.replace(/^eq\./,''))
      && [...u.searchParams.keys()].every(k=>['id','status','select'].includes(k))
      && keys(b,['status','data_fim','timer_rodando','timer_segundos_totais','timer_ultima_acao','ultima_atividade_conferencia']);
    if (u.pathname === '/rest/v1/recebimento_itens') return ownItem(u.searchParams.get('id')?.replace(/^eq\./,''))
      && ownRec(u.searchParams.get('recebimento_id')?.replace(/^eq\./,''))
      && [...u.searchParams.keys()].every(k=>['id','recebimento_id','select'].includes(k))
      && keys(b,['corredor_final','nivel_final','prateleira_final','divergencia_tipo','divergencia_obs','avaria_foto_url']);
  }
  if (method !== 'POST' || !b || typeof b !== 'object' || Array.isArray(b)) return false;
  if (u.pathname === '/rest/v1/auditoria_acessos' && u.search === '?select=id') {
    const m=b.metadata;
    return Object.keys(b).length===5 && keys(b,['acao','email','ip','user_agent','metadata'])
      && b.acao==='AUTO_LOGOUT_19H_DEV_OBSERVADO' && b.email===s.email && b.ip===null && b.user_agent==='D030_CRON_DEV'
      && m && typeof m==='object' && !Array.isArray(m) && Object.keys(m).length===10
      && keys(m,['projeto','ensaio','usuario_operacional_id','auth_user_id','perfil_id','evento','horario_utc','revocationConfirmed','authMutationAttempted','enforcement'])
      && m.projeto===s.project && m.ensaio===s.nonce && m.usuario_operacional_id===s.operationalId
      && m.auth_user_id===s.authId && m.perfil_id===s.profile && m.evento==='19h'
      && typeof m.horario_utc==='string' && Number.isFinite(Date.parse(m.horario_utc)) && Math.abs(Date.now()-Date.parse(m.horario_utc))<60_000
      && m.revocationConfirmed===false && m.authMutationAttempted===false && m.enforcement==='http_entidade_rpc_rls';
  }
  if (u.pathname === '/auth/v1/token' && u.search === '?grant_type=refresh_token'
    && typeof b.refresh_token === 'string' && Object.keys(b).join(',') === 'refresh_token') {
    const key=hash(b.refresh_token), valid=refreshes.get(key) === tag(s);
    if (valid) refreshes.delete(key);
    return valid;
  }
  if (u.pathname === '/rest/v1/recebimento_pausas') return ownRec(b.recebimento_id)
    && [...u.searchParams.keys()].every(k=>['select','on_conflict'].includes(k))
    && keys(b,['recebimento_id','ultima_atividade','inicio_pausa','fim_pausa','duracao_pausa_segundos','status']);
  if (u.pathname === '/auth/v1/admin/generate_link' && !u.search)
    return b.type === 'magiclink' && b.email === s.email && Object.keys(b).sort().join(',') === 'email,type';
  if (u.pathname === '/auth/v1/verify' && !u.search) {
    if (b.type !== 'email' || typeof b.token_hash !== 'string'
      || !Object.keys(b).every(k => ['type','token_hash','gotrue_meta_security'].includes(k))) return false;
    const key=hash(b.token_hash), valid=hashes.get(key) === tag(s);
    if (valid) hashes.delete(key);
    return valid;
  }
  if (u.search) return false;
  const rpc = u.pathname.replace('/rest/v1/rpc/', '');
  if (rpc === 'is_matic_user') return Object.keys(b).length === 0;
  if (rpc === 'consultar_janela_recebimento') return Object.keys(b).length === 0;
  if (['consultar_retomada_recebimento','consultar_contexto_continuidade_recebimento','consultar_catalogo_detalhe_recebimento'].includes(rpc)) return ownRec(b.p_recebimento) && Object.keys(b).join(',') === 'p_recebimento';
  if (['consultar_finalizacao_recebimento','consultar_cancelamento_recebimento','cancelar_recebimento_com_continuidade'].includes(rpc)) return ownRec(b.p_recebimento) && Object.keys(b).join(',') === 'p_recebimento';
  if (['finalizar_recebimento_local_validado','finalizar_recebimento_com_integracoes','finalizar_recebimento_com_continuidade'].includes(rpc))
    return ownRec(b.p_recebimento) && b.p_snapshot && typeof b.p_snapshot === 'object' && !Array.isArray(b.p_snapshot)
      && keys(b,['p_recebimento','p_data_fim','p_duracao_segundos','p_correcao_manual','p_manual_inicio','p_manual_fim','p_problema','p_snapshot','p_integracoes'])
      && (b.p_integracoes == null || b.p_integracoes.vps?.recebimentoId === b.p_recebimento && b.p_integracoes.calendar?.recebimentoId === b.p_recebimento);
  if (['consultar_entregas_recebimento','iniciar_entrega_recebimento','concluir_entrega_recebimento','reconciliar_entrega_recebimento'].includes(rpc))
    return ownRec(b.p_recebimento) && (rpc === 'consultar_entregas_recebimento' || ['sheets','vps','calendar'].includes(b.p_destino))
      && keys(b,['p_recebimento','p_destino','p_tentativa','p_confirmada','p_referencia','p_presente','p_evidencia']);
  if (['recalcular_recebimento_atomico','verificar_inatividade_recebimento_atomica','recalcular_recebimento_com_continuidade','verificar_inatividade_recebimento_com_continuidade'].includes(rpc))
    return ownRec(b.p_recebimento) && Object.keys(b).join(',') === 'p_recebimento';
  if (['editar_recebimento_item_atomico','editar_recebimento_item_com_continuidade'].includes(rpc)) return ownRec(b.p_recebimento) && ownItem(b.p_item)
    && keys(b,['p_recebimento','p_item','p_campos']);
  if (['controlar_timer_recebimento','controlar_timer_recebimento_com_continuidade'].includes(rpc)) return ownRec(b.p_recebimento) && keys(b,['p_recebimento','p_rodando']);
  if (['revisar_pausa_recebimento','revisar_pausa_recebimento_com_continuidade'].includes(rpc)) return ownRec(b.p_recebimento) && s.pausaIds?.includes(b.p_pausa) === true
    && keys(b,['p_recebimento','p_pausa','p_decisao','p_inicio','p_fim']);
  if (['salvar_recebimento_os','salvar_recebimento_os_com_atividade','salvar_recebimento_os_com_continuidade'].includes(rpc)) return ownRec(b.p_recebimento_id) && b.p_os_numero === `HOM-D030-OS-${s.nonce.slice(0,8)}`
    && keys(b,['p_recebimento_id','p_os_numero','p_alteracao']);
  if (['conferir_recebimento_item','conferir_recebimento_item_com_atividade'].includes(rpc)) return ownRec(b.p_recebimento_id) && ownItem(b.p_item_id)
    && keys(b,['p_recebimento_id','p_item_id','p_volume_numero','p_delta']);
  if (rpc === 'conferir_todos_recebimento_com_continuidade') return ownRec(b.p_recebimento) && ownItem(b.p_item)
    && keys(b,['p_recebimento','p_item']);
  if (['conferir_delta_recebimento_com_continuidade','consultar_comando_delta_recebimento'].includes(rpc))
    return ownRec(b.p_recebimento) && ownItem(b.p_item) && uuid.test(b.p_contexto) && uuid.test(b.p_comando)
      && keys(b,['p_recebimento','p_item','p_contexto','p_comando','p_volume','p_delta']);
  if (rpc === 'ler_dados_finalizacao_recebimento') return ownRec(b.p_recebimento)
    && (b.p_item === null || ownItem(b.p_item)) && keys(b,['p_recebimento','p_leitura','p_item']);
  if (rpc === 'verificar_usuario_matic_nao_desativado') return b.p_email === s.email && Object.keys(b).join(',') === 'p_email';
  if (rpc === 'consultar_contexto_permissoes') return b.p_usuario === s.operationalId && Object.keys(b).join(',') === 'p_usuario';
  if (rpc === 'criar_recebimento_atomico') return s.operacoes.includes(b.p_operacao)
    && Array.isArray(b.p_nfe_ids) && b.p_nfe_ids.length > 0 && b.p_nfe_ids.every(id => s.nfeIds.includes(id))
    && Array.isArray(b.p_itens) && b.p_itens.every(i=>i && s.nfeItemIds.includes(i.nfe_item_id)) && b.p_dados?.obs === `homologacao-d030-${s.nonce}`
    && Object.keys(b).sort().join(',') === 'p_dados,p_itens,p_nfe_ids,p_operacao';
  return false;
}
