// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ErrorBoundary from '../components/ErrorBoundary.jsx'

afterEach(cleanup)

const state = { crash: true }
function Fragile() {
  if (state.crash) throw new Error('boom')
  return <p>Page works</p>
}

describe('ErrorBoundary', () => {
  it('shows a recovery screen instead of a blank page, and retries', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    state.crash = true
    render(<ErrorBoundary resetKey="/a"><Fragile /></ErrorBoundary>)
    expect(screen.getByRole('alert').textContent).toMatch(/Something went wrong/)
    expect(screen.getByRole('link', { name: 'Go to home page' }).getAttribute('href')).toBe('/')

    state.crash = false
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.getByText('Page works')).toBeTruthy()
    quiet.mockRestore()
  })

  it('clears the error when the route changes', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    state.crash = true
    const { rerender } = render(<ErrorBoundary resetKey="/a"><Fragile /></ErrorBoundary>)
    expect(screen.getByRole('alert')).toBeTruthy()
    state.crash = false
    rerender(<ErrorBoundary resetKey="/b"><Fragile /></ErrorBoundary>)
    expect(screen.getByText('Page works')).toBeTruthy()
    quiet.mockRestore()
  })

  it('shows only the given fallback when one is passed, so a side widget crash hides just the widget', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    state.crash = true
    render(<main><h1>Page</h1><ErrorBoundary fallback={null}><Fragile /></ErrorBoundary></main>)
    expect(screen.getByRole('heading', { name: 'Page' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    quiet.mockRestore()
  })
})
