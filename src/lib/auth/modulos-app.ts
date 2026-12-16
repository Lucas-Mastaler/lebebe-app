export type AppModuleAccess = 'profile' | 'superadmin' | 'public' | 'authenticated'

export type NavigationIconKey =
  | 'activity'
  | 'barChart3'
  | 'bot'
  | 'calendar'
  | 'checkCircle'
  | 'clipboardList'
  | 'clock'
  | 'package'
  | 'search'
  | 'settings'
  | 'shieldCheck'
  | 'shoppingBag'
  | 'trendingUp'
  | 'users'

export type AppModuleDefinition = {
  moduleKey: string
  nome: string
  descricao: string | null
  rotaBase: string
  categoria: string | null
  publico: boolean
  somenteSuperadmin: boolean
  ativo: boolean
  ordem: number
  access: AppModuleAccess
  menuLabel?: string
  menuHref?: string
}

export const APP_MODULES = [
  {
    moduleKey: 'dashboard',
    nome: 'DASHBOARD',
    descricao: 'Painel principal do sistema',
    rotaBase: '/dashboard',
    categoria: 'interno',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 10,
    access: 'profile',
    menuLabel: 'Dashboard',
  },
  {
    moduleKey: 'digisac_finalizacoes_automaticas',
    nome: 'FINALIZACOES AUTOMATICAS DIGISAC',
    descricao: 'Automacao de finalizacoes Digisac',
    rotaBase: '/digisac/finalizacoes-automaticas',
    categoria: 'digisac',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 60,
    access: 'profile',
    menuLabel: 'Finalizações automáticas',
  },
  {
    moduleKey: 'hub_vendas_recuperacao',
    nome: 'HUB VENDAS — VISUALIZAÇÃO',
    descricao: 'Consulta de indicadores, status, filas, detalhes e alertas do Hub Vendas',
    rotaBase: '/hub-vendas',
    categoria: 'digisac',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 64,
    access: 'profile',
    menuLabel: 'Hub Vendas',
  },
  {
    moduleKey: 'hub_vendas_gestao',
    nome: 'HUB VENDAS — GERENCIAMENTO',
    descricao: 'Pausa, reativação, limites, ações de fila e testes de alerta do Hub Vendas',
    rotaBase: '/hub-vendas',
    categoria: 'digisac',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 65,
    access: 'profile',
  },
  {
    moduleKey: 'atendimento_presencial_ficha',
    nome: 'Prancheta Virtual de Atendimento',
    descricao: 'Prancheta virtual para registrar atendimentos presenciais',
    rotaBase: '/atendimento-presencial/prancheta',
    categoria: 'atendimento_presencial',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 61,
    access: 'profile',
    menuLabel: 'Prancheta Virtual de Atendimento',
  },
  {
    moduleKey: 'atendimento_presencial_registros',
    nome: 'Registros de Atendimentos',
    descricao: 'Placeholder protegido dos registros de atendimentos presenciais',
    rotaBase: '/atendimento-presencial/registros',
    categoria: 'atendimento_presencial',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 62,
    access: 'profile',
    menuLabel: 'Registros de atendimentos',
  },
  {
    moduleKey: 'atendimento_presencial_fluxo_lojas',
    nome: 'Fluxo das lojas',
    descricao: 'Comparação de grupos AlterVision e Pranchetas concluídas',
    rotaBase: '/atendimento-presencial/fluxo-lojas',
    categoria: 'atendimento_presencial',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 64,
    access: 'profile',
  },
  {
    moduleKey: 'atendimento_presencial_clientes',
    nome: 'Clientes',
    descricao: 'Placeholder protegido de clientes do atendimento presencial',
    rotaBase: '/atendimento-presencial/clientes',
    categoria: 'atendimento_presencial',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 63,
    access: 'profile',
  },
  {
    moduleKey: 'pedidos_personalizados_novo',
    nome: 'NOVO PEDIDO PERSONALIZADO',
    descricao: 'Cadastro de pedidos personalizados',
    rotaBase: '/pedidos-personalizados/novo',
    categoria: 'pedidos_personalizados',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 66,
    access: 'profile',
    menuLabel: 'Novo pedido personalizado',
  },
  {
    moduleKey: 'pedidos_personalizados_gestao',
    nome: 'PEDIDOS PERSONALIZADOS',
    descricao: 'Gestao de pedidos personalizados',
    rotaBase: '/pedidos-personalizados',
    categoria: 'pedidos_personalizados',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 67,
    access: 'profile',
    menuLabel: 'Gestão de pedidos personalizados',
  },
  {
    moduleKey: 'promocoes_mes_view',
    nome: 'Promoção do mês - Visualização',
    descricao: 'Consulta de promoções vigentes para usuários autenticados',
    rotaBase: '/promocoes-do-mes/view',
    categoria: 'interno',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 69,
    access: 'authenticated',
  },
  {
    moduleKey: 'promocoes_mes',
    nome: 'PROMOCOES DO MES',
    descricao: 'Cadastro e gestao das promocoes do mes exibidas na Prancheta Virtual',
    rotaBase: '/promocoes-do-mes',
    categoria: 'interno',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 68,
    access: 'profile',
    menuLabel: 'Promoções do Mês',
  },
  {
    moduleKey: 'agendamentos',
    nome: 'AGENDAMENTOS',
    descricao: 'Consulta e gestao de agendamentos',
    rotaBase: '/agendamentos',
    categoria: 'interno',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 20,
    access: 'profile',
    menuLabel: 'Agendamentos',
  },
  {
    moduleKey: 'procurar_datas',
    nome: 'PROCURAR DATAS',
    descricao: 'Motor de busca de datas de entrega disponiveis',
    rotaBase: '/procurar-datas',
    categoria: 'interno',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 70,
    access: 'profile',
    menuLabel: 'Procurar datas',
  },
  {
    moduleKey: 'procurar_datas_auditoria',
    nome: 'AUDITORIA PROCURAR DATAS',
    descricao: 'Consulta read-only de pesquisas e pre-agendamentos auditados da tela Procurar Datas',
    rotaBase: '/procurar-datas/auditoria',
    categoria: 'interno',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 80,
    access: 'profile',
    menuLabel: 'Auditoria datas',
  },
  {
    moduleKey: 'procurar_datas_performance',
    nome: 'PERFORMANCE DATAS',
    descricao: 'Diagnostico de performance do Procurar Datas',
    rotaBase: '/procurar-datas/performance',
    categoria: 'interno',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 90,
    access: 'profile',
    menuLabel: 'Performance datas',
  },
  {
    moduleKey: 'chamados_finalizados',
    nome: 'CHAMADOS FINALIZADOS',
    descricao: 'Listagem e pesquisa de chamados encerrados',
    rotaBase: '/chamados-finalizados',
    categoria: 'interno',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 40,
    access: 'profile',
    menuLabel: 'Chamados finalizados',
  },
  {
    moduleKey: 'inteligencia_comercial',
    nome: 'INTELIGENCIA COMERCIAL',
    descricao: 'Analise comercial de vendas e clientes',
    rotaBase: '/inteligencia-comercial',
    categoria: 'interno',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 50,
    access: 'profile',
    menuLabel: 'Inteligência comercial',
  },
  {
    moduleKey: 'pos_venda',
    nome: 'POS VENDA',
    descricao: 'Modulo de pos-venda',
    rotaBase: '/pos-venda',
    categoria: 'interno',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 120,
    access: 'profile',
    menuLabel: 'Pós-venda',
  },
  {
    moduleKey: 'pos_venda_atendimento_automatico',
    nome: 'ATENDIMENTO AUTOMATICO POS-VENDA',
    descricao: 'Atendimento automatico de pos-venda',
    rotaBase: '/pos-venda/atendimento-automatico',
    categoria: 'interno',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 130,
    access: 'profile',
    menuLabel: 'Atendimento automático',
  },
  {
    moduleKey: 'recebimento',
    nome: 'RECEBIMENTO',
    descricao: 'Recebimento de mercadorias (Matic). Controle futuro.',
    rotaBase: '/recebimento',
    categoria: 'interno',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 110,
    access: 'profile',
    menuLabel: 'Recebimento',
  },
  {
    moduleKey: 'superadmin',
    nome: 'SUPERADMIN',
    descricao: 'Gestao de usuarios e auditoria do sistema',
    rotaBase: '/superadmin',
    categoria: 'admin',
    publico: false,
    somenteSuperadmin: true,
    ativo: true,
    ordem: 150,
    access: 'superadmin',
  },
  {
    moduleKey: 'configuracoes',
    nome: 'CONFIGURACOES',
    descricao: 'Configuracoes avancadas do sistema',
    rotaBase: '/configuracoes',
    categoria: 'admin',
    publico: false,
    somenteSuperadmin: true,
    ativo: true,
    ordem: 160,
    access: 'superadmin',
  },
  {
    moduleKey: 'configuracoes_procurar_datas',
    nome: 'CONFIG BUSCA',
    descricao: 'Configuracoes operacionais do Procurar Datas',
    rotaBase: '/configuracoes/procurar-datas',
    categoria: 'interno',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 100,
    access: 'profile',
    menuLabel: 'Configuração busca',
  },
  {
    moduleKey: 'superadmin_usuarios',
    nome: 'USUARIOS',
    descricao: 'Gestao limitada de usuarios permitidos e unidades',
    rotaBase: '/superadmin?tab=usuarios',
    categoria: 'admin',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 140,
    access: 'profile',
    menuLabel: 'Usuários',
  },
  {
    moduleKey: 'horarios_agendamentos',
    nome: 'HORARIOS AGENDAMENTOS',
    descricao: 'Consulta de horarios disponiveis',
    rotaBase: '/horarios-agendamentos',
    categoria: 'interno',
    publico: false,
    somenteSuperadmin: false,
    ativo: true,
    ordem: 30,
    access: 'profile',
    menuLabel: 'Horários agendamentos',
  },
] as const satisfies readonly AppModuleDefinition[]

