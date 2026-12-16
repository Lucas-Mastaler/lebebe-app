import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import config from '../../../next.config'
import { getAppModuleDefinition, NAVIGATION_GROUPS } from '@/lib/auth/modulos-app'

describe('rota de visualização das promoções', () => {
  it('redireciona permanentemente o endereço anterior', async () => {
    expect(await config.redirects?.()).toContainEqual({ source: '/promocoes-mes/view', destination: '/promocoes-do-mes/view', permanent: true })
  })
  it('aponta catálogo e menu para o novo endereço preservando o acesso autenticado', () => {
    const modulo = getAppModuleDefinition('promocoes_mes_view')
    expect(modulo?.rotaBase).toBe('/promocoes-do-mes/view')
    expect(modulo?.access).toBe('authenticated')
    expect(NAVIGATION_GROUPS.flatMap((g) => g.items).find((i) => i.moduleKey === 'promocoes_mes_view')?.href).toBe('/promocoes-do-mes/view')
    const pagina = readFileSync(path.resolve('src/app/promocoes-do-mes/view/page.tsx'), 'utf8')
    expect(pagina).toContain('requireAuthenticatedUser({ requireAllowedUser: true, requireActive: true })')
  })
})
