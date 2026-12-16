// D-021: escrita apenas em IDs novos reservados pelo runner, nunca em objetos operacionais.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function promotionRequestAllowed(url, options, scope) {
  const reserva = scope?.promocoes;
  if (!reserva || !Array.isArray(reserva.ids) || !reserva.ids.length || reserva.ids.length > 100
    || !reserva.ids.every(id => uuid.test(id)) || new Set(reserva.ids).size !== reserva.ids.length
    || !/^homologacao-d021-[0-9a-f-]{36}$/.test(reserva.marcador)
    || !scope.actors.some(a => a.email === reserva.email)) return false;
  const method = String(options.method ?? 'GET').toUpperCase();
  const ids = new Set(reserva.ids);
  const caminho = value => typeof value === 'string' && value.split('/').length === 2
    && ids.has(value.split('/')[0]) && /^(.*)\.(pdf|png|jpg|webp)$/.test(value.split('/')[1])
    && ids.has(value.split('/')[1].replace(/\.(pdf|png|jpg|webp)$/, ''));
  const upload = url.pathname.match(/^\/storage\/v1\/object\/promocoes-mes\/(.+)$/);
  if (method === 'POST' && upload && caminho(upload[1]) && !url.search) {
    const headers = new Headers(options.headers);
    return headers.get('x-upsert') === 'false' && ['application/pdf','image/png','image/jpeg','image/webp'].includes(headers.get('content-type'))
      && (options.body instanceof ArrayBuffer || ArrayBuffer.isView(options.body))
      && options.body.byteLength > 0 && options.body.byteLength <= 10_485_760;
  }
  let body;
  try { body = typeof options.body === 'string' ? JSON.parse(options.body) : null; } catch { return false; }
  if (url.pathname === '/storage/v1/object/promocoes-mes' && method === 'DELETE' && !url.search)
    return body && Object.keys(body).join(',') === 'prefixes' && Array.isArray(body.prefixes) && body.prefixes.length > 0 && body.prefixes.every(caminho);
  if (url.pathname === '/storage/v1/object/sign/promocoes-mes' && method === 'POST' && !url.search)
    return body && Object.keys(body).every(k => ['paths','expiresIn'].includes(k)) && Array.isArray(body.paths)
      && body.paths.length > 0 && body.paths.every(caminho) && Number.isSafeInteger(body.expiresIn) && body.expiresIn > 0 && body.expiresIn <= 900;
  if (url.pathname === '/storage/v1/object/list/promocoes-mes' && method === 'POST' && !url.search)
    return body && (body.prefix === '' || ids.has(body.prefix)) && Number.isSafeInteger(body.limit) && body.limit <= 1000
      && Object.keys(body).every(k => ['prefix','limit','offset','sortBy'].includes(k));
  const tabela = url.pathname.replace('/rest/v1/', '');
  if (!['promocoes_mes','promocoes_mes_arquivos','promocoes_mes_storage_pendencias'].includes(tabela)) return false;
  if ([...url.searchParams.keys()].some(k => !['id','caminho_objeto','on_conflict','columns'].includes(k))) return false;
  const colunas = url.searchParams.get('columns');
  const colunasValidas = esperadas => !colunas || colunas.split(',').map(c => c.replaceAll('"','')).sort().join(',') === esperadas;
  const filtro = (coluna, validar) => {
    if ([...url.searchParams.keys()].some(k => k !== coluna) || url.searchParams.getAll(coluna).length !== 1) return false;
    const valor = url.searchParams.get(coluna);
    if (valor?.startsWith('eq.')) return validar(valor.slice(3));
    return valor?.startsWith('in.(') && valor.endsWith(')') && valor.slice(4,-1).split(',').every(v => validar(v.replace(/^"|"$/g,'')));
  };
  if (method === 'DELETE') return filtro(tabela === 'promocoes_mes_storage_pendencias' ? 'caminho_objeto' : 'id', tabela === 'promocoes_mes_storage_pendencias' ? caminho : v => ids.has(v));
  const tituloValido = titulo => typeof titulo === 'string' && titulo.startsWith(reserva.marcador + ' ') && titulo.length <= 120;
  if (tabela === 'promocoes_mes') {
    if (method === 'POST') return !url.search && body && !Array.isArray(body) && ids.has(body.id) && body.criado_por === reserva.email
      && tituloValido(body.titulo) && Object.keys(body).sort().join(',') === 'criado_por,fim,id,inicio,titulo';
    if (method === 'PATCH') return filtro('id',v => ids.has(v)) && body && tituloValido(body.titulo)
      && Object.keys(body).sort().join(',') === 'fim,inicio,titulo';
    return false;
  }
  if (method !== 'POST' || !Array.isArray(body) || !body.length || body.length > 100) return false;
  if (tabela === 'promocoes_mes_arquivos') return [...url.searchParams.keys()].every(k => k === 'columns')
    && colunasValidas('caminho_objeto,id,mime_type,nome_original,ordem,promocao_id,tamanho_bytes') && body.every(r => r && ids.has(r.id) && ids.has(r.promocao_id)
    && caminho(r.caminho_objeto) && r.caminho_objeto.startsWith(r.promocao_id + '/') && r.caminho_objeto.split('/')[1].startsWith(r.id + '.')
    && Object.keys(r).sort().join(',') === 'caminho_objeto,id,mime_type,nome_original,ordem,promocao_id,tamanho_bytes');
  return url.searchParams.get('on_conflict') === 'caminho_objeto' && [...url.searchParams.keys()].every(k => ['on_conflict','columns'].includes(k))
    && colunasValidas('caminho_objeto,motivo,ultimo_erro')
    && body.every(r => r && caminho(r.caminho_objeto) && Object.keys(r).sort().join(',') === 'caminho_objeto,motivo,ultimo_erro');
}
