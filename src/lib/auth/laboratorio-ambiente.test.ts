import { describe, expect, it } from 'vitest'
import { laboratorioHabilitado } from './laboratorio-ambiente'

const dev = { NODE_ENV: 'development', LEBEBE_ENV: 'development', LEBEBE_EXPECTED_SUPABASE_REF: 'lwsahhiivxewvwlctppx', NEXT_PUBLIC_SUPABASE_URL: 'https://lwsahhiivxewvwlctppx.supabase.co' } as NodeJS.ProcessEnv
describe('ambientes dos laboratórios D-026', () => {
  it('aceita DEV explícito e Preview isolado no DEV', () => {
    expect(laboratorioHabilitado(dev)).toBe(true)
    expect(laboratorioHabilitado({ ...dev, NODE_ENV: 'production', VERCEL: '1', VERCEL_ENV: 'preview' })).toBe(true)
  })
  it.each([
    { VERCEL: '1', VERCEL_ENV: 'production' }, { NODE_ENV: 'production' },
    { VERCEL: '1' }, { VERCEL_ENV: 'preview' }, { LEBEBE_ENV: 'production' },
    { LEBEBE_EXPECTED_SUPABASE_REF: 'phsoawbdvhurroryfnok' },
    { NEXT_PUBLIC_SUPABASE_URL: 'https://phsoawbdvhurroryfnok.supabase.co' },
    { NEXT_PUBLIC_SUPABASE_URL: 'https://lwsahhiivxewvwlctppx.supabase.co.evil.invalid' },
    { NEXT_PUBLIC_SUPABASE_URL: 'http://lwsahhiivxewvwlctppx.supabase.co' },
    { NEXT_PUBLIC_SUPABASE_URL: '' }, { NEXT_PUBLIC_SUPABASE_URL: 'invalid' },
  ])('bloqueia ambiente divergente %j', alteracao => {
    expect(laboratorioHabilitado({ ...dev, ...alteracao } as NodeJS.ProcessEnv)).toBe(false)
  })
})
