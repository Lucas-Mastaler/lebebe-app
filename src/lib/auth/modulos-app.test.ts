import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import {
  APP_MODULES,
  MODULE_KEYS_WITHOUT_AUTOMATIC_PROFILE_GRANT,
  NAVIGATION_GROUPS,
  PROFILE_PERMISSION_GROUPS,
  PROFILE_PERMISSION_MODULE_KEYS,
  getAppModuleDefinition,
  getProfilePermissionGroupLabel,
  getProfilePermissionOrder,
  incluirVisualizacaoQuandoHaGerenciamentoHubVendas,
  type AppModuleDefinition,
} from './modulos-app'

function duplicatedValues(values: readonly string[]) {
  const seen = new Set<string>()
  const duplicated = new Set<string>()

  for (const value of values) {
    if (seen.has(value)) duplicated.add(value)
    seen.add(value)
  }

  return [...duplicated]
}

function readMigrationsSql() {
  const migrationsDir = path.join(process.cwd(), 'supabase', 'migrations')
  return readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort()
    .map((file) => readFileSync(path.join(migrationsDir, file), 'utf8'))
    .join('\n')
}

function readProjectFile(...parts: string[]) {
  return readFileSync(path.join(process.cwd(), ...parts), 'utf8')
}

function listRouteFiles(basePath: string): string[] {
  const files: string[] = []

  for (const entry of readdirSync(basePath, { withFileTypes: true })) {
    const entryPath = path.join(basePath, entry.name)
    if (entry.isDirectory()) {
      files.push(...listRouteFiles(entryPath))
    } else if (entry.isFile() && entry.name === 'route.ts') {
      files.push(entryPath)
    }
  }

  return files
}

function extractInsertBlocks(sql: string, tableName: string) {
  const blocks: string[] = []
  const pattern = new RegExp(`INSERT\\s+INTO\\s+public\\.${tableName}\\b[\\s\\S]*?;`, 'gi')
  let match: RegExpExecArray | null

  while ((match = pattern.exec(sql)) !== null) {
    blocks.push(match[0])
  }

  return blocks
}

