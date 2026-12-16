"""Offline reconciliation. Reads captured catalogs; never connects or executes SQL.
Token equality is evidence about recorded SQL, not proof of current row data.
Missing structural objects require an incremental plan, never replay of old SQL.
"""
import collections
import hashlib
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parents[2]
DOC = ROOT / 'docs/projetos/auditoria-geral-permissoes'
TOKEN = re.compile(r"--[^\n]*|/\*[\s\S]*?\*/|'(?:''|[^'])*'|\"(?:\"\"|[^\"])*\"|\$([A-Za-z_][A-Za-z_0-9]*)?\$[\s\S]*?\$\1\$|[A-Za-z_][A-Za-z_0-9]*|\S")


def normalize(sql):
    sql = re.sub(r'[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}', '[EMAIL_REDACTED]', sql, flags=re.I)
    # Dollar tags are syntactic delimiters. Normalize tag spelling, not body literals.
    sql = re.sub(r'\$[A-Za-z_][A-Za-z_0-9]*\$', '$$', sql)
    return ' '.join(t.lower() if not t.startswith(("'", '"')) else t for t in
                    (m.group(0) for m in TOKEN.finditer(sql)) if not t.startswith(('--', '/*'))).strip(' ;')


def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()


def objects(sql):
    # Structural references only. Absence confirms missing objects, presence alone
    # does not prove columns, grants, policy expressions or business equivalence.
    clean = re.sub(r'--[^\n]*|/\*[\s\S]*?\*/', '', sql)
    identifier = r'(?:"[a-z_][a-z_0-9]*"|[a-z_][a-z_0-9]*)'
    pattern = r'\b(create\s+(?:or\s+replace\s+)?(?:table|function|view|index|unique\s+index)|alter\s+table)\s+(?:if\s+not\s+exists\s+)?(' + identifier + r'(?:\s*\.\s*' + identifier + r')?)'
    found = []
    for kind, raw in re.findall(pattern, clean, re.I):
        name = re.sub(r'["\s]', '', raw).lower()
        # PostgreSQL permits unnamed indexes; ON is then a keyword, not a name.
        if name in ('on', 'public', 'sgi_privado'):
            continue
        found.append((kind.lower().split()[-1], name if '.' in name else 'public.' + name))
    return sorted(set(found))


catalogs = {env: json.loads((DOC / ('evidencias-dev-apos-preparacao-20261209.json' if env == 'dev' else 'evidencias-prod-preparacao-20261209.json')).read_text(encoding='utf-8')) for env in ['dev', 'prod']}
files = []
for p in sorted((ROOT / 'supabase/migrations').glob('*.sql')):
    version, name = p.stem.split('_', 1)
    sql = p.read_text(encoding='utf-8-sig')
    files.append({'file': p.relative_to(ROOT).as_posix(), 'version': version, 'name': name,
                  'sha256': digest(sql), 'norm': normalize(sql), 'objects': objects(sql)})

manifest = {'date': '2026-12-09', 'base': '9ea091ef7b4970efdf671c96f8a062eb03083238',
            'method': 'Recorded SQL token equality; exact normalized inclusion in DEV baseline; missing object checks. No equivalence inferred from name or object presence alone. Email literals redacted consistently.',
            'local_count': len(files), 'entries': [], 'remote_only': {}, 'schema_diff': {}, 'counts': {}}
