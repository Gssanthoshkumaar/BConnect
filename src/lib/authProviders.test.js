import { describe, expect, it, vi } from 'vitest'
import { isGoogleSignInEnabled } from './authProviders.js'

const respond = (body) => vi.fn().mockResolvedValue({ ok: true, json: async () => body })

describe('isGoogleSignInEnabled', () => {
  it('reads the public provider settings with the anon key', async () => {
    const fetchImpl = respond({ external: { google: true } })
    await expect(isGoogleSignInEnabled({ url: 'https://p.supabase.co', anonKey: 'anon', fetchImpl })).resolves.toBe(true)
    expect(fetchImpl).toHaveBeenCalledWith('https://p.supabase.co/auth/v1/settings', { headers: { apikey: 'anon' } })
  })

  it('treats off, errors and missing config as off, and retries later', async () => {
    const off = respond({ external: { google: false } })
    await expect(isGoogleSignInEnabled({ url: 'https://q.supabase.co', anonKey: 'anon', fetchImpl: off })).resolves.toBe(false)
    const broken = vi.fn().mockRejectedValue(new Error('offline'))
    await expect(isGoogleSignInEnabled({ url: 'https://q.supabase.co', anonKey: 'anon', fetchImpl: broken })).resolves.toBe(false)
    expect(broken).toHaveBeenCalledTimes(1)
    await expect(isGoogleSignInEnabled({ url: '', anonKey: '' })).resolves.toBe(false)
  })
})
