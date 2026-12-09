import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ construct: vi.fn(), send: vi.fn() }))
vi.mock('resend', () => ({
  Resend: class {
    emails = { send: mocks.send }
    constructor(key?: string) { mocks.construct(key) }
  },
}))

afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); vi.resetModules() })

describe('email configuration is required only when sending', () => {
  it('can import templates during a build without creating a provider', async () => {
    vi.stubEnv('RESEND_API_KEY', undefined)
    await import('./resend')
    expect(mocks.construct).not.toHaveBeenCalled()
    expect(mocks.send).not.toHaveBeenCalled()
  })

  it('preserves the sending contract and surfaces provider errors', async () => {
    vi.stubEnv('RESEND_API_KEY', 'synthetic-key')
    vi.stubEnv('RESEND_FROM', 'sender@example.invalid')
    vi.stubEnv('RESEND_REPLY_TO', 'reply@example.invalid')
    const { enviarEmail } = await import('./resend')
    const payload = { to: 'recipient@example.invalid', subject: 'Fixture', html: '<p>Fixture</p>' }
    mocks.send.mockResolvedValueOnce({ data: { id: 'fixture-id' }, error: null })
    await expect(enviarEmail(payload)).resolves.toEqual({ success: true, messageId: 'fixture-id' })
    expect(mocks.construct).toHaveBeenCalledWith('synthetic-key')
    expect(mocks.send).toHaveBeenCalledWith({ ...payload, from: 'sender@example.invalid', replyTo: 'reply@example.invalid' })
    mocks.send.mockResolvedValueOnce({ data: null, error: { message: 'synthetic failure' } })
    await expect(enviarEmail(payload)).rejects.toThrow('synthetic failure')
  })
})
