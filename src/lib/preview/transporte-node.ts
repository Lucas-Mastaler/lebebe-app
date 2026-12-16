import http from 'node:http'
import https from 'node:https'
import { syncBuiltinESMExports } from 'node:module'
import { exigirDestinoDev } from './transporte'

export function instalarHttpPreview(): void {
  for (const client of [http, https]) {
    const protocol = client === https ? 'https:' : 'http:'
    for (const name of ['request', 'get'] as const) {
      const original = client[name]
      const wrapped = function(input: string | URL | http.RequestOptions, ...args: unknown[]) {
        const primary = typeof input === 'object' && !(input instanceof URL) ? input : {}
        const extra = args[0] && typeof args[0] === 'object' ? args[0] as http.RequestOptions : {}
        // Opções de transporte podem redirecionar uma URL aparentemente segura.
        for (const options of [primary, extra]) {
          if (options.socketPath || options.createConnection || options.agent || options.lookup || ('servername' in options && options.servername)) throw new Error('Preview: transporte customizado bloqueado')
        }
        if (typeof input === 'string' || input instanceof URL) {
          if (extra.protocol || extra.hostname || extra.host || extra.port) throw new Error('Preview: destino sobrescrito bloqueado')
          exigirDestinoDev(input)
        } else {
          if (extra.protocol || extra.hostname || extra.host || extra.port) throw new Error('Preview: destino sobrescrito bloqueado')
          exigirDestinoDev(`${primary.protocol ?? protocol}//${primary.hostname ?? primary.host ?? ''}${primary.port ? `:${primary.port}` : ''}${primary.path ?? '/'}`)
        }
        return Reflect.apply(original, client, [input, ...args])
      }
      ;(client as unknown as Record<string, unknown>)[name] = wrapped
    }
  }
  syncBuiltinESMExports()
}
