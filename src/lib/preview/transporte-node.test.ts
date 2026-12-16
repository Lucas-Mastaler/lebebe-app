import { describe, it, expect, afterEach } from 'vitest'
import http from 'node:http'
import https from 'node:https'
import { syncBuiltinESMExports } from 'node:module'
import { instalarHttpPreview } from './transporte-node'
const saved = { request: http.request, get: http.get, secureRequest: https.request, secureGet: https.get }
afterEach(() => { http.request = saved.request; http.get = saved.get; https.request = saved.secureRequest; https.get = saved.secureGet; syncBuiltinESMExports() })
describe('transporte Node', () => {
 it('recusa hosts externos e substituição de destino antes de abrir conexão', () => {
  instalarHttpPreview()
  expect(() => https.request('https://evil.test')).toThrow()
  expect(() => http.get('http://lwsahhiivxewvwlctppx.supabase.co')).toThrow()
  expect(() => https.request('https://lwsahhiivxewvwlctppx.supabase.co', { hostname: 'evil.test' })).toThrow()
  expect(() => https.request({ hostname: 'lwsahhiivxewvwlctppx.supabase.co', socketPath: '/tmp/socket' })).toThrow()
  expect(() => https.request({ hostname: 'lwsahhiivxewvwlctppx.supabase.co', agent: new https.Agent() })).toThrow()
 })
})