export type AppModuleKey = (typeof APP_MODULES)[number]['moduleKey']

export type NavigationItemDefinition = {
  label: string
  href: string
  iconKey: NavigationIconKey
  moduleKey: AppModuleKey
  access: AppModuleAccess
}

export type NavigationGroupDefinition = {
  label: string
  iconKey: NavigationIconKey
  items: readonly NavigationItemDefinition[]
}

const appModulesByKey = new Map<AppModuleKey, (typeof APP_MODULES)[number]>(
  APP_MODULES.map((module) => [module.moduleKey, module])
)

function navigationItem(moduleKey: AppModuleKey, iconKey: NavigationIconKey): NavigationItemDefinition {
  const appModule = appModulesByKey.get(moduleKey) as AppModuleDefinition | undefined
  if (!appModule) {
    throw new Error(`Modulo sem cadastro no catalogo central: ${moduleKey}`)
  }

  return {
    label: appModule.menuLabel ?? appModule.nome,
    href: appModule.menuHref ?? appModule.rotaBase,
    iconKey,
    moduleKey,
    access: appModule.access,
  }
}

export const NAVIGATION_GROUPS = [
  {
    label: 'VENDAS',
    iconKey: 'shoppingBag',
    items: [
      navigationItem('dashboard', 'barChart3'),
      navigationItem('agendamentos', 'calendar'),
      navigationItem('horarios_agendamentos', 'clock'),
      navigationItem('chamados_finalizados', 'checkCircle'),
      navigationItem('inteligencia_comercial', 'trendingUp'),
      navigationItem('digisac_finalizacoes_automaticas', 'bot'),
      navigationItem('hub_vendas_recuperacao', 'bot'),
      navigationItem('pedidos_personalizados_novo', 'clipboardList'),
      navigationItem('pedidos_personalizados_gestao', 'package'),
      navigationItem('promocoes_mes', 'shoppingBag'),
      {
        ...navigationItem('promocoes_mes_view', 'shoppingBag'),
        label: 'Promoção do mês - Visualização',
        href: '/promocoes-do-mes/view',
        access: 'authenticated',
      },
    ],
  },
  {
    label: 'ATENDIMENTO PRESENCIAL',
    iconKey: 'clipboardList',
    items: [
      navigationItem('atendimento_presencial_ficha', 'clipboardList'),
      navigationItem('atendimento_presencial_registros', 'clipboardList'),
      navigationItem('atendimento_presencial_clientes', 'users'),
      navigationItem('atendimento_presencial_fluxo_lojas', 'barChart3'),
    ],
  },
  {
    label: 'PROCURAR DATAS',
    iconKey: 'search',
    items: [
      navigationItem('procurar_datas', 'search'),
      navigationItem('procurar_datas_auditoria', 'shieldCheck'),
      navigationItem('procurar_datas_performance', 'activity'),
      navigationItem('configuracoes_procurar_datas', 'settings'),
    ],
  },
  {
    label: 'OPERAÇÃO',
    iconKey: 'package',
    items: [
      navigationItem('recebimento', 'package'),
      navigationItem('pos_venda', 'shoppingBag'),
      navigationItem('pos_venda_atendimento_automatico', 'bot'),
    ],
  },
  {
    label: 'CONFIGURAÇÕES',
    iconKey: 'settings',
    items: [
      navigationItem('superadmin_usuarios', 'users'),
      {
        ...navigationItem('superadmin', 'clipboardList'),
        label: 'Auditoria acessos',
        href: '/superadmin?tab=auditoria',
      },
    ],
  },
] as const satisfies readonly NavigationGroupDefinition[]