function extractFirstTextValueFromRows(sqlBlock: string) {
  const keys: string[] = []
  const pattern = /\(\s*'([a-z0-9_]+)'\s*,/g
  let match: RegExpExecArray | null

  while ((match = pattern.exec(sqlBlock)) !== null) {
    keys.push(match[1])
  }

  return keys
}

describe('modulos-app catalog', () => {
  const navigationItems = NAVIGATION_GROUPS.flatMap((group) => group.items)
  const profileNavigationItems = navigationItems.filter((item) => item.access === 'profile')

  const expectedProfileMenuLabels = [
    'Dashboard',
    'Agendamentos',
    'Horários agendamentos',
    'Chamados finalizados',
    'Inteligência comercial',
    'Finalizações automáticas',
    'Hub Vendas',
    'Novo pedido personalizado',
    'Gestão de pedidos personalizados',
    'Promoções do Mês',
    'Prancheta Virtual de Atendimento',
    'Registros de atendimentos',
    'Clientes',
    'Fluxo das lojas',
    'Procurar datas',
    'Auditoria datas',
    'Performance datas',
    'Configuração busca',
    'Recebimento',
    'Pós-venda',
    'Atendimento automático',
    'Usuários',
  ]

  it('mantem moduleKey unico no catalogo e no menu', () => {
    expect(duplicatedValues(APP_MODULES.map((module) => module.moduleKey))).toEqual([])
    expect(duplicatedValues(navigationItems.map((item) => item.moduleKey))).toEqual([])
  })

  it('mantem rotas de menu sem duplicidade indevida', () => {
    expect(duplicatedValues(navigationItems.map((item) => item.href))).toEqual([])
  })

  it('garante que todo item de menu existe no catalogo central', () => {
    const missing = navigationItems
      .map((item) => item.moduleKey)
      .filter((moduleKey) => getAppModuleDefinition(moduleKey) === null)

    expect(missing).toEqual([])
  })

  it('classifica corretamente itens publicos, superadmin e controlados por perfil', () => {
    for (const appModule of APP_MODULES as readonly AppModuleDefinition[]) {
      if (appModule.access === 'public') {
        expect(appModule.publico).toBe(true)
        expect(appModule.somenteSuperadmin).toBe(false)
      }

      if (appModule.access === 'superadmin') {
        expect(appModule.publico).toBe(false)
        expect(appModule.somenteSuperadmin).toBe(true)
      }

      if (appModule.access === 'profile') {
        expect(appModule.publico).toBe(false)
        expect(appModule.somenteSuperadmin).toBe(false)
      }
    }
  })

  it('mantem os itens liberaveis do menu sincronizados com o filtro real do editor de perfis', () => {
    const profileMenuLabels = profileNavigationItems.map((item) => item.label)

    expect(profileMenuLabels).toEqual(expectedProfileMenuLabels)

    for (const item of profileNavigationItems) {
      const appModule = getAppModuleDefinition(item.moduleKey)

      expect(appModule, item.label).not.toBeNull()
      expect(appModule?.access, item.label).toBe('profile')
      expect(appModule?.ativo, item.label).toBe(true)
      expect(appModule?.publico, item.label).toBe(false)
      expect(appModule?.somenteSuperadmin, item.label).toBe(false)
    }
  })

  it('deriva a ordem da matriz de perfis da mesma ordem visual do menu', () => {
    const profileMenuKeys = profileNavigationItems.map((item) => item.moduleKey)
    const profileMenuLabels = profileNavigationItems.map((item) => item.label)

    const expectedPermissionKeys = profileMenuKeys.flatMap((moduleKey) =>
      moduleKey === 'hub_vendas_recuperacao' ? [moduleKey, 'hub_vendas_gestao'] : [moduleKey]
    )
    expect(PROFILE_PERMISSION_MODULE_KEYS).toEqual(expectedPermissionKeys)
    expect(profileMenuLabels).toEqual(expectedProfileMenuLabels)
    expect(
      [...PROFILE_PERMISSION_MODULE_KEYS].sort(
        (a, b) => getProfilePermissionOrder(a) - getProfilePermissionOrder(b)
      )
    ).toEqual(PROFILE_PERMISSION_MODULE_KEYS)
    expect(PROFILE_PERMISSION_GROUPS.map((group) => group.label)).toEqual([
      'VENDAS',
      'ATENDIMENTO PRESENCIAL',
      'PROCURAR DATAS',
      'OPERAÇÃO',
      'CONFIGURAÇÕES',
    ])
  })

  it('cadastra o grupo Atendimento Presencial com chaves, nomes e rotas aprovados', () => {
    const atendimentoPresencial = NAVIGATION_GROUPS.find((group) => group.label === 'ATENDIMENTO PRESENCIAL')

    expect(atendimentoPresencial?.items.map((item) => item.moduleKey)).toEqual([
      'atendimento_presencial_ficha',
      'atendimento_presencial_registros',
      'atendimento_presencial_clientes',
      'atendimento_presencial_fluxo_lojas',
    ])
    expect(atendimentoPresencial?.items.map((item) => item.label)).toEqual([
      'Prancheta Virtual de Atendimento',
      'Registros de atendimentos',
      'Clientes',
      'Fluxo das lojas',
    ])
    expect(atendimentoPresencial?.items.map((item) => item.href)).toEqual([
      '/atendimento-presencial/prancheta',
      '/atendimento-presencial/registros',
      '/atendimento-presencial/clientes',
      '/atendimento-presencial/fluxo-lojas',
    ])

    for (const moduleKey of [
      'atendimento_presencial_ficha',
      'atendimento_presencial_registros',
      'atendimento_presencial_clientes',
      'atendimento_presencial_fluxo_lojas',
    ] as const) {
      const appModule = getAppModuleDefinition(moduleKey)

      expect(appModule?.access).toBe('profile')
      expect(appModule?.ativo).toBe(true)
      expect(appModule?.publico).toBe(false)
      expect(appModule?.somenteSuperadmin).toBe(false)
      expect(appModule?.categoria).toBe('atendimento_presencial')
    }
  })

  it('cadastra Pedidos Personalizados dentro do grupo Vendas, liberavel manualmente por perfil', () => {
    const moduleKeys = [
      'pedidos_personalizados_novo',
      'pedidos_personalizados_gestao',
    ] as const
    const vendasGroup = NAVIGATION_GROUPS.find((group) => group.label === 'VENDAS')
    const permissionGroup = PROFILE_PERMISSION_GROUPS.find((group) => group.label === 'VENDAS')
    const pedidosItems = vendasGroup?.items.filter((item) =>
      (moduleKeys as readonly string[]).includes(item.moduleKey)
    )

    expect(pedidosItems?.map((item) => item.moduleKey)).toEqual(moduleKeys)
    expect(permissionGroup?.moduleKeys).toEqual(
      expect.arrayContaining([...moduleKeys])
    )

    for (const moduleKey of moduleKeys) {
      const appModule = getAppModuleDefinition(moduleKey)

      expect(appModule?.access).toBe('profile')
      expect(appModule?.ativo).toBe(true)
      expect(appModule?.publico).toBe(false)
      expect(appModule?.somenteSuperadmin).toBe(false)
      expect(appModule?.categoria).toBe('pedidos_personalizados')
      expect(MODULE_KEYS_WITHOUT_AUTOMATIC_PROFILE_GRANT).toContain(moduleKey)
    }

    expect(pedidosItems?.map((item) => item.label)).toEqual([
      'Novo pedido personalizado',
      'Gestão de pedidos personalizados',
    ])
    expect(getAppModuleDefinition('pedidos_personalizados_novo')?.rotaBase).toBe(
      '/pedidos-personalizados/novo'
    )
    expect(getAppModuleDefinition('pedidos_personalizados_gestao')?.rotaBase).toBe(
      '/pedidos-personalizados'
    )
  })

  it('registra Promoções do Mês no grupo VENDAS, liberável por perfil e com migration que concede ao gestao', () => {
    const modulo = getAppModuleDefinition('promocoes_mes')
    const item = navigationItems.find((navItem) => navItem.moduleKey === 'promocoes_mes')

    expect(modulo?.rotaBase).toBe('/promocoes-do-mes')
    expect(modulo?.access).toBe('profile')
    expect(modulo?.somenteSuperadmin).toBe(false)
    expect(item?.label).toBe('Promoções do Mês')
    expect(getProfilePermissionGroupLabel('promocoes_mes')).toBe('VENDAS')
    expect(MODULE_KEYS_WITHOUT_AUTOMATIC_PROFILE_GRANT).not.toContain('promocoes_mes')
    expect(readProjectFile('src/app/promocoes-do-mes/page.tsx')).toContain("checkModuleAndWindowAccess('promocoes_mes')")
  })

  it('mantem Auditoria Acessos fora da matriz comum de perfis', () => {
    const auditoriaAcessos = navigationItems.find((item) => item.label === 'Auditoria acessos')

    expect(auditoriaAcessos?.moduleKey).toBe('superadmin')
    expect(auditoriaAcessos?.access).toBe('superadmin')
    expect(profileNavigationItems.map((item) => item.label)).not.toContain('Auditoria acessos')
  })

  it('mantem o item USUARIOS vinculado ao modulo superadmin_usuarios', () => {
    const usuarios = navigationItems.find((item) => item.label === 'Usuários')

    expect(usuarios?.moduleKey).toBe('superadmin_usuarios')
    expect(usuarios?.access).toBe('profile')
  })

  it('inclui explicitamente as telas corrigidas como liberaveis por perfil', () => {
    const expectedModules = {
      'Horários agendamentos': 'horarios_agendamentos',
      'Finalizações automáticas': 'digisac_finalizacoes_automaticas',
      'Configuração busca': 'configuracoes_procurar_datas',
      'Atendimento automático': 'pos_venda_atendimento_automatico',
      'Usuários': 'superadmin_usuarios',
    }

    for (const [label, moduleKey] of Object.entries(expectedModules)) {
      const item = profileNavigationItems.find((navItem) => navItem.label === label)

      expect(item?.moduleKey).toBe(moduleKey)
      expect(item?.access).toBe('profile')
    }
  })

  it('garante que todos os modulos do catalogo aparecem em migrations de app_modulos', () => {
    const sql = readMigrationsSql()
    const appModulosBlocks = extractInsertBlocks(sql, 'app_modulos')
    const seededKeys = new Set(appModulosBlocks.flatMap(extractFirstTextValueFromRows))
    const missing = APP_MODULES
      .map((module) => module.moduleKey)
      .filter((moduleKey) => !seededKeys.has(moduleKey))

    expect(missing).toEqual([])
  })

  it('garante que todo item liberavel do menu tem seed/migration em app_modulos', () => {
    const sql = readMigrationsSql()
    const appModulosBlocks = extractInsertBlocks(sql, 'app_modulos')
    const seededKeys = new Set(appModulosBlocks.flatMap(extractFirstTextValueFromRows))
    const missing = profileNavigationItems
      .map((item) => item.moduleKey)
      .filter((moduleKey) => !seededKeys.has(moduleKey))

    expect(missing).toEqual([])
  })

  it('nao concede permissoes automaticamente para modulos marcados como liberacao manual', () => {
    const sql = readMigrationsSql()
    const permissionBlocks = extractInsertBlocks(sql, 'app_permissoes_perfil').join('\n')
    const grantedUnexpectedly = MODULE_KEYS_WITHOUT_AUTOMATIC_PROFILE_GRANT
      .filter((moduleKey) => permissionBlocks.includes(`'${moduleKey}'`))

    expect(grantedUnexpectedly).toEqual([])
  })

  it('preserva bloqueio padrao no editor de perfis quando nao ha linha em app_permissoes_perfil', () => {
    const routePath = path.join(
      'src',
      'app',
      'api',
      'superadmin',
      'perfis',
      '[id]',
      'permissoes',
      'route.ts'
    )

    expect(existsSync(path.join(process.cwd(), routePath))).toBe(true)
    expect(readProjectFile(routePath)).toContain('permitido: permissoesMap.get(m.id) ?? false')
  })

  it('ordena a resposta da API de perfis pela ordem do catalogo central', () => {
    const routePath = path.join(
      'src',
      'app',
      'api',
      'superadmin',
      'perfis',
      '[id]',
      'permissoes',
      'route.ts'
    )
    const source = readProjectFile(routePath)

    expect(source).toContain('getProfilePermissionOrder')
    expect(source).toContain('getProfilePermissionGroupLabel')
    expect(source).toContain('.sort((a, b) => {')
  })

  it('protege por moduleKey as paginas das telas corrigidas', () => {
    const expectedPageGuards = {
      'src/app/horarios-agendamentos/page.tsx': "checkModuleAndWindowAccess('horarios_agendamentos')",
      'src/app/digisac/finalizacoes-automaticas/page.tsx': "checkModuleAndWindowAccess('digisac_finalizacoes_automaticas')",
      'src/app/configuracoes/procurar-datas/page.tsx': "checkModuleAndWindowAccess('configuracoes_procurar_datas')",
      'src/app/pos-venda/atendimento-automatico/page.tsx': "checkModuleAndWindowAccess('pos_venda_atendimento_automatico')",
      'src/app/atendimento-presencial/prancheta/page.tsx': "checkModuleAndWindowAccess('atendimento_presencial_ficha')",
      'src/app/atendimento-presencial/registros/page.tsx':
        "checkModuleAndWindowAccess('atendimento_presencial_registros')",
      'src/app/atendimento-presencial/clientes/page.tsx':
        "checkModuleAndWindowAccess('atendimento_presencial_clientes')",
    }

    for (const [filePath, expectedGuard] of Object.entries(expectedPageGuards)) {
      expect(readProjectFile(filePath), filePath).toContain(expectedGuard)
    }
  })

  it('protege por moduleKey as APIs usadas pelas telas corrigidas', () => {
    expect(readProjectFile('src/app/api/digisac/schedule/route.ts')).toContain(
      "requireModuleAccess('horarios_agendamentos')"
    )

    for (const filePath of listRouteFiles(path.join(process.cwd(), 'src/app/api/configuracoes/procurar-datas'))) {
      expect(readFileSync(filePath, 'utf8'), filePath).toContain(
        "requireModuleAccess('configuracoes_procurar_datas')"
      )
    }

    for (const filePath of listRouteFiles(path.join(process.cwd(), 'src/app/api/digisac/finalizacoes-automaticas'))) {
      expect(readFileSync(filePath, 'utf8'), filePath).toContain(
        "requireModuleAccess('digisac_finalizacoes_automaticas')"
      )
    }

    const baseAtendimentoAutomatico = path.join(process.cwd(), 'src/app/api/pos-venda/atendimento-automatico')
    const controlesDelegados: Record<string, string> = {
      '[id]/bloquear-24h/route.ts': 'bloquear-24h',
      '[id]/bloquear-cliente/route.ts': 'bloquear-cliente',
      '[id]/desbloquear-cliente/route.ts': 'desbloquear-cliente',
      '[id]/parar/route.ts': 'parar',
    }
    const encontrados = new Set<string>()
    for (const filePath of listRouteFiles(baseAtendimentoAutomatico)) {
      const fonte = readFileSync(filePath, 'utf8')
      const relativo = path.relative(baseAtendimentoAutomatico, filePath).split(path.sep).join('/')
      const acao = controlesDelegados[relativo]
      if (acao) {
        encontrados.add(relativo)
        expect(fonte, relativo).toContain("import { controlarAtendimentoAdministrativo } from '@/lib/atendimento-automatico/controle-administrativo'")
        expect(fonte, relativo).toContain(`return controlarAtendimentoAdministrativo(request, (await params).id, '${acao}')`)
        // O controller apenas delega: nenhum acesso ao banco ou efeito antes do guard.
        expect(fonte, relativo).not.toMatch(/createServiceClient|\.from\(|\.rpc\(|\bfetch\(/)
      } else {
        expect(fonte, relativo).toContain("requireModuleAccess('pos_venda_atendimento_automatico')")
      }
    }
    expect([...encontrados].sort()).toEqual(Object.keys(controlesDelegados).sort())
    const helper = readProjectFile('src/lib/atendimento-automatico/controle-administrativo.ts')
    const guard = helper.indexOf("requireModuleAccess('pos_venda_atendimento_automatico')")
    const negacao = helper.indexOf('if (!access.ok) return access.response')
    const banco = helper.indexOf('createServiceClient()')
    expect(guard).toBeGreaterThanOrEqual(0)
    expect(negacao).toBeGreaterThan(guard)
    expect(banco).toBeGreaterThan(negacao)
    expect(helper).toContain(".rpc('controlar_atendimento_automatico'")
  })

  it('cadastra Hub Vendas com um item de menu e gerenciamento configuravel', () => {
    const visualizacao = getAppModuleDefinition('hub_vendas_recuperacao')
    const gerenciamento = getAppModuleDefinition('hub_vendas_gestao')
    const itensHub = navigationItems.filter((item) => item.href === '/hub-vendas')

    expect(visualizacao?.nome).toBe('HUB VENDAS — VISUALIZAÇÃO')
    expect(visualizacao?.rotaBase).toBe('/hub-vendas')
    expect(visualizacao?.access).toBe('profile')
    expect(visualizacao?.somenteSuperadmin).toBe(false)
    expect(gerenciamento?.nome).toBe('HUB VENDAS — GERENCIAMENTO')
    expect(gerenciamento?.rotaBase).toBe('/hub-vendas')
    expect(gerenciamento?.access).toBe('profile')
    expect(gerenciamento?.somenteSuperadmin).toBe(false)
    expect(itensHub).toHaveLength(1)
    expect(itensHub[0]?.moduleKey).toBe('hub_vendas_recuperacao')
    expect(itensHub[0]?.label).toBe('Hub Vendas')
    expect(getProfilePermissionGroupLabel('hub_vendas_recuperacao')).toBe('VENDAS')
    expect(getProfilePermissionGroupLabel('hub_vendas_gestao')).toBe('VENDAS')
    expect(MODULE_KEYS_WITHOUT_AUTOMATIC_PROFILE_GRANT).toEqual(
      expect.arrayContaining(['hub_vendas_recuperacao', 'hub_vendas_gestao'])
    )
    expect(readProjectFile('src/app/hub-vendas/page.tsx')).toContain('checkHubVendasViewAndWindowAccess()')
  })

  it('faz o gerenciamento do Hub Vendas incluir a visualizacao no menu', () => {
    const visualizacao = { chave: 'hub_vendas_recuperacao', nome: 'visualizacao' }
    const gerenciamento = { chave: 'hub_vendas_gestao', nome: 'gerenciamento' }

    expect(incluirVisualizacaoQuandoHaGerenciamentoHubVendas([gerenciamento], visualizacao)).toEqual([
      gerenciamento,
      visualizacao,
    ])
    expect(incluirVisualizacaoQuandoHaGerenciamentoHubVendas([visualizacao, gerenciamento], visualizacao)).toEqual([
      visualizacao,
      gerenciamento,
    ])
    expect(incluirVisualizacaoQuandoHaGerenciamentoHubVendas([visualizacao], visualizacao)).toEqual([
      visualizacao,
    ])
  })

  it('separa leitura e alteracao nas APIs do Hub Vendas', () => {
    const leitura = [
      'src/app/api/hub-vendas/status/route.ts',
      'src/app/api/hub-vendas/filas/route.ts',
      'src/app/api/hub-vendas/resumo/route.ts',
      'src/app/api/hub-vendas/alertas/route.ts',
      'src/app/api/hub-vendas/filas/[id]/route.ts',
    ]
    const alteracao = [
      'src/app/api/hub-vendas/pausar/route.ts',
      'src/app/api/hub-vendas/reativar/route.ts',
      'src/app/api/hub-vendas/filas/[id]/acao/route.ts',
      'src/app/api/hub-vendas/alertas/teste/route.ts',
    ]

    for (const filePath of leitura) {
      const source = readProjectFile(filePath)
      expect(source, filePath).toContain('requireHubVendasViewAccess()')
      expect(source, filePath).not.toContain('requireHubVendasManageAccess()')
    }

    for (const filePath of alteracao) {
      const source = readProjectFile(filePath)
      expect(source, filePath).toContain('requireHubVendasManageAccess()')
      expect(source, filePath).not.toContain('requireHubVendasViewAccess()')
    }

    const limite = readProjectFile('src/app/api/hub-vendas/limite/route.ts')
    expect(limite).toContain('requireHubVendasViewAccess()')
    expect(limite).toContain('requireHubVendasManageAccess()')
  })
})