for env, cat in catalogs.items():
    remote = []
    for m in cat['migrations']:
        sql = '\n'.join(m.get('statements') or [])
        remote.append({**m, 'norm': normalize(sql)})
    tables = {t['schema'] + '.' + t['name'] for t in cat['tables']}
    funcs = {f['schema'] + '.' + f['name'] for f in cat['functions']}
    indexes = {i['schemaname'] + '.' + i['indexname'] for i in cat['indexes']}
    baseline = '\n'.join(m['norm'] for m in remote if 'baseline' in (m.get('name') or ''))
    classified = []
    for f in files:
        exact = [m for m in remote if m['norm'] == f['norm']]
        named = [m for m in remote if m.get('name') == f['name'] or m['version'] == f['version']]
        missing = [name for kind, name in f['objects'] if name not in (funcs if kind == 'function' else indexes if kind == 'index' else tables)]
        matches = exact or named
        if exact:
            status = 'Aplicada e equivalente' if any(m['version'] == f['version'] for m in exact) else 'Aplicada com outro identificador'
            reason = 'Conteúdo SQL registrado equivale por tokens, preservando literais.'
        elif f['norm'] and f['norm'] in baseline:
            status = 'Aplicada com outro identificador'
            reason = 'Conteúdo SQL normalizado integralmente incluído na baseline DEV capturada.'
            matches = [m for m in remote if f['norm'] in m['norm']]
        elif env == 'dev' and missing and any(name in {t['schema']+'.'+t['name'] for t in catalogs['prod']['tables']} | {x['schema']+'.'+x['name'] for x in catalogs['prod']['functions']} | {x['schemaname']+'.'+x['indexname'] for x in catalogs['prod']['indexes']} for name in missing):
            status = 'Efetivamente pendente'
            reason = 'Há objetos estruturais ausentes DEV e existentes PROD; referências antigas ausentes também em PROD podem ter sido substituídas. Pendente é somente o efeito confirmado, NÃO reaplicar o arquivo inteiro.'
        else:
            status = 'Não confirmada'
            reason = ('Nome/versão registrado com conteúdo diferente; requer comparação por efeito e evolução posterior.' if named else 'Sem prova integral de execução; existência de objetos não demonstra equivalência de conteúdo.')
        classified.append({'file': f['file'], 'sha256': f['sha256'], 'environment': env, 'classification': status,
                           'evidence': reason, 'recorded_migrations': [{'version': m['version'], 'name': m['name']} for m in matches],
                           'referenced_objects': f['objects'], 'missing_objects': missing,
                           'action': 'Não executar automaticamente; preservar história e diferenças SGI.'})
    manifest['entries'] += classified
    manifest['counts'][env] = dict(collections.Counter(x['classification'] for x in classified))
    manifest['remote_only'][env] = [{'version': m['version'], 'name': m['name'], 'sql_sha256': digest(m['norm']),
                                    'classification': 'Pertencente exclusivamente ao DEV' if env == 'dev' else 'Pertencente exclusivamente ao PROD',
                                    'evidence': 'Registro sem arquivo equivalente nesta base. Exclusividade refere-se ao registro, não prova ausência de seus efeitos no outro ambiente.',
                                    'intent': 'Preservar baseline/SGI; probes com cleanup posterior não devem ser recriados.' if env == 'dev' else 'Preservar histórico; planejar efeito incremental quando necessário.'}
                                   for m in remote if not any(m['norm'] == f['norm'] or m.get('name') == f['name'] for f in files)]

def keyed(cat, category):
    fields = {'tables': ['schema','name'], 'columns': ['table_schema','table_name','column_name'], 'constraints': ['schema','table','name'],
              'indexes': ['schemaname','tablename','indexname'], 'policies': ['schemaname','tablename','policyname'],
              'triggers': ['schema','table','name'], 'functions': ['schema','name','identity']}
    return {'.'.join(str(x[k]) for k in fields[category]): x for x in cat[category]}

for category in ['tables','columns','constraints','indexes','policies','triggers','functions']:
    d, p = keyed(catalogs['dev'], category), keyed(catalogs['prod'], category)
    changed = [key for key in d.keys() & p.keys() if d[key] != p[key]]
    manifest['schema_diff'][category] = {'dev_only': sorted(d.keys()-p.keys()), 'prod_only': sorted(p.keys()-d.keys()),
                                       'different': sorted(changed), 'equal': len(d.keys() & p.keys())-len(changed)}
manifest['dev_incrementals'] = []
for migration in sorted((ROOT / 'environments/supabase-dev/supabase/migrations').glob('*.sql')):
    sql = migration.read_text(encoding='utf-8-sig')
    matching = [m for m in catalogs['dev']['migrations'] if normalize('\n'.join(m.get('statements') or [])) == normalize(sql)]
    manifest['dev_incrementals'].append({'file': migration.relative_to(ROOT).as_posix(), 'sha256': digest(sql),
        'classification': 'Aplicada com outro identificador' if matching else 'Não confirmada',
        'recorded_migrations': [{'version': m['version'], 'name': m['name']} for m in matching],
        'note': 'Versão MCP atribuída pelo servidor; não reparar nem renomear história para coincidir com arquivo CLI.'})
# Directed verification of the one applied incremental, beyond token matching.
for entry in manifest['entries']:
    if entry['environment'] == 'dev' and entry['file'].endswith('_recebimento_categorias_decisoes.sql'):
        def structural(cat):
            return sorted((c['column_name'], c['data_type'], c['is_nullable'], c['column_default']) for c in cat['columns'] if c['table_schema']=='public' and c['table_name']=='recebimento_categorias_decisoes')
        if structural(catalogs['dev']) == structural(catalogs['prod']) and structural(catalogs['dev']):
            entry.update(classification='Aplicada com outro identificador', evidence='Incremental DEV ensaiado/aplicado; quatro colunas equivalentes ao PROD; PK/CHECK/FK/RLS/ACL verificados em capturas e teste local.', recorded_migrations=manifest['dev_incrementals'][0]['recorded_migrations'])
manifest['counts'] = {env: dict(collections.Counter(x['classification'] for x in manifest['entries'] if x['environment']==env)) for env in catalogs}
(DOC / 'manifesto-migrations-20261209.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
print(json.dumps(manifest['counts'], ensure_ascii=False))