export const PROFILE_CONTROLLED_MODULE_KEYS = APP_MODULES
  .filter((module) => module.access === 'profile')
  .map((module) => module.moduleKey)

const PROFILE_PERMISSION_COMPANION_KEYS: Partial<Record<AppModuleKey, readonly AppModuleKey[]>> = {
  hub_vendas_recuperacao: ['hub_vendas_gestao'],
}

export const PROFILE_PERMISSION_GROUPS = NAVIGATION_GROUPS
  .map((group) => ({
    label: group.label,
    moduleKeys: group.items
      .filter((item) => item.access === 'profile')
      .flatMap((item) => [
        item.moduleKey,
        ...(PROFILE_PERMISSION_COMPANION_KEYS[item.moduleKey] ?? []),
      ]),
  }))
  .filter((group) => group.moduleKeys.length > 0)

export const PROFILE_PERMISSION_MODULE_KEYS = PROFILE_PERMISSION_GROUPS.flatMap((group) => group.moduleKeys)

const profilePermissionOrder = new Map<AppModuleKey, number>(
  PROFILE_PERMISSION_MODULE_KEYS.map((moduleKey, index) => [moduleKey, index])
)

const profilePermissionGroupByKey = new Map<AppModuleKey, string>(
  PROFILE_PERMISSION_GROUPS.flatMap((group) =>
    group.moduleKeys.map((moduleKey) => [moduleKey, group.label] as const)
  )
)

