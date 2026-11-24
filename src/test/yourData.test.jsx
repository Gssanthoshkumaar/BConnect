// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import YourDataSettings from '../components/YourDataSettings.jsx'
import { exportFileName } from '../lib/accountApi.js'
import { makeAuth, renderWithAuth } from './renderWithAuth.jsx'

const rpc = vi.hoisted(() => ({ calls: [], result: { data: null, error: null } }))
vi.mock('../lib/supabaseClient.js', () => ({
  isSupabaseConfigured: true,
  supabase: { rpc: async (name) => { rpc.calls.push(name); return rpc.result } },
}))
const saved = vi.hoisted(() => [])
vi.mock('../lib/accountApi.js', async (importOriginal) => ({
  ...(await importOriginal()),
  saveJson: (data, name) => saved.push({ data, name }),
}))

beforeEach(() => { rpc.calls = []; rpc.result = { data: null, error: null }; saved.length = 0 })
afterEach(cleanup)

describe('Your data', () => {
  it('downloads the export as a dated JSON file', async () => {
    rpc.result = { data: { format: 'b-connect-export-v1' }, error: null }
    renderWithAuth(<YourDataSettings />, { route: '/settings' })
    await userEvent.setup().click(screen.getByRole('button', { name: 'Download' }))
    expect(rpc.calls).toEqual(['export_my_data'])
    expect(saved[0].data.format).toBe('b-connect-export-v1')
    expect(saved[0].name).toMatch(/^b-connect-my-data-\d{4}-\d{2}-\d{2}\.json$/)
    expect((await screen.findByRole('status')).textContent).toMatch(/downloaded/)
  })

  it('names the file by the date in India', () => {
    // 20:00 UTC on 31 Dec is already 1 Jan in India.
    expect(exportFileName(new Date('2026-12-31T20:00:00Z'))).toBe('b-connect-my-data-2027-01-01.json')
  })

  it('deletes only after DELETE is typed, then signs out to the login page', async () => {
    const user = userEvent.setup()
    const signOut = vi.fn(async () => {})
    renderWithAuth(<YourDataSettings />, { auth: makeAuth({ signOut }), route: '/settings' })
    await user.click(screen.getByRole('button', { name: 'Delete account' }))
    const confirm = screen.getByRole('button', { name: 'Delete my account permanently' })
    expect(confirm.disabled).toBe(true)
    await user.type(screen.getByLabelText('Type DELETE to confirm'), 'delete')
    expect(confirm.disabled).toBe(true)
    await user.clear(screen.getByLabelText('Type DELETE to confirm'))
    await user.type(screen.getByLabelText('Type DELETE to confirm'), 'DELETE')
    await user.click(confirm)
    expect(rpc.calls).toEqual(['delete_my_account'])
    expect(signOut).toHaveBeenCalled()
    expect(await screen.findByText('Login page')).toBeTruthy()
  })

  it("shows the database's reason when deletion is refused, and stays signed in", async () => {
    const user = userEvent.setup()
    const signOut = vi.fn(async () => {})
    rpc.result = { data: null, error: { code: 'P0001', message: 'You have a blood request in progress. Ask the partner coordinator to close it, then delete your account.' } }
    renderWithAuth(<YourDataSettings />, { auth: makeAuth({ signOut }), route: '/settings' })
    await user.click(screen.getByRole('button', { name: 'Delete account' }))
    await user.type(screen.getByLabelText('Type DELETE to confirm'), 'DELETE')
    await user.click(screen.getByRole('button', { name: 'Delete my account permanently' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/request in progress/)
    expect(signOut).not.toHaveBeenCalled()
  })
})
