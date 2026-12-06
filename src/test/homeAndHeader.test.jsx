// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PageShell from '../components/PageShell.jsx'
import HomePage from '../pages/HomePage.jsx'
import QuoteCarousel from '../components/QuoteCarousel.jsx'
import { QUOTES } from '../data/quotes.js'
import { makeAuth, renderWithAuth } from './renderWithAuth.jsx'

vi.mock('../lib/supabaseClient.js', () => ({ isSupabaseConfigured: false, supabase: {} }))

// jsdom has no matchMedia; each test says whether reduced motion is on.
function setReducedMotion(reduce) {
  window.matchMedia = (query) => ({
    matches: reduce && query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })
}

beforeEach(() => setReducedMotion(false))
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('home search', () => {
  it('moves focus to the blood groups and marks them invalid when none is chosen', async () => {
    const user = userEvent.setup()
    renderWithAuth(<HomePage />, { auth: makeAuth(), route: '/' })
    await user.click(screen.getByRole('button', { name: 'Find donors' }))
    const group = screen.getByRole('radiogroup', { name: "Patient's blood group" })
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toBe('Choose the patient’s blood group.')
    expect(group.getAttribute('aria-invalid')).toBe('true')
    expect(group.getAttribute('aria-describedby')).toBe(alert.id)
    expect(document.activeElement).toBe(screen.getAllByRole('radio')[0])

    await user.click(screen.getByRole('radio', { name: 'O-' }))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(group.getAttribute('aria-invalid')).toBe('false')
  })
})

describe('quote carousel', () => {
  const shownQuote = () => document.querySelector('blockquote p:last-child').textContent

  it('rotates on its own and has a visible Pause button that stops it (touch screens too)', () => {
    vi.useFakeTimers()
    render(<QuoteCarousel />)
    expect(shownQuote()).toBe(QUOTES[0].en)
    act(() => { vi.advanceTimersByTime(6000) })
    expect(shownQuote()).toBe(QUOTES[1].en)

    act(() => { screen.getByRole('button', { name: 'Pause quotes' }).click() })
    act(() => { vi.advanceTimersByTime(20000) })
    expect(shownQuote()).toBe(QUOTES[1].en)

    act(() => { screen.getByRole('button', { name: 'Play quotes' }).click() })
    act(() => { vi.advanceTimersByTime(6000) })
    expect(shownQuote()).toBe(QUOTES[2].en)
  })

  it('never moves when the device asks for reduced motion', () => {
    setReducedMotion(true)
    vi.useFakeTimers()
    render(<QuoteCarousel />)
    act(() => { vi.advanceTimersByTime(30000) })
    expect(shownQuote()).toBe(QUOTES[0].en)
    expect(screen.queryByRole('button', { name: /Pause quotes|Play quotes/ })).toBeNull()
    // The quotes can still be chosen by hand.
    act(() => { screen.getByRole('button', { name: `Quote 3 of ${QUOTES.length}` }).click() })
    expect(shownQuote()).toBe(QUOTES[2].en)
  })
})

describe('account menu', () => {
  const openShell = () => renderWithAuth(<PageShell><h1>Page</h1></PageShell>, { auth: makeAuth(), route: '/dashboard-page' })

  it('is a disclosure: a button that controls a list of links, with no ARIA menu roles', async () => {
    const user = userEvent.setup()
    openShell()
    const button = screen.getByRole('button', { name: 'Account menu' })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(button.hasAttribute('aria-haspopup')).toBe(false)
    await user.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    const panel = document.getElementById(button.getAttribute('aria-controls'))
    expect(panel).not.toBeNull()
    expect(panel.querySelector('[role="menu"], [role="menuitem"]')).toBeNull()
    expect(screen.getByRole('link', { name: 'Settings' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Log out' })).toBeTruthy()
  })

  it('closes on Escape and gives focus back to its button when focus was inside', async () => {
    const user = userEvent.setup()
    openShell()
    const button = screen.getByRole('button', { name: 'Account menu' })
    await user.click(button)
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Profile & availability' }))
    await user.keyboard('{Escape}')
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(button)
  })

  it('closes on Escape without pulling focus back when focus is elsewhere', async () => {
    const user = userEvent.setup()
    openShell()
    const button = screen.getByRole('button', { name: 'Account menu' })
    await user.click(button)
    const skip = screen.getByRole('link', { name: 'Skip to main content' })
    skip.focus()
    await user.keyboard('{Escape}')
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(skip)
  })
})