export function getProfilePermissionOrder(moduleKey: AppModuleKey) {
  return profilePermissionOrder.get(moduleKey) ?? Number.MAX_SAFE_INTEGER
}

export function getProfilePermissionGroupLabel(moduleKey: AppModuleKey) {
  return profilePermissionGroupByKey.get(moduleKey) ?? null
}

export const MODULE_KEYS_WITHOUT_AUTOMATIC_PROFILE_GRANT = [
  'atendimento_presencial_fluxo_lojas',
  'horarios_agendamentos',
  'digisac_finalizacoes_automaticas',
  'procurar_datas_performance',
  'configuracoes_procurar_datas',
  'pos_venda_atendimento_automatico',
  'superadmin_usuarios',
  'atendimento_presencial_ficha',
  'atendimento_presencial_registros',
  'atendimento_presencial_clientes',
  'hub_vendas_recuperacao',
  'hub_vendas_gestao',
  'pedidos_personalizados_novo',
  'pedidos_personalizados_gestao',
] as const satisfies readonly AppModuleKey[]

export function getAppModuleDefinition(moduleKey: AppModuleKey) {
  return appModulesByKey.get(moduleKey) ?? null
}

export function incluirVisualizacaoQuandoHaGerenciamentoHubVendas<T extends { chave: string }>(
  modulosPermitidos: readonly T[],
  moduloVisualizacao: T | null,
): T[] {
  const temGerenciamento = modulosPermitidos.some((modulo) => modulo.chave === 'hub_vendas_gestao')
  const temVisualizacao = modulosPermitidos.some((modulo) => modulo.chave === 'hub_vendas_recuperacao')
  if (!temGerenciamento || temVisualizacao || !moduloVisualizacao) return [...modulosPermitidos]
  return [...modulosPermitidos, moduloVisualizacao]
}
